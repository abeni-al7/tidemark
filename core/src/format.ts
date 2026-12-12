// Numbers and times the way the report states them.

import type { ChangeKind, PatternReport, Report, Unit } from './diff.ts'

export function count(n: number): string {
  return n.toLocaleString('en-US')
}

export function rate(r: number, unit: Unit): string {
  const per = unit === 'minute' ? '/min' : '/1k lines'
  if (r === 0) return `0${per}`
  if (r >= 100) return `${Math.round(r).toLocaleString('en-US')}${per}`
  if (r >= 10) return `${r.toFixed(1)}${per}`
  if (r >= 0.1) return `${r.toFixed(2)}${per}`
  return `${r.toPrecision(1)}${per}`
}

export function duration(ms: number): string {
  const s = Math.round(ms / 1000)
  if (s < 90) return `${s} s`
  const m = Math.round(s / 60)
  if (m < 90) return `${m} min`
  const h = m / 60
  return h < 48 ? `${h.toFixed(h < 10 ? 1 : 0)} h` : `${Math.round(h / 24)} days`
}

export function clock(t: number): string {
  return new Date(t).toISOString().replace('T', ' ').slice(0, 19)
}

export const KIND_WORDS: Record<ChangeKind, string> = {
  new: 'New',
  values: 'New values',
  withdrawn: 'Withdrawn',
  more: 'More often',
  less: 'Less often',
  steady: 'Steady',
  rare: 'Too rare to tell',
}

export function ratio(p: PatternReport): string {
  const [a, b] = p.rates
  if (p.kind === 'new') return 'new'
  if (p.kind === 'withdrawn' || b === 0) return 'gone'
  const r = b / a
  return r >= 1 ? `${r >= 10 ? Math.round(r) : r.toFixed(1)}x` : `${(1 / r) >= 10 ? Math.round(1 / r) : (1 / r).toFixed(1)}x fewer`
}

// The changed patterns, as the report lists them.
export const changed = (r: Report) => r.patterns.filter((p) => p.kind !== 'steady' && p.kind !== 'rare')

// One line naming the first thing to look at.
export function headline(r: Report): string {
  const list = changed(r)
  if (!list.length) return 'Nothing changed beyond what chance explains.'
  const first = list[0]!
  const what = first.kind === 'values' ? `${first.template} started carrying ${first.slots.flatMap((s) => s.fresh).slice(0, 3).join(', ')}` : first.template
  const level = first.level === 'error' ? 'error' : first.level === 'warn' ? 'warning' : 'pattern'
  const verb: Record<ChangeKind, string> = {
    new: `New ${level}`,
    values: `${capital(level)} with new values`,
    withdrawn: `${capital(level)} that stopped`,
    more: `${capital(level)} running more often`,
    less: `${capital(level)} running less often`,
    steady: '',
    rare: '',
  }
  return `${verb[first.kind]}: ${what}`
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
