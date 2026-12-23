import {
  MAP_EVENT_NAMES,
  storeFromEnv,
  type EventStore,
  type MapEventName,
  type StoredMapEvent,
} from './eventStore'

export const EVENTS_ALLOWED_ORIGINS = [
  'https://openlandrecords.org',
  'https://www.openlandrecords.org',
] as const

export const OWN_IP_PREFIXES = [
  '2605:59ca:20a5:d608',
  '2605:59c7:a000:18dd',
  '2a09:bac',
] as const

const SESSION_ID_RE = /^[A-Za-z0-9_-]{8,64}$/
const STATE_RE = /^[A-Za-z]{2}$/
const TOKEN_RE = /^[A-Za-z0-9_.:/-]{1,64}$/
const MAX_BODY_BYTES = 2048
const HUMAN_EVENTS = new Set<MapEventName>([
  'search',
  'parcel_click',
  'water_right_click',
  'layer_toggle',
  'map_explore',
])

const BOT_UA_RE =
  /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|headless|phantom|selenium|puppeteer|playwright|curl|wget|python-requests|python-urllib|go-http-client|httpclient|scrapy|aiohttp|libwww|httpunit|nutch|lighthouse|pagespeed|chrome-lighthouse|googlebot|bingbot|yandex|baidu|duckduck|bytespider|gptbot|claudebot|anthropic|ccbot|ahrefs|semrush|mj12bot|dotbot|petalbot|ia_archiver|archive\.org_bot|applebot|linkedinbot|twitterbot|embedly|quora|pinterest|redditbot|whatsapp|telegrambot|discordbot|preview|monitor|scanner|scan\b|nmap|masscan|zgrab|nikto|sqlmap/i

export interface EventCf {
  country?: string
  region?: string
  asn?: number
  asOrganization?: string
  verifiedBotCategory?: string
  botManagement?: { verifiedBot?: boolean; score?: number }
}

export interface IncomingMapEvent {
  event: MapEventName
  sessionId: string
  state: string | null
  layer: string | null
  meta: string | null
}

export interface TrafficSummary {
  windowDays: number
  since: string
  until: string
  excluded: { bots: number; own: number }
  humanSessions: number
  interactiveSessions: number
  events: Record<MapEventName, number>
  searches: number
  parcelClicks: number
  waterRightClicks: number
  layerToggles: number
  mapExplores: number
  topStates: Array<{ key: string; count: number }>
  topLayers: Array<{ key: string; count: number }>
  countries: Array<{ key: string; count: number }>
  asns: Array<{ key: string; count: number }>
  referrers: Array<{ key: string; count: number }>
}

export function isEventsPath(path: string): boolean {
  return path === '/events' || path === '/api/events' || path === '/events/summary' || path === '/api/events/summary'
}

export function isSummaryPath(path: string): boolean {
  return path === '/events/summary' || path === '/api/events/summary'
}

export function allowedEventsOrigin(origin: string | null): string | null {
  if (!origin) return null
  return (EVENTS_ALLOWED_ORIGINS as readonly string[]).includes(origin) ? origin : null
}

export function eventsCorsHeaders(origin: string | null): Headers {
  const headers = new Headers()
  const allowed = allowedEventsOrigin(origin)
  if (allowed) {
    headers.set('Access-Control-Allow-Origin', allowed)
    headers.set('Vary', 'Origin')
  }
  headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  headers.set('Access-Control-Max-Age', '86400')
  return headers
}

function clipToken(value: unknown, pattern: RegExp): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || !pattern.test(trimmed)) return null
  return trimmed
}

export function sanitizeMeta(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim().slice(0, 64)
  if (!trimmed) return null
  if (/@/.test(trimmed) || /\d{1,3}(?:\.\d{1,3}){3}/.test(trimmed)) return null
  if (!TOKEN_RE.test(trimmed)) return null
  return trimmed
}

export function parseMapEvent(input: unknown): { ok: true; event: IncomingMapEvent } | { ok: false; error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'JSON object required' }
  }
  const body = input as Record<string, unknown>
  const event = typeof body.event === 'string' ? body.event : ''
  if (!(MAP_EVENT_NAMES as readonly string[]).includes(event)) {
    return { ok: false, error: 'Unknown event' }
  }
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
  if (!SESSION_ID_RE.test(sessionId)) {
    return { ok: false, error: 'Invalid sessionId' }
  }
  const stateRaw = body.state == null || body.state === '' ? null : clipToken(String(body.state).toUpperCase(), STATE_RE)
  if (body.state != null && body.state !== '' && !stateRaw) {
    return { ok: false, error: 'Invalid state' }
  }
  const layer = body.layer == null || body.layer === '' ? null : clipToken(body.layer, TOKEN_RE)
  if (body.layer != null && body.layer !== '' && !layer) {
    return { ok: false, error: 'Invalid layer' }
  }
  const meta = body.meta == null || body.meta === '' ? null : sanitizeMeta(body.meta)
  if (body.meta != null && body.meta !== '' && !meta) {
    return { ok: false, error: 'Invalid meta' }
  }
  return {
    ok: true,
    event: {
      event: event as MapEventName,
      sessionId,
      state: stateRaw,
      layer,
      meta,
    },
  }
}

export function classifyUserAgent(ua: string | null): { uaClass: string; isBot: boolean } {
  const value = (ua || '').trim()
  if (!value) return { uaClass: 'empty', isBot: true }
  if (/headless|phantom|selenium|puppeteer|playwright/i.test(value)) {
    return { uaClass: 'headless', isBot: true }
  }
  if (BOT_UA_RE.test(value)) return { uaClass: 'bot', isBot: true }
  return { uaClass: 'browser', isBot: false }
}

export function normalizeIp(ip: string | null | undefined): string {
  return String(ip || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
}

export function isOwnIp(ip: string | null | undefined): boolean {
  const normalized = normalizeIp(ip)
  if (!normalized) return false
  return OWN_IP_PREFIXES.some(prefix => {
    if (!normalized.startsWith(prefix)) return false
    const next = normalized[prefix.length]
    return next === undefined || next === ':' || /[0-9a-f.]/.test(next)
  })
}

export function referrerHost(referrer: string | null): string | null {
  if (!referrer) return null
  try {
    const host = new URL(referrer).hostname.toLowerCase()
    return host || null
  } catch {
    return clipToken(referrer, TOKEN_RE)
  }
}

function clientIp(request: Request): string | null {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || null
}

function cfOf(request: Request): EventCf {
  return ((request as Request & { cf?: EventCf }).cf || {}) as EventCf
}

export function tagRequest(request: Request): {
  country: string | null
  region: string | null
  asn: number | null
  asOrg: string | null
  referrer: string | null
  uaClass: string
  isBot: boolean
  isOwn: boolean
} {
  const cf = cfOf(request)
  const ua = classifyUserAgent(request.headers.get('User-Agent'))
  const verifiedBot = Boolean(cf.botManagement?.verifiedBot || cf.verifiedBotCategory)
  return {
    country: cf.country ? String(cf.country).slice(0, 8) : null,
    region: cf.region ? String(cf.region).slice(0, 64) : null,
    asn: typeof cf.asn === 'number' && Number.isFinite(cf.asn) ? cf.asn : null,
    asOrg: cf.asOrganization ? String(cf.asOrganization).slice(0, 80) : null,
    referrer: referrerHost(request.headers.get('Referer') || request.headers.get('Referrer')),
    uaClass: verifiedBot ? 'bot' : ua.uaClass,
    isBot: ua.isBot || verifiedBot,
    isOwn: isOwnIp(clientIp(request)),
  }
}

function jsonWithCors(body: unknown, status: number, origin: string | null): Response {
  const headers = eventsCorsHeaders(origin)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  headers.set('Cache-Control', 'no-store')
  return new Response(JSON.stringify(body), { status, headers })
}

function emptyWithCors(status: number, origin: string | null): Response {
  const headers = eventsCorsHeaders(origin)
  headers.set('Cache-Control', 'no-store')
  return new Response(null, { status, headers })
}

async function readJsonBody(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; error: string; status: number }> {
  const length = Number(request.headers.get('Content-Length') || '0')
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) {
    return { ok: false, error: 'Payload too large', status: 413 }
  }
  const text = await request.text()
  if (text.length > MAX_BODY_BYTES) return { ok: false, error: 'Payload too large', status: 413 }
  if (!text.trim()) return { ok: false, error: 'Empty body', status: 400 }
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch {
    return { ok: false, error: 'Invalid JSON', status: 400 }
  }
}

function topCounts(values: Array<string | null | undefined>, limit = 8): Array<{ key: string; count: number }> {
  const counts = new Map<string, number>()
  for (const value of values) {
    const key = (value || '').trim()
    if (!key) continue
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([key, count]) => ({ key, count }))
}

export function aggregateTraffic(rows: StoredMapEvent[], windowDays: number, now = Date.now()): TrafficSummary {
  const until = new Date(now)
  const since = new Date(now - windowDays * 24 * 60 * 60 * 1000)
  let bots = 0
  let own = 0
  const kept: StoredMapEvent[] = []
  for (const row of rows) {
    if (row.isOwn) {
      own += 1
      continue
    }
    if (row.isBot) {
      bots += 1
      continue
    }
    kept.push(row)
  }

  const events = Object.fromEntries(MAP_EVENT_NAMES.map(name => [name, 0])) as Record<MapEventName, number>
  const sessions = new Set<string>()
  const interactive = new Set<string>()
  for (const row of kept) {
    events[row.event] = (events[row.event] || 0) + 1
    sessions.add(row.sessionId)
    if (HUMAN_EVENTS.has(row.event)) interactive.add(row.sessionId)
  }

  return {
    windowDays,
    since: since.toISOString(),
    until: until.toISOString(),
    excluded: { bots, own },
    humanSessions: sessions.size,
    interactiveSessions: interactive.size,
    events,
    searches: events.search,
    parcelClicks: events.parcel_click,
    waterRightClicks: events.water_right_click,
    layerToggles: events.layer_toggle,
    mapExplores: events.map_explore,
    topStates: topCounts(kept.map(row => row.state)),
    topLayers: topCounts(kept.map(row => row.layer)),
    countries: topCounts(kept.map(row => row.country)),
    asns: topCounts(kept.map(row => (row.asn == null ? row.asOrg : `${row.asn}${row.asOrg ? ` ${row.asOrg}` : ''}`))),
    referrers: topCounts(kept.map(row => row.referrer)),
  }
}

export function formatTrafficSummary(summary: TrafficSummary): string {
  const lines = [
    `Open Land Records map traffic (${summary.windowDays}d)`,
    `Window: ${summary.since} → ${summary.until}`,
    `Human sessions: ${summary.humanSessions} (${summary.interactiveSessions} with a map interaction)`,
    `Searches: ${summary.searches}  Parcel clicks: ${summary.parcelClicks}  Water-right clicks: ${summary.waterRightClicks}`,
    `Layer toggles: ${summary.layerToggles}  Map explores: ${summary.mapExplores}`,
    `Excluded: ${summary.excluded.bots} bot events, ${summary.excluded.own} own-network events`,
    `Top states: ${summary.topStates.map(item => `${item.key} ${item.count}`).join(', ') || 'none'}`,
    `Top layers: ${summary.topLayers.map(item => `${item.key} ${item.count}`).join(', ') || 'none'}`,
    `Countries: ${summary.countries.map(item => `${item.key} ${item.count}`).join(', ') || 'none'}`,
    `ASNs: ${summary.asns.map(item => `${item.key} ${item.count}`).join(', ') || 'none'}`,
    `Referrers: ${summary.referrers.map(item => `${item.key} ${item.count}`).join(', ') || 'none'}`,
  ]
  return lines.join('\n')
}

function authorized(request: Request, token: string | undefined): boolean {
  if (!token) return false
  const header = request.headers.get('Authorization') || ''
  return header === `Bearer ${token}`
}

function parseDays(url: URL): number {
  const raw = Number(url.searchParams.get('days') || '1')
  if (!Number.isFinite(raw)) return 1
  return Math.min(30, Math.max(1, Math.round(raw)))
}

export interface EventsEnv {
  MAP_EVENTS?: D1Database
  EVENTS_ADMIN_TOKEN?: string
}

export interface EventsDeps {
  eventStore?: EventStore
  now?: () => number
}

export async function handleEventsRequest(
  request: Request,
  env: EventsEnv,
  deps: EventsDeps,
  path: string,
): Promise<Response> {
  const origin = request.headers.get('Origin')
  if (request.method === 'OPTIONS') {
    if (origin && !allowedEventsOrigin(origin)) return emptyWithCors(403, origin)
    return emptyWithCors(204, origin)
  }

  if (isSummaryPath(path)) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonWithCors({ error: 'Method not allowed' }, 405, origin)
    }
    if (!authorized(request, env.EVENTS_ADMIN_TOKEN)) {
      return jsonWithCors({ error: 'Unauthorized' }, 401, origin)
    }
    const store = deps.eventStore || storeFromEnv(env.MAP_EVENTS)
    if (!store) return jsonWithCors({ error: 'Event store is not bound' }, 503, origin)
    const days = parseDays(new URL(request.url))
    const now = deps.now ? deps.now() : Date.now()
    const rows = await store.listSince(now - days * 24 * 60 * 60 * 1000)
    const summary = aggregateTraffic(rows, days, now)
    if (request.method === 'HEAD') return emptyWithCors(200, origin)
    const accept = request.headers.get('Accept') || ''
    if (accept.includes('text/plain') && !accept.includes('application/json')) {
      const headers = eventsCorsHeaders(origin)
      headers.set('Content-Type', 'text/plain; charset=utf-8')
      headers.set('Cache-Control', 'no-store')
      return new Response(formatTrafficSummary(summary), { status: 200, headers })
    }
    return jsonWithCors(summary, 200, origin)
  }

  if (request.method !== 'POST') return jsonWithCors({ error: 'Method not allowed' }, 405, origin)
  if (origin && !allowedEventsOrigin(origin)) return jsonWithCors({ error: 'Origin not allowed' }, 403, origin)

  const parsedBody = await readJsonBody(request)
  if (!parsedBody.ok) return jsonWithCors({ error: parsedBody.error }, parsedBody.status, origin)
  const parsed = parseMapEvent(parsedBody.value)
  if (!parsed.ok) return jsonWithCors({ error: parsed.error }, 400, origin)

  const store = deps.eventStore || storeFromEnv(env.MAP_EVENTS)
  if (store) {
    const tags = tagRequest(request)
    const now = deps.now ? deps.now() : Date.now()
    await store.insert({
      ts: now,
      event: parsed.event.event,
      sessionId: parsed.event.sessionId,
      state: parsed.event.state,
      layer: parsed.event.layer,
      meta: parsed.event.meta,
      ...tags,
    })
  }
  return emptyWithCors(204, origin)
}
