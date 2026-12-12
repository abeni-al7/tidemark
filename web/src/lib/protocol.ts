// Messages between the page and the analysis worker.

import type { Preview, Report } from '@tidemark/core'

export interface Source {
  name: string
  file?: File
  text?: string
}

export type Request =
  | { type: 'run'; id: number; sources: Source[]; split: number | null; labels: [string, string] }
  | { type: 'preview'; id: number; split: number }

export type Response =
  | { type: 'progress'; id: number; read: number; total: number }
  | { type: 'report'; id: number; report: Report }
  | { type: 'preview'; id: number; rows: Preview[] }
  | { type: 'error'; id: number; message: string }
