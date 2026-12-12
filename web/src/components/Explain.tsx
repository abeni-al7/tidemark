import { useRef, useState } from 'react'
import type { Report } from '@tidemark/core'
import { changed } from '@tidemark/core'
import { GeminiError, generate, loadKey, saveKey } from '../lib/gemini.ts'
import { citations, explainPrompt, MAX_PATTERNS } from '../lib/explain.ts'

// A short write-up of the whole notice from Gemini, with the user's own key.
// Gemini sees the pattern list and slot values, never log lines.

export function Explain({ report, onSelect }: { report: Report; onSelect: (id: number) => void }) {
  const stored = loadKey()
  const [key, setKey] = useState(stored.key)
  const [remember, setRemember] = useState(stored.remembered)
  const [answer, setAnswer] = useState('')
  const [ids, setIds] = useState<number[]>([])
  const [state, setState] = useState<'idle' | 'running' | 'done' | 'error'>('idle')
  const [error, setError] = useState('')
  const abort = useRef<AbortController | null>(null)
  const list = changed(report)

  const run = async () => {
    if (!key.trim()) {
      setError('Paste a Gemini API key first.')
      setState('error')
      return
    }
    saveKey(key.trim(), remember)
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    const { prompt, ids } = explainPrompt(report)
    setIds(ids)
    setAnswer('')
    setError('')
    setState('running')
    try {
      await generate(key.trim(), prompt, setAnswer, ctl.signal)
      setState('done')
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      setError(e instanceof GeminiError ? e.message : 'Gemini could not answer. Try again shortly.')
      setState('error')
    }
  }

  if (list.length === 0) {
    return <p className="inspector-empty">Nothing changed, so there is nothing to explain.</p>
  }
  const { pieces, unknown } = citations(answer, ids)
  return (
    <div className="explain">
      <p className="explain-what">
        Gemini reads the {Math.min(list.length, MAX_PATTERNS)} changed patterns, their rates and the values in their slots, and suggests what changed. It never sees your log lines.
      </p>
      <form
        className="key-form"
        onSubmit={(e) => {
          e.preventDefault()
          void run()
        }}
      >
        <label className="field">
          <span>Gemini API key</span>
          <input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste a key from Google AI Studio" />
        </label>
        <label className="check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Remember the key in this browser
        </label>
        <button type="submit" className="action" disabled={state === 'running'}>
          {state === 'running' ? 'Explaining' : answer ? 'Explain again' : 'Explain these changes'}
        </button>
      </form>
      {state === 'error' && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {answer && (
        <div className="answer" aria-live="polite" aria-busy={state === 'running'}>
          {pieces.map((p, i) =>
            p.cite !== undefined ? (
              <button key={i} type="button" className="cite" onClick={() => onSelect(p.cite!)} title="Open this pattern">
                {p.text}
              </button>
            ) : (
              <span key={i}>{p.text}</span>
            ),
          )}
        </div>
      )}
      {state === 'done' && unknown.length > 0 && (
        <p className="warn-note">The answer cites {unknown.join(', ')}, which the notice does not list. Treat those sentences with care.</p>
      )}
      {state === 'done' && <p className="explain-foot">Gemini can be wrong. Each P number opens the pattern it relied on, so check it there.</p>}
    </div>
  )
}
