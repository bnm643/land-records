/** County lookup for Smart Feeds permit notices.
 * Federal Register notices carry no coordinates, so "in this area" means the
 * notice names a county that the watch area overlaps. Counties come from the
 * Census TIGERweb county layer, queried with the watch shape itself.
 */

import { circleRing } from './viewportStates'
import type { WatchGeometry } from './smartFeeds'

export const TIGERWEB_COUNTY_URL =
  'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/1/query'

export const COUNTY_LOOKUP_TIMEOUT_MS = 8000

type Ring = Array<[number, number]>

function round(value: number): number {
  return Math.round(value * 1e5) / 1e5
}

function cleanRing(ring: unknown): Ring {
  if (!Array.isArray(ring)) return []
  const out: Ring = []
  for (const pair of ring) {
    if (!Array.isArray(pair)) continue
    const lng = Number(pair[0])
    const lat = Number(pair[1])
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue
    out.push([round(lng), round(lat)])
  }
  return out
}

/** Outer rings of the watch area, as Esri polygon rings. */
export function watchCountyRings(geometry: WatchGeometry): Ring[] {
  if (geometry.kind === 'radius') {
    return [cleanRing(circleRing(geometry.lng, geometry.lat, geometry.miles, 48))]
  }
  if (geometry.kind === 'polygon') {
    const ring = cleanRing(geometry.ring)
    return ring.length >= 4 ? [ring] : []
  }
  const shape = geometry.geometry
  const rings: Ring[] = []
  if (shape.type === 'Polygon') {
    const coords = shape.coordinates as unknown[]
    const ring = cleanRing(coords?.[0])
    if (ring.length >= 4) rings.push(ring)
  } else {
    const polys = shape.coordinates as unknown[]
    for (const poly of Array.isArray(polys) ? polys : []) {
      const ring = cleanRing(Array.isArray(poly) ? poly[0] : null)
      if (ring.length >= 4) rings.push(ring)
    }
  }
  return rings
}

export function countyLookupBody(geometry: WatchGeometry): string | null {
  const rings = watchCountyRings(geometry)
  if (!rings.length) return null
  const params = new URLSearchParams({
    geometry: JSON.stringify({ rings, spatialReference: { wkid: 4326 } }),
    geometryType: 'esriGeometryPolygon',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'NAME,BASENAME,STATE',
    returnGeometry: 'false',
    f: 'json',
  })
  return params.toString()
}

export interface WatchCounty {
  name: string
  stateFips: string
}

/** County rows from a TIGERweb response. Null when the response is not a county list. */
export function parseCountyLookup(payload: unknown): WatchCounty[] | null {
  if (!payload || typeof payload !== 'object') return null
  const data = payload as { features?: unknown; error?: unknown }
  if (data.error || !Array.isArray(data.features)) return null
  const out: WatchCounty[] = []
  const seen = new Set<string>()
  for (const row of data.features) {
    const attrs = row && typeof row === 'object' ? (row as { attributes?: Record<string, unknown> }).attributes : null
    if (!attrs) continue
    const name = String(attrs.BASENAME || attrs.NAME || '').trim()
      .replace(/\s+(County|Parish|Borough|Census Area|City and Borough|Municipality)$/i, '')
    const stateFips = String(attrs.STATE || '').trim()
    if (!name) continue
    const key = stateFips + ':' + name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ name, stateFips })
  }
  return out
}

/** A picked county boundary already names its county. */
export function countyFromBoundary(geometry: WatchGeometry): WatchCounty[] | null {
  if (geometry.kind !== 'boundary' || geometry.unit !== 'county') return null
  const name = geometry.name.replace(/\s+(County|Parish|Borough)$/i, '').trim()
  return name ? [{ name, stateFips: '' }] : null
}

/**
 * Counties overlapping the watch area. Returns null when the lookup fails or
 * times out, so callers can decline to show unlocated statewide notices.
 */
export async function lookupWatchCounties(
  geometry: WatchGeometry,
  fetcher: typeof fetch = fetch,
  timeoutMs = COUNTY_LOOKUP_TIMEOUT_MS,
): Promise<WatchCounty[] | null> {
  const picked = countyFromBoundary(geometry)
  if (picked) return picked
  const body = countyLookupBody(geometry)
  if (!body) return null
  try {
    const res = await fetcher(TIGERWEB_COUNTY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) return null
    const counties = parseCountyLookup(await res.json())
    return counties && counties.length ? counties : null
  } catch {
    return null
  }
}
