// The Explain prompt. Gemini sees pattern templates, counts, rates and the
// values of low-variety slots (statuses, hosts, tables): never the log lines,
// which can carry personal data and secrets.

import { KIND_WORDS, changed, rate, type Report } from '@tidemark/core'

export const MAX_PATTERNS = 25
// Slots whose values identify people or machines never go to Gemini.
const PRIVATE_KINDS = new Set(['EMAIL', 'IP', 'UUID', 'HEX'])

export function explainPrompt(r: Report): { prompt: string; ids: number[] } {
  const list = changed(r).slice(0, MAX_PATTERNS)
  const rows = list.map((p, i) => {
    const values = p.slots
      .filter((s) => !s.varied && s.values.length > 0 && s.values.length <= 8 && !PRIVATE_KINDS.has(s.kind))
      .map((s) => `    slot ${s.name || s.kind}: ${s.values.slice(0, 8).map((v) => `${v.value} (${v.before} before, ${v.after} after${v.before === 0 ? ', new' : ''})`).join('; ')}`)
    return [`[P${i + 1}] ${p.level} | ${KIND_WORDS[p.kind]} | ${rate(p.rates[0], r.unit)} before, ${rate(p.rates[1], r.unit)} after | ${p.template}`, ...values].join('\n')
  })
  const prompt = `You are helping an engineer read the log changes after a deploy. A tool grouped log lines into patterns (variable parts shown as <NUM>, <DUR>, <*> and so on) and compared how often each pattern ran before and after.

Changed patterns, most important first:
${rows.join('\n')}

Write a short plain-text note (no headings, no bullet symbols, at most 170 words):
1. In two or three sentences, what most likely changed in the deploy, reasoning only from these patterns. Say how patterns relate when one plausibly causes another.
2. The single first thing to check, as one sentence starting "Check first:".
Cite patterns by their tag, like [P2], every time you rely on one. Do not invent patterns, numbers or causes the list does not support; say "unclear" where it is unclear.`
  return { prompt, ids: list.map((p) => p.id) }
}

export interface Piece {
  text: string
  cite?: number
}

// Splits the answer at its [Pn] citations. Tags that name no pattern in the
// prompt are kept as text and counted, so the panel can flag them.
export function citations(answer: string, ids: number[]): { pieces: Piece[]; unknown: string[] } {
  const pieces: Piece[] = []
  const unknown: string[] = []
  let last = 0
  for (const m of answer.matchAll(/\[P(\d+)\]/g)) {
    const n = Number(m[1])
    const id = ids[n - 1]
    if (m.index > last) pieces.push({ text: answer.slice(last, m.index) })
    if (id === undefined) {
      unknown.push(m[0])
      pieces.push({ text: m[0] })
    } else pieces.push({ text: `P${n}`, cite: id })
    last = m.index + m[0].length
  }
  if (last < answer.length) pieces.push({ text: answer.slice(last) })
  return { pieces, unknown }
}
