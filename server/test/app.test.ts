import { describe, expect, it } from 'vitest'
import { Miner, diff, forSharing } from '@tidemark/core'
import { createApp } from '../src/app.ts'
import { memoryStore } from '../src/store.ts'

const ORIGIN = 'https://tidemark.example'

function setup() {
  let t = Date.UTC(2026, 11, 12)
  const app = createApp({ store: memoryStore(), allowedOrigins: [ORIGIN], sharesPerHour: 3, ttlMs: 7 * 86_400_000, now: () => t })
  return { app, advance: (ms: number) => (t += ms) }
}

function report() {
  const m = new Miner()
  for (let i = 0; i < 20; i++) m.add(`2026-12-12T10:0${i % 10}:00Z INFO user ${i} logged in`, 0)
  for (let i = 0; i < 20; i++) m.add(`2026-12-12T11:0${i % 10}:00Z ERROR account for user ${i} was locked after failed logins`, 1)
  return forSharing(diff(m), { examples: true })
}

const post = (app: ReturnType<typeof setup>['app'], body: unknown, headers: Record<string, string> = {}) =>
  app.request('/api/reports', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'X-Forwarded-For': '1.2.3.4', ...headers },
  })

describe('sharing a report', () => {
  it('stores a report, serves it back, and lets the key holder delete it', async () => {
    const { app } = setup()
    const res = await post(app, report())
    expect(res.status).toBe(201)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
    const { id, deleteKey } = (await res.json()) as { id: string; deleteKey: string }
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/)

    const got = await app.request(`/api/reports/${id}`)
    expect(got.status).toBe(200)
    const body = (await got.json()) as { report: { patterns: { template: string }[] } }
    expect(body.report.patterns.map((p) => p.template)).toContain('account for user <NUM> was locked after failed logins')

    const wrong = await app.request(`/api/reports/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${'A'.repeat(43)}` } })
    expect(wrong.status).toBe(403)
    const del = await app.request(`/api/reports/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${deleteKey}` } })
    expect(del.status).toBe(204)
    expect((await app.request(`/api/reports/${id}`)).status).toBe(404)
  })

  it('forgets a report after seven days', async () => {
    const { app, advance } = setup()
    const { id } = (await (await post(app, report())).json()) as { id: string }
    advance(7 * 86_400_000 - 1)
    expect((await app.request(`/api/reports/${id}`)).status).toBe(200)
    advance(1)
    expect((await app.request(`/api/reports/${id}`)).status).toBe(404)
  })

  it('never stores the kept log lines, even when a client sends them', async () => {
    const { app } = setup()
    const r = report()
    r.patterns[0]!.lines = [['password=hunter2'], ['password=hunter2']]
    const { id } = (await (await post(app, r)).json()) as { id: string }
    const text = await (await app.request(`/api/reports/${id}`)).text()
    expect(text).not.toContain('hunter2')
  })

  it('refuses what is not a report, other sites, other content types and big bodies', async () => {
    const { app } = setup()
    expect((await post(app, '{nope')).status).toBe(400)
    expect((await post(app, { version: 1 })).status).toBe(400)
    expect((await post(app, report(), { Origin: 'https://evil.example' })).status).toBe(403)
    expect((await post(app, report(), { 'Content-Type': 'text/plain' })).status).toBe(415)
    expect((await post(app, 'x'.repeat(2_100_000))).status).toBe(413)
    const preflight = await app.request('/api/reports', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } })
    expect(preflight.status).toBe(403)
  })

  it('limits shares per client per hour, using the address the proxy added', async () => {
    const { app, advance } = setup()
    for (let i = 0; i < 3; i++) expect((await post(app, report(), { 'X-Forwarded-For': `9.9.9.${i}, 1.2.3.4` })).status).toBe(201)
    expect((await post(app, report(), { 'X-Forwarded-For': '8.8.8.8, 1.2.3.4' })).status).toBe(429)
    advance(3600_000)
    expect((await post(app, report())).status).toBe(201)
  })

  it('answers unknown and malformed ids with 404 and sets the safety headers', async () => {
    const { app } = setup()
    const res = await app.request('/api/reports/../../etc')
    expect(res.status).toBe(404)
    expect((await app.request(`/api/reports/${'a'.repeat(22)}`)).status).toBe(404)
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'none'")
  })
})
