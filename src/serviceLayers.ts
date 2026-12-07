/** Runtime map services. National extracts stay on the agency server. */

export const FEMA_MAP = 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer'
export const FEMA_TILES =
  `${FEMA_MAP}/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:28&f=image`
export const SSURGO_WMS = 'https://SDMDataAccess.sc.egov.usda.gov/Spatial/SDM.wms'
export const SSURGO_TILES =
  `${SSURGO_WMS}?service=WMS&version=1.1.1&request=GetMap&layers=mapunitpoly&styles=&format=image/png&transparent=true&srs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256`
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
  return { name, key }
}

export function hydroQueryUrl(layer: 3 | 9, west: number, south: number, east: number, north: number): string {
  const params = new URLSearchParams({
    geometry: `${west},${south},${east},${north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'gnis_name,fcode,ftype',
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
    outFields: 'permanent_identifier,gnis_name,fcode,ftype',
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
