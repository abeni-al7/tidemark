// What the change list shows: the report's patterns, re-timed by a live
// preview while the change rule is being dragged.

import type { ChangeKind, Level, PatternReport, Preview } from '@tidemark/core'

export interface Row extends PatternReport {
  // True when counts and kind come from a drag preview, not a full analysis.
  provisional: boolean
}

const LEVEL_RANK: Record<Level, number> = { error: 0, warn: 1, info: 2, other: 2, debug: 3 }
const KIND_RANK: Record<ChangeKind, number> = { new: 0, values: 1, withdrawn: 2, more: 3, less: 4, rare: 5, steady: 6 }

export const isChange = (k: ChangeKind) => k !== 'steady' && k !== 'rare'

export function rowsOf(patterns: PatternReport[], live: Map<number, Preview> | null): Row[] {
  if (!live) return patterns.map((p) => ({ ...p, provisional: false }))
  const rows = patterns.map((p): Row => {
    const v = live.get(p.id)
    if (!v) return { ...p, provisional: true }
    // A drag cannot see slot values, so a "new values" pattern keeps its mark
    // unless its counts now say something stronger.
    const kind = v.kind === 'steady' && p.kind === 'values' ? 'values' : v.kind
    return { ...p, counts: v.counts, rates: v.rates, kind, step: v.step, provisional: true }
  })
  return rows.sort(rank)
}

function rank(x: Row, y: Row): number {
  const c = (r: Row) => (isChange(r.kind) ? 0 : 1)
  return c(x) - c(y) || LEVEL_RANK[x.level] - LEVEL_RANK[y.level] || KIND_RANK[x.kind] - KIND_RANK[y.kind] || size(y) - size(x)
}

function size(r: Row) {
  const [a, b] = r.rates
  return Math.abs(Math.log((b + 1e-3) / (a + 1e-3))) * Math.sqrt(r.counts[0] + r.counts[1])
}

// The fixed magnitude ramp: the same five widths for a rate wherever it shows.
export function magnitude(rate: number, unit: 'minute' | 'thousand lines'): 0 | 1 | 2 | 3 | 4 | 5 {
  if (rate <= 0) return 0
  const r = unit === 'minute' ? rate : rate / 10
  if (r < 1) return 1
  if (r < 10) return 2
  if (r < 100) return 3
  if (r < 1000) return 4
  return 5
}
