// The page's handle on the analysis worker. A new run replaces the one in
// flight: the old worker is stopped rather than left to finish.

import type { Preview, Report } from '@tidemark/core'
import type { Request, Response, Source } from './protocol.ts'

export class Analyst {
  private worker: Worker | null = null
  private next = 1
  private pending = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void; progress?: (f: number) => void }>()
  private running: number | null = null

  run(sources: Source[], split: number | null, labels: [string, string], onProgress: (fraction: number) => void): Promise<Report> {
    if (this.running !== null) this.stop()
    const id = this.next++
    this.running = id
    return this.send({ type: 'run', id, sources, split, labels }, onProgress)
  }

  preview(split: number): Promise<Preview[]> {
    return this.send({ type: 'preview', id: this.next++, split })
  }

  stop() {
    this.worker?.terminate()
    this.worker = null
    for (const p of this.pending.values()) p.reject(new StoppedError())
    this.pending.clear()
    this.running = null
  }

  private send<T>(msg: Request, progress?: (f: number) => void): Promise<T> {
    const w = this.ensure()
    return new Promise<T>((resolve, reject) => {
      this.pending.set(msg.id, { resolve: resolve as (v: never) => void, reject, progress })
      w.postMessage(msg)
    })
  }

  private ensure(): Worker {
    if (this.worker) return this.worker
    const w = new Worker(new URL('../worker/analyse.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<Response>) => {
      const m = e.data
      const p = this.pending.get(m.id)
      if (!p) return
      if (m.type === 'progress') return p.progress?.(m.total ? m.read / m.total : 0)
      this.pending.delete(m.id)
      if (m.id === this.running) this.running = null
      if (m.type === 'error') p.reject(new Error(m.message))
      else p.resolve((m.type === 'report' ? m.report : m.rows) as never)
    }
    w.onerror = (e) => {
      for (const p of this.pending.values()) p.reject(new Error(e.message || 'The analysis stopped unexpectedly.'))
      this.pending.clear()
      this.worker = null
    }
    this.worker = w
    return w
  }
}

export class StoppedError extends Error {}
