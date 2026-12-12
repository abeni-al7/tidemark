import { Fragment } from 'react'

// A pattern's text as the log printed it, with each variable part shown as a
// boxed placeholder naming what goes there.

const NAMES: Record<string, string> = {
  NUM: 'number',
  DUR: 'duration',
  TIME: 'time',
  UUID: 'uuid',
  HEX: 'hex id',
  IP: 'address',
  EMAIL: 'email',
  '*': 'value',
}

export function Template({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/(<[A-Z*]+>)/)
  return (
    <span className={`template ${className ?? ''}`}>
      {parts.map((p, i) => {
        const m = /^<([A-Z*]+)>$/.exec(p)
        if (!m) return <Fragment key={i}>{p}</Fragment>
        return (
          <span key={i} className="slot-box">
            <span className="visually-hidden">[</span>
            {NAMES[m[1]!] ?? m[1]!.toLowerCase()}
            <span className="visually-hidden">]</span>
          </span>
        )
      })}
    </span>
  )
}
