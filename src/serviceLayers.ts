/** Runtime map services. National extracts stay on the agency server. */

export const FEMA_MAP = 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer'
export const FEMA_TILES =
  `${FEMA_MAP}/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:28&f=image`
export const SSURGO_WMS = 'https://SDMDataAccess.sc.egov.usda.gov/Spatial/SDM.wms'
export const SSURGO_TILES =
  `${SSURGO_WMS}?service=WMS&version=1.1.1&request=GetMap&layers=mapunitpoly&styles=&format=image/png&transparent=true&srs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256`
export const SSURGO_TABULAR = 'https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest'
export const NHD_MAP = 'https://hydro.nationalmap.gov/arcgis/rest/services/NHDPlus_HR/MapServer'
export const WBD_HUC12 = 'https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/6'

export interface FloodZone {
  id: string
  zone: string
  subtype: string
}

export interface SoilUnit {
  name: string
  key: string
  capability?: string
  nccpi?: number
  nccpiCorn?: number
  nccpiSmallGrains?: number
}

export interface HydroFeature {
  name: string
  kind: 'stream' | 'waterbody'
  distance: number
}

export function femaIdentifyUrl(lng: number, lat: number): string {
  const pad = 0.02
  const params = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    sr: '4326',
    layers: 'all:28',
    tolerance: '6',
    mapExtent: `${lng - pad},${lat - pad},${lng + pad},${lat + pad}`,
    imageDisplay: '400,400,96',
    returnGeometry: 'false',
    f: 'json',
  })
  return `${FEMA_MAP}/identify?${params.toString()}`
}

export function parseFloodZones(payload: unknown): FloodZone[] {
  const results = payload && typeof payload === 'object'
    ? (payload as { results?: unknown }).results
    : null
  if (!Array.isArray(results)) return []
  const out: FloodZone[] = []
  const seen = new Set<string>()
  for (const row of results) {
    if (!row || typeof row !== 'object') continue
    const item = row as { attributes?: Record<string, unknown> }
    const attrs = item.attributes || {}
    const zone = String(attrs.FLD_ZONE || '').trim()
    const subtype = String(attrs.ZONE_SUBTY || '').trim()
    const id = String(attrs.FLD_AR_ID || '').trim()
    const key = `${zone}|${subtype}|${id}`
    if (!zone || seen.has(key)) continue
    seen.add(key)
    out.push({ id, zone, subtype })
  }
  return out
}

export function ssurgoInfoUrl(lng: number, lat: number): string {
  const pad = 0.01
  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetFeatureInfo',
    layers: 'mapunitpolyextended',
    query_layers: 'mapunitpolyextended',
    bbox: `${lng - pad},${lat - pad},${lng + pad},${lat + pad}`,
    width: '101',
    height: '101',
    srs: 'EPSG:4326',
    x: '50',
    y: '50',
    info_format: 'text/plain',
  })
  return `${SSURGO_WMS}?${params.toString()}`
}

export function parseSoilText(text: string): SoilUnit | null {
  const name = /muname\s*=\s*'([^']*)'/.exec(text)?.[1]?.trim() || ''
  const key = /mukey\s*=\s*'([^']*)'/.exec(text)?.[1]?.trim() || ''
  if (!name && !key) return null
  const capability = /niccdcd\s*=\s*'([^']*)'/.exec(text)?.[1]?.trim()
    || /iccdcd\s*=\s*'([^']*)'/.exec(text)?.[1]?.trim()
    || ''
  return capability ? { name, key, capability } : { name, key }
}

function finiteCoord(value: number): string | null {
  if (!Number.isFinite(value)) return null
  return String(value)
}

/** Tabular SQL for the map unit, capability class, and NCCPI at a WGS84 point. */
export function ssurgoPointQuery(lng: number, lat: number): string {
  const lon = finiteCoord(lng)
  const la = finiteCoord(lat)
  if (lon == null || la == null) return ''
  return [
    'SELECT mu.mukey, mu.musym, mu.muname, mu.farmlndcl,',
    'ma.drclassdcd, ma.hydgrpdcd, ma.hydclprs, ma.niccdcd, ma.iccdcd,',
    'c.cokey, c.comppct_r, c.nirrcapcl, c.irrcapcl, c.nirrcapscl, c.irrcapscl,',
    'ci.interphr, ci.interphrc, ci.ruledepth',
    'FROM mapunit mu',
    'LEFT JOIN muaggatt ma ON ma.mukey = mu.mukey',
    'LEFT JOIN component c ON c.mukey = mu.mukey',
    "LEFT JOIN cointerp ci ON ci.cokey = c.cokey AND ci.mrulename LIKE '%NCCPI%'",
    `WHERE mu.mukey IN (SELECT mukey FROM SDA_Get_Mukey_from_intersection_with_WktWgs84('point(${lon} ${la})'))`,
  ].join(' ')
}

export function ssurgoTabularBody(query: string): string {
  return JSON.stringify({ query, format: 'JSON+COLUMNNAME' })
}

export function parseSsurgoTable(payload: unknown): Array<Record<string, string>> {
  if (!payload || typeof payload !== 'object') return []
  const table = (payload as { Table?: unknown }).Table
  if (!Array.isArray(table) || table.length < 2 || !Array.isArray(table[0])) return []
  const cols = table[0].map(col => String(col))
  const rows: Array<Record<string, string>> = []
  for (const raw of table.slice(1)) {
    if (!Array.isArray(raw)) continue
    const row: Record<string, string> = {}
    cols.forEach((col, index) => {
      row[col] = raw[index] == null ? '' : String(raw[index]).trim()
    })
    rows.push(row)
  }
  return rows
}

function capabilityCode(soilClass: string, subclass: string): string {
  const cls = soilClass.trim()
  const sub = subclass.trim()
  if (!cls) return ''
  return sub ? `${cls}${sub}` : cls
}

function dominantCapability(rows: Array<Record<string, string>>): string {
  const components = new Map<string, { pct: number; capability: string }>()
  for (const row of rows) {
    const cokey = row.cokey || ''
    if (!cokey || components.has(cokey)) continue
    const pct = Number(row.comppct_r)
    const capability = capabilityCode(row.nirrcapcl || '', row.nirrcapscl || '')
      || capabilityCode(row.irrcapcl || '', row.irrcapscl || '')
    components.set(cokey, { pct: Number.isFinite(pct) ? pct : 0, capability })
  }
  let best = ''
  let bestPct = -1
  for (const item of components.values()) {
    if (!item.capability) continue
    if (item.pct > bestPct) {
      best = item.capability
      bestPct = item.pct
    }
  }
  if (best) return best
  const first = rows[0] || {}
  return (first.niccdcd || first.iccdcd || '').trim()
}

function roundNccpi(value: number): number {
  return Math.round(value * 1000) / 1000
}

function weightedNccpi(
  rows: Array<Record<string, string>>,
  match: (row: Record<string, string>) => boolean,
): number | undefined {
  const byComp = new Map<string, { pct: number; value: number }>()
  for (const row of rows) {
    if (!match(row)) continue
    const cokey = row.cokey || ''
    const pct = Number(row.comppct_r)
    if (row.interphr == null || String(row.interphr).trim() === '') continue
    const value = Number(row.interphr)
    if (!cokey || !Number.isFinite(pct) || !Number.isFinite(value) || byComp.has(cokey)) continue
    byComp.set(cokey, { pct, value })
  }
  let weight = 0
  let sum = 0
  for (const item of byComp.values()) {
    weight += item.pct
    sum += item.pct * item.value
  }
  if (weight <= 0) return undefined
  return roundNccpi(sum / weight)
}

function isOverallNccpi(row: Record<string, string>): boolean {
  if (row.ruledepth === '0') return true
  return /inherent productivity/i.test(row.interphrc || '')
}

/** Aggregate a JSON+COLUMNNAME Tabular payload into one map-unit record. */
export function parseSoilTable(payload: unknown): SoilUnit | null {
  const rows = parseSsurgoTable(payload)
  if (!rows.length) return null
  const first = rows[0]
  const name = (first.muname || '').trim()
  const key = (first.mukey || '').trim()
  if (!name && !key) return null
  const capability = dominantCapability(rows)
  const nccpi = weightedNccpi(rows, isOverallNccpi)
  const nccpiCorn = weightedNccpi(rows, row => row.interphrc === 'Corn')
  const nccpiSmallGrains = weightedNccpi(rows, row => row.interphrc === 'Small grains')
  return {
    name,
    key,
    ...(capability ? { capability } : {}),
    ...(nccpi != null ? { nccpi } : {}),
    ...(nccpiCorn != null ? { nccpiCorn } : {}),
    ...(nccpiSmallGrains != null ? { nccpiSmallGrains } : {}),
  }
}

export function soilFeatureProperties(unit: SoilUnit): Record<string, unknown> {
  return {
    muname: unit.name,
    mukey: unit.key,
    ...(unit.capability ? { capability: unit.capability } : {}),
    ...(unit.nccpi != null ? { nccpi: unit.nccpi } : {}),
    ...(unit.nccpiCorn != null ? { nccpiCorn: unit.nccpiCorn } : {}),
    ...(unit.nccpiSmallGrains != null ? { nccpiSmallGrains: unit.nccpiSmallGrains } : {}),
  }
}

type SoilFetch = (input: string, init?: RequestInit) => Promise<Response>

/** Tabular lookup first, then WMS GetFeatureInfo. Failures stay silent. */
export async function fetchSoilUnit(
  lng: number,
  lat: number,
  fetchImpl: SoilFetch = fetch,
  timeoutMs = 8000,
): Promise<SoilUnit | null> {
  const query = ssurgoPointQuery(lng, lat)
  if (query) {
    try {
      const res = await fetchImpl(SSURGO_TABULAR, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: ssurgoTabularBody(query),
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (res.ok) {
        const unit = parseSoilTable(await res.json())
        if (unit) return unit
      }
    } catch {
      // Timeout and network errors stay silent, matching the other spot lookups.
    }
  }
  try {
    const res = await fetchImpl(ssurgoInfoUrl(lng, lat), { signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) return null
    return parseSoilText(await res.text())
  } catch {
    return null
  }
}

/**
 * NHDPlus HR fields differ by layer. Flowlines (3) have streamorde and hwtype but no elevation;
 * waterbodies (9) have areasqkm and elevation but no streamorde or hwtype. Asking for a field the
 * layer lacks makes USGS answer HTTP 200 with {"error":{"code":400}}.
 */
export function hydroOutFields(layer: 3 | 9, tile: boolean): string {
  const id = tile ? 'permanent_identifier,' : ''
  return layer === 9
    ? id + 'gnis_name,fcode,ftype,reachcode,areasqkm,elevation'
    : id + 'gnis_name,fcode,ftype,streamorde,reachcode,hwtype,areasqkm'
}

export function hydroQueryUrl(layer: 3 | 9, west: number, south: number, east: number, north: number): string {
  const params = new URLSearchParams({
    geometry: `${west},${south},${east},${north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: hydroOutFields(layer, false),
    returnGeometry: 'true',
    outSR: '4326',
    f: 'json',
    resultRecordCount: '200',
  })
  return `${NHD_MAP}/${layer}/query?${params.toString()}`
}

/** Tile query for the map layer. The click lookup stays on hydroQueryUrl. */
export function hydroTileQueryUrl(layer: 3 | 9, west: number, south: number, east: number, north: number): string {
  const params = new URLSearchParams({
    geometry: `${west},${south},${east},${north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: hydroOutFields(layer, true),
    returnGeometry: 'true',
    outSR: '4326',
    f: 'json',
    resultRecordCount: '2000',
  })
  return `${NHD_MAP}/${layer}/query?${params.toString()}`
}

export interface HydroTileFeature {
  type: 'Feature'
  id?: string
  properties: Record<string, unknown>
  geometry: { type: string; coordinates: unknown }
}

/** Stable id for the cache. Popup properties stay the names and codes the panel already reads. */
export function hydroTileFeatures(payload: unknown): { features: HydroTileFeature[]; exceeded: boolean } {
  const raw = asFeatures(payload)
  const geo = esriToGeoJSON(payload)
  const features: HydroTileFeature[] = []
  for (let index = 0; index < geo.features.length; index += 1) {
    const feature = geo.features[index]
    const attrs = raw[index]?.attributes || {}
    const identifier = String(attrs.permanent_identifier ?? attrs.nhdplusid ?? attrs.OBJECTID ?? '').trim()
    const properties = { ...(feature.properties as Record<string, unknown>) }
    delete properties.permanent_identifier
    features.push({
      type: 'Feature',
      ...(identifier ? { id: identifier } : {}),
      properties,
      geometry: feature.geometry as HydroTileFeature['geometry'],
    })
  }
  return { features, exceeded: esriExceeded(payload) }
}

export function esriFailed(payload: unknown): boolean {
  return Boolean(payload && typeof payload === 'object' && (payload as { error?: unknown }).error)
}

/** Esri stops at maxRecordCount and sets exceededTransferLimit when the envelope was cut off. */
export function esriExceeded(payload: unknown, cap = 2000): boolean {
  if (!payload || typeof payload !== 'object') return false
  const row = payload as { exceededTransferLimit?: boolean; features?: unknown }
  if (row.exceededTransferLimit) return true
  return Array.isArray(row.features) && row.features.length >= cap
}

export function hucQueryUrl(lng: number, lat: number): string {
  const params = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'huc12,name,tohuc',
    returnGeometry: 'true',
    outSR: '4326',
    f: 'json',
  })
  return `${WBD_HUC12}/query?${params.toString()}`
}

export function hucByCodeUrl(code: string): string {
  const params = new URLSearchParams({
    where: `huc12='${code.replace(/'/g, '')}'`,
    outFields: 'huc12,name,tohuc',
    returnGeometry: 'false',
    f: 'json',
  })
  return `${WBD_HUC12}/query?${params.toString()}`
}

interface EsriFeature {
  attributes?: Record<string, unknown>
  geometry?: { paths?: number[][][]; rings?: number[][][] }
}

function asFeatures(payload: unknown): EsriFeature[] {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as EsriFeature[] : []
}

function vertexDistance(lng: number, lat: number, geometry: EsriFeature['geometry']): number {
  let best = Infinity
  const lists = [...(geometry?.paths || []), ...(geometry?.rings || []).map(ring => ring)]
  for (const line of lists) {
    for (const pair of line) {
      if (!pair || pair.length < 2) continue
      const d = (pair[0] - lng) ** 2 + (pair[1] - lat) ** 2
      if (d < best) best = d
    }
  }
  return best
}

export function nearestHydro(payload: unknown, lng: number, lat: number, kind: 'stream' | 'waterbody'): HydroFeature | null {
  let best: HydroFeature | null = null
  for (const feature of asFeatures(payload)) {
    const distance = vertexDistance(lng, lat, feature.geometry)
    if (!Number.isFinite(distance)) continue
    const name = String(feature.attributes?.gnis_name || '').trim()
    const candidate = { name, kind, distance }
    if (!best || distance < best.distance || (distance === best.distance && name && !best.name)) best = candidate
  }
  return best
}

export function esriToGeoJSON(payload: unknown): { type: 'FeatureCollection'; features: Array<Record<string, unknown>> } {
  const features = []
  for (const feature of asFeatures(payload)) {
    const props = feature.attributes || {}
    if (feature.geometry?.paths?.length) {
      features.push({
        type: 'Feature',
        properties: { ...props, kind: 'stream' },
        geometry: { type: 'MultiLineString', coordinates: feature.geometry.paths },
      })
    } else if (feature.geometry?.rings?.length) {
      features.push({
        type: 'Feature',
        properties: { ...props, kind: 'waterbody' },
        geometry: { type: 'Polygon', coordinates: feature.geometry.rings },
      })
    }
  }
  return { type: 'FeatureCollection', features }
}
