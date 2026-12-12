// The report as Markdown, for a pull request, a deploy channel or an incident
// document. The site copies the same text.

import type { Report } from './diff.ts'
import { KIND_WORDS, changed, count, headline, rate } from './format.ts'

const ROWS = 15

export function summaryMarkdown(r: Report): string {
  const list = changed(r)
  const [b, a] = r.windows
  const out = [
    `### Tidemark: ${list.length ? `${list.length} ${list.length === 1 ? 'pattern' : 'patterns'} changed` : 'no changes'}`,
    '',
    `${headline(r)}`,
    '',
    `${b.label}: ${count(b.lines)} lines. ${a.label}: ${count(a.lines)} lines. ${summaryCounts(r)}`,
  ]
  if (list.length) {
    out.push('', '| Level | Change | Pattern | Before | After |', '|---|---|---|---|---|')
    for (const p of list.slice(0, ROWS)) {
      const fresh = p.slots.flatMap((s) => s.fresh)
      const pattern = `\`${p.template.replace(/`/g, "'").replace(/\|/g, '\\|')}\`${fresh.length ? `<br>new values: ${fresh.slice(0, 5).map((v) => `\`${v.replace(/`/g, "'").replace(/\|/g, '\\|')}\``).join(', ')}` : ''}`
      out.push(`| ${p.level} | ${KIND_WORDS[p.kind]} | ${pattern} | ${rate(p.rates[0], r.unit)} | ${rate(p.rates[1], r.unit)} |`)
    }
    if (list.length > ROWS) out.push('', `_${list.length - ROWS} more in the full report._`)
  }
  out.push('', '_Patterns are grouped with the Drain algorithm; rate changes are flagged when a binomial test puts them below p = 0.001._')
  return out.join('\n')
}

function summaryCounts(r: Report): string {
  const parts = (['new', 'values', 'withdrawn', 'more', 'less'] as const)
    .filter((k) => r.summary[k] > 0)
    .map((k) => `${r.summary[k]} ${KIND_WORDS[k].toLowerCase()}`)
  return parts.length ? `${parts.join(', ')}.` : ''
}
