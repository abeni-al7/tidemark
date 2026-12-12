import { useMemo, useState } from 'react'
import { count, KIND_WORDS, type Report, type SlotReport } from '@tidemark/core'
import { ChangeMark, LevelMark } from './Marks.tsx'
import { Template } from './Template.tsx'
import { Timeline } from './Timeline.tsx'
import { Explain } from './Explain.tsx'
import { Rate } from './ChangeList.tsx'
import type { Row } from '../lib/rows.ts'
import { at } from '../lib/time.ts'

export type Tab = 'pattern' | 'lines' | 'explain'

interface Props {
  report: Report
  row: Row | null
  cut: number
  tab: Tab
  onTab: (t: Tab) => void
  onSelect: (id: number) => void
  // A shared notice carries no kept lines.
  shared: boolean
}

export function Inspector({ report, row, cut, tab, onTab, onSelect, shared }: Props) {
  const tabs: [Tab, string][] = [
    ['pattern', 'Pattern'],
    ['lines', 'Lines'],
    ['explain', 'Explain'],
  ]
  return (
    <aside className="inspector" aria-label="Inspector">
      <div className="tabs" role="tablist" aria-label="Inspector views">
        {tabs.map(([t, label]) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`tab-${t}`}
            aria-selected={tab === t}
            aria-controls={`panel-${t}`}
            tabIndex={tab === t ? 0 : -1}
            onClick={() => onTab(t)}
            onKeyDown={(e) => {
              const i = tabs.findIndex(([x]) => x === t)
              const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
              if (!d) return
              const next = tabs[(i + d + tabs.length) % tabs.length]![0]
              onTab(next)
              document.getElementById(`tab-${next}`)?.focus()
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="tab-panel" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'explain' ? (
          <Explain report={report} onSelect={onSelect} />
        ) : !row ? (
          <p className="inspector-empty">Choose a pattern in the list to see its values and lines.</p>
        ) : tab === 'pattern' ? (
          <PatternView report={report} row={row} cut={cut} />
        ) : (
          <LinesView row={row} shared={shared} />
        )}
      </div>
    </aside>
  )
}

function PatternView({ report, row: r, cut }: { report: Report; row: Row; cut: number }) {
  const unit = report.unit
  const change =
    r.kind === 'new' ? 'New pattern.' : r.kind === 'withdrawn' ? 'Stopped after the change.' : r.kind === 'steady' || r.kind === 'rare' ? `${KIND_WORDS[r.kind]}.` : r.kind === 'values' ? 'Same rate, new values.' : r.kind === 'more' ? `${(r.rates[1] / r.rates[0]).toFixed(1)} times as often as before.` : `${Math.round((r.rates[1] / r.rates[0]) * 100)}% of the earlier rate.`
  return (
    <div className="pattern-view">
      <div className="pattern-head">
        <LevelMark level={r.level} />
        <ChangeMark kind={r.kind} step={r.step} provisional={r.provisional} />
      </div>
      <p className="pattern-text">
        <Template text={r.template} className={r.kind === 'withdrawn' ? 'struck' : ''} />
      </p>

      <table className="facts">
        <thead>
          <tr>
            <td />
            <th scope="col">Before</th>
            <th scope="col">After</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Lines</th>
            <td className="num">{count(r.counts[0])}</td>
            <td className="num">{count(r.counts[1])}</td>
          </tr>
          <tr>
            <th scope="row">Rate</th>
            <td className="num">
              <Rate value={r.rates[0]} unit={unit} full />
            </td>
            <td className="num">
              <Rate value={r.rates[1]} unit={unit} full />
            </td>
          </tr>
          <tr>
            <th scope="row">First seen</th>
            <td className="num">{r.firstSeen[0] !== null ? at(r.firstSeen[0]) : 'not seen'}</td>
            <td className="num">{r.firstSeen[1] !== null ? at(r.firstSeen[1]) : 'not seen'}</td>
          </tr>
          <tr>
            <th scope="row">Last seen</th>
            <td className="num">{r.lastSeen[0] !== null ? at(r.lastSeen[0]) : 'not seen'}</td>
            <td className="num">{r.lastSeen[1] !== null ? at(r.lastSeen[1]) : 'not seen'}</td>
          </tr>
        </tbody>
      </table>
      <p className="change-line">
        <strong>{change}</strong>
        {!r.provisional && (
          <span className="p-value">
            {r.p < 0.001 ? ' Chance would give a split this lopsided less than once in a thousand.' : r.kind === 'steady' ? ' Within what chance explains.' : ''}
          </span>
        )}
        {r.provisional && <span className="p-value"> Counts at the dragged moment; slot values update when the rule is released.</span>}
      </p>

      <Timeline values={r.timeline} cut={cut} step={r.step} height={64} gap={report.split === null} className="big" label={`${r.counts[0]} lines before, ${r.counts[1]} after`} />

      {r.slots.length > 0 && (
        <section className="slots" aria-label="Values in each slot">
          <h2>Values</h2>
          {r.slots.map((s) => (
            <Slot key={s.position} slot={s} after={wordBefore(r.template, s.position)} />
          ))}
        </section>
      )}

      {(r.examples[0].length > 0 || r.examples[1].length > 0) && (
        <section className="examples" aria-label="Example lines">
          <h2>Example lines</h2>
          {(['Before', 'After'] as const).map((label, w) =>
            r.examples[w]!.length ? (
              <div key={label} className="example-group">
                <h3>{label}</h3>
                {r.examples[w]!.map((l, i) => (
                  <pre key={i} className="logline">
                    {l}
                  </pre>
                ))}
              </div>
            ) : null,
          )}
        </section>
      )}
    </div>
  )
}

const KIND_NAMES: Record<string, string> = { NUM: 'number', DUR: 'duration', TIME: 'time', UUID: 'uuid', HEX: 'hex id', IP: 'address', EMAIL: 'email', value: 'value' }

// The literal word in front of a slot, to tell same-type slots apart.
function wordBefore(template: string, position: number): string {
  const tokens = template.split(' ')
  for (let i = position - 1; i >= 0; i--) {
    const t = tokens[i]!
    if (!/<[A-Z*]+>/.test(t)) return t.replace(/[=:,]+$/, '')
  }
  return ''
}

function Slot({ slot: s, after }: { slot: SlotReport; after: string }) {
  const kindName = KIND_NAMES[s.kind] ?? s.kind
  const name = s.name || (after ? `${kindName} after “${after}”` : kindName)
  if (s.varied) {
    return (
      <div className="slot">
        <h3>
          {name} {s.name && <span className="slot-kind">{kindName}</span>}
        </h3>
        <p className="slot-varied">
          Different on most lines ({s.other[0] + s.other[1] > 0 ? `more than ${s.values.length}` : count(s.values.length)} values), so its values are not compared.
        </p>
      </div>
    )
  }
  const rows = s.values.slice(0, 12)
  return (
    <div className="slot">
      <h3>
        {name} {s.name && <span className="slot-kind">{kindName}</span>}
      </h3>
      <table className="values">
        <thead>
          <tr>
            <th scope="col">Value</th>
            <th scope="col">Before</th>
            <th scope="col">After</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => (
            <tr key={v.value} className={s.fresh.includes(v.value) ? 'is-new' : v.after === 0 && v.before > 0 ? 'is-gone' : ''}>
              <td>
                <code className="value">{v.value}</code>
                {s.fresh.includes(v.value) && <span className="mark mark-new step2 small">New</span>}
              </td>
              <td className="num">{count(v.before)}</td>
              <td className="num">{count(v.after)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {s.values.length > rows.length && <p className="slot-more">and {s.values.length - rows.length} more values</p>}
    </div>
  )
}

function LinesView({ row: r, shared }: { row: Row; shared: boolean }) {
  const [side, setSide] = useState<0 | 1>(r.counts[1] > 0 ? 1 : 0)
  const [q, setQ] = useState('')
  const lines = r.lines[side]
  const shown = useMemo(() => (q ? lines.filter((l) => l.toLowerCase().includes(q.toLowerCase())) : lines), [lines, q])
  if (shared) {
    return (
      <p className="inspector-empty">
        A shared notice carries patterns, counts and values, not log lines. The lines stay in the browser that read the logs.
      </p>
    )
  }
  return (
    <div className="lines-view">
      <div className="lines-tools">
        <div className="segmented" role="radiogroup" aria-label="Which side">
          {(['Before', 'After'] as const).map((label, w) => (
            <button key={label} type="button" role="radio" aria-checked={side === w} onClick={() => setSide(w as 0 | 1)}>
              {label} <span className="num">{count(r.counts[w]!)}</span>
            </button>
          ))}
        </div>
        <label className="search">
          <span className="visually-hidden">Filter lines</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter lines" />
        </label>
      </div>
      {r.counts[side]! > lines.length && (
        <p className="lines-note">
          Showing the first {count(lines.length)} of {count(r.counts[side]!)} lines; Tidemark keeps {count(lines.length)} per side.
        </p>
      )}
      {shown.length === 0 ? (
        <p className="inspector-empty">{lines.length === 0 ? 'No lines on this side.' : 'No kept line contains that text.'}</p>
      ) : (
        <ol className="lines">
          {shown.map((l, i) => (
            <li key={i}>
              <pre className="logline">{l}</pre>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
