import { serve } from '@hono/node-server'
import postgres from 'postgres'
import { createApp } from './app.ts'
import { postgresStore } from './store.ts'

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set. See docs/DEPLOY.md for the role it should use.')
  process.exit(1)
}

const sql = postgres(url, { max: 4, idle_timeout: 30, connect_timeout: 15, prepare: false, onnotice: () => {} })
const store = postgresStore(sql)

const app = createApp({
  store,
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  sharesPerHour: Number(process.env.SHARES_PER_HOUR ?? 30),
  ttlMs: 7 * 24 * 3600_000,
})

// Expired reports are already invisible; this removes them.
async function purge() {
  try {
    const n = await store.purge(new Date())
    if (n) console.log(JSON.stringify({ level: 'info', msg: 'purged expired reports', count: n }))
  } catch (e) {
    console.error(JSON.stringify({ level: 'warn', msg: 'purge failed', err: (e as Error).message }))
  }
}
void purge()
setInterval(purge, 3600_000).unref()

const port = Number(process.env.PORT ?? 8793)
const host = process.env.HOST ?? (process.env.PORT ? '0.0.0.0' : '127.0.0.1')
const server = serve({ fetch: app.fetch, port, hostname: host }, () => {
  console.log(JSON.stringify({ level: 'info', msg: 'listening', url: `http://${host}:${port}` }))
})

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, () => {
    server.close()
    void sql.end({ timeout: 5 }).then(() => process.exit(0))
  })
}
