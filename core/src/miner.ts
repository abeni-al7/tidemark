// Reads lines into patterns and keeps what the diff needs: counts per window and
// level, example lines, the values seen in each variable slot, and for every line
// its pattern and time (so counts can be re-split at any moment without mining
// again).

import { Drain, type DrainOptions } from './drain.ts'
import { isVariable, slotValue, tokenize } from './mask.ts'
import { parseLine, type Level } from './parse.ts'

export type Window = 0 | 1

export const MAX_VALUES = 64
const EXAMPLES = 3
const KEPT_LINES = 200
const MAX_LINE_CHARS = 2000

export interface SlotTally {
  // value -> [count before, count after]
  values: Map<string, [number, number]>
  // Counts of values not kept once MAX_VALUES distinct values were seen.
  other: [number, number]
}

export interface PatternStats {
  id: number
  template: string[]
  counts: [number, number]
  levels: Record<Level, number>
  slots: Map<number, SlotTally>
  examples: [string[], string[]]
  // The first lines of each window, kept for the Lines view.
  lines: [string[], string[]]
  firstSeen: [number | null, number | null]
  lastSeen: [number | null, number | null]
}

export interface WindowStats {
  lines: number
  // Lines with a readable time, and the earliest and latest of those times.
  timed: number
  start: number | null
  end: number | null
}

const levels = (): Record<Level, number> => ({ error: 0, warn: 0, info: 0, debug: 0, other: 0 })

export class Miner {
  readonly patterns: PatternStats[] = []
  readonly windows: [WindowStats, WindowStats] = [
    { lines: 0, timed: 0, start: null, end: null },
    { lines: 0, timed: 0, start: null, end: null },
  ]
  private readonly drain: Drain
  // Per line, per window: its pattern and its time (NaN when it had none; such a
  // line takes the time of the line before it).
  private lineIds: [Uint32Array, Uint32Array] = [new Uint32Array(1024), new Uint32Array(1024)]
  private lineTimes: [Float64Array, Float64Array] = [new Float64Array(1024), new Float64Array(1024)]
  private lastTime: [number, number] = [Number.NaN, Number.NaN]
  private lastAny = Number.NaN
  // One file split at a moment: each line goes to the window its time falls in
  // (a line without a time follows the line before it).
  private readonly split: number | null

  constructor(opts: { split?: number | null; drain?: Partial<DrainOptions> } = {}) {
    this.drain = new Drain(opts.drain)
    this.split = opts.split ?? null
  }

  add(line: string, window: Window = 0): void {
    if (!line.trim()) return
    const parsed = parseLine(line)
    if (parsed.time !== null) this.lastAny = parsed.time
    const w: Window = this.split === null ? window : this.lastAny >= this.split ? 1 : 0
    const { masked, raw } = tokenize(parsed.message || line.trim())
    if (!masked.length) return
    const added = this.drain.add(masked)
    let p = this.patterns[added.cluster.id]
    if (!p) {
      p = {
        id: added.cluster.id,
        template: added.cluster.template,
        counts: [0, 0],
        levels: levels(),
        slots: new Map(),
        examples: [[], []],
        lines: [[], []],
        firstSeen: [null, null],
        lastSeen: [null, null],
      }
      this.patterns[added.cluster.id] = p
    }
    // A position that just became a wildcard held one literal until now; every
    // earlier line of this pattern carried it.
    for (const g of added.generalised) {
      // A masked position was already a slot; its values are counted.
      if (isVariable(g.previous)) continue
      const slot = this.slot(p, g.position)
      if (!slot.values.has(g.previous)) slot.values.set(g.previous, [p.counts[0], p.counts[1]])
    }
    p.counts[w]++
    p.levels[parsed.level]++
    for (let i = 0; i < p.template.length; i++) {
      const t = p.template[i]!
      if (!isVariable(t)) continue
      this.tally(this.slot(p, i), slotValue(t, raw[i] ?? ''), w)
    }
    const text = line.length > MAX_LINE_CHARS ? `${line.slice(0, MAX_LINE_CHARS)}…` : line
    if (p.examples[w].length < EXAMPLES) p.examples[w].push(text)
    if (p.lines[w].length < KEPT_LINES) p.lines[w].push(text)

    const ws = this.windows[w]
    const time = parsed.time
    if (time !== null) {
      ws.timed++
      ws.start = ws.start === null ? time : Math.min(ws.start, time)
      ws.end = ws.end === null ? time : Math.max(ws.end, time)
      this.lastTime[w] = time
      if (p.firstSeen[w] === null) p.firstSeen[w] = time
      p.lastSeen[w] = time
    }
    this.record(w, p.id, time ?? (this.split === null ? this.lastTime[w] : this.lastAny))
    ws.lines++
  }

  // Counts per pattern if the windows were split at another moment instead,
  // computed from the per-line record without mining again.
  countsAt(split: number): Map<number, [number, number]> {
    const out = new Map<number, [number, number]>()
    for (const w of [0, 1] as const) {
      const { ids, times } = this.lineData(w)
      for (let i = 0; i < ids.length; i++) {
        const t = times[i]!
        const id = ids[i]!
        let c = out.get(id)
        if (!c) out.set(id, (c = [0, 0]))
        c[!Number.isNaN(t) && t >= split ? 1 : 0]++
      }
    }
    return out
  }

  // Pattern id and time of every line in a window (times may be NaN).
  lineData(w: Window): { ids: Uint32Array; times: Float64Array } {
    const n = this.windows[w].lines
    return { ids: this.lineIds[w].subarray(0, n), times: this.lineTimes[w].subarray(0, n) }
  }

  private record(w: Window, id: number, time: number): void {
    const n = this.windows[w].lines
    if (n >= this.lineIds[w].length) {
      const ids = new Uint32Array(this.lineIds[w].length * 2)
      ids.set(this.lineIds[w])
      this.lineIds[w] = ids
      const times = new Float64Array(this.lineTimes[w].length * 2)
      times.set(this.lineTimes[w])
      this.lineTimes[w] = times
    }
    this.lineIds[w][n] = id
    this.lineTimes[w][n] = time
  }

  private slot(p: PatternStats, position: number): SlotTally {
    let s = p.slots.get(position)
    if (!s) p.slots.set(position, (s = { values: new Map(), other: [0, 0] }))
    return s
  }

  private tally(slot: SlotTally, value: string, w: Window): void {
    const counts = slot.values.get(value)
    if (counts) counts[w]++
    else if (slot.values.size < MAX_VALUES) slot.values.set(value, w === 0 ? [1, 0] : [0, 1])
    else slot.other[w]++
  }
}
