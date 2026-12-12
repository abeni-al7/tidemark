// One log line in, its time, level and message out. Three shapes are read:
// JSON objects (one per line), logfmt (key=value pairs) and plain text with an
// optional leading timestamp and level word.

export type Level = 'error' | 'warn' | 'info' | 'debug' | 'other'

export interface Parsed {
  // Milliseconds since the epoch, or null when the line carries no time.
  time: number | null
  level: Level
  // The text that patterns are mined from. For structured lines this is the
  // message followed by the other fields as key=value, sorted by key.
  message: string
}

const MESSAGE_KEYS = ['msg', 'message', 'log', 'event', 'text', 'body']
const LEVEL_KEYS = ['level', 'lvl', 'severity', 'log.level', 'loglevel', 'severity_text', 'levelname']
const TIME_KEYS = ['time', 'ts', 'timestamp', '@timestamp', 'datetime', 'date', 't', 'asctime']
const SKIP = new Set([...MESSAGE_KEYS, ...LEVEL_KEYS, ...TIME_KEYS])
const MAX_FIELDS = 24

export function parseLine(line: string): Parsed {
  const text = line.trim()
  if (text.startsWith('{') && text.endsWith('}')) {
    const json = parseJson(text)
    if (json) return fromJson(json)
  }
  const logfmt = parseLogfmt(text)
  if (logfmt) return fromFields(logfmt)
  return fromPlain(text)
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(text)
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function fromJson(obj: Record<string, unknown>): Parsed {
  // One level of nesting is flattened ("http": {"status": 503} becomes http.status).
  let nested = false
  for (const k in obj) {
    const v = obj[k]
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      nested = true
      break
    }
  }
  if (!nested) return fromFields(obj)
  const flat: Record<string, unknown> = Object.create(null)
  for (const [k, v] of Object.entries(obj)) {
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      for (const [k2, v2] of Object.entries(v as Record<string, unknown>)) flat[`${k}.${k2}`] = v2
    } else flat[k] = v
  }
  return fromFields(flat)
}

function fromFields(fields: Record<string, unknown>): Parsed {
  const pick = (keys: string[]) => {
    for (const k of keys) if (k in fields) return fields[k]
    return undefined
  }
  const rawMessage = pick(MESSAGE_KEYS)
  let message = typeof rawMessage === 'string' ? rawMessage : rawMessage === undefined ? '' : String(rawMessage)
  let extra = 0
  // Fields keep the order the logger wrote them in, which is the same on every line.
  for (const k in fields) {
    if (SKIP.has(k) || extra >= MAX_FIELDS) continue
    const v = fields[k]
    if (v === null || v === undefined || typeof v === 'object') continue
    message = message ? `${message} ${k}=${v}` : `${k}=${v}`
    extra++
  }
  return { time: toTime(pick(TIME_KEYS)), level: toLevel(pick(LEVEL_KEYS)), message }
}

// logfmt: at least two key=value pairs and a msg or level key. Values may be quoted.
const PAIR = /([A-Za-z_][\w.\-]*)=("(?:[^"\\]|\\.)*"|\S*)/g

function parseLogfmt(text: string): Record<string, unknown> | null {
  if (!text.includes('=')) return null
  // Keys come from the log text: no prototype, so "__proto__" is just a key.
  const fields: Record<string, unknown> = Object.create(null)
  let size = 0
  let covered = 0
  for (const m of text.matchAll(PAIR)) {
    const raw = m[2]!
    if (!(m[1]! in fields)) size++
    fields[m[1]!] = raw.startsWith('"') ? raw.slice(1, -1).replace(/\\"/g, '"') : raw
    covered += m[0].length
  }
  const keyed = ['msg', 'message', 'level', 'lvl'].some((k) => k in fields)
  // Mostly pairs, not prose that happens to contain an equals sign.
  return size >= 2 && keyed && covered >= text.replace(/\s+/g, '').length * 0.6 ? fields : null
}

// Plain text: a timestamp at the start (in one of the common shapes), then an
// optional level word, then the message.
const LEADING_TIMES: RegExp[] = [
  // 2026-12-12T08:51:40.123Z, 2026-12-12 08:51:40,123 +0000
  /^\[?(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2}| ?UTC)?)\]?\s*/,
  // [12/Dec/2026:08:51:40 +0000] (common log format, after the client address)
  /^(?:\S+ \S+ \S+ )?\[(\d{2}\/[A-Z][a-z]{2}\/\d{4}:\d{2}:\d{2}:\d{2} [+-]\d{4})\]\s*/,
  // Dec 12 08:51:40 (syslog; no year)
  /^([A-Z][a-z]{2} +\d{1,2} \d{2}:\d{2}:\d{2})\s*/,
]
const LEVEL_WORD = /^\[?(TRACE|DEBUG|INFO|NOTICE|WARN|WARNING|ERROR|ERR|FATAL|CRIT|CRITICAL|PANIC|SEVERE|EMERG|ALERT|trace|debug|info|warn|warning|error|fatal|critical)\]?:?\s+/

function fromPlain(text: string): Parsed {
  let rest = text
  let time: number | null = null
  for (const re of LEADING_TIMES) {
    const m = re.exec(rest)
    if (!m) continue
    time = parseTimeText(m[1]!)
    // The common log format keeps the client address in the message.
    rest = re === LEADING_TIMES[1] ? rest.replace(`[${m[1]}]`, '').replace(/\s{2,}/, ' ').trim() : rest.slice(m[0].length)
    break
  }
  let level: Level = 'other'
  const lm = LEVEL_WORD.exec(rest)
  if (lm) {
    level = toLevel(lm[1])
    rest = rest.slice(lm[0].length)
  } else {
    const inner = /\b(ERROR|WARN(?:ING)?|FATAL|CRITICAL)\b/.exec(rest.slice(0, 80))
    if (inner) level = toLevel(inner[1])
  }
  return { time, level, message: rest }
}

const MONTHS: Record<string, number> = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 }

const PLAIN_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/

export function parseTimeText(s: string): number | null {
  if (PLAIN_ISO.test(s)) {
    const t = Date.parse(s)
    return Number.isNaN(t) ? null : t
  }
  const clf = /^(\d{2})\/([A-Z][a-z]{2})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/.exec(s)
  if (clf) {
    const [, d, mon, y, h, mi, se, sign, oh, om] = clf
    const utc = Date.UTC(Number(y), MONTHS[mon!] ?? 0, Number(d), Number(h), Number(mi), Number(se))
    const offset = (Number(oh) * 60 + Number(om)) * 60_000 * (sign === '+' ? 1 : -1)
    return utc - offset
  }
  const syslog = /^([A-Z][a-z]{2}) +(\d{1,2}) (\d{2}):(\d{2}):(\d{2})$/.exec(s)
  if (syslog) {
    // No year in syslog; any fixed year keeps differences right within a file.
    const [, mon, d, h, mi, se] = syslog
    return Date.UTC(2000, MONTHS[mon!] ?? 0, Number(d), Number(h), Number(mi), Number(se))
  }
  const iso = s.replace(',', '.').replace(' UTC', 'Z').replace(/ ([+-]\d{2}):?(\d{2})$/, '$1:$2').replace(' ', 'T')
  const t = Date.parse(/(Z|[+-]\d{2}:\d{2})$/.test(iso) ? iso : `${iso}Z`)
  return Number.isNaN(t) ? null : t
}

function toTime(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) {
    // Seconds, milliseconds, microseconds or nanoseconds since the epoch.
    if (v > 1e17) return v / 1e6
    if (v > 1e14) return v / 1e3
    if (v > 1e11) return v
    return v * 1000
  }
  if (typeof v === 'string') {
    if (/^\d+(\.\d+)?$/.test(v)) return toTime(Number(v))
    return parseTimeText(v.trim())
  }
  return null
}

export function toLevel(v: unknown): Level {
  if (typeof v === 'number') {
    // pino and bunyan: 10 trace, 20 debug, 30 info, 40 warn, 50 error, 60 fatal.
    if (v >= 50) return 'error'
    if (v >= 40) return 'warn'
    if (v >= 30) return 'info'
    return 'debug'
  }
  if (typeof v !== 'string') return 'other'
  const s = v.toLowerCase()
  if (/^(err|error|fatal|crit|critical|panic|severe|emerg|alert)/.test(s)) return 'error'
  if (s.startsWith('warn')) return 'warn'
  if (s === 'info' || s === 'notice' || s === 'information') return 'info'
  if (s === 'debug' || s === 'trace') return 'debug'
  return 'other'
}
