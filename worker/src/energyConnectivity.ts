/** Official energy, mineral, and connectivity lookups for the parcel dossier.
 * Distances come from published geometry. Missing or failed sources stay marked, never invented.
 */

import {
  SUBSTATION_QUERY,
  TRANSMISSION_QUERY,
  envelope,
  fetchTimed,
  type DossierSection,
  type SectionStatus,
} from './national'

export const BLM_OIL_GAS_QUERY =
  'https://nlsdbpubgis.blm.gov/arcgishub/rest/services/HUB/BLM_Natl_MLRS_Oil_and_Gas_Leases/FeatureServer/0/query'
export const BLM_MINING_QUERY =
  'https://nlsdbpubgis.blm.gov/arcgishub/rest/services/HUB/BLM_Natl_MLRS_Mining_Claims_Not_Closed/FeatureServer/0/query'
export const ASR_QUERY =
  'https://services.arcgis.com/B7X7NCOKKXditlwZ/arcgis/rest/services/Communication_Tower_Sites_and_Radio_Licenses_(United_States)/FeatureServer/0/query'
export const CELL_QUERY =
  'https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/Cellular_Towers_in_the_United_States/FeatureServer/0/query'
export const BROADBAND_QUERY =
  'https://services8.arcgis.com/peDZJliSvYims39Q/arcgis/rest/services/FCC_Broadband_Data_Collection_December_2024_View/FeatureServer/4/query'

const METERS_PER_MILE = 1609.344

export interface NearestSubstation {
  name: string
  voltageKv: number | null
  distanceMiles: number | null
}

export interface NearestTransmissionLine {
  voltageKv: number | null
  owner: string
  distanceMiles: number | null
}

export interface MineralLeaseRecord {
  serial: string
  status: string
  kind: string
  acres: number | null
}

export interface NearestAsrTower {
  registrationNumber: string
  heightMeters: number | null
  distanceMiles: number | null
}

export interface BroadbandSummary {
  geoid: string
  county: string
  state: string
  totalLocations: number | null
  served: number | null
  underserved: number | null
  unserved: number | null
}

export interface EnergyAndConnectivity {
  nearestSubstation: DossierSection<NearestSubstation>
  nearestTransmissionLine: DossierSection<NearestTransmissionLine>
  blmMineralLeases: DossierSection<MineralLeaseRecord> & { count: number; nearbyCount: number }
  cellTowers: DossierSection<NearestAsrTower> & { count: number; nearest: NearestAsrTower | null }
  broadband: DossierSection<BroadbandSummary>
}

function text(value: unknown): string {
  if (value == null) return ''
  const raw = String(value).replace(/\s+/g, ' ').trim()
  if (!raw || /^(null|undefined|nan|n\/a|none|unknown)$/i.test(raw)) return ''
  return raw
}

function finite(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function miles(meters: number | null): number | null {
  if (meters == null || !Number.isFinite(meters)) return null
  return Math.round((meters / METERS_PER_MILE) * 100) / 100
}

function haversineM(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a)))
}

function pointDistanceM(lon: number, lat: number, geometry: { x?: number; y?: number; coordinates?: unknown; paths?: unknown; rings?: unknown } | undefined): number | null {
  if (!geometry) return null
  const x = Number(geometry.x)
  const y = Number(geometry.y)
  if (Number.isFinite(x) && Number.isFinite(y)) return haversineM(lon, lat, x, y)
  const line = closestOnLines(lon, lat, geometry)
  if (line != null) return line
  return closestOnRings(lon, lat, geometry)
}

function closestOnLines(lon: number, lat: number, geometry: { coordinates?: unknown; paths?: unknown }): number | null {
  const paths = Array.isArray(geometry.paths)
    ? geometry.paths
    : Array.isArray(geometry.coordinates)
      ? (typeof (geometry.coordinates as unknown[])[0] === 'number'
        ? [geometry.coordinates]
        : geometry.coordinates)
      : null
  if (!Array.isArray(paths)) return null
  let best: number | null = null
  for (const path of paths) {
    if (!Array.isArray(path)) continue
    for (let i = 1; i < path.length; i += 1) {
      const a = path[i - 1]
      const b = path[i]
      if (!Array.isArray(a) || !Array.isArray(b)) continue
      const d = distanceToSegmentM(lon, lat, Number(a[0]), Number(a[1]), Number(b[0]), Number(b[1]))
      if (d == null) continue
      if (best == null || d < best) best = d
    }
  }
  return best
}

function closestOnRings(lon: number, lat: number, geometry: { coordinates?: unknown; rings?: unknown }): number | null {
  const rings = Array.isArray(geometry.rings)
    ? geometry.rings
    : Array.isArray(geometry.coordinates)
      ? geometry.coordinates
      : null
  if (!Array.isArray(rings) || !rings.length) return null
  if (pointInRings(lon, lat, rings)) return 0
  return closestOnLines(lon, lat, { paths: rings })
}

function pointInRings(lon: number, lat: number, rings: unknown[]): boolean {
  const ring = rings[0]
  if (!Array.isArray(ring)) return false
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i]
    const b = ring[j]
    if (!Array.isArray(a) || !Array.isArray(b)) continue
    const xi = Number(a[0])
    const yi = Number(a[1])
    const xj = Number(b[0])
    const yj = Number(b[1])
    const intersect = ((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi)
    if (intersect) inside = !inside
  }
  return inside
}

function distanceToSegmentM(lon: number, lat: number, x1: number, y1: number, x2: number, y2: number): number | null {
  if (![x1, y1, x2, y2].every(Number.isFinite)) return null
  const dx = x2 - x1
  const dy = y2 - y1
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((lon - x1) * dx + (lat - y1) * dy) / len2))
  return haversineM(lon, lat, x1 + t * dx, y1 + t * dy)
}

function featuresOf(payload: unknown): Array<{ attributes?: Record<string, unknown>; properties?: Record<string, unknown>; geometry?: { x?: number; y?: number; coordinates?: unknown; paths?: unknown; rings?: unknown } }> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as Array<{ attributes?: Record<string, unknown>; properties?: Record<string, unknown>; geometry?: { x?: number; y?: number; coordinates?: unknown; paths?: unknown; rings?: unknown } }> : []
}

function attrs(feature: { attributes?: Record<string, unknown>; properties?: Record<string, unknown> }): Record<string, unknown> {
  return { ...(feature.attributes || {}), ...(feature.properties || {}) }
}

function timeoutError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const name = String((error as { name?: string }).name || '')
  const message = String((error as { message?: string }).message || error)
  return name === 'TimeoutError' || name === 'AbortError' || /timeout|aborted/i.test(message)
}

function section<T>(
  source: string,
  officialRecord: string,
  records: T[],
  status: SectionStatus = records.length ? 'ok' : 'empty',
  error?: string,
): DossierSection<T> {
  return { status, source, officialRecord, records, ...(error ? { error } : {}) }
}

function pointQuery(base: string, lon: number, lat: number, radiusM: number, outFields: string, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({
    geometry: envelope(lon, lat, radiusM),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'json',
    resultRecordCount: '25',
    ...extra,
  })
  return `${base}?${params.toString()}`
}

function pointIntersectQuery(base: string, lon: number, lat: number, outFields: string, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({
    geometry: `${lon},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'json',
    resultRecordCount: '12',
    ...extra,
  })
  return `${base}?${params.toString()}`
}

async function readJson(fetchImpl: typeof fetch, url: string): Promise<unknown> {
  const response = await fetchTimed(fetchImpl, url)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const payload = await response.json() as { error?: { message?: string } }
  if (payload && typeof payload === 'object' && payload.error) {
    throw new Error(payload.error.message || 'upstream_error')
  }
  return payload
}

export function parseNearestSubstation(payload: unknown, lon: number, lat: number): NearestSubstation[] {
  const rows: Array<NearestSubstation & { distanceM: number | null }> = []
  for (const feature of featuresOf(payload)) {
    const a = attrs(feature)
    const distanceM = pointDistanceM(lon, lat, feature.geometry)
    rows.push({
      name: text(a.NAME) || 'Electric substation',
      voltageKv: finite(a.MAX_VOLT),
      distanceMiles: miles(distanceM),
      distanceM,
    })
  }
  rows.sort((a, b) => (a.distanceM ?? 1e12) - (b.distanceM ?? 1e12))
  return rows.slice(0, 1).map(({ distanceM: _distanceM, ...row }) => row)
}

export function parseNearestTransmission(payload: unknown, lon: number, lat: number): NearestTransmissionLine[] {
  const rows: Array<NearestTransmissionLine & { distanceM: number | null }> = []
  for (const feature of featuresOf(payload)) {
    const a = attrs(feature)
    const distanceM = pointDistanceM(lon, lat, feature.geometry)
    rows.push({
      voltageKv: finite(a.VOLTAGE),
      owner: text(a.OWNER),
      distanceMiles: miles(distanceM),
      distanceM,
    })
  }
  rows.sort((a, b) => (a.distanceM ?? 1e12) - (b.distanceM ?? 1e12))
  return rows.slice(0, 1).map(({ distanceM: _distanceM, ...row }) => row)
}

export function parseMineralLeases(payload: unknown): MineralLeaseRecord[] {
  const out: MineralLeaseRecord[] = []
  for (const feature of featuresOf(payload)) {
    const a = attrs(feature)
    const serial = text(a.CSE_NR)
    if (!serial) continue
    out.push({
      serial,
      status: text(a.CSE_DISP),
      kind: text(a.BLM_PROD),
      acres: finite(a.RCRD_ACRS),
    })
  }
  return out
}

export function parseAsrTowers(payload: unknown, lon: number, lat: number): Array<NearestAsrTower & { distanceM: number | null }> {
  const out: Array<NearestAsrTower & { distanceM: number | null }> = []
  for (const feature of featuresOf(payload)) {
    const a = attrs(feature)
    const registration = text(a.ASR_NUM) || text(a.TowReg) || text(a.TOWREG)
    if (!registration || registration === '0') continue
    const height = finite(a.ASR_STRUCT_HEIGHT_M) ?? finite(a.STRUCTURE_HEIGHT_M) ?? finite(a.AllStruc) ?? finite(a.ALLSTRUC)
    const distanceM = pointDistanceM(lon, lat, feature.geometry)
    out.push({
      registrationNumber: registration.replace(/\.0+$/, ''),
      heightMeters: height,
      distanceMiles: miles(distanceM),
      distanceM,
    })
  }
  out.sort((a, b) => (a.distanceM ?? 1e12) - (b.distanceM ?? 1e12))
  return out
}

export function parseBroadband(payload: unknown): BroadbandSummary[] {
  const out: BroadbandSummary[] = []
  for (const feature of featuresOf(payload)) {
    const a = attrs(feature)
    const geoid = text(a.GEOID)
    if (!geoid) continue
    out.push({
      geoid,
      county: text(a.CountyName),
      state: text(a.StateAbbr),
      totalLocations: finite(a.TotalBSLs),
      served: finite(a.ServedBSLs),
      underserved: finite(a.UnderservedBSLs),
      unserved: finite(a.UnservedBSLs),
    })
  }
  return out
}

async function lookupSection<T>(
  fetchImpl: typeof fetch,
  url: string,
  source: string,
  officialRecord: string,
  parse: (payload: unknown) => T[],
): Promise<DossierSection<T>> {
  try {
    return section(source, officialRecord, parse(await readJson(fetchImpl, url)))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'lookup_failed'
    return section(source, officialRecord, [], timeoutError(error) ? 'timeout' : 'error', message)
  }
}

export async function lookupEnergyAndConnectivity(
  fetchImpl: typeof fetch,
  lon: number,
  lat: number,
): Promise<EnergyAndConnectivity> {
  const substationSource = 'HIFLD / EIA electric substations'
  const transmissionSource = 'HIFLD / EIA electric power transmission lines'
  const mineralSource = 'Bureau of Land Management MLRS oil and gas leases and mining claims'
  const towerSource = 'FCC Antenna Structure Registration'
  const broadbandSource = 'FCC Broadband Data Collection census-block availability'
  const eia = 'https://atlas.eia.gov/'
  const blm = 'https://www.blm.gov/programs/energy-and-minerals'
  const fccAsr = 'https://www.fcc.gov/wireless/antenna-structure-registration'
  const fccBroadband = 'https://broadbandmap.fcc.gov/'

  const [substations, transmission, leases, nearbyLeases, claims, asr, cells, broadband] = await Promise.all([
    lookupSection(fetchImpl, pointQuery(SUBSTATION_QUERY, lon, lat, 25000, 'NAME,MAX_VOLT,STATUS,TYPE', { where: "TYPE='SUBSTATION'" }), substationSource, eia, payload => parseNearestSubstation(payload, lon, lat)),
    lookupSection(fetchImpl, pointQuery(TRANSMISSION_QUERY, lon, lat, 15000, 'OWNER,VOLTAGE,STATUS'), transmissionSource, eia, payload => parseNearestTransmission(payload, lon, lat)),
    lookupSection(fetchImpl, pointIntersectQuery(BLM_OIL_GAS_QUERY, lon, lat, 'CSE_NR,CSE_DISP,BLM_PROD,RCRD_ACRS', { where: "CSE_DISP<>'Closed'" }), mineralSource, blm, parseMineralLeases),
    lookupSection(fetchImpl, pointQuery(BLM_OIL_GAS_QUERY, lon, lat, 8000, 'CSE_NR,CSE_DISP,BLM_PROD,RCRD_ACRS', { where: "CSE_DISP<>'Closed'" }), mineralSource, blm, parseMineralLeases),
    lookupSection(fetchImpl, pointQuery(BLM_MINING_QUERY, lon, lat, 8000, 'CSE_NR,CSE_DISP,BLM_PROD,RCRD_ACRS'), mineralSource, blm, parseMineralLeases),
    lookupSection(fetchImpl, pointQuery(ASR_QUERY, lon, lat, 15000, 'ASR_NUM,ASR_STRUCT_HEIGHT_M,STRUCTURE_HEIGHT_M,SITE_TYPE', { where: "SITE_TYPE='Registered structure (ASR)'" }), towerSource, fccAsr, payload => parseAsrTowers(payload, lon, lat).map(({ distanceM: _distanceM, ...row }) => row)),
    lookupSection(fetchImpl, pointQuery(CELL_QUERY, lon, lat, 8000, 'TowReg,Callsign,AllStruc'), 'FCC cellular license locations', 'https://www.fcc.gov/wireless/systems-utilities/universal-licensing-system', payload => parseAsrTowers(payload, lon, lat).map(({ distanceM: _distanceM, ...row }) => row)),
    lookupSection(fetchImpl, pointIntersectQuery(BROADBAND_QUERY, lon, lat, 'GEOID,CountyName,StateAbbr,TotalBSLs,ServedBSLs,UnderservedBSLs,UnservedBSLs'), broadbandSource, fccBroadband, parseBroadband),
  ])

  const intersecting = leases.records
  const nearby = [...nearbyLeases.records, ...claims.records].filter(row => !intersecting.some(hit => hit.serial === row.serial))
  const leaseRecords = [...intersecting, ...nearby].slice(0, 12)
  const mineralStatuses = [leases.status, nearbyLeases.status, claims.status]
  const leaseStatus: SectionStatus = mineralStatuses.some(status => status === 'ok')
    ? (leaseRecords.length ? 'ok' : 'empty')
    : (mineralStatuses.every(status => status === 'timeout') ? 'timeout' : (mineralStatuses.every(status => status === 'empty') ? 'empty' : 'error'))
  const leaseError = [leases.error, nearbyLeases.error, claims.error].filter(Boolean).join('; ')

  const asrRows = asr.records
  const cellCount = Math.max(asrRows.length, cells.records.length)
  const nearest = asrRows[0] || cells.records[0] || null
  const towerStatus: SectionStatus = asr.status === 'ok' || cells.status === 'ok'
    ? (nearest ? 'ok' : 'empty')
    : (asr.status === 'timeout' && cells.status === 'timeout' ? 'timeout' : (asr.status === 'empty' && cells.status === 'empty' ? 'empty' : asr.status === 'error' || cells.status === 'error' ? 'error' : asr.status))
  const towerError = [asr.error, cells.error].filter(Boolean).join('; ')

  return {
    nearestSubstation: substations,
    nearestTransmissionLine: transmission,
    blmMineralLeases: {
      ...section(mineralSource, blm, leaseRecords, leaseStatus, leaseError || undefined),
      count: intersecting.length,
      nearbyCount: nearby.length,
    },
    cellTowers: {
      ...section(towerSource, fccAsr, nearest ? [nearest] : [], towerStatus, towerError || undefined),
      count: cellCount,
      nearest,
    },
    broadband,
  }
}

export function energyConnectivityPartial(sectionSet: EnergyAndConnectivity): boolean {
  return [
    sectionSet.nearestSubstation.status,
    sectionSet.nearestTransmissionLine.status,
    sectionSet.blmMineralLeases.status,
    sectionSet.cellTowers.status,
    sectionSet.broadband.status,
  ].some(status => status === 'timeout' || status === 'error')
}
