import { randomBytes } from 'node:crypto'
import { Hono } from 'hono'
import type { Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { checkReport, ReportError, SHARE_LIMITS } from '@tidemark/core'
import { hashKey, type Store } from './store.ts'

export interface Config {
  store: Store
  // Origins allowed to call the API from a browser.
  allowedOrigins: string[]
  sharesPerHour: number
  // How long a shared report lives.
  ttlMs: number
  now?: () => number
}

const ID = /^[A-Za-z0-9_-]{22}$/
const KEY = /^[A-Za-z0-9_-]{43}$/

export function createApp(cfg: Config) {
  const app = new Hono()
  const now = cfg.now ?? Date.now
  const limiter = new WindowLimiter(cfg.sharesPerHour, 3600_000, now)

  app.use('*', async (c, next) => {
    await next()
    const h = c.res.headers
    h.set('X-Content-Type-Options', 'nosniff')
    h.set('Referrer-Policy', 'no-referrer')
    h.set('X-Frame-Options', 'DENY')
    h.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
  })

  // CORS for the hosted web app only. Preflights from other origins are refused.
  app.use('/api/*', async (c, next) => {
    const origin = c.req.header('Origin')
    const allowed = origin !== undefined && cfg.allowedOrigins.includes(origin)
    if (c.req.method === 'OPTIONS') {
      if (!allowed) return c.body(null, 403)
      return c.body(null, 204, {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST, GET, DELETE',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      })
    }
    await next()
    if (allowed) {
      c.res.headers.set('Access-Control-Allow-Origin', origin)
      c.res.headers.append('Vary', 'Origin')
    }
  })

  app.get('/api/health', (c) => c.json({ ok: true }))

  app.post(
    '/api/reports',
    bodyLimit({ maxSize: SHARE_LIMITS.bytes, onError: (c) => c.json({ error: 'A shared report can be at most 2 MB. Leave the example lines out, or compare a shorter stretch.' }, 413) }),
    async (c) => {
      if (!c.req.header('Content-Type')?.startsWith('application/json')) return c.json({ error: 'Send JSON.' }, 415)
      // Browsers on other sites get no CORS headers, but a simple POST would
      // still be stored; refuse it here.
      const origin = c.req.header('Origin')
      if (origin && !cfg.allowedOrigins.includes(origin)) return c.json({ error: 'This site may not share reports.' }, 403)

      let report
      try {
        report = checkReport(await c.req.json())
      } catch (e) {
        if (e instanceof ReportError) return c.json({ error: `This is not a Tidemark report: ${e.message}.` }, 400)
        return c.json({ error: 'The request body is not valid JSON.' }, 400)
      }
      if (limiter.take(clientIp(c)) < 0) {
        return c.json({ error: `Sharing is limited to ${cfg.sharesPerHour} reports an hour. Try again later.` }, 429, { 'Retry-After': '600' })
      }

      const id = randomBytes(16).toString('base64url')
      const deleteKey = randomBytes(32).toString('base64url')
      const expiresAt = new Date(now() + cfg.ttlMs)
      await cfg.store.put(id, JSON.stringify(report), hashKey(deleteKey), expiresAt)
      return c.json({ id, deleteKey, expiresAt: expiresAt.toISOString() }, 201, { 'Cache-Control': 'no-store' })
    },
  )

  app.get('/api/reports/:id', async (c) => {
    const id = c.req.param('id')
    if (!ID.test(id)) return c.json({ error: 'No shared report has this link.' }, 404)
    const row = await cfg.store.get(id, new Date(now()))
    if (!row) return c.json({ error: 'This shared report has expired or was deleted.' }, 404)
    return c.body(`{"expiresAt":${JSON.stringify(row.expiresAt.toISOString())},"report":${row.body}}`, 200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, max-age=300',
    })
  })

  app.delete('/api/reports/:id', async (c) => {
    const id = c.req.param('id')
    const key = /^Bearer (.+)$/.exec(c.req.header('Authorization') ?? '')?.[1] ?? ''
    if (!ID.test(id) || !KEY.test(key)) return c.json({ error: 'The link or delete key is not right.' }, 403)
    const gone = await cfg.store.remove(id, hashKey(key))
    return gone ? c.body(null, 204) : c.json({ error: 'The link or delete key is not right.' }, 403)
  })

  app.all('*', (c) => c.json({ error: 'Not found.' }, 404))

  app.onError((e, c) => {
    console.error(JSON.stringify({ level: 'error', msg: 'request failed', path: c.req.path, err: e.message }))
    return c.json({ error: 'The server could not do that just now. Try again in a minute.' }, 500)
  })
  return app
}

// The address Render's edge saw. The first X-Forwarded-For entry is whatever
// the client claims, so it is never used.
export function clientIp(c: Context): string {
  const tci = c.req.header('True-Client-IP')
  if (tci) return tci.trim()
  const xff = c.req.header('X-Forwarded-For')
  if (xff) return xff.split(',').at(-1)!.trim()
  return (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming?.socket?.remoteAddress ?? 'local'
}

export class WindowLimiter {
  private readonly hits = new Map<string, { start: number; n: number }>()
  private readonly max: number
  private readonly windowMs: number
  private readonly now: () => number
  constructor(max: number, windowMs: number, now: () => number) {
    this.max = max
    this.windowMs = windowMs
    this.now = now
  }

  // Takes one from the client's allowance; negative means refused.
  take(key: string): number {
    const t = this.now()
    let h = this.hits.get(key)
    if (!h || t - h.start >= this.windowMs) {
      h = { start: t, n: 0 }
      this.hits.set(key, h)
    }
    if (this.hits.size > 10_000) for (const [k, v] of this.hits) if (t - v.start >= this.windowMs) this.hits.delete(k)
    h.n++
    return this.max - h.n
  }
}
