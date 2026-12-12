// Where shared reports live. Postgres in production; the tests use the
// in-memory store, which keeps the same rules (expiry, delete key).

import { createHash, timingSafeEqual } from 'node:crypto'
import type { Sql } from 'postgres'

export interface Stored {
  body: string
  expiresAt: Date
}

export interface Store {
  put(id: string, body: string, deleteHash: Buffer, expiresAt: Date): Promise<void>
  get(id: string, now: Date): Promise<Stored | null>
  // True when the key matched and the report is gone.
  remove(id: string, deleteHash: Buffer): Promise<boolean>
  purge(now: Date): Promise<number>
}

export const hashKey = (key: string) => createHash('sha256').update(key).digest()

export function postgresStore(sql: Sql): Store {
  return {
    async put(id, body, deleteHash, expiresAt) {
      await sql`insert into tm_reports (id, body, delete_hash, expires_at) values (${id}, ${body}, ${deleteHash}, ${expiresAt})`
    },
    async get(id, now) {
      const rows = await sql<{ body: string; expires_at: Date }[]>`select body, expires_at from tm_reports where id = ${id} and expires_at > ${now}`
      return rows[0] ? { body: rows[0].body, expiresAt: rows[0].expires_at } : null
    },
    async remove(id, deleteHash) {
      // Compared in the database by equality on a 32-byte hash of a 32-byte
      // random key: a timing difference reveals nothing usable.
      const rows = await sql`delete from tm_reports where id = ${id} and delete_hash = ${deleteHash} returning id`
      return rows.length > 0
    },
    async purge(now) {
      const rows = await sql`delete from tm_reports where expires_at <= ${now} returning id`
      return rows.length
    },
  }
}

export function memoryStore(): Store {
  const rows = new Map<string, Stored & { deleteHash: Buffer }>()
  return {
    async put(id, body, deleteHash, expiresAt) {
      if (rows.has(id)) throw new Error('duplicate id')
      rows.set(id, { body, deleteHash, expiresAt })
    },
    async get(id, now) {
      const r = rows.get(id)
      return r && r.expiresAt > now ? { body: r.body, expiresAt: r.expiresAt } : null
    },
    async remove(id, deleteHash) {
      const r = rows.get(id)
      if (!r || !timingSafeEqual(r.deleteHash, deleteHash)) return false
      return rows.delete(id)
    },
    async purge(now) {
      let n = 0
      for (const [id, r] of rows) if (r.expiresAt <= now && rows.delete(id)) n++
      return n
    },
  }
}
