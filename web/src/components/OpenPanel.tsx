import { useId, useState } from 'react'
import { parseTimeText } from '@tidemark/core'
import type { Opened } from '../lib/examples.ts'
import type { Source } from '../lib/protocol.ts'

// Opening logs: two files (before and after) or one file split at a moment.
// Each side takes a file, by picker or drop, or pasted text. Nothing leaves
// the browser.

type Mode = 'two' | 'one'

export function OpenPanel({ onOpen, onClose }: { onOpen: (o: Opened) => void; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('two')
  const [before, setBefore] = useState<Source | null>(null)
  const [after, setAfter] = useState<Source | null>(null)
  const [single, setSingle] = useState<Source | null>(null)
  const [moment, setMoment] = useState('')
  const [error, setError] = useState('')

  const submit = () => {
    if (mode === 'two') {
      if (!before || !after) return setError('Add both the before and the after logs.')
      onOpen({ sources: [before, after], split: null, labels: [before.name, after.name] })
    } else {
      if (!single) return setError('Add the log file to split.')
      let split: number | null = null
      if (moment.trim()) {
        split = parseTimeText(moment.trim())
        if (split === null) return setError('Write the moment as a date and time, like 2026-12-12T14:05:00Z.')
      }
      onOpen({ sources: [single], split, labels: ['Before', 'After'] })
    }
  }

  return (
    <section className="open-panel" aria-label="Open logs">
      <div className="open-head">
        <h2>Open logs</h2>
        <p>Plain text, JSON lines or logfmt, gzipped or not. Tidemark reads them in this browser; nothing is uploaded.</p>
      </div>
      <div className="segmented" role="radiogroup" aria-label="What to compare">
        <button type="button" role="radio" aria-checked={mode === 'two'} onClick={() => setMode('two')}>
          Two files, before and after
        </button>
        <button type="button" role="radio" aria-checked={mode === 'one'} onClick={() => setMode('one')}>
          One file, split at a moment
        </button>
      </div>
      {mode === 'two' ? (
        <div className="drops">
          <Drop label="Before" hint="The logs from before the change" value={before} onChange={setBefore} />
          <Drop label="After" hint="The logs from after it" value={after} onChange={setAfter} />
        </div>
      ) : (
        <div className="drops single">
          <Drop label="Log file" hint="One log that runs across the change" value={single} onChange={setSingle} />
          <label className="field moment">
            <span>Change moment (optional)</span>
            <input type="text" value={moment} onChange={(e) => setMoment(e.target.value)} placeholder="2026-12-12T14:05:00Z" spellCheck={false} />
            <small>Leave it empty to start in the middle, then drag the rule.</small>
          </label>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="open-actions">
        <button type="button" className="action" onClick={submit}>
          Compare
        </button>
        <button type="button" className="plain" onClick={onClose}>
          Cancel
        </button>
      </div>
    </section>
  )
}

function Drop({ label, hint, value, onChange }: { label: string; hint: string; value: Source | null; onChange: (s: Source | null) => void }) {
  const id = useId()
  const [over, setOver] = useState(false)
  const [pasting, setPasting] = useState(false)
  const [text, setText] = useState('')
  return (
    <div
      className={`drop${over ? ' over' : ''}${value ? ' filled' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setOver(false)
        const f = e.dataTransfer.files[0]
        if (f) onChange({ name: f.name, file: f })
      }}
    >
      <span className="drop-label">{label}</span>
      {value ? (
        <span className="drop-file">
          <span className="drop-name">{value.name}</span>
          <span className="drop-size">{value.file ? size(value.file.size) : `${value.text!.split('\n').length} pasted lines`}</span>
          <button type="button" className="text-button" onClick={() => onChange(null)}>
            Remove
          </button>
        </span>
      ) : pasting ? (
        <span className="paste">
          <textarea aria-label={`${label}: pasted log lines`} value={text} onChange={(e) => setText(e.target.value)} rows={5} spellCheck={false} placeholder="Paste log lines" />
          <span className="paste-actions">
            <button type="button" className="plain" disabled={!text.trim()} onClick={() => onChange({ name: `${label} (pasted)`, text })}>
              Use these lines
            </button>
            <button type="button" className="text-button" onClick={() => setPasting(false)}>
              Back
            </button>
          </span>
        </span>
      ) : (
        <span className="drop-empty">
          <span>{hint}</span>
          <span className="drop-ways">
            <label htmlFor={id} className="plain file-pick">
              Choose a file
            </label>
            <input
              id={id}
              className="visually-hidden"
              type="file"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) onChange({ name: f.name, file: f })
              }}
            />
            <span className="or">or drop it here, or</span>
            <button type="button" className="text-button" onClick={() => setPasting(true)}>
              paste lines
            </button>
          </span>
        </span>
      )}
    </div>
  )
}

function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(0)} KB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`
}
