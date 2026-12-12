import { describe, expect, it } from 'vitest'
import { Miner, diff } from '@tidemark/core'
import { citations, explainPrompt } from '../src/lib/explain.ts'
import { magnitude, rowsOf } from '../src/lib/rows.ts'

function report() {
  const m = new Miner()
  for (let i = 0; i < 60; i++) m.add(`2026-12-12T10:${String(i % 60).padStart(2, '0')}:00Z INFO order ${i} paid`, 0)
  for (let i = 0; i < 60; i++) m.add(`2026-12-12T11:${String(i % 60).padStart(2, '0')}:00Z INFO order ${i} paid`, 1)
  for (let i = 0; i < 20; i++) m.add(`2026-12-12T11:${String(i).padStart(2, '0')}:30Z ERROR card declined for user user${i}@example.com`, 1)
  return diff(m)
}

describe('explain', () => {
  it('sends templates and no raw values from varied slots', () => {
    const { prompt, ids } = explainPrompt(report())
    expect(ids).toHaveLength(1)
    expect(prompt).toContain('[P1] error | New')
    expect(prompt).not.toContain('@example.com')
  })

  it('turns known citations into links and flags unknown ones', () => {
    const { pieces, unknown } = citations('Payments fail [P1], see also [P7].', [42])
    expect(pieces.find((p) => p.cite === 42)?.text).toBe('P1')
    expect(unknown).toEqual(['[P7]'])
  })
})

describe('rows', () => {
  it('re-ranks with a preview, keeping a values mark the preview cannot see', () => {
    const r = report()
    const steady = r.patterns.find((p) => p.kind === 'steady')!
    const error = r.patterns.find((p) => p.kind === 'new')!
    const live = new Map([
      [steady.id, { id: steady.id, counts: [60, 60] as [number, number], rates: [1, 1] as [number, number], kind: 'steady' as const, step: 0 as const }],
      [error.id, { id: error.id, counts: [5, 15] as [number, number], rates: [0.1, 0.3] as [number, number], kind: 'steady' as const, step: 0 as const }],
    ])
    const rows = rowsOf(r.patterns, live)
    expect(rows.every((x) => x.provisional)).toBe(true)
    expect(rows.find((x) => x.id === error.id)!.kind).toBe('steady')
  })

  it('puts rates on five fixed widths', () => {
    expect([0, 0.5, 5, 50, 500, 5000].map((r) => magnitude(r, 'minute'))).toEqual([0, 1, 2, 3, 4, 5])
  })
})
