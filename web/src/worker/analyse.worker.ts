// Reads logs off the main thread: files are streamed (gunzipped when they are
// gzip), split into lines and mined; the page gets progress and then the report.
// The last mined miner stays here so the page can preview another split.

import { Miner, diff, preview, readLines } from '@tidemark/core'
import type { Request, Response, Source } from '../lib/protocol.ts'

let miner: Miner | null = null

const post = (m: Response) => (self as unknown as Worker).postMessage(m)

self.onmessage = async (e: MessageEvent<Request>) => {
  const msg = e.data
  if (msg.type === 'preview') {
    if (miner) post({ type: 'preview', id: msg.id, rows: preview(miner, msg.split) })
    return
  }
  try {
    const progress = new Progress(msg.id, msg.sources.reduce((n, s) => n + sizeOf(s), 0) * (msg.sources.length === 1 && msg.split === null ? 2 : 1))
    let split = msg.split
    if (msg.sources.length === 1 && split === null) {
      // One file and no moment yet: read it once for its time range and split
      // at the middle. The user moves the rule from there.
      const scan = new Miner({ split: Infinity })
      for await (const line of readLines(chunksOf(msg.sources[0]!, progress))) scan.add(line)
      const start = scan.windows[0].start
      const end = scan.windows[0].end
      if (start === null || end === null || end <= start) {
        post({ type: 'error', id: msg.id, message: 'This file has no timestamps Tidemark can read, so it cannot be split at a moment. Open the before and after logs as two files instead.' })
        return
      }
      split = Math.round((start + end) / 2 / 1000) * 1000
    }
    const m = new Miner({ split })
    if (split === null) {
      for (const [w, src] of msg.sources.entries()) {
        for await (const line of readLines(chunksOf(src, progress))) m.add(line, w as 0 | 1)
      }
    } else {
      for await (const line of readLines(chunksOf(msg.sources[0]!, progress))) m.add(line)
    }
    const lines = m.windows[0].lines + m.windows[1].lines
    if (lines === 0) {
      post({ type: 'error', id: msg.id, message: 'These files have no lines to compare.' })
      return
    }
    miner = m
    post({ type: 'report', id: msg.id, report: diff(m, { split, labels: msg.labels }) })
  } catch (err) {
    post({ type: 'error', id: msg.id, message: readError(err) })
  }
}

function sizeOf(s: Source) {
  return s.file ? s.file.size : (s.text?.length ?? 0)
}

class Progress {
  read = 0
  private last = 0
  private readonly id: number
  private readonly total: number
  constructor(id: number, total: number) {
    this.id = id
    this.total = total
  }
  add(n: number) {
    this.read += n
    const now = performance.now()
    if (now - this.last > 80) {
      this.last = now
      post({ type: 'progress', id: this.id, read: this.read, total: this.total })
    }
  }
}

async function* chunksOf(src: Source, progress: Progress): AsyncIterable<string> {
  if (src.text !== undefined) {
    progress.add(src.text.length)
    yield src.text
    return
  }
  const file = src.file!
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  let stream: ReadableStream<Uint8Array> = file.stream().pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctl) {
        progress.add(chunk.byteLength)
        ctl.enqueue(chunk)
      },
    }),
  )
  if (head[0] === 0x1f && head[1] === 0x8b) stream = stream.pipeThrough(new DecompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>)
  const reader = stream.pipeThrough(new TextDecoderStream() as unknown as TransformStream<Uint8Array, string>).getReader()
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return
    yield value
  }
}

function readError(err: unknown): string {
  const e = err as Error
  if (e?.name === 'NotReadableError') return 'The browser could not read that file. It may have moved or changed while it was open.'
  if (e?.name === 'TypeError' && /gzip|decompress/i.test(e.message)) return 'That file looks gzipped but could not be unpacked.'
  return `Tidemark could not read these logs: ${e?.message ?? String(err)}`
}
