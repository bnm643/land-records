/** EPA Phase I due-diligence lookups for the parcel dossier.
 * Superfund NPL, brownfields, and ECHO facilities are queried independently
 * so one timeout cannot fail the others or the rest of the dossier.
 */

import { haversineMeters } from './geo'
import { envelope, fetchTimed, timeoutError } from './national'

export const ENV_RISK_RADIUS_MILES = 2
export const ENV_RISK_RADIUS_M = Math.round(ENV_RISK_RADIUS_MILES * 1609.344)
export const ENV_RISK_NEAREST_CAP = 8

export const SUPERFUND_QUERY =
  'https://geodata.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/22/query'
export const SUPERFUND_QUERY_FALLBACK =
  'https://gispub.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/22/query'
export const BROWNFIELD_QUERY =
  'https://geodata.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/0/query'
export const BROWNFIELD_QUERY_FALLBACK =
  'https://gispub.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/0/query'
export const ECHO_GIS_QUERY =
  'https://echogeo.epa.gov/arcgis/rest/services/ECHO/Facilities/MapServer/0/query'
export const ECHO_REST_FACILITIES = 'https://echodata.epa.gov/echo/echo_rest_services.get_facilities'
export const ECHO_REST_QID = 'https://echodata.epa.gov/echo/echo_rest_services.get_qid'

export const ENV_RISK_SOURCE =
  'U.S. Environmental Protection Agency SEMS NPL, ACRES brownfields, and ECHO facilities'
export const ENV_RISK_OFFICIAL =
  'https://www.epa.gov/superfund/search-superfund-sites-where-you-live'

export type EnvRiskStatus = 'ok' | 'empty' | 'timeout' | 'error'

export interface SuperfundNearest {
  name: string
  epaId: string
  nplStatus: string
  distanceMiles: number | null
}

export interface BrownfieldNearest {
  name: string
  id: string
  distanceMiles: number | null
}

export interface EchoNearest {
  name: string
  registryId: string
  activeViolations: boolean
  quartersInNoncompliance: number
  distanceMiles: number | null
}

export interface EnvironmentalRiskSection {
  status: EnvRiskStatus
  source: string
  officialRecord: string
  error?: string
  radiusMiles: number
  superfundSites: { count: number; nearest: SuperfundNearest[] }
  brownfieldSites: { count: number; nearest: BrownfieldNearest[] }
  echoFacilities: { count: number; nearest: EchoNearest[] }
}

interface UpstreamResult<T> {
  records: T[]
  error?: string
  timedOut: boolean
}

function text(value: unknown): string {
  if (value == null) return ''
  const raw = String(value).replace(/\s+/g, ' ').trim()
  if (!raw || /^(null|undefined|nan|n\/a|none)$/i.test(raw)) return ''
  return raw
}

function finite(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function milesFromMeters(meters: number): number {
  return Math.round((meters / 1609.344) * 100) / 100
}

function distanceMiles(lon: number, lat: number, siteLon: number | null, siteLat: number | null): number | null {
  if (siteLon == null || siteLat == null) return null
  return milesFromMeters(haversineMeters(lon, lat, siteLon, siteLat))
}

function coordsFromFeature(feature: {
  attributes?: Record<string, unknown>
  properties?: Record<string, unknown>
  geometry?: { x?: number; y?: number }
}): { lon: number | null; lat: number | null } {
  const attrs = { ...(feature.attributes || {}), ...(feature.properties || {}) }
  const geomLon = finite(feature.geometry?.x)
  const geomLat = finite(feature.geometry?.y)
  const lon = geomLon ?? finite(attrs.LONGITUDE83) ?? finite(attrs.FAC_LONG) ?? finite(attrs.FacLong) ?? finite(attrs.LONGITUDE)
  const lat = geomLat ?? finite(attrs.LATITUDE83) ?? finite(attrs.FAC_LAT) ?? finite(attrs.FacLat) ?? finite(attrs.LATITUDE)
  return { lon, lat }
}

function featuresOf(payload: unknown): Array<{
  attributes?: Record<string, unknown>
  properties?: Record<string, unknown>
  geometry?: { x?: number; y?: number }
}> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features.filter(row => row && typeof row === 'object') as Array<{
    attributes?: Record<string, unknown>
    properties?: Record<string, unknown>
    geometry?: { x?: number; y?: number }
  }> : []
}

function withinRadius(distance: number | null, radiusMiles: number): boolean {
  return distance == null || distance <= radiusMiles + 0.05
}

function sortNearest<T extends { distanceMiles: number | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (a.distanceMiles ?? 1e12) - (b.distanceMiles ?? 1e12))
}

function flagYes(value: unknown): boolean {
  const raw = text(value).toUpperCase()
  return raw === 'Y' || raw === 'YES' || raw === 'TRUE' || raw === '1'
}

export function echoHasActiveViolations(attrs: Record<string, unknown>): boolean {
  const quarters = finite(attrs.FAC_QTRS_IN_NC) ?? finite(attrs.FacQtrsWithNC) ?? finite(attrs.quartersInNoncompliance) ?? 0
  if (flagYes(attrs.FAC_CURR_SNC_FLG) || flagYes(attrs.FacSNCFlg) || flagYes(attrs.CurrSncFlag)) return true
  if (quarters > 0) return true
  const status = text(attrs.FAC_CURR_COMPLIANCE_STATUS || attrs.FacCurrComplianceStatus || attrs.CurrComplianceStatus)
  if (!status) return false
  if (/no violation|in compliance|no current/i.test(status)) return false
  return /violation|noncomplian|snc|out of compliance/i.test(status)
}

export function parseSuperfundSites(
  payload: unknown,
  lon: number,
  lat: number,
  radiusMiles = ENV_RISK_RADIUS_MILES,
): SuperfundNearest[] {
  const out: SuperfundNearest[] = []
  const seen = new Set<string>()
  for (const feature of featuresOf(payload)) {
    const attrs = { ...(feature.attributes || {}), ...(feature.properties || {}) }
    const name = text(attrs.PRIMARY_NAME) || 'Superfund site'
    const epaId = text(attrs.PGM_SYS_ID) || text(attrs.REGISTRY_ID)
    const nplStatus = [text(attrs.INTEREST_TYPE), text(attrs.ACTIVE_STATUS)].filter(Boolean).join(' · ') || 'NPL'
    const point = coordsFromFeature(feature)
    const dist = distanceMiles(lon, lat, point.lon, point.lat)
    if (!withinRadius(dist, radiusMiles)) continue
    const key = `${epaId}|${name}`
    if (seen.has(key)) continue
    seen.add(key)
    if (!epaId && name === 'Superfund site') continue
    out.push({ name, epaId, nplStatus, distanceMiles: dist })
  }
  return sortNearest(out)
}

export function parseBrownfieldSites(
  payload: unknown,
  lon: number,
  lat: number,
  radiusMiles = ENV_RISK_RADIUS_MILES,
): BrownfieldNearest[] {
  const out: BrownfieldNearest[] = []
  const seen = new Set<string>()
  for (const feature of featuresOf(payload)) {
    const attrs = { ...(feature.attributes || {}), ...(feature.properties || {}) }
    const name = text(attrs.PRIMARY_NAME) || 'Brownfield site'
    const id = text(attrs.REGISTRY_ID) || text(attrs.PGM_SYS_ID)
    const point = coordsFromFeature(feature)
    const dist = distanceMiles(lon, lat, point.lon, point.lat)
    if (!withinRadius(dist, radiusMiles)) continue
    const key = `${id}|${name}`
    if (seen.has(key)) continue
    seen.add(key)
    if (!id && name === 'Brownfield site') continue
    out.push({ name, id, distanceMiles: dist })
  }
  return sortNearest(out)
}

export function parseEchoFacilities(
  payload: unknown,
  lon: number,
  lat: number,
  radiusMiles = ENV_RISK_RADIUS_MILES,
): EchoNearest[] {
  const out: EchoNearest[] = []
  const seen = new Set<string>()
  for (const feature of featuresOf(payload)) {
    const attrs = { ...(feature.attributes || {}), ...(feature.properties || {}) }
    const row = echoFromAttrs(attrs, lon, lat, coordsFromFeature(feature), radiusMiles)
    if (!row) continue
    const key = `${row.registryId}|${row.name}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(row)
  }
  return sortNearest(out)
}

function echoFromAttrs(
  attrs: Record<string, unknown>,
  lon: number,
  lat: number,
  point: { lon: number | null; lat: number | null },
  radiusMiles: number,
): EchoNearest | null {
  const name = text(attrs.FAC_NAME) || text(attrs.FacName) || text(attrs.Name) || 'ECHO facility'
  const registryId = text(attrs.REGISTRY_ID) || text(attrs.RegistryID) || text(attrs.RegistryId)
  const quarters = finite(attrs.FAC_QTRS_IN_NC) ?? finite(attrs.FacQtrsWithNC) ?? finite(attrs.FacQtrsInNC) ?? 0
  const dist = distanceMiles(lon, lat, point.lon, point.lat)
  if (!withinRadius(dist, radiusMiles)) return null
  if (!registryId && name === 'ECHO facility') return null
  return {
    name,
    registryId,
    activeViolations: echoHasActiveViolations(attrs),
    quartersInNoncompliance: Math.max(0, Math.round(quarters)),
    distanceMiles: dist,
  }
}

export function parseEchoRestFacilities(
  payload: unknown,
  lon: number,
  lat: number,
  radiusMiles = ENV_RISK_RADIUS_MILES,
): EchoNearest[] {
  if (!payload || typeof payload !== 'object') return []
  const results = (payload as { Results?: { Facilities?: unknown } }).Results
  const facilities = results && Array.isArray(results.Facilities) ? results.Facilities : []
  const out: EchoNearest[] = []
  const seen = new Set<string>()
  for (const item of facilities) {
    if (!item || typeof item !== 'object') continue
    const attrs = item as Record<string, unknown>
    const point = {
      lon: finite(attrs.FacLong) ?? finite(attrs.FAC_LONG) ?? finite(attrs.Longitude),
      lat: finite(attrs.FacLat) ?? finite(attrs.FAC_LAT) ?? finite(attrs.Latitude),
    }
    const row = echoFromAttrs(attrs, lon, lat, point, radiusMiles)
    if (!row) continue
    const key = `${row.registryId}|${row.name}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(row)
  }
  return sortNearest(out)
}

export function echoRestQueryId(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return ''
  const results = (payload as { Results?: { QueryID?: unknown; QueryId?: unknown } }).Results
  return text(results?.QueryID ?? results?.QueryId)
}

function arcgisQueryUrl(base: string, lon: number, lat: number, outFields: string): string {
  const params = new URLSearchParams({
    geometry: envelope(lon, lat, ENV_RISK_RADIUS_M),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'json',
    resultRecordCount: '50',
  })
  return `${base}?${params.toString()}`
}

export function superfundQueryUrl(lon: number, lat: number, host: 'primary' | 'fallback' = 'primary'): string {
  return arcgisQueryUrl(
    host === 'fallback' ? SUPERFUND_QUERY_FALLBACK : SUPERFUND_QUERY,
    lon,
    lat,
    'PRIMARY_NAME,REGISTRY_ID,PGM_SYS_ID,INTEREST_TYPE,ACTIVE_STATUS,LATITUDE83,LONGITUDE83',
  )
}

export function brownfieldQueryUrl(lon: number, lat: number, host: 'primary' | 'fallback' = 'primary'): string {
  return arcgisQueryUrl(
    host === 'fallback' ? BROWNFIELD_QUERY_FALLBACK : BROWNFIELD_QUERY,
    lon,
    lat,
    'PRIMARY_NAME,REGISTRY_ID,PGM_SYS_ID,INTEREST_TYPE,ACTIVE_STATUS,LATITUDE83,LONGITUDE83',
  )
}

export function echoGisQueryUrl(lon: number, lat: number): string {
  return arcgisQueryUrl(
    ECHO_GIS_QUERY,
    lon,
    lat,
    'FAC_NAME,REGISTRY_ID,FAC_QTRS_IN_NC,FAC_CURR_SNC_FLG,FAC_CURR_COMPLIANCE_STATUS,FAC_LAT,FAC_LONG',
  )
}

export function echoRestFacilitiesUrl(lon: number, lat: number): string {
  const params = new URLSearchParams({
    output: 'JSON',
    p_lat: String(lat),
    p_long: String(lon),
    p_radius: String(ENV_RISK_RADIUS_MILES),
  })
  return `${ECHO_REST_FACILITIES}?${params.toString()}`
}

export function echoRestQidUrl(qid: string): string {
  const params = new URLSearchParams({
    output: 'JSON',
    qid,
    pageno: '1',
  })
  return `${ECHO_REST_QID}?${params.toString()}`
}

async function readJson(response: Response): Promise<unknown> {
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const payload = await response.json() as { error?: { message?: string } }
  if (payload && typeof payload === 'object' && payload.error) {
    throw new Error(payload.error.message || 'upstream_error')
  }
  return payload
}

async function fetchJson(fetchImpl: typeof fetch, url: string): Promise<unknown> {
  return readJson(await fetchTimed(fetchImpl, url))
}

async function lookupWithFallback<T>(
  fetchImpl: typeof fetch,
  urls: string[],
  parse: (payload: unknown) => T[],
  label: string,
): Promise<UpstreamResult<T>> {
  const errors: string[] = []
  let timedOut = false
  for (const url of urls) {
    try {
      const payload = await fetchJson(fetchImpl, url)
      return { records: parse(payload), timedOut: false }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'lookup_failed'
      errors.push(`${label}: ${message}`)
      if (timeoutError(error)) timedOut = true
    }
  }
  return { records: [], error: errors.join('; '), timedOut }
}

async function lookupEcho(
  fetchImpl: typeof fetch,
  lon: number,
  lat: number,
): Promise<UpstreamResult<EchoNearest>> {
  try {
    const payload = await fetchJson(fetchImpl, echoGisQueryUrl(lon, lat))
    return { records: parseEchoFacilities(payload, lon, lat), timedOut: false }
  } catch (gisError) {
    const gisMessage = gisError instanceof Error ? gisError.message : 'lookup_failed'
    try {
      const search = await fetchJson(fetchImpl, echoRestFacilitiesUrl(lon, lat))
      const qid = echoRestQueryId(search)
      if (!qid) {
        const emptyRows = parseEchoRestFacilities(search, lon, lat)
        if (emptyRows.length) return { records: emptyRows, timedOut: false }
        throw new Error('ECHO REST query id missing')
      }
      const page = await fetchJson(fetchImpl, echoRestQidUrl(qid))
      return { records: parseEchoRestFacilities(page, lon, lat), timedOut: false }
    } catch (restError) {
      const restMessage = restError instanceof Error ? restError.message : 'lookup_failed'
      return {
        records: [],
        error: `ECHO GIS: ${gisMessage}; ECHO REST: ${restMessage}`,
        timedOut: timeoutError(gisError) && timeoutError(restError),
      }
    }
  }
}

function emptyBuckets(): Pick<EnvironmentalRiskSection, 'superfundSites' | 'brownfieldSites' | 'echoFacilities'> {
  return {
    superfundSites: { count: 0, nearest: [] },
    brownfieldSites: { count: 0, nearest: [] },
    echoFacilities: { count: 0, nearest: [] },
  }
}

export async function lookupEnvironmentalRisk(
  fetchImpl: typeof fetch,
  lon: number,
  lat: number,
): Promise<EnvironmentalRiskSection> {
  const [superfund, brownfields, echo] = await Promise.all([
    lookupWithFallback(
      fetchImpl,
      [superfundQueryUrl(lon, lat), superfundQueryUrl(lon, lat, 'fallback')],
      payload => parseSuperfundSites(payload, lon, lat),
      'Superfund',
    ),
    lookupWithFallback(
      fetchImpl,
      [brownfieldQueryUrl(lon, lat), brownfieldQueryUrl(lon, lat, 'fallback')],
      payload => parseBrownfieldSites(payload, lon, lat),
      'Brownfields',
    ),
    lookupEcho(fetchImpl, lon, lat),
  ])

  const failures = [superfund, brownfields, echo].filter(row => row.error)
  const successes = 3 - failures.length
  const buckets = {
    superfundSites: { count: superfund.records.length, nearest: superfund.records.slice(0, ENV_RISK_NEAREST_CAP) },
    brownfieldSites: { count: brownfields.records.length, nearest: brownfields.records.slice(0, ENV_RISK_NEAREST_CAP) },
    echoFacilities: { count: echo.records.length, nearest: echo.records.slice(0, ENV_RISK_NEAREST_CAP) },
  }
  const anyRecords = buckets.superfundSites.count + buckets.brownfieldSites.count + buckets.echoFacilities.count > 0
  const error = failures.map(row => row.error).filter(Boolean).join('; ') || undefined

  if (successes === 0) {
    const allTimeout = [superfund, brownfields, echo].every(row => row.timedOut)
    return {
      status: allTimeout ? 'timeout' : 'error',
      source: ENV_RISK_SOURCE,
      officialRecord: ENV_RISK_OFFICIAL,
      error: error || 'EPA environmental lookups failed',
      radiusMiles: ENV_RISK_RADIUS_MILES,
      ...emptyBuckets(),
    }
  }

  return {
    status: anyRecords ? 'ok' : 'empty',
    source: ENV_RISK_SOURCE,
    officialRecord: ENV_RISK_OFFICIAL,
    ...(error ? { error } : {}),
    radiusMiles: ENV_RISK_RADIUS_MILES,
    ...buckets,
  }
}
