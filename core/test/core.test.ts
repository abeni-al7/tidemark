import { describe, expect, it } from 'vitest'
import {
  Miner,
  binomialTwoSided,
  checkReport,
  diff,
  forSharing,
  maskToken,
  parseLine,
  preview,
  readLines,
  ReportError,
  slotValue,
  summaryMarkdown,
  type Report,
} from '../src/index.ts'
import { failed } from '../src/cli.ts'

const T0 = Date.UTC(2026, 11, 12, 14, 0, 0)
const iso = (ms: number) => new Date(T0 + ms).toISOString()

// n lines spread evenly over `minutes`, starting at `from` minutes.
function lines(n: number, minutes: number, from: number, make: (i: number) => string): string[] {
  return Array.from({ length: n }, (_, i) => `${iso((from + (i * minutes) / n) * 60_000)} ${make(i)}`)
}

function run(before: string[], after: string[]): Report {
  const m = new Miner()
  for (const l of before) m.add(l, 0)
  for (const l of after) m.add(l, 1)
  return diff(m)
}

const find = (r: Report, text: string) => r.patterns.find((p) => p.template.includes(text))!

describe('reading lines', () => {
  it('reads JSON lines with pino levels, nested fields and epoch times', () => {
    const p = parseLine('{"level":50,"time":1765548000000,"msg":"cache read timed out","http":{"route":"/orders"},"ms":812}')
    expect(p.level).toBe('error')
    expect(p.time).toBe(1765548000000)
    expect(p.message).toBe('cache read timed out http.route=/orders ms=812')
  })

  it('reads logfmt, keeping the other fields after the message', () => {
    const p = parseLine('time=2026-12-12T14:00:01Z level=warn msg="retrying payment" attempt=2')
    expect(p.level).toBe('warn')
    expect(p.time).toBe(T0 + 1000)
    expect(p.message).toBe('retrying payment attempt=2')
  })

  it('treats __proto__ in a log line as an ordinary key', () => {
    const p = parseLine('level=info msg="hello" __proto__=x constructor=y')
    expect(p.message).toBe('hello __proto__=x constructor=y')
    expect(({} as Record<string, unknown>).x).toBeUndefined()
  })

  it('reads plain text with ISO, common log and syslog times', () => {
    expect(parseLine('2026-12-12 14:00:00,250 ERROR worker crashed').time).toBe(T0 + 250)
    expect(parseLine('2026-12-12 14:00:00,250 ERROR worker crashed').level).toBe('error')
    expect(parseLine('2026-12-12 14:00:00,250 ERROR worker crashed').message).toBe('worker crashed')
    const clf = parseLine('10.0.0.1 - - [12/Dec/2026:15:00:00 +0100] "GET /orders HTTP/1.1" 200 512')
    expect(clf.time).toBe(T0)
    expect(clf.message.startsWith('10.0.0.1 - - "GET /orders')).toBe(true)
    expect(parseLine('Dec 12 14:00:00 host sshd[42]: Accepted key').time).not.toBeNull()
  })

  it('splits chunks into lines, including CRLF and a last line without a newline', async () => {
    async function* chunks() {
      yield 'one\r\ntw'
      yield 'o\nthree'
    }
    const out: string[] = []
    for await (const l of readLines(chunks())) out.push(l)
    expect(out).toEqual(['one', 'two', 'three'])
  })
})

describe('masking', () => {
  it('masks the parts that vary and keeps the words', () => {
    expect(maskToken('42ms')).toBe('<DUR>')
    expect(maskToken('status=503')).toBe('status=<NUM>')
    expect(maskToken('10.1.2.3:8080')).toBe('<IP>')
    expect(maskToken('0b1c3f6e-7d2a-4c1e-9f3b-2a6d8e0f1c4b')).toBe('<UUID>')
    expect(maskToken('order-7')).toBe('order-7'.replace('7', '<NUM>'))
    expect(maskToken('timeout')).toBe('timeout')
  })

  it('takes the value out of a slot token', () => {
    expect(slotValue('status=<NUM>', 'status=503')).toBe('503')
    expect(slotValue('<*>', 'eu-west-1')).toBe('eu-west-1')
  })
})

describe('patterns and the diff', () => {
  const steady = (i: number) => `INFO GET /orders/${1000 + i} status=200 in ${10 + (i % 7)}ms`

  it('groups lines that differ only in variable parts into one pattern', () => {
    const r = run(lines(50, 10, 0, steady), lines(50, 10, 20, steady))
    expect(r.patterns).toHaveLength(1)
    expect(r.patterns[0]!.template).toBe('GET /orders/<NUM> status=<NUM> in <DUR>')
    expect(r.patterns[0]!.kind).toBe('steady')
  })

  it('finds a new error, a withdrawn line and a pattern running more often', () => {
    const before = [
      ...lines(100, 10, 0, steady),
      ...lines(40, 10, 0, (i) => `INFO audit order ${i} written`),
      ...lines(5, 10, 0, (i) => `WARN retrying payment for order ${i}`),
    ]
    const after = [
      ...lines(100, 10, 20, steady),
      ...lines(30, 10, 20, (i) => `ERROR cache read timed out after 500ms key=cart:${i}`),
      ...lines(60, 10, 20, (i) => `WARN retrying payment for order ${i}`),
    ]
    const r = run(before, after)
    expect(find(r, 'cache read').kind).toBe('new')
    expect(find(r, 'cache read').level).toBe('error')
    expect(find(r, 'audit').kind).toBe('withdrawn')
    expect(find(r, 'retrying').kind).toBe('more')
    expect(find(r, 'retrying').step).toBe(2)
    expect(find(r, 'GET /orders').kind).toBe('steady')
    // Errors first, then warnings; steady last.
    expect(r.patterns[0]!.template).toContain('cache read')
    expect(r.patterns.at(-1)!.kind).toBe('steady')
  })

  it('finds a steady pattern whose slot took a value it never took before', () => {
    const before = lines(200, 10, 0, (i) => `INFO GET /orders/${i} status=${i % 9 === 0 ? 404 : 200}`)
    const after = lines(200, 10, 20, (i) => `INFO GET /orders/${i} status=${i % 9 === 0 ? 503 : 200}`)
    const r = run(before, after)
    const p = find(r, 'GET /orders')
    expect(p.kind).toBe('values')
    const status = p.slots.find((s) => s.values.some((v) => v.value === '200'))!
    expect(status.fresh).toEqual(['503'])
    // The order id slot has a new value on every line, so it is not compared.
    expect(p.slots.find((s) => s.varied)).toBeDefined()
  })

  it('does not call a pattern withdrawn when it was too rare to be expected', () => {
    const r = run([...lines(100, 10, 0, steady), `${iso(60_000)} WARN disk nearly full`], lines(100, 10, 20, steady))
    expect(find(r, 'disk').kind).toBe('rare')
  })

  it('remembers the value a position held before it became a slot', () => {
    const before = lines(30, 10, 0, () => 'INFO connected to primary db')
    const after = lines(30, 10, 20, () => 'INFO connected to replica db')
    const r = run(before, after)
    const p = r.patterns[0]!
    expect(p.template).toBe('connected to <*> db')
    expect(p.slots[0]!.values).toEqual(
      expect.arrayContaining([
        { value: 'primary', before: 30, after: 0 },
        { value: 'replica', before: 0, after: 30 },
      ]),
    )
    expect(p.kind).toBe('values')
  })

  it('splits one file at a moment, and re-splits counts without mining again', () => {
    const m = new Miner({ split: T0 + 10 * 60_000 })
    for (const l of [...lines(60, 10, 0, steady), ...lines(60, 10, 10, steady), ...lines(20, 10, 10, (i) => `ERROR boom ${i}`)]) m.add(l)
    const r = diff(m, { split: T0 + 10 * 60_000 })
    expect(r.windows[0].lines).toBe(60)
    expect(r.windows[1].lines).toBe(80)
    expect(find(r, 'boom').kind).toBe('new')
    const later = m.countsAt(T0 + 15 * 60_000)
    expect(later.get(find(r, 'boom').id)).toEqual([10, 10])
    // One clock: the cut sits where the split falls between the first and last line.
    expect(r.cut).toBeCloseTo(10 / 19.875, 2)
    expect(r.volume.reduce((a, b) => a + b, 0)).toBe(140)
  })

  it('previews a split at another moment without mining again', () => {
    const split = T0 + 10 * 60_000
    const m = new Miner({ split })
    for (const l of [...lines(100, 20, 0, steady), ...lines(40, 5, 15, (i) => `ERROR boom ${i}`)]) m.add(l)
    const id = diff(m, { split }).patterns.find((p) => p.template.includes('boom'))!.id
    // Split late enough and the errors were already there before it.
    const late = preview(m, T0 + 17 * 60_000).find((p) => p.id === id)!
    expect(late.counts[0]).toBeGreaterThan(0)
    expect(late.kind).not.toBe('new')
    const early = preview(m, split).find((p) => p.id === id)!
    expect(early.kind).toBe('new')
    expect(early.step).toBe(2)
  })

  it('puts two files side by side on the shared axis', () => {
    const r = run(lines(40, 10, 0, steady), lines(40, 10, 20, steady))
    expect(r.cut).toBe(0.5)
    expect(r.volume.slice(0, 40).reduce((a, b) => a + b, 0)).toBe(40)
    expect(r.volume.slice(40).reduce((a, b) => a + b, 0)).toBe(40)
  })

  it('uses lines, not minutes, when the logs carry no times', () => {
    const r = run(
      Array.from({ length: 100 }, (_, i) => `job ${i} done`),
      Array.from({ length: 100 }, (_, i) => `job ${i} done`),
    )
    expect(r.unit).toBe('thousand lines')
    expect(r.patterns[0]!.rates).toEqual([1000, 1000])
  })
})

describe('the binomial test', () => {
  it('is near 1 for an even split and tiny for a lopsided one', () => {
    expect(binomialTwoSided(50, 100, 0.5)).toBeGreaterThan(0.9)
    expect(binomialTwoSided(90, 100, 0.5)).toBeLessThan(1e-10)
    expect(binomialTwoSided(9000, 10000, 0.5)).toBeLessThan(1e-10)
    expect(binomialTwoSided(5020, 10000, 0.5)).toBeGreaterThan(0.6)
  })
})

describe('sharing', () => {
  const r = run(lines(50, 10, 0, (i) => `INFO user ${i} logged in`), lines(50, 10, 20, (i) => `ERROR user ${i} locked out`))

  it('keeps no matched lines, and examples only when asked', () => {
    const plain = forSharing(r, { examples: false })
    expect(plain.patterns.every((p) => p.lines[0].length === 0 && p.examples[1].length === 0)).toBe(true)
    const withExamples = forSharing(r, { examples: true })
    expect(withExamples.patterns.some((p) => p.examples[1].length > 0)).toBe(true)
  })

  it('accepts a shared report and refuses a broken or oversized one', () => {
    const shared = JSON.parse(JSON.stringify(forSharing(r, { examples: true })))
    expect(checkReport(shared).patterns.length).toBe(r.patterns.length)
    expect(() => checkReport({ ...shared, version: 2 })).toThrow(ReportError)
    const evil = structuredClone(shared)
    evil.patterns[0].template = 'x'.repeat(5000)
    expect(() => checkReport(evil)).toThrow(/template/)
    const extra = structuredClone(shared)
    extra.patterns[0].lines = [['secret'], ['secret']]
    expect(checkReport(extra).patterns[0]!.lines).toEqual([[], []])
  })
})

describe('the CLI verdict and summary', () => {
  it('fails on a new error and lists it in Markdown', () => {
    const r = run(lines(50, 10, 0, (i) => `INFO ok ${i}`), [...lines(50, 10, 20, (i) => `INFO ok ${i}`), ...lines(5, 10, 20, () => 'ERROR payment provider refused card')])
    expect(failed(r, 'new-error')).toBe(true)
    expect(failed(r, 'never')).toBe(false)
    const md = summaryMarkdown(r)
    expect(md).toContain('New error: payment provider refused card')
    expect(md).toContain('| error | New | `payment provider refused card` |')
  })
})
