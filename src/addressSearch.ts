/**
 * Street-address search for the unified search box.
 *
 * Primary source: the ArcGIS World Geocoder (keyless for search, CORS-open).
 * Fallback: our own /api/geocode proxy, which asks the US Census geocoder from the server
 * because the Census host sends no CORS headers.
 */

export type AddressKind = 'address' | 'street' | 'place' | 'landmark'

export interface AddressHit {
  label: string
  lat: number
  lon: number
  kind: AddressKind
  /** Map zoom that frames the match: parcels and buildings for an address, wider for a street or town. */
  zoom: number
}

export const ARCGIS_FIND = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates'
export const GEOCODE_PROXY = '/api/geocode'
export const GEOCODE_TIMEOUT_MS = 3500
const MIN_SCORE = 80

const STREET_TYPES = new Set([
  'st', 'street', 'rd', 'road', 'ave', 'av', 'avenue', 'blvd', 'boulevard', 'dr', 'drive', 'ln', 'lane',
  'ct', 'court', 'cir', 'circle', 'trl', 'trail', 'tr', 'way', 'pl', 'place', 'pkwy', 'parkway', 'hwy',
  'highway', 'loop', 'run', 'pass', 'ter', 'terrace', 'trce', 'trace', 'path', 'cv', 'cove', 'ridge',
  'rte', 'route', 'sq', 'square', 'fork', 'spur', 'bnd', 'bend', 'xing', 'crossing', 'cres', 'crescent',
])
const STATE_ABBR = /\b(?:AK|AZ|CA|CO|ID|KS|MT|ND|NE|NM|NV|OK|OR|SD|TX|UT|WA|WY)\b/i

/**
 * True when the text reads like a street address ("205 Bales Creek Trail, Kila") or a street name
 * with a town. Pure numbers, coordinates and water-right ids are not addresses.
 */
export function looksLikeAddress(raw: string): boolean {
  const text = raw.trim().replace(/\s+/g, ' ')
  if (text.length < 5 || text.length > 160) return false
  if (!/[A-Za-z]{2}/.test(text)) return false
  // Water-right ids such as 63-1234 or 76LJ30157414 and plain coordinates never read as addresses.
  if (/^\d+\s*-\s*\d+[A-Za-z]?$/.test(text) || /^\d+[A-Za-z]{1,3}\d+$/.test(text)) return false
  const words = text.toLowerCase().replace(/[.,#]/g, ' ').split(' ').filter(Boolean)
  const hasStreetType = words.some((word, i) => i > 0 && STREET_TYPES.has(word))
  const houseNumber = /^\d{1,6}[A-Za-z]?\s+[A-Za-z0-9]/.test(text)
  if (houseNumber && words.length >= 3 && (hasStreetType || text.includes(',') || /\b\d{5}\b/.test(text))) return true
  if (houseNumber && words.length >= 3 && STATE_ABBR.test(text)) return true
  // Street name plus a town or state: "Bales Creek Trail, Kila".
  if (hasStreetType && text.includes(',')) return true
  if (hasStreetType && words.length >= 4 && STATE_ABBR.test(text)) return true
  return false
}

interface ArcgisCandidate {
  address?: string
  location?: { x?: number; y?: number }
  score?: number
  attributes?: { Addr_type?: string; Score?: number; Type?: string }
}

const ADDRESS_TYPES = new Set(['PointAddress', 'StreetAddress', 'StreetAddressExt', 'Subaddress', 'StreetInt', 'BuildingName'])

function kindOf(type: string): AddressKind | null {
  if (ADDRESS_TYPES.has(type)) return 'address'
  if (type === 'StreetName') return 'street'
  if (['Locality', 'PopulatedPlace', 'Postal', 'PostalLoc'].includes(type)) return 'place'
  if (type === 'POI') return 'landmark'
  return null
}

const ZOOM: Record<AddressKind, number> = { address: 17, street: 15, place: 12, landmark: 13 }
const COUNTY_ZOOM = 9.5

/** Turn ArcGIS findAddressCandidates JSON into ranked hits. Drops weak and unusable candidates. */
export function parseArcgisCandidates(data: unknown, limit = 5, kinds?: readonly AddressKind[]): AddressHit[] {
  const list = (data as { candidates?: ArcgisCandidate[] } | null)?.candidates
  if (!Array.isArray(list)) return []
  const out: AddressHit[] = []
  const seen = new Set<string>()
  for (const item of list) {
    const lon = item.location?.x
    const lat = item.location?.y
    const score = item.score ?? item.attributes?.Score ?? 0
    const kind = kindOf(item.attributes?.Addr_type || '')
    if (!item.address || !kind || (kinds && !kinds.includes(kind)) || typeof lat !== 'number' || typeof lon !== 'number') continue
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || score < MIN_SCORE) continue
    // ArcGIS lists one town several times with centroids a few hundred meters apart.
    const key = `${item.address.toLowerCase()}|${Math.round(lat * 20)}|${Math.round(lon * 20)}`
    if (seen.has(key)) continue
    seen.add(key)
    const county = item.attributes?.Type === 'County'
    out.push({ label: item.address, lat, lon, kind, zoom: county ? COUNTY_ZOOM : ZOOM[kind] })
    if (out.length >= limit) break
  }
  return out
}

/** Hits from the /api/geocode proxy, which already returns `{ hits: AddressHit[] }`. */
export function parseProxyHits(data: unknown, limit = 5): AddressHit[] {
  const list = (data as { hits?: Partial<AddressHit>[] } | null)?.hits
  if (!Array.isArray(list)) return []
  const out: AddressHit[] = []
  for (const hit of list) {
    if (typeof hit.label !== 'string' || typeof hit.lat !== 'number' || typeof hit.lon !== 'number') continue
    if (!Number.isFinite(hit.lat) || !Number.isFinite(hit.lon)) continue
    out.push({ label: hit.label, lat: hit.lat, lon: hit.lon, kind: 'address', zoom: ZOOM.address })
    if (out.length >= limit) break
  }
  return out
}

export function arcgisUrl(query: string, near?: { lat: number; lon: number }, limit = 5): string {
  const params = new URLSearchParams({
    SingleLine: query,
    f: 'json',
    countryCode: 'USA',
    maxLocations: String(limit + 3),
    outFields: 'Addr_type,Score,Type',
  })
  if (near && Number.isFinite(near.lat) && Number.isFinite(near.lon)) {
    params.set('location', `${near.lon.toFixed(4)},${near.lat.toFixed(4)}`)
  }
  return `${ARCGIS_FIND}?${params.toString()}`
}

type FetchLike = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; json(): Promise<unknown> }>

/** One fetch with a hard timeout that also honors the caller's abort signal. */
async function fetchJson(fetchImpl: FetchLike, url: string, signal: AbortSignal | undefined, timeoutMs: number): Promise<unknown | null> {
  const controller = new AbortController()
  const onAbort = () => controller.abort()
  if (signal?.aborted) return null
  signal?.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetchImpl(url, { signal: controller.signal })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

export interface GeocodeOptions {
  fetchImpl?: FetchLike
  signal?: AbortSignal
  timeoutMs?: number
  near?: { lat: number; lon: number }
  limit?: number
  /** Keep only these kinds of match. Street addresses use address, street and place; town search uses place and landmark. */
  kinds?: readonly AddressKind[]
}

export interface GeocodeResult {
  hits: AddressHit[]
  /** True when no source answered at all (timeout, network error), so "no match" would be misleading. */
  failed: boolean
}

/**
 * Look up an address or place. ArcGIS first; if it is slow, down or has no usable match, the
 * server-side Census proxy gets one try. Never throws.
 */
export async function geocodeDetailed(query: string, options: GeocodeOptions = {}): Promise<GeocodeResult> {
  const text = query.trim()
  if (!text) return { hits: [], failed: false }
  const fetchImpl: FetchLike = options.fetchImpl ?? ((url, init) => fetch(url, init))
  const timeoutMs = options.timeoutMs ?? GEOCODE_TIMEOUT_MS
  const limit = options.limit ?? 5
  const primaryData = await fetchJson(fetchImpl, arcgisUrl(text, options.near, limit), options.signal, timeoutMs)
  const primary = parseArcgisCandidates(primaryData, limit, options.kinds)
  if (primary.length || options.signal?.aborted) return { hits: primary, failed: false }
  // The proxy only answers street addresses, so skip it for a town or landmark lookup.
  if (options.kinds && !options.kinds.includes('address')) return { hits: [], failed: primaryData === null }
  const proxy = `${GEOCODE_PROXY}?q=${encodeURIComponent(text)}`
  const proxyData = await fetchJson(fetchImpl, proxy, options.signal, timeoutMs)
  return { hits: parseProxyHits(proxyData, limit), failed: primaryData === null && proxyData === null }
}

/** Same as geocodeDetailed, hits only. */
export async function geocodeAddress(query: string, options: GeocodeOptions = {}): Promise<AddressHit[]> {
  return (await geocodeDetailed(query, options)).hits
}

export function addressKindLabel(kind: AddressKind): string {
  return kind === 'address' ? 'Address' : kind === 'street' ? 'Street' : kind === 'landmark' ? 'Landmark' : 'Place'
}
