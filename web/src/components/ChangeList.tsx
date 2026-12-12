import { useEffect, useRef } from 'react'
import { count, rate, type Unit } from '@tidemark/core'
import { ChangeMark, LevelMark } from './Marks.tsx'
import { Template } from './Template.tsx'
import { Timeline } from './Timeline.tsx'
import { isChange, magnitude, type Row } from '../lib/rows.ts'
import { at } from '../lib/time.ts'

export type Filter = 'changed' | 'all'

interface Props {
  rows: Row[]
  unit: Unit
  cut: number
  gap: boolean
  selected: number | null
  onSelect: (id: number) => void
  filter: Filter
  onFilter: (f: Filter) => void
  query: string
  onQuery: (q: string) => void
}

export function ChangeList({ rows, unit, cut, gap, selected, onSelect, filter, onFilter, query, onQuery }: Props) {
  const changed = rows.filter((r) => isChange(r.kind))
  const q = query.trim().toLowerCase()
  const shown = (filter === 'changed' ? changed : rows).filter((r) => !q || r.template.toLowerCase().includes(q))
  const selectedRow = useRef<HTMLTableRowElement>(null)
  useEffect(() => {
    selectedRow.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])
  const per = unit === 'minute' ? '/min' : '/1k'
  const firstSteady = filter === 'all' ? shown.findIndex((r) => !isChange(r.kind)) : -1

  return (
    <section className="list" aria-label="Patterns">
      <div className="list-tools">
        <div className="segmented" role="radiogroup" aria-label="Which patterns">
          <button type="button" role="radio" aria-checked={filter === 'changed'} onClick={() => onFilter('changed')}>
            Changed <span className="num">{count(changed.length)}</span>
          </button>
          <button type="button" role="radio" aria-checked={filter === 'all'} onClick={() => onFilter('all')}>
            All patterns <span className="num">{count(rows.length)}</span>
          </button>
        </div>
        <label className="search">
          <span className="visually-hidden">Find a pattern</span>
          <input type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Find a pattern" />
        </label>
        <span className="keys" aria-hidden="true">
          <kbd>j</kbd> <kbd>k</kbd> to move
        </span>
      </div>

      {shown.length === 0 ? (
        <div className="list-empty">
          {q ? (
            <p>No pattern contains “{query}”.</p>
          ) : (
            <>
              <p className="list-empty-head">Every pattern ran at a rate chance explains.</p>
              <p>
                Nothing is new, nothing stopped, and no pattern ran more than twice or less than half as often with enough lines to be sure.{' '}
                <button type="button" className="text-button" onClick={() => onFilter('all')}>
                  See all {count(rows.length)} patterns
                </button>
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="changes">
            <thead>
              <tr>
                <th scope="col" className="c-level">Level</th>
                <th scope="col" className="c-mark">Change</th>
                <th scope="col" className="c-pattern">Pattern</th>
                <th scope="col" className="c-rate c-before">
                  Before <span className="unit">{per}</span>
                </th>
                <th scope="col" className="c-rate">
                  After <span className="unit">{per}</span>
                </th>
                <th scope="col" className="c-onset">Over time</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <PatternRow
                  key={r.id}
                  row={r}
                  unit={unit}
                  cut={cut}
                  gap={gap}
                  selected={r.id === selected}
                  onSelect={onSelect}
                  ref={r.id === selected ? selectedRow : undefined}
                  divider={i === firstSteady && i > 0}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

interface RowProps {
  row: Row
  unit: Unit
  cut: number
  gap: boolean
  selected: boolean
  onSelect: (id: number) => void
  divider: boolean
  ref?: React.Ref<HTMLTableRowElement>
}

function PatternRow({ row: r, unit, cut, gap, selected, onSelect, divider, ref }: RowProps) {
  const fresh = r.slots.filter((s) => s.fresh.length)
  const withdrawn = r.kind === 'withdrawn'
  return (
    <>
      {divider && (
        <tr className="divider">
          <th colSpan={6} scope="rowgroup">
            Steady patterns
          </th>
        </tr>
      )}
      <tr ref={ref} className={`row${selected ? ' selected' : ''}${withdrawn ? ' withdrawn' : ''}`} aria-selected={selected} onClick={() => onSelect(r.id)}>
        <td className="c-level">
          <LevelMark level={r.level} />
        </td>
        <td className="c-mark">
          <ChangeMark kind={r.kind} step={r.step} provisional={r.provisional} />
        </td>
        <td className="c-pattern">
          <button type="button" className="row-open" onClick={() => onSelect(r.id)} aria-current={selected ? 'true' : undefined}>
            <Template text={r.template} className={withdrawn ? 'struck' : ''} />
          </button>
          {fresh.length > 0 && !r.provisional && (
            <span className="fresh">
              {fresh.map((s) => (
                <span key={s.position}>
                  New in {s.name || 'this slot'}:{' '}
                  {s.fresh.slice(0, 4).map((v) => (
                    <code key={v} className="value">
                      {v}
                    </code>
                  ))}
                  {s.fresh.length > 4 && <> and {s.fresh.length - 4} more</>}
                </span>
              ))}
            </span>
          )}
        </td>
        <td className="c-rate c-before">
          <Rate value={r.rates[0]} unit={unit} />
        </td>
        <td className="c-rate">
          {withdrawn && r.lastSeen[0] !== null ? (
            <span className="last-seen">
              last {at(r.lastSeen[0]).slice(0, 8)}
            </span>
          ) : (
            <Rate value={r.rates[1]} unit={unit} />
          )}
        </td>
        <td className="c-onset">
          <Timeline values={r.timeline} cut={cut} step={r.step} height={24} gap={gap} label={`${r.counts[0]} lines before, ${r.counts[1]} after`} />
        </td>
      </tr>
    </>
  )
}

export function Rate({ value, unit }: { value: number; unit: Unit }) {
  const m = magnitude(value, unit)
  return (
    <span className="rate">
      <span className="num">{rate(value, unit).replace(/\/(min|1k lines)$/, '')}</span>
      <span className={`mag mag-${m}`} aria-hidden="true" />
    </span>
  )
}
