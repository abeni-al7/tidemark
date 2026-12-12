// Splits a message into tokens and masks the parts that obviously vary, so
// "took 42ms for order 9917" and "took 7ms for order 12" read the same. Each
// token keeps its original text, which is what slot values are counted from.

export interface Tokens {
  masked: string[]
  raw: string[]
}

// One pass over a token: the alternation tries wider shapes before the numbers
// inside them, and the group that matched names the mask.
const MASKS: [string, string][] = [
  ['\\d{4}-\\d{2}-\\d{2}[T ]\\d{2}:\\d{2}:\\d{2}(?:[.,]\\d+)?(?:Z|[+-]\\d{2}:?\\d{2})?', '<TIME>'],
  ['\\b\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?\\b', '<TIME>'],
  ['\\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\b', '<UUID>'],
  ['\\b[\\w.+-]+@[\\w-]+\\.[\\w.-]+\\b', '<EMAIL>'],
  ['\\b(?:\\d{1,3}\\.){3}\\d{1,3}(?::\\d{1,5})?\\b', '<IP>'],
  ['\\b0x[0-9a-f]+\\b', '<HEX>'],
  // Long hex runs with at least one digit and one letter: hashes, trace ids.
  ['\\b(?=[0-9a-f]{0,63}\\d)(?=[0-9a-f]{0,63}[a-f])[0-9a-f]{12,}\\b', '<HEX>'],
  ['(?<![\\w.])-?\\d+(?:\\.\\d+)?(?:ns|us|µs|ms|s|m|h)\\b', '<DUR>'],
  ['(?<!\\w)-?\\d+(?:\\.\\d+)?(?!\\w)', '<NUM>'],
]
const COMBINED = new RegExp(MASKS.map(([re]) => `(${re})`).join('|'), 'gi')
const NAMES = MASKS.map(([, name]) => name)
const replacer = (...args: unknown[]): string => {
  for (let g = 1; g <= NAMES.length; g++) if (args[g] !== undefined) return NAMES[g - 1]!
  return String(args[0])
}

export const MASK_NAMES = new Set(['<TIME>', '<UUID>', '<EMAIL>', '<IP>', '<HEX>', '<DUR>', '<NUM>'])
export const WILDCARD = '<*>'

const MAX_TOKENS = 120

export function tokenize(message: string): Tokens {
  const raw = message.split(/\s+/).filter(Boolean)
  if (raw.length > MAX_TOKENS) {
    // Very long lines (stack traces joined onto one line, dumps) keep their
    // head; the tail becomes one token so the line still has a pattern.
    raw.splice(MAX_TOKENS - 1, raw.length, raw.slice(MAX_TOKENS - 1).join(' '))
  }
  const masked = raw.map(maskToken)
  return { masked, raw }
}

const DIGIT = /\d/
// The commonest shapes, checked before the full alternation: a number, or a
// key=number or key=hex-id pair.
const KEYED_NUMBER = /^([A-Za-z_][\w.-]*[=:])?-?\d+$/
const KEYED_HEX = /^([A-Za-z_][\w.-]*[=:])?(?=[0-9a-f]{0,63}\d)(?=[0-9a-f]{0,63}[a-f])[0-9a-f]{12,64}$/

// Most tokens repeat across lines; remember what they masked to.
const cache = new Map<string, string>()
const CACHE_LIMIT = 200_000

export function maskToken(token: string): string {
  if (!DIGIT.test(token)) return token
  let m = KEYED_NUMBER.exec(token)
  if (m) return `${m[1] ?? ''}<NUM>`
  m = KEYED_HEX.exec(token)
  if (m) return `${m[1] ?? ''}<HEX>`
  let out = cache.get(token)
  if (out === undefined) {
    out = token.replace(COMBINED, replacer)
    if (cache.size >= CACHE_LIMIT) cache.clear()
    cache.set(token, out)
  }
  return out
}

// A template token varies when it is a wildcard or holds a mask.
const HAS_MASK = /<(?:TIME|UUID|EMAIL|IP|HEX|DUR|NUM|\*)>/

export function isVariable(token: string): boolean {
  return token === WILDCARD || (token.includes('<') && HAS_MASK.test(token))
}

// The part of a raw token that a variable template token stands for:
// "status=503" under "status=<NUM>" is "503".
export function slotValue(template: string, raw: string): string {
  if (template === WILDCARD) return raw
  const [prefix, suffix] = affixes(template)
  if (raw.length >= prefix.length + suffix.length && raw.startsWith(prefix) && raw.endsWith(suffix)) {
    return raw.slice(prefix.length, raw.length - suffix.length)
  }
  return raw
}

// The literal text before the first mask and after the last, per template token.
const affixCache = new Map<string, [string, string]>()

function affixes(template: string): [string, string] {
  let a = affixCache.get(template)
  if (a) return a
  const first = template.search(/<[A-Z*]+>/)
  if (first < 0) a = ['', '']
  else {
    const last = /<[A-Z*]+>(?!.*<[A-Z*]+>)/.exec(template)!
    a = [template.slice(0, first), template.slice(last.index + last[0].length)]
  }
  if (affixCache.size > 50_000) affixCache.clear()
  affixCache.set(template, a)
  return a
}
