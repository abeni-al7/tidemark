import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { summaryMarkdown, type Preview, type Report } from '@tidemark/core'
import { ChevronDown, Copy, FolderOpen, Link2 } from 'lucide-react'
import { Analyst, StoppedError } from './lib/analyst.ts'
import { EXAMPLES, type Opened } from './lib/examples.ts'
import { load as loadShared } from './lib/share.ts'
import { isChange, rowsOf } from './lib/rows.ts'
import { day } from './lib/time.ts'
import { Logo } from './components/Logo.tsx'
import { NoticeHeader } from './components/NoticeHeader.tsx'
import { ChangeList, type Filter } from './components/ChangeList.tsx'
import { Inspector, type Tab } from './components/Inspector.tsx'
import { OpenPanel } from './components/OpenPanel.tsx'
import { SharePanel } from './components/SharePanel.tsx'

type Panel = 'open' | 'share' | 'examples' | null
type Status = { kind: 'reading'; what: string; progress: number } | { kind: 'ready' } | { kind: 'error'; message: string }

const analyst = new Analyst()
const SHARED = /^\/r\/([A-Za-z0-9_-]{22})\/?$/

export function App() {
  const [report, setReport] = useState<Report | null>(null)
  const [opened, setOpened] = useState<Opened | null>(null)
  const [shared, setShared] = useState<{ id: string; expiresAt: string } | null>(null)
  const [status, setStatus] = useState<Status>({ kind: 'reading', what: 'Opening', progress: 0 })
  const [selected, setSelected] = useState<number | null>(null)
  const [tab, setTab] = useState<Tab>('pattern')
  const [filter, setFilter] = useState<Filter>('changed')
  const [query, setQuery] = useState('')
  const [panel, setPanel] = useState<Panel>(null)
  const [live, setLive] = useState<{ cut: number; rows: Map<number, Preview> | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [dropping, setDropping] = useState(false)

  const analyse = useCallback(async (o: Opened, keepTemplate?: string) => {
    setOpened(o)
    setShared(null)
    setPanel(null)
    const what = o.sources.length === 1 ? `Reading ${o.sources[0]!.name}` : `Reading ${o.sources[0]!.name} and ${o.sources[1]!.name}`
    if (keepTemplate === undefined) setStatus({ kind: 'reading', what, progress: 0 })
    try {
      const r = await analyst.run(o.sources, o.split, o.labels, (f) => {
        if (keepTemplate === undefined) setStatus({ kind: 'reading', what, progress: f })
      })
      setReport(r)
      setOpened({ ...o, split: r.split })
      setLive(null)
      setBusy(false)
      const keep = keepTemplate !== undefined ? r.patterns.find((p) => p.template === keepTemplate) : undefined
      setSelected(keep?.id ?? r.patterns.find((p) => isChange(p.kind))?.id ?? r.patterns[0]?.id ?? null)
      if (keepTemplate === undefined) {
        setFilter(r.patterns.some((p) => isChange(p.kind)) ? 'changed' : 'all')
        setQuery('')
      }
      setStatus({ kind: 'ready' })
    } catch (e) {
      if (e instanceof StoppedError) return
      setBusy(false)
      setLive(null)
      setStatus({ kind: 'error', message: (e as Error).message })
    }
  }, [])

  const openExample = useCallback(
    async (id: string) => {
      const ex = EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0]!
      setPanel(null)
      setStatus({ kind: 'reading', what: `Opening the example: ${ex.title}`, progress: 0 })
      try {
        await analyse(await ex.open())
      } catch (e) {
        setStatus({ kind: 'error', message: (e as Error).message })
      }
    },
    [analyse],
  )

  // First load: a shared notice, or the deploy example.
  useEffect(() => {
    const m = SHARED.exec(location.pathname)
    if (!m) {
      void openExample('orders')
      return
    }
    setStatus({ kind: 'reading', what: 'Opening the shared notice', progress: 0 })
    loadShared(m[1]!)
      .then(({ report: r, expiresAt }) => {
        setReport(r)
        setShared({ id: m[1]!, expiresAt })
        setSelected(r.patterns.find((p) => isChange(p.kind))?.id ?? r.patterns[0]?.id ?? null)
        setFilter(r.patterns.some((p) => isChange(p.kind)) ? 'changed' : 'all')
        setStatus({ kind: 'ready' })
      })
      .catch((e: Error) => setStatus({ kind: 'error', message: e.message }))
  }, [openExample])

  // ---- the change rule, single-file mode

  const axis = useMemo(() => {
    if (!report || report.split === null) return null
    const start = report.windows[0].start ?? report.windows[1].start
    const end = report.windows[1].end ?? report.windows[0].end
    return start !== null && end !== null && end > start ? { start, end } : null
  }, [report])

  const want = useRef<number | null>(null)
  const inFlight = useRef(false)
  const pump = useCallback(async () => {
    if (inFlight.current || want.current === null || !axis) return
    inFlight.current = true
    const f = want.current
    want.current = null
    try {
      const rows = await analyst.preview(axis.start + f * (axis.end - axis.start))
      setLive((l) => (l ? { ...l, rows: new Map(rows.map((r) => [r.id, r])) } : l))
    } catch {
      // A run replaced the worker; the release will re-read anyway.
    } finally {
      inFlight.current = false
      if (want.current !== null) void pump()
    }
  }, [axis])

  const onDrag = useCallback(
    (f: number) => {
      setLive((l) => ({ cut: f, rows: l?.rows ?? null }))
      want.current = f
      void pump()
    },
    [pump],
  )

  const onRelease = useCallback(
    (f: number) => {
      if (!opened || !axis || !report) return
      const split = Math.round((axis.start + f * (axis.end - axis.start)) / 1000) * 1000
      setLive((l) => ({ cut: f, rows: l?.rows ?? null }))
      setBusy(true)
      const keep = report.patterns.find((p) => p.id === selected)?.template
      void analyse({ ...opened, split }, keep ?? '')
    },
    [opened, axis, report, selected, analyse],
  )

  // ---- rows, selection and keys

  const rows = useMemo(() => (report ? rowsOf(report.patterns, live?.rows ?? null) : []), [report, live])
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (filter === 'changed' ? rows.filter((r) => isChange(r.kind)) : rows).filter((r) => !q || r.template.toLowerCase().includes(q))
  }, [rows, filter, query])
  const row = rows.find((r) => r.id === selected) ?? null

  const select = useCallback((id: number) => {
    setSelected(id)
    setTab((t) => (t === 'explain' ? 'pattern' : t))
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPanel(null)
      const t = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || t.closest('input, textarea, select, [contenteditable]')) return
      if (e.key !== 'j' && e.key !== 'k') return
      if (!visible.length) return
      e.preventDefault()
      const i = visible.findIndex((r) => r.id === selected)
      const next = e.key === 'j' ? Math.min(visible.length - 1, i + 1) : Math.max(0, i < 0 ? 0 : i - 1)
      setSelected(visible[next]!.id)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [visible, selected])

  // ---- dropping files anywhere on the page

  useEffect(() => {
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const over = (e: DragEvent) => {
      if (!hasFiles(e) || panel === 'open') return
      e.preventDefault()
      setDropping(true)
    }
    const leave = (e: DragEvent) => {
      if (e.relatedTarget === null) setDropping(false)
    }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e) || panel === 'open') return
      e.preventDefault()
      setDropping(false)
      const files = [...(e.dataTransfer?.files ?? [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      if (files.length === 1) void analyse({ sources: [{ name: files[0]!.name, file: files[0]! }], split: null, labels: ['Before', 'After'] })
      else if (files.length >= 2) void analyse({ sources: files.slice(0, 2).map((f) => ({ name: f.name, file: f })), split: null, labels: [files[0]!.name, files[1]!.name] })
    }
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [analyse, panel])

  const copyMarkdown = () => {
    if (!report) return
    void navigator.clipboard.writeText(summaryMarkdown(report)).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    })
  }

  const cut = live?.cut ?? report?.cut ?? 0.5
  const splitAt = axis ? Math.round(axis.start + cut * (axis.end - axis.start)) : null

  return (
    <div className="app">
      <nav className="rail" aria-label="Tidemark">
        <a className="rail-home" href="/" aria-label="Tidemark home">
          <Logo />
        </a>
        <div className="rail-actions">
          <button type="button" className="rail-button" aria-label="Open logs" aria-expanded={panel === 'open'} onClick={() => setPanel(panel === 'open' ? null : 'open')}>
            <FolderOpen size={16} aria-hidden="true" /> <span className="rail-label">Open logs</span>
          </button>
          <div className="menu-wrap">
            <button type="button" className="rail-button" aria-expanded={panel === 'examples'} aria-haspopup="true" onClick={() => setPanel(panel === 'examples' ? null : 'examples')}>
              Examples <ChevronDown size={14} aria-hidden="true" />
            </button>
            {panel === 'examples' && (
              <ul className="menu">
                {EXAMPLES.map((ex) => (
                  <li key={ex.id}>
                    <button type="button" onClick={() => void openExample(ex.id)}>
                      <span className="menu-title">{ex.title}</span>
                      <span className="menu-detail">{ex.detail}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="rail-end">
          <button type="button" className="rail-button" aria-label={copied ? 'Copied' : 'Copy as Markdown'} disabled={!report} onClick={copyMarkdown}>
            <Copy size={16} aria-hidden="true" /> <span className="rail-label">{copied ? 'Copied' : 'Copy as Markdown'}</span>
          </button>
          {!shared && (
            <button type="button" className="action rail-share" disabled={!report || status.kind !== 'ready'} aria-expanded={panel === 'share'} onClick={() => setPanel(panel === 'share' ? null : 'share')}>
              <Link2 size={16} aria-hidden="true" /> Share
            </button>
          )}
        </div>
      </nav>

      {panel === 'open' && <OpenPanel onOpen={(o) => void analyse(o)} onClose={() => setPanel(null)} />}
      {panel === 'share' && report && <SharePanel report={report} onClose={() => setPanel(null)} />}

      {shared && (
        <p className="shared-banner">
          A shared notice, read-only. The link expires on {day(Date.parse(shared.expiresAt))}.{' '}
          <button type="button" className="text-button" onClick={() => setPanel('open')}>
            Open your own logs
          </button>
        </p>
      )}

      {status.kind === 'reading' && !busy && (
        <div className="reading" role="status">
          <p>{status.what}</p>
          <div className="meter" aria-hidden="true">
            <span style={{ transform: `scaleX(${Math.max(0.02, status.progress)})` }} />
          </div>
          <p className="reading-pct">{Math.round(status.progress * 100)}%</p>
        </div>
      )}

      {status.kind === 'error' && (
        <div className="failure" role="alert">
          <h1>That could not be read</h1>
          <p>{status.message}</p>
          <p>
            <button type="button" className="action" onClick={() => setPanel('open')}>
              Open logs
            </button>{' '}
            <button type="button" className="plain" onClick={() => void openExample('orders')}>
              Open the example
            </button>
          </p>
        </div>
      )}

      {report && (status.kind === 'ready' || busy) && (
        <main className="sheet">
          <NoticeHeader
            report={report}
            rows={rows}
            cut={cut}
            splitAt={splitAt}
            onDrag={axis && !shared ? onDrag : undefined}
            onRelease={axis && !shared ? onRelease : undefined}
            busy={busy}
            onSelect={select}
          />
          <div className="body">
            <ChangeList
              rows={rows}
              unit={report.unit}
              cut={cut}
              gap={report.split === null}
              selected={selected}
              onSelect={select}
              filter={filter}
              onFilter={setFilter}
              query={query}
              onQuery={setQuery}
            />
            <Inspector report={report} row={row} cut={cut} tab={tab} onTab={setTab} onSelect={select} shared={shared !== null} />
          </div>
        </main>
      )}

      {dropping && (
        <div className="drop-veil" aria-hidden="true">
          <p>Drop one file to split it at a moment, or two to compare them</p>
        </div>
      )}
    </div>
  )
}
