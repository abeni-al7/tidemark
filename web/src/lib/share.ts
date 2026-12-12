// Shared notices live on the Tidemark API for seven days. The page keeps the
// delete key for each link it made, so the maker can take a link down early.

import { forSharing, type Report } from '@tidemark/core'

const API = (import.meta.env.VITE_TIDEMARK_API as string | undefined) ?? ''
const KEYS = 'tidemark.delete-keys'

export interface Shared {
  id: string
  expiresAt: string
}

export async function share(report: Report, examples: boolean): Promise<Shared> {
  const res = await call('/api/reports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(forSharing(report, { examples })) })
  const body = (await res.json()) as Shared & { deleteKey: string }
  const keys = readKeys()
  keys[body.id] = body.deleteKey
  localStorage.setItem(KEYS, JSON.stringify(keys))
  return { id: body.id, expiresAt: body.expiresAt }
}

export async function load(id: string): Promise<{ report: Report; expiresAt: string }> {
  const res = await call(`/api/reports/${encodeURIComponent(id)}`)
  return res.json()
}

export const canDelete = (id: string) => id in readKeys()

export async function remove(id: string): Promise<void> {
  const keys = readKeys()
  const key = keys[id]
  if (!key) throw new Error('This browser did not make that link, so it cannot delete it.')
  await call(`/api/reports/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${key}` } })
  delete keys[id]
  localStorage.setItem(KEYS, JSON.stringify(keys))
}

export const linkFor = (id: string) => `${location.origin}/r/${id}`

function readKeys(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(KEYS) ?? '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

async function call(path: string, init?: RequestInit): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${API}${path}`, init)
  } catch {
    throw new Error('The share service could not be reached. It may be waking up: try again in half a minute.')
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(body?.error ?? `The share service answered ${res.status}.`)
  }
  return res
}
