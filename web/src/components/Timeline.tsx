import { useRef } from 'react'

// One timeline on the report's shared axis: bars before the change in grey,
// after it in the row's ramp step, and the change rule at the cut. Every
// timeline on the page draws the same rule; in single-file mode the header's
// can be dragged.

const STEP_VAR = { '-2': 'var(--step-n2)', '-1': 'var(--step-n1)', '0': 'var(--step-0)', '1': 'var(--step-p1)', '2': 'var(--step-p2)' } as const

export interface TimelineProps {
  values: number[]
  cut: number
  step: -2 | -1 | 0 | 1 | 2
  height: number
  // Two files sit side by side with a gap at the cut; one file runs on.
  gap: boolean
  className?: string
  label: string
}

export function Timeline({ values, cut, step, height, gap, className, label }: TimelineProps) {
  const n = values.length
  const max = Math.max(1, ...values)
  const W = 400
  const bw = W / n
  const cutX = cut * W
  // Bars stop below the top so the rule visibly runs past them.
  const top = 4
  return (
    <svg className={`timeline ${className ?? ''}`} viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" role="img" aria-label={label} height={height}>
      {values.map((v, i) => {
        if (!v) return null
        const h = Math.max(1, (v / max) * (height - top))
        const x = i * bw
        const after = x + bw / 2 >= cutX
        return <rect key={i} x={x + (gap ? (after ? 1.5 : -0.5) : 0)} y={height - h} width={Math.max(bw - 1, 0.8)} height={h} fill={after ? STEP_VAR[String(step) as keyof typeof STEP_VAR] : 'var(--bar)'} />
      })}
      <line className="timeline-rule-gap" x1={cutX} x2={cutX} y1={0} y2={height} vectorEffect="non-scaling-stroke" />
      <line className="timeline-rule" x1={cutX} x2={cutX} y1={0} y2={height} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export interface RuleTrackProps {
  cut: number
  // Fraction 0..1 while dragging; null on release.
  onMove?: (fraction: number) => void
  onRelease?: (fraction: number) => void
  label: string
  valueText: string
}

// The header's draggable change rule, laid over its timeline.
export function RuleHandle({ cut, onMove, onRelease, label, valueText }: RuleTrackProps) {
  const track = useRef<HTMLDivElement>(null)
  // Arrow keys move the rule at once and re-read the logs once they rest.
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null)
  const at = (clientX: number) => {
    const r = track.current!.getBoundingClientRect()
    return Math.min(0.995, Math.max(0.005, (clientX - r.left) / r.width))
  }
  const key = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!d) return
    e.preventDefault()
    const next = Math.min(0.995, Math.max(0.005, cut + d * (e.shiftKey ? 0.05 : 0.0125)))
    onMove?.(next)
    if (settle.current) clearTimeout(settle.current)
    settle.current = setTimeout(() => onRelease?.(next), 400)
  }
  return (
    <div className="rule-track" ref={track}>
      <div
        className="rule-handle"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(cut * 100)}
        aria-valuetext={valueText}
        style={{ left: `${cut * 100}%` }}
        onKeyDown={key}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          onMove?.(at(e.clientX))
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) onMove?.(at(e.clientX))
        }}
        onPointerUp={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
          e.currentTarget.releasePointerCapture(e.pointerId)
          onRelease?.(at(e.clientX))
        }}
      >
        <span className="rule-grip" aria-hidden="true" />
      </div>
    </div>
  )
}
