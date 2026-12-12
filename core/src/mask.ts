// Splits a message into tokens and masks the parts that obviously vary, so
// "took 42ms for order 9917" and "took 7ms for order 12" read the same. Each
// token keeps its original text, which is what slot values are counted from.

export interface Tokens {
  masked: string[]
  raw: string[]
}

// Order matters: wider shapes are masked before the numbers inside them.
const MASKS: [RegExp, string][] = [
  [/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?/g, '<TIME>'],
  [/\b\d{2}:\d{2}:\d{2}(?:\.\d+)?\b/g, '<TIME>'],
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<UUID>'],
  [/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '<EMAIL>'],
  [/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?\b/g, '<IP>'],
  [/\b0x[0-9a-f]+\b/gi, '<HEX>'],
  // Long hex runs with at least one digit: hashes, trace and span ids.
  [/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{12,}\b/gi, '<HEX>'],
  [/(?<![\w.])-?\d+(?:\.\d+)?(?:ns|us|µs|ms|s|m|h)\b/g, '<DUR>'],
  [/(?<![\w])-?\d+(?:\.\d+)?(?![\w])/g, '<NUM>'],
]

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

export function maskToken(token: string): string {
  if (!/\d/.test(token)) return token
  let out = token
  for (const [re, name] of MASKS) out = out.replace(re, name)
  return out
}

// A template token varies when it is a wildcard or holds a mask.
export function isVariable(token: string): boolean {
  return token === WILDCARD || token.includes('<') && [...MASK_NAMES].some((m) => token.includes(m))
}

// The part of a raw token that a variable template token stands for:
// "status=503" under "status=<NUM>" is "503".
export function slotValue(template: string, raw: string): string {
  if (template === WILDCARD) return raw
  const first = template.search(/<[A-Z*]+>/)
  if (first < 0) return raw
  const lastMask = /<[A-Z*]+>(?!.*<[A-Z*]+>)/.exec(template)!
  const prefix = template.slice(0, first)
  const suffix = template.slice(lastMask.index + lastMask[0].length)
  if (raw.startsWith(prefix) && raw.endsWith(suffix) && raw.length >= prefix.length + suffix.length) {
    return raw.slice(prefix.length, raw.length - suffix.length)
  }
  return raw
}
