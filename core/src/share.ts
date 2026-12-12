// What a shared report may contain, decided in one place: the browser strips a
// report down with forSharing before sending it, and the server accepts only
// what checkReport passes (docs/adr/0005). The kept lines behind each pattern
// never leave the browser; example lines only when the user includes them.

import { BUCKETS, type ChangeKind, type PatternReport, type Report, type SlotReport } from './diff.ts'
import type { Level } from './parse.ts'

export const SHARE_LIMITS = {
  patterns: 1500,
  template: 1000,
  slotsPerPattern: 40,
  valuesPerSlot: 64,
  value: 200,
  examplesPerWindow: 3,
  example: 500,
  label: 80,
  bytes: 2_000_000,
}

export class ReportError extends Error {
  override name = 'ReportError'
}

export function forSharing(r: Report, opts: { examples: boolean }): Report {
  const L = SHARE_LIMITS
  return {
    ...r,
    windows: [
      { ...r.windows[0], label: r.windows[0].label.slice(0, L.label) },
      { ...r.windows[1], label: r.windows[1].label.slice(0, L.label) },
    ],
    patterns: r.patterns.slice(0, L.patterns).map((p) => ({
      ...p,
      template: p.template.slice(0, L.template),
      slots: p.slots.slice(0, L.slotsPerPattern).map((s) => ({
        ...s,
        values: s.values.slice(0, L.valuesPerSlot).map((v) => ({ ...v, value: v.value.slice(0, L.value) })),
        fresh: s.fresh.slice(0, L.valuesPerSlot).map((v) => v.slice(0, L.value)),
      })),
      examples: opts.examples
        ? [cut(p.examples[0]), cut(p.examples[1])]
        : [[], []],
      lines: [[], []],
    })),
  }
}

const cut = (lines: string[]) => lines.slice(0, SHARE_LIMITS.examplesPerWindow).map((l) => l.slice(0, SHARE_LIMITS.example))

const KINDS = new Set<ChangeKind>(['new', 'values', 'withdrawn', 'more', 'less', 'steady', 'rare'])
const LEVELS = new Set<Level>(['error', 'warn', 'info', 'debug', 'other'])

// Checks an untrusted report field by field and returns a copy holding only the
// known fields. Throws ReportError naming the first problem.
export function checkReport(input: unknown): Report {
  const L = SHARE_LIMITS
  const r = obj(input, 'report')
  if (r.version !== 1) throw new ReportError('report.version must be 1')
  const unit = r.unit === 'minute' || r.unit === 'thousand lines' ? r.unit : fail('report.unit')
  const windows = arr(r.windows, 'report.windows', 2, 2).map((w, i) => {
    const o = obj(w, `windows[${i}]`)
    return {
      label: str(o.label, `windows[${i}].label`, L.label),
      lines: num(o.lines, `windows[${i}].lines`),
      start: nullableNum(o.start, `windows[${i}].start`),
      end: nullableNum(o.end, `windows[${i}].end`),
      exposure: num(o.exposure, `windows[${i}].exposure`),
    }
  }) as Report['windows']
  const volume = numbers(r.volume, 'report.volume', BUCKETS)
  const cut = num(r.cut, 'report.cut')
  if (cut < 0 || cut > 1) fail('report.cut')
  const patterns = arr(r.patterns, 'report.patterns', 0, L.patterns).map((p, i) => pattern(p, `patterns[${i}]`))
  const summary = obj(r.summary, 'report.summary')
  const counts = {} as Record<ChangeKind, number>
  for (const k of KINDS) counts[k] = num(summary[k], `summary.${k}`)
  return { version: 1, unit, windows, split: nullableNum(r.split, 'report.split'), volume, cut, patterns, summary: counts }
}

function pattern(input: unknown, at: string): PatternReport {
  const L = SHARE_LIMITS
  const p = obj(input, at)
  const kind = p.kind as ChangeKind
  if (!KINDS.has(kind)) fail(`${at}.kind`)
  const level = p.level as Level
  if (!LEVELS.has(level)) fail(`${at}.level`)
  const step = p.step
  if (step !== -2 && step !== -1 && step !== 0 && step !== 1 && step !== 2) fail(`${at}.step`)
  return {
    id: num(p.id, `${at}.id`),
    template: str(p.template, `${at}.template`, L.template),
    level,
    counts: pair(p.counts, `${at}.counts`, num),
    rates: pair(p.rates, `${at}.rates`, num),
    p: num(p.p, `${at}.p`),
    kind,
    step: step as PatternReport['step'],
    slots: arr(p.slots, `${at}.slots`, 0, L.slotsPerPattern).map((s, i) => slot(s, `${at}.slots[${i}]`)),
    timeline: numbers(p.timeline, `${at}.timeline`, BUCKETS),
    examples: pair(p.examples, `${at}.examples`, (v, a) => arr(v, a, 0, L.examplesPerWindow).map((s, i) => str(s, `${a}[${i}]`, L.example + 1))),
    lines: [[], []],
    firstSeen: pair(p.firstSeen, `${at}.firstSeen`, nullableNum),
    lastSeen: pair(p.lastSeen, `${at}.lastSeen`, nullableNum),
  }
}

function slot(input: unknown, at: string): SlotReport {
  const L = SHARE_LIMITS
  const s = obj(input, at)
  return {
    position: num(s.position, `${at}.position`),
    kind: str(s.kind, `${at}.kind`, 16),
    name: str(s.name, `${at}.name`, 64),
    values: arr(s.values, `${at}.values`, 0, L.valuesPerSlot).map((v, i) => {
      const o = obj(v, `${at}.values[${i}]`)
      return { value: str(o.value, `${at}.values[${i}].value`, L.value), before: num(o.before, `${at}.values[${i}].before`), after: num(o.after, `${at}.values[${i}].after`) }
    }),
    other: pair(s.other, `${at}.other`, num),
    varied: s.varied === true,
    fresh: arr(s.fresh, `${at}.fresh`, 0, L.valuesPerSlot).map((v, i) => str(v, `${at}.fresh[${i}]`, L.value)),
  }
}

// ---- small checkers

function fail(at: string): never {
  throw new ReportError(`${at} is missing or not valid`)
}
function obj(v: unknown, at: string): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : fail(at)
}
function arr(v: unknown, at: string, min: number, max: number): unknown[] {
  if (!Array.isArray(v) || v.length < min || v.length > max) fail(at)
  return v
}
function str(v: unknown, at: string, max: number): string {
  return typeof v === 'string' && v.length <= max ? v : fail(at)
}
function num(v: unknown, at: string): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fail(at)
}
function nullableNum(v: unknown, at: string): number | null {
  return v === null ? null : num(v, at)
}
function numbers(v: unknown, at: string, length: number): number[] {
  return arr(v, at, length, length).map((n, i) => num(n, `${at}[${i}]`))
}
function pair<T>(v: unknown, at: string, each: (v: unknown, at: string) => T): [T, T] {
  const a = arr(v, at, 2, 2)
  return [each(a[0], `${at}[0]`), each(a[1], `${at}[1]`)]
}
