import { count, duration, KIND_WORDS, type Report } from '@tidemark/core'
import { RuleHandle, Timeline } from './Timeline.tsx'
import { Template } from './Template.tsx'
import { isChange, type Row } from '../lib/rows.ts'
import { at, day } from '../lib/time.ts'

interface Props {
  report: Report
  rows: Row[]
  cut: number
  // Single-file mode: the moment the rule stands at, and the drag callbacks.
  splitAt: number | null
  onDrag?: (fraction: number) => void
  onRelease?: (fraction: number) => void
  busy: boolean
  onSelect: (id: number) => void
}

export function NoticeHeader({ report, rows, cut, splitAt, onDrag, onRelease, busy, onSelect }: Props) {
  const [b, a] = report.windows
  // Every line belongs to one pattern, so the rows' counts are the windows'
  // line counts, including while the rule is being dragged.
  const lines: [number, number] = [0, 0]
  for (const r of rows) {
    lines[0] += r.counts[0]
    lines[1] += r.counts[1]
  }
  const changes = rows.filter((r) => isChange(r.kind))
  const kinds = (['new', 'values', 'withdrawn', 'more', 'less'] as const)
    .map((k) => [k, changes.filter((r) => r.kind === k).length] as const)
    .filter(([, n]) => n > 0)
  const first = changes[0]
  const from = splitAt ?? a.start
  const draggable = report.split !== null && onDrag !== undefined
  return (
    <header className="notice" aria-label="Change notice">
      <div className="notice-title">
        <h1>
          {from !== null ? (
            <>
              Changes from <time dateTime={new Date(from).toISOString()}>{at(from)}</time>
              <span className="notice-day"> {day(from)}</span>
            </>
          ) : (
            <>Changes in {a.label}</>
          )}
        </h1>
        <p className="notice-count">
          {changes.length === 0 ? (
            <>No pattern changed. {count(rows.length)} patterns ran as before.</>
          ) : (
            <>
              <strong>{changes.length}</strong> of {count(rows.length)} patterns changed:{' '}
              {kinds.map(([k, n], i) => (
                <span key={k}>
                  {i > 0 && ', '}
                  {n} {KIND_WORDS[k].toLowerCase()}
                </span>
              ))}
            </>
          )}
        </p>
      </div>

      <dl className="windows">
        <Window label={report.split !== null ? 'Before the rule' : 'Before'} name={report.split !== null ? '' : b.label} lines={lines[0]} start={b.start} end={splitAt ?? b.end} />
        <Window label={report.split !== null ? 'After the rule' : 'After'} name={report.split !== null ? '' : a.label} lines={lines[1]} start={splitAt ?? a.start} end={a.end} />
      </dl>

      <div className={`volume${draggable ? ' draggable' : ''}`}>
        <Timeline values={report.volume} cut={cut} step={0} height={56} gap={report.split === null} label="Lines per moment across both windows, with the change rule" />
        {draggable && (
          <RuleHandle
            cut={cut}
            onMove={onDrag}
            onRelease={onRelease}
            label="Change moment"
            valueText={splitAt !== null ? `${at(splitAt)} ${day(splitAt)}` : ''}
          />
        )}
        {draggable && <p className="volume-hint">{busy ? 'Reading the file again at the new moment' : 'Drag the rule, or focus it and use the arrow keys, to move the change moment.'}</p>}
      </div>

      <p className="verdict" aria-live="polite">
        {first ? (
          <>
            <span className="verdict-lead">Check first</span>
            <button type="button" className="verdict-link" onClick={() => onSelect(first.id)}>
              {verdictWords(first)} <Template text={first.template} />
            </button>
          </>
        ) : (
          <>
            <span className="verdict-lead">Nothing to check</span>
            <span>Every pattern ran at a rate chance explains.</span>
          </>
        )}
      </p>
    </header>
  )
}

function Window({ label, name, lines, start, end }: { label: string; name: string; lines: number; start: number | null; end: number | null }) {
  return (
    <div className="window">
      <dt>{label}</dt>
      <dd>
        {name && <span className="window-name">{name}</span>}
        <span className="window-facts">
          {count(lines)} lines
          {start !== null && end !== null && end > start && (
            <>
              {' '}over {duration(end - start)}, {at(start)} to {at(end)}
            </>
          )}
        </span>
      </dd>
    </div>
  )
}

function verdictWords(r: Row): string {
  const level = r.level === 'error' ? 'error' : r.level === 'warn' ? 'warning' : 'pattern'
  switch (r.kind) {
    case 'new':
      return `New ${level}:`
    case 'values':
      return `New values in a ${level}:`
    case 'withdrawn':
      return `A ${level} stopped:`
    case 'more':
      return `A ${level} runs more often:`
    case 'less':
      return `A ${level} runs less often:`
    default:
      return ''
  }
}
