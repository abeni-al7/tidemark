// Compares the two windows pattern by pattern and turns the miner's tallies into
// a report: what is new, withdrawn, more or less frequent, or carrying values it
// never carried before. The report is plain JSON, the same shape the site shows,
// the CLI prints and a shared link stores.

import { MASK_NAMES, WILDCARD } from './mask.ts'
import type { Miner, PatternStats, Window } from './miner.ts'
import type { Level } from './parse.ts'

export type ChangeKind = 'new' | 'values' | 'withdrawn' | 'more' | 'less' | 'steady' | 'rare'
export type Unit = 'minute' | 'thousand lines'

export interface SlotValue {
  value: string
  before: number
  after: number
}

export interface SlotReport {
  position: number
  // The mask the slot came from (NUM, IP, DUR ...) or "value" for a wildcard.
  kind: string
  // The key in front of the slot ("status" in status=<NUM>), or "".
  name: string
  values: SlotValue[]
  other: [number, number]
  // Too many distinct values to compare (ids, counters): not checked for new values.
  varied: boolean
  // Values seen only after the change, when the slot is not varied.
  fresh: string[]
}

export interface PatternReport {
  id: number
  template: string
  level: Level
  counts: [number, number]
  // Lines per unit (per minute, or per thousand lines without timestamps).
  rates: [number, number]
  // Two-sided p-value of the count split under "the rate did not change".
  p: number
  kind: ChangeKind
  // The fixed five-step change ramp: -2 withdrawn or a quarter or less, -1 less,
  // 0 steady, +1 more, +2 new or four times or more.
  step: -2 | -1 | 0 | 1 | 2
  slots: SlotReport[]
  // Lines per bucket on the report's shared axis (see Report.cut).
  timeline: number[]
  examples: [string[], string[]]
  lines: [string[], string[]]
  firstSeen: [number | null, number | null]
  lastSeen: [number | null, number | null]
}

export interface WindowReport {
  label: string
  lines: number
  start: number | null
  end: number | null
  // Minutes, or thousands of lines, depending on the report's unit.
  exposure: number
}

export interface Report {
  version: 1
  unit: Unit
  windows: [WindowReport, WindowReport]
  // When one file was split at a moment, that moment (ms since the epoch).
  split: number | null
  // Lines per bucket across all patterns, on the shared axis.
  volume: number[]
  // Where the change falls on the shared axis, from 0 to 1. Two files sit side
  // by side (cut 0.5); one split file runs on one clock from its first line to
  // its last, so the cut is wherever the split moment falls.
  cut: number
  patterns: PatternReport[]
  summary: Record<ChangeKind, number>
}

export const BUCKETS = 80
const SIGNIFICANT = 0.001
const RATIO = 2

export interface DiffOptions {
  labels?: [string, string]
  split?: number | null
}

export function diff(miner: Miner, opts: DiffOptions = {}): Report {
  const split = opts.split ?? null
  const unit = unitFor(miner)
  const windows = miner.windows.map((ws, w) => {
    const exposure = exposureOf(miner, w as Window, unit, split)
    return {
      label: opts.labels?.[w] ?? (w === 0 ? 'Before' : 'After'),
      lines: ws.lines,
      start: ws.start,
      end: ws.end,
      exposure,
    }
  }) as [WindowReport, WindowReport]

  const timelines = timelinesOf(miner, unit, split)
  const patterns = miner.patterns.map((p) => patternReport(p, windows, timelines.byPattern.get(p.id)))
  patterns.sort(rank)
  const summary: Record<ChangeKind, number> = { new: 0, values: 0, withdrawn: 0, more: 0, less: 0, steady: 0, rare: 0 }
  for (const p of patterns) summary[p.kind]++
  return { version: 1, unit, windows, split, volume: timelines.volume, cut: timelines.cut, patterns, summary }
}

function patternReport(p: PatternStats, windows: [WindowReport, WindowReport], timeline?: number[]): PatternReport {
  const slots = [...p.slots].sort(([x], [y]) => x - y).map(([position, tally]) => slotReport(p, position, tally))
  const { rates, p: pValue, kind } = judge(p.counts, [windows[0].exposure, windows[1].exposure], slots.some((s) => s.fresh.length > 0))
  return {
    id: p.id,
    template: p.template.join(' '),
    level: levelOf(p.levels),
    counts: p.counts,
    rates,
    p: pValue,
    kind,
    step: stepOf(kind, rates),
    slots,
    timeline: timeline ?? new Array(BUCKETS).fill(0),
    examples: p.examples,
    lines: p.lines,
    firstSeen: p.firstSeen,
    lastSeen: p.lastSeen,
  }
}

// Rates, the p-value and the kind of change for one pattern's counts.
function judge(counts: [number, number], exposure: [number, number], freshValues: boolean) {
  const [a, b] = counts
  const [ea, eb] = exposure
  const rates: [number, number] = [ea > 0 ? a / ea : 0, eb > 0 ? b / eb : 0]
  const p0 = ea + eb > 0 ? eb / (ea + eb) : 0.5
  const p = binomialTwoSided(b, a + b, p0)
  return { rates, p, kind: kindOf(a, b, p0, p, rates, freshValues) }
}

function kindOf(a: number, b: number, p0: number, p: number, rates: [number, number], freshValues: boolean): ChangeKind {
  if (a === 0) return 'new'
  if (b === 0) {
    // Gone only means something when the after window should have had a few.
    return (a + b) * p0 >= 3 ? 'withdrawn' : 'rare'
  }
  const ratio = rates[0] > 0 ? rates[1] / rates[0] : Infinity
  if (p < SIGNIFICANT && ratio >= RATIO) return 'more'
  if (p < SIGNIFICANT && ratio <= 1 / RATIO) return 'less'
  if (a >= 10 && freshValues) return 'values'
  return 'steady'
}

export interface Preview {
  id: number
  counts: [number, number]
  rates: [number, number]
  kind: ChangeKind
  step: PatternReport['step']
}

// What a split file's patterns would look like split at another moment: counts,
// rates and kinds only, from the lines already mined. Slot values need the
// lines mined again with the new split (a "values" change shows as steady).
export function preview(miner: Miner, split: number): Preview[] {
  const start = miner.windows[0].start ?? miner.windows[1].start ?? split
  const end = miner.windows[1].end ?? miner.windows[0].end ?? split
  const exposure: [number, number] = [Math.max((split - start) / 60_000, 1 / 60), Math.max((end - split) / 60_000, 1 / 60)]
  const out: Preview[] = []
  for (const [id, counts] of miner.countsAt(split)) {
    const { rates, kind } = judge(counts, exposure, false)
    out.push({ id, counts, rates, kind, step: stepOf(kind, rates) })
  }
  return out
}

function stepOf(kind: ChangeKind, rates: [number, number]): PatternReport['step'] {
  if (kind === 'new') return 2
  if (kind === 'withdrawn') return -2
  if (kind !== 'more' && kind !== 'less') return 0
  const ratio = rates[1] / rates[0]
  if (ratio >= 4) return 2
  if (ratio <= 0.25) return -2
  return kind === 'more' ? 1 : -1
}

function slotReport(p: PatternStats, position: number, tally: PatternStats['slots'] extends Map<number, infer T> ? T : never): SlotReport {
  const token = p.template[position] ?? WILDCARD
  const mask = [...MASK_NAMES].find((m) => token.includes(m))
  const values = [...tally.values].map(([value, [before, after]]) => ({ value, before, after }))
  values.sort((x, y) => y.before + y.after - (x.before + x.after))
  const before = values.filter((v) => v.before > 0)
  const totalBefore = before.reduce((n, v) => n + v.before, 0)
  // Ids and counters: many distinct values, most of them seen once or twice.
  // Judged on both windows, so a new pattern's ids count as varied too.
  const total = values.reduce((n, v) => n + v.before + v.after, 0)
  const varied =
    tally.other[0] + tally.other[1] > 0 ||
    (before.length > 12 && before.length > totalBefore * 0.2) ||
    (values.length > 12 && values.length > total * 0.2)
  // A value is news only in a slot that holds a few known values (a status, a
  // host, a table), in a pattern seen often enough before. Times, durations and
  // ids take new values all the time.
  const continuous = mask === '<DUR>' || mask === '<TIME>' || mask === '<UUID>' || mask === '<HEX>'
  const categorical = !varied && !continuous && before.length <= (mask === '<NUM>' ? 8 : 24)
  const fresh = categorical && p.counts[0] >= 10 ? values.filter((v) => v.before === 0 && v.after > 0).map((v) => v.value) : []
  const name = /^([A-Za-z_][\w.-]*)[=:]</.exec(token)?.[1] ?? ''
  return { position, kind: mask ? mask.slice(1, -1) : 'value', name, values, other: tally.other, varied, fresh }
}

function levelOf(levels: Record<Level, number>): Level {
  const total = Object.values(levels).reduce((n, v) => n + v, 0)
  // The most severe level that a fifth of the lines carry, else the commonest.
  for (const l of ['error', 'warn'] as const) if (levels[l] >= total * 0.2) return l
  let best: Level = 'other'
  for (const l of ['info', 'debug', 'other'] as const) if (levels[l] > levels[best]) best = l
  return best
}

const LEVEL_RANK: Record<Level, number> = { error: 0, warn: 1, info: 2, other: 2, debug: 3 }
const KIND_RANK: Record<ChangeKind, number> = { new: 0, values: 1, withdrawn: 2, more: 3, less: 4, rare: 5, steady: 6 }

// Changes before steady patterns; within changes, errors first, then the kind of
// change, then how big it is.
function rank(x: PatternReport, y: PatternReport): number {
  const changed = (r: PatternReport) => (r.kind === 'steady' || r.kind === 'rare' ? 1 : 0)
  return (
    changed(x) - changed(y) ||
    LEVEL_RANK[x.level] - LEVEL_RANK[y.level] ||
    KIND_RANK[x.kind] - KIND_RANK[y.kind] ||
    magnitude(y) - magnitude(x)
  )
}

function magnitude(r: PatternReport): number {
  const [a, b] = r.rates
  const n = r.counts[0] + r.counts[1]
  return Math.abs(Math.log((b + 1e-3) / (a + 1e-3))) * Math.sqrt(n)
}

// ---- exposure and timelines

function unitFor(miner: Miner): Unit {
  const timed = miner.windows.every((w) => w.lines > 0 && w.timed >= w.lines * 0.5 && w.end! > w.start!)
  return timed ? 'minute' : 'thousand lines'
}

function exposureOf(miner: Miner, w: Window, unit: Unit, split: number | null): number {
  const ws = miner.windows[w]
  if (unit === 'thousand lines') return ws.lines / 1000
  // A split file: each window runs to (or from) the split moment, not to its
  // own last line.
  if (split !== null) {
    const start = miner.windows[0].start ?? split
    const end = miner.windows[1].end ?? split
    return Math.max((w === 0 ? split - start : end - split) / 60_000, 1 / 60)
  }
  return Math.max((ws.end! - ws.start!) / 60_000, 1 / 60)
}

// Every timeline shares one axis of BUCKETS buckets. Two files sit side by
// side, each on its own half; a split file runs on one clock.
function timelinesOf(miner: Miner, unit: Unit, split: number | null) {
  const byPattern = new Map<number, number[]>()
  const volume = new Array<number>(BUCKETS).fill(0)
  const [w0, w1] = miner.windows
  const oneClock = split !== null && unit === 'minute'
  const start = oneClock ? (w0.start ?? w1.start!) : 0
  const end = oneClock ? (w1.end ?? w0.end!) : 0
  const half = BUCKETS / 2
  for (const w of [0, 1] as const) {
    const { ids, times } = miner.lineData(w)
    const ws = miner.windows[w]
    const byTime = unit === 'minute' && ws.start !== null && ws.end! > ws.start
    const span = byTime ? ws.end! - ws.start! : Math.max(ids.length, 1)
    for (let i = 0; i < ids.length; i++) {
      const t = times[i]!
      let bucket: number
      if (oneClock) {
        if (Number.isNaN(t)) continue
        bucket = Math.floor(((t - start) / Math.max(end - start, 1)) * BUCKETS)
      } else {
        const x = byTime ? (Number.isNaN(t) ? 0 : t - ws.start!) : i
        bucket = w * half + Math.min(half - 1, Math.floor((x / span) * half))
      }
      bucket = Math.min(BUCKETS - 1, Math.max(0, bucket))
      let tl = byPattern.get(ids[i]!)
      if (!tl) byPattern.set(ids[i]!, (tl = new Array<number>(BUCKETS).fill(0)))
      tl[bucket]!++
      volume[bucket]!++
    }
  }
  const cut = oneClock ? Math.min(1, Math.max(0, (split! - start) / Math.max(end - start, 1))) : 0.5
  return { byPattern, volume, cut }
}

// ---- statistics

// P-value of seeing b of n lines in the after window when each line lands there
// with probability p0 (the rate did not change). Exact for small n, normal
// approximation with continuity correction above that.
export function binomialTwoSided(b: number, n: number, p0: number): number {
  if (n === 0) return 1
  if (p0 <= 0 || p0 >= 1) return 1
  if (n > 2000) {
    const mean = n * p0
    const sd = Math.sqrt(n * p0 * (1 - p0))
    const z = (Math.abs(b - mean) - 0.5) / sd
    return Math.min(1, 2 * normalUpper(Math.max(0, z)))
  }
  const logPmf = (k: number) => logChoose(n, k) + k * Math.log(p0) + (n - k) * Math.log(1 - p0)
  const observed = logPmf(b)
  let total = 0
  // Sum every outcome at most as likely as the one observed.
  for (let k = 0; k <= n; k++) {
    const lp = logPmf(k)
    if (lp <= observed + 1e-9) total += Math.exp(lp)
  }
  return Math.min(1, total)
}

const logFactorials: number[] = [0]
function logFactorial(n: number): number {
  for (let i = logFactorials.length; i <= n; i++) logFactorials[i] = logFactorials[i - 1]! + Math.log(i)
  return logFactorials[n]!
}
const logChoose = (n: number, k: number) => logFactorial(n) - logFactorial(k) - logFactorial(n - k)

// Upper tail of the standard normal (Abramowitz and Stegun 26.2.17).
function normalUpper(z: number): number {
  const t = 1 / (1 + 0.2316419 * z)
  const d = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)
  const poly = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return d * poly
}
