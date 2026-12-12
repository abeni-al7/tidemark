// The Drain log parser (He et al., ICWS 2017): a fixed-depth prefix tree routes
// a line by its token count and first few tokens to a short list of candidate
// templates, and the line joins the most similar one if it is similar enough.
// Joining turns the positions where they differ into wildcards.

import { WILDCARD } from './mask.ts'

export interface DrainOptions {
  // Leading tokens used to route a line below the length level. The paper's
  // tree depth of 4 (root, length, two token levels, leaves) is 2 here.
  depth: number
  // Share of equal tokens needed to join a template.
  similarity: number
  // Children per tree node before new tokens are routed to a wildcard branch.
  maxChildren: number
}

export const DEFAULT_DRAIN: DrainOptions = { depth: 2, similarity: 0.4, maxChildren: 100 }

export interface Cluster {
  id: number
  template: string[]
}

// What adding a line did: its cluster, and the positions that became wildcards
// just now (their earlier literal text is the slot's first value).
export interface Added {
  cluster: Cluster
  created: boolean
  generalised: { position: number; previous: string }[]
}

interface Node {
  children: Map<string, Node>
  clusters: Cluster[]
}

const node = (): Node => ({ children: new Map(), clusters: [] })
const hasDigit = /\d/

export class Drain {
  readonly clusters: Cluster[] = []
  private readonly root = new Map<number, Node>()
  private readonly opts: DrainOptions

  constructor(opts: Partial<DrainOptions> = {}) {
    this.opts = { ...DEFAULT_DRAIN, ...opts }
  }

  add(tokens: string[]): Added {
    const leaf = this.route(tokens)
    let best: Cluster | null = null
    let bestSim = -1
    let bestParams = -1
    for (const c of leaf.clusters) {
      const [sim, params] = similarity(c.template, tokens)
      if (sim > bestSim || (sim === bestSim && params > bestParams)) {
        best = c
        bestSim = sim
        bestParams = params
      }
    }
    if (best && bestSim >= this.opts.similarity) {
      const generalised: Added['generalised'] = []
      for (let i = 0; i < tokens.length; i++) {
        const t = best.template[i]!
        if (t === WILDCARD || t === tokens[i] || keyedMatch(t, tokens[i]!)) continue
        generalised.push({ position: i, previous: t })
        // key=a and key=b become key=<*>, so the slot keeps its name.
        const key = sharedKey(t, tokens[i]!)
        best.template[i] = key ? `${key}${WILDCARD}` : WILDCARD
      }
      return { cluster: best, created: false, generalised }
    }
    const cluster: Cluster = { id: this.clusters.length, template: [...tokens] }
    this.clusters.push(cluster)
    leaf.clusters.push(cluster)
    return { cluster, created: true, generalised: [] }
  }

  private route(tokens: string[]): Node {
    let byLength = this.root.get(tokens.length)
    if (!byLength) this.root.set(tokens.length, (byLength = node()))
    let current = byLength
    const steps = Math.min(this.opts.depth, tokens.length)
    for (let i = 0; i < steps; i++) {
      // Tokens with digits (or masks) are likely variable; route them together.
      const t = tokens[i]!
      const key = hasDigit.test(t) || t.startsWith('<') ? WILDCARD : t
      let next = current.children.get(key)
      if (!next) {
        if (current.children.size >= this.opts.maxChildren) {
          next = current.children.get(WILDCARD)
          if (!next) current.children.set(WILDCARD, (next = node()))
        } else current.children.set(key, (next = node()))
      }
      current = next
    }
    return current
  }
}

// Share of positions where the template has exactly this token; wildcards do not
// count as a match, but the count of them breaks ties.
function similarity(template: string[], tokens: string[]): [number, number] {
  let equal = 0
  let params = 0
  for (let i = 0; i < tokens.length; i++) {
    const t = template[i]!
    if (t === WILDCARD || keyedMatch(t, tokens[i]!)) params++
    else if (t === tokens[i]) equal++
  }
  return [tokens.length ? equal / tokens.length : 1, params]
}

const KEY = /^[A-Za-z_][\w.-]*[=:]/

// "route=<*>" in a template stands for any token starting "route=".
function keyedMatch(template: string, token: string): boolean {
  return template.endsWith(WILDCARD) && template.length > WILDCARD.length && token.startsWith(template.slice(0, -WILDCARD.length))
}

function sharedKey(a: string, b: string): string | null {
  const ka = KEY.exec(a)?.[0]
  return ka && b.startsWith(ka) ? ka : null
}
