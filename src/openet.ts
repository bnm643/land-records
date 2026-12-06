/** OpenET annual evapotranspiration.
 * The raster API is free with a registered key and is called only from the
 * Pages Function. This module plans the request and reads the response.
 * It never sees the key.
 */

export const OPENET_POINT = 'https://openet-api.org/raster/timeseries/point'
export const OPENET_POLYGON = 'https://openet-api.org/raster/timeseries/polygon'
export const OPENET_SOURCE = 'OpenET Ensemble'
/** Stay under the API's 50,000-acre query cap. */
export const OPENET_MAX_ACRES = 20_000
export const OPENET_MAX_VERTICES = 60

export interface OpenEtRequest {
  lng: number
  lat: number
  ring?: number[][] | null
  acres?: number | null
  /** Place-of-use id used only as a cache key. Never the API key. */
  placeId?: string | null
}

export interface OpenEtResult {
  available: boolean
  reason?: 'unconfigured' | 'upstream' | 'empty' | 'rejected' | 'busy'
  year?: number
  inches?: number
  acreFeet?: number | null
  acres?: number | null
  months?: number
  method?: 'field' | 'point'
  source?: string
}

export interface OpenEtPlan {
  url: string
  body: Record<string, unknown>
  year: number
  acres: number | null
  method: 'field' | 'point'
}

/** Latest complete calendar year. December of the current year is still open. */
export function recentEtYear(now: Date): number {
  return now.getUTCFullYear() - 1
}

export function mmToInches(mm: number): number {
  return mm / 25.4
}

export function acreFeetFromInches(inches: number, acres: number): number {
  return (inches / 12) * acres
}

/** Planar acres of an outer ring. Enough to turn a depth into acre-feet. */
export function ringAcres(ring: number[][]): number {
  if (ring.length < 3) return 0
  const lat = ring.reduce((sum, pair) => sum + pair[1], 0) / ring.length
  const mLat = 111_320
  const mLon = 111_320 * Math.cos(lat * Math.PI / 180)
  let sum = 0
  for (let i = 0; i < ring.length; i += 1) {
    const next = ring[(i + 1) % ring.length]
    sum += ring[i][0] * mLon * next[1] * mLat - next[0] * mLon * ring[i][1] * mLat
  }
  return Math.abs(sum) / 2 / 4046.8564224
}

function finitePair(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length < 2) return null
  const lng = Number(value[0])
  const lat = Number(value[1])
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
  if (Math.abs(lng) > 180 || Math.abs(lat) > 90) return null
  return [lng, lat]
}

export function cleanRing(ring: unknown): number[][] | null {
  if (!Array.isArray(ring)) return null
  const points = ring.map(finitePair).filter((pair): pair is [number, number] => !!pair)
  if (points.length < 3 || points.length > OPENET_MAX_VERTICES) return null
  return points
}

export function parseOpenEtRequest(body: unknown): OpenEtRequest | null {
  if (!body || typeof body !== 'object') return null
  const record = body as Record<string, unknown>
  const lng = Number(record.lng)
  const lat = Number(record.lat)
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
  if (Math.abs(lng) > 180 || Math.abs(lat) > 90) return null
  const acresRaw = record.acres
  const acres = acresRaw == null || acresRaw === '' ? null : Number(acresRaw)
  if (acres != null && (!Number.isFinite(acres) || acres < 0 || acres > 1_000_000)) return null
  const ring = record.ring == null ? null : cleanRing(record.ring)
  if (record.ring != null && !ring) return null
  const placeId = typeof record.placeId === 'string' ? record.placeId : null
  return { lng, lat, ring, acres, placeId }
}

export function outerRing(geometry: { type?: string; coordinates?: unknown } | null | undefined): number[][] | null {
  if (!geometry) return null
  const rings = geometry.type === 'Polygon'
    ? (geometry.coordinates as number[][][] | undefined)
    : geometry.type === 'MultiPolygon'
      ? (geometry.coordinates as number[][][][] | undefined)?.[0]
      : null
  return cleanRing(rings?.[0])
}

export function positiveAcres(value: unknown): number | null {
  const acres = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  if (!Number.isFinite(acres) || acres <= 0 || acres > 1_000_000) return null
  return acres
}

function usableAcres(request: OpenEtRequest, ring: number[][] | null): number | null {
  if (request.acres != null && request.acres > 0) return request.acres
  if (!ring) return null
  const computed = ringAcres(ring)
  return computed > 0 ? computed : null
}

export function planOpenEt(request: OpenEtRequest, key: string | undefined, now = new Date()):
  | { kind: 'result'; result: OpenEtResult }
  | { kind: 'fetch'; plan: OpenEtPlan } {
  if (!key?.trim()) return { kind: 'result', result: { available: false, reason: 'unconfigured' } }
  const year = recentEtYear(now)
  const ring = request.ring ? cleanRing(request.ring) : null
  const measured = usableAcres(request, ring)
  const acres = measured != null && measured <= OPENET_MAX_ACRES ? measured : null
  const field = !!ring && (measured == null || measured <= OPENET_MAX_ACRES)
  const dateRange = [`${year}-01-01`, `${year}-12-31`]
  const shared = {
    date_range: dateRange,
    interval: 'monthly',
    model: 'Ensemble',
    variable: 'ET',
    reference_et: 'gridMET',
    units: 'mm',
    file_format: 'JSON',
  }
  if (field && ring) {
    const open = ring.length > 1
      && ring[0][0] === ring[ring.length - 1][0]
      && ring[0][1] === ring[ring.length - 1][1]
      ? ring.slice(0, -1)
      : ring
    const geometry: number[] = []
    for (const pair of open) geometry.push(pair[0], pair[1])
    return {
      kind: 'fetch',
      plan: {
        url: OPENET_POLYGON,
        body: { ...shared, geometry, reducer: 'mean' },
        year,
        acres,
        method: 'field',
      },
    }
  }
  return {
    kind: 'fetch',
    plan: {
      url: OPENET_POINT,
      body: { ...shared, geometry: [request.lng, request.lat] },
      year,
      acres,
      method: 'point',
    },
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function monthOf(value: unknown): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}/.test(value)
}

function etNumber(record: Record<string, unknown>): number | null {
  for (const key of ['et', 'ET', 'value', 'mean', 'Value']) {
    const raw = record[key]
    const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN
    if (Number.isFinite(n)) return n
  }
  return null
}

const DATE_KEYS = ['time', 'date', 'datetime', 'Time', 'Date']

function rowsOf(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload
  const record = asRecord(payload)
  if (!record) return []
  for (const key of ['data', 'timeseries', 'features', 'results', 'items']) {
    if (Array.isArray(record[key])) return record[key]
  }
  return []
}

/** Monthly ET depths in millimeters. An error payload sums to nothing. */
export function monthlyMillimeters(payload: unknown): number[] {
  const values: number[] = []
  for (const row of rowsOf(payload)) {
    const record = asRecord(row)
    if (!record) continue
    if (!DATE_KEYS.some(key => monthOf(record[key]))) continue
    const mm = etNumber(record)
    if (mm == null) continue
    values.push(mm)
  }
  if (values.length) return values
  const record = asRecord(payload)
  if (!record) return []
  const keyed: number[] = []
  for (const [key, value] of Object.entries(record)) {
    if (!monthOf(key) || typeof value !== 'number' || !Number.isFinite(value)) continue
    keyed.push(value)
  }
  return keyed
}

export function completeOpenEt(payload: unknown, plan: OpenEtPlan): OpenEtResult {
  const months = monthlyMillimeters(payload)
  if (!months.length) return { available: false, reason: 'empty' }
  const inches = mmToInches(months.reduce((sum, mm) => sum + mm, 0))
  const acres = plan.acres
  const acreFeet = acres != null && acres > 0 ? acreFeetFromInches(inches, acres) : null
  return {
    available: true,
    year: plan.year,
    inches,
    acreFeet,
    acres,
    months: months.length,
    method: plan.method,
    source: OPENET_SOURCE,
  }
}

export const OPENET_BUTTON = 'Show water use (OpenET)'
export const OPENET_BUSY = 'Water use lookups are busy today, try tomorrow.'
export const OPENET_DAILY_LIMIT_DEFAULT = 50
export const OPENET_IP_DAILY_LIMIT = 10
/** Annual ET for a past calendar year does not change. */
export const OPENET_CACHE_TTL_SECONDS = 60 * 60 * 24 * 365
const COUNTER_TTL_SECONDS = 60 * 60 * 26

export interface KvLike {
  get(key: string): Promise<string | null>
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
}

export function openEtDailyLimit(raw: string | undefined): number {
  if (raw == null || raw.trim() === '') return OPENET_DAILY_LIMIT_DEFAULT
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 1) return OPENET_DAILY_LIMIT_DEFAULT
  return Math.min(Math.floor(n), 100_000)
}

/** Cache key is the place id and year. An unsafe id is not cached. */
export function openEtCacheKey(placeId: string | null | undefined, year: number): string | null {
  if (!placeId) return null
  const id = placeId.trim()
  if (!/^[A-Za-z0-9:._-]{1,96}$/.test(id)) return null
  if (!Number.isInteger(year) || year < 1980 || year > 2100) return null
  return `et:${id}:${year}`
}

export function openEtMessage(result: OpenEtResult): string {
  if (result.available) return formatEt(result)
  if (result.reason === 'busy') return OPENET_BUSY
  if (result.reason === 'upstream' || result.reason === 'empty') return 'Evapotranspiration could not be loaded from OpenET.'
  return ''
}

function counterValue(raw: string | null): number {
  const n = Number(raw || '0')
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/** Counts one upstream call against the global day budget and the per-IP day budget. */
export async function reserveOpenEtCall(
  kv: KvLike,
  day: string,
  ipHash: string,
  dailyLimit: number,
): Promise<'ok' | 'busy'> {
  const globalKey = `et:budget:${day}`
  const ipKey = `et:ip:${ipHash}:${day}`
  const [globalRaw, ipRaw] = await Promise.all([kv.get(globalKey), kv.get(ipKey)])
  if (counterValue(globalRaw) >= dailyLimit) return 'busy'
  if (counterValue(ipRaw) >= OPENET_IP_DAILY_LIMIT) return 'busy'
  await kv.put(globalKey, String(counterValue(globalRaw) + 1), { expirationTtl: COUNTER_TTL_SECONDS })
  await kv.put(ipKey, String(counterValue(ipRaw) + 1), { expirationTtl: COUNTER_TTL_SECONDS })
  return 'ok'
}

function cachedResult(raw: string | null): OpenEtResult | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as OpenEtResult
    if (!parsed || parsed.available !== true || parsed.year == null || parsed.inches == null) return null
    return parsed
  } catch {
    return null
  }
}

/**
 * Cache hit and over-budget returns do not call OpenET.
 * With no KV binding the call still runs, uncached and uncounted.
 */
export async function resolveOpenEt(options: {
  request: OpenEtRequest
  key: string | undefined
  kv?: KvLike | null
  dailyLimit: number
  day: string
  ipHash: string
  now?: Date
  fetchImpl?: typeof fetch
}): Promise<OpenEtResult> {
  const planned = planOpenEt(options.request, options.key, options.now ?? new Date())
  if (planned.kind === 'result') return planned.result
  const cacheKey = openEtCacheKey(options.request.placeId, planned.plan.year)
  const kv = options.kv || null
  if (kv && cacheKey) {
    try {
      const hit = cachedResult(await kv.get(cacheKey))
      if (hit) return hit
    } catch {
      /* A cache read failure still allows the upstream call. */
    }
  }
  if (kv) {
    try {
      if (await reserveOpenEtCall(kv, options.day, options.ipHash, options.dailyLimit) === 'busy') {
        return { available: false, reason: 'busy' }
      }
    } catch {
      /* A counter failure still allows the upstream call. */
    }
  }
  const fetchImpl = options.fetchImpl ?? fetch
  try {
    const upstream = await fetchImpl(planned.plan.url, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        authorization: options.key || '',
        'content-type': 'application/json',
      },
      body: JSON.stringify(planned.plan.body),
      signal: AbortSignal.timeout(20_000),
    })
    if (!upstream.ok) return { available: false, reason: 'upstream' }
    const result = completeOpenEt(await upstream.json(), planned.plan)
    if (kv && cacheKey && result.available) {
      try {
        await kv.put(cacheKey, JSON.stringify(result), { expirationTtl: OPENET_CACHE_TTL_SECONDS })
      } catch {
        /* The answer still returns when the cache write fails. */
      }
    }
    return result
  } catch {
    return { available: false, reason: 'upstream' }
  }
}

export function formatEt(result: OpenEtResult): string {
  if (!result.available || result.year == null || result.inches == null) return ''
  const inches = `${result.inches.toFixed(1)} inches`
  const volume = result.acreFeet == null ? '' : `, ${result.acreFeet.toFixed(1)} acre-feet`
  const partial = result.months != null && result.months < 10 ? ` (${result.months} months)` : ''
  const how = result.method === 'field' ? 'Field mean' : 'Point sample'
  const source = result.source || OPENET_SOURCE
  return `${result.year} evapotranspiration${partial}: ${inches}${volume}. ${how} from ${source}.`
}
