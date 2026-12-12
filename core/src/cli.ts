#!/usr/bin/env node
// tidemark diff before.log after.log [--fail-on new-error] [--format text|markdown|json]
// tidemark diff app.log --split 2026-12-12T14:05:00Z
//
// Exit status: 0 when the change stays under --fail-on, 1 when it reaches it,
// 2 when the input cannot be read.

import { createReadStream } from 'node:fs'
import { open } from 'node:fs/promises'
import { createGunzip } from 'node:zlib'
import { Readable } from 'node:stream'
import { diff, type Report } from './diff.ts'
import { KIND_WORDS, changed, count, headline, rate } from './format.ts'
import { readLines } from './lines.ts'
import { Miner, type Window } from './miner.ts'
import { parseTimeText } from './parse.ts'
import { forSharing } from './share.ts'
import { summaryMarkdown } from './summary.ts'

const FAIL_ON = ['new-error', 'new', 'error', 'change', 'never'] as const
type FailOn = (typeof FAIL_ON)[number]

const USAGE = `usage: tidemark diff <before> <after> [options]
       tidemark diff <file> --split <time> [options]

  --split <time>        compare one file before and after this moment (ISO 8601)
  --fail-on <what>      new-error (default), new, error, change or never
  --format <format>     text (default), markdown or json`

async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv
  if (command !== 'diff') {
    console.error(USAGE)
    return 2
  }
  const files: string[] = []
  let split: number | null = null
  let failOn: FailOn = 'new-error'
  let format = 'text'
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!
    if (a === '--split') {
      split = parseTimeText(rest[++i] ?? '')
      if (split === null) return usage('--split needs a time such as 2026-12-12T14:05:00Z')
    } else if (a === '--fail-on') {
      const v = rest[++i] as FailOn
      if (!FAIL_ON.includes(v)) return usage(`--fail-on must be one of ${FAIL_ON.join(', ')}`)
      failOn = v
    } else if (a === '--format') {
      format = rest[++i] ?? ''
      if (!['text', 'markdown', 'json'].includes(format)) return usage('--format must be text, markdown or json')
    } else if (a.startsWith('--')) return usage(`unknown option ${a}`)
    else files.push(a)
  }
  if (split === null ? files.length !== 2 : files.length !== 1) return usage('give two files, or one file and --split')

  const miner = new Miner({ split })
  try {
    for (const [w, file] of files.entries()) {
      for await (const line of readLines(await textOf(file))) miner.add(line, w as Window)
    }
  } catch (err) {
    console.error(`tidemark: ${(err as Error).message}`)
    return 2
  }
  const report = diff(miner, { split, labels: split === null ? [files[0]!, files[1]!] : ['Before', 'After'] })
  // JSON carries a few example lines per pattern, not every kept line.
  if (format === 'json') console.log(JSON.stringify(forSharing(report, { examples: true })))
  else if (format === 'markdown') console.log(summaryMarkdown(report))
  else console.log(text(report))
  return failed(report, failOn) ? 1 : 0
}

function usage(message: string): number {
  console.error(`tidemark: ${message}\n\n${USAGE}`)
  return 2
}

// A file as text chunks, gunzipped when it starts with the gzip magic bytes.
async function textOf(path: string): Promise<AsyncIterable<string>> {
  const handle = await open(path, 'r')
  const head = Buffer.alloc(2)
  await handle.read(head, 0, 2, 0)
  await handle.close()
  const stream: Readable = createReadStream(path)
  const body = head[0] === 0x1f && head[1] === 0x8b ? stream.pipe(createGunzip()) : stream
  body.setEncoding('utf8')
  return body as AsyncIterable<string>
}

export function failed(r: Report, on: FailOn): boolean {
  const list = changed(r)
  switch (on) {
    case 'never':
      return false
    case 'change':
      return list.length > 0
    case 'new':
      return list.some((p) => p.kind === 'new')
    case 'error':
      return list.some((p) => p.level === 'error')
    case 'new-error':
      return list.some((p) => p.level === 'error' && (p.kind === 'new' || p.kind === 'more' || p.kind === 'values'))
  }
}

function text(r: Report): string {
  const list = changed(r)
  const [b, a] = r.windows
  const lines = [
    `${b.label}: ${count(b.lines)} lines   ${a.label}: ${count(a.lines)} lines`,
    headline(r),
    '',
  ]
  for (const p of list.slice(0, 30)) {
    const fresh = p.slots.flatMap((s) => s.fresh)
    lines.push(
      `${p.level.padEnd(5)}  ${KIND_WORDS[p.kind].padEnd(10)}  ${rate(p.rates[0], r.unit).padStart(12)} -> ${rate(p.rates[1], r.unit).padEnd(12)}  ${p.template}${fresh.length ? `   [new: ${fresh.slice(0, 4).join(', ')}]` : ''}`,
    )
  }
  if (list.length > 30) lines.push(`... ${list.length - 30} more`)
  if (!list.length) lines.push('No pattern changed beyond what chance explains.')
  return lines.join('\n')
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).then((code) => process.exit(code))
}
