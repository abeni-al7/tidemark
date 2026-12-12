import { useState } from 'react'
import type { Report } from '@tidemark/core'
import { linkFor, remove, share } from '../lib/share.ts'
import { day } from '../lib/time.ts'

// Sharing makes a read-only link for seven days. The link carries the notice:
// patterns, counts, rates and slot values. Log lines stay here, unless the
// user includes three example lines per side.

export function SharePanel({ report, onClose }: { report: Report; onClose: () => void }) {
  const [examples, setExamples] = useState(false)
  const [state, setState] = useState<'idle' | 'working' | 'made' | 'deleted' | 'error'>('idle')
  const [made, setMade] = useState<{ id: string; expiresAt: string } | null>(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  const make = async () => {
    setState('working')
    setError('')
    try {
      setMade(await share(report, examples))
      setState('made')
    } catch (e) {
      setError((e as Error).message)
      setState('error')
    }
  }

  const takeDown = async () => {
    if (!made) return
    setState('working')
    try {
      await remove(made.id)
      setState('deleted')
    } catch (e) {
      setError((e as Error).message)
      setState('error')
    }
  }

  return (
    <section className="share-panel" aria-label="Share this notice">
      <h2>Share a read-only link</h2>
      {state === 'made' && made ? (
        <>
          <p>Anyone with this link can read the notice until {day(Date.parse(made.expiresAt))}.</p>
          <div className="link-row">
            <input type="text" readOnly value={linkFor(made.id)} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} />
            <button
              type="button"
              className="action"
              onClick={() => {
                void navigator.clipboard.writeText(linkFor(made.id)).then(() => setCopied(true))
              }}
            >
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          <button type="button" className="text-button danger" onClick={() => void takeDown()}>
            Delete this link now
          </button>
        </>
      ) : state === 'deleted' ? (
        <p>The link is deleted. Anyone who opens it now sees that it is gone.</p>
      ) : (
        <>
          <p>The link carries the patterns, counts, rates and slot values on this notice, and is deleted after seven days. Log lines stay in this browser.</p>
          <label className="check">
            <input type="checkbox" checked={examples} onChange={(e) => setExamples(e.target.checked)} />
            Include up to three example lines per side for each pattern. Check them for secrets first.
          </label>
          <div className="open-actions">
            <button type="button" className="action" disabled={state === 'working'} onClick={() => void make()}>
              {state === 'working' ? 'Making the link' : 'Make link'}
            </button>
            <button type="button" className="plain" onClick={onClose}>
              Cancel
            </button>
          </div>
        </>
      )}
      {state === 'error' && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
