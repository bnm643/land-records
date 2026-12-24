/** 30-year climate normals, 1991–2020. Precipitation is the EPA EnviroAtlas PRISM
 *  grid. Snowfall is the NOAA NCEI station normal, requested only for the current view.
 *  Both feeds are public, keyless, and CORS-open. Nothing is requested until a layer is on.
 */

export const PRECIP_LAYER_ID = 'annual-precip-normal'
export const SNOWFALL_LAYER_ID = 'annual-snowfall-normal'
export const CLIMATE_GROUP_ID = 'climate'
export const CLIMATE_VIEWPORT_DATASETS = ['snowfall-normals'] as const

export const PRECIP_IMAGE =
  'https://enviroatlas.epa.gov/arcgis/rest/services/PRISM/PRISM_30yr_normals_precipitation_inches_CONUS_1991_2020/ImageServer'
export const PRECIP_TILES =
  `${PRECIP_IMAGE}/exportImage?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image`
export const PRECIP_OPACITY = 0.58
export const PRECIP_ATTRIBUTION = 'PRISM Climate Group, Oregon State University; EPA EnviroAtlas'

export const SNOWFALL_STATIONS =
  'https://gis.ncdc.noaa.gov/arcgis/rest/services/cdo/stations/MapServer/20'
export const SNOWFALL_VALUES = 'https://www.ncei.noaa.gov/access/services/data/v1'
export const SNOWFALL_DATASET = 'normals-annualseasonal-1991-2020'
export const SNOWFALL_MIN_ZOOM = 5
export const SNOWFALL_MAX_STATIONS = 180
export const SNOWFALL_BATCH = 40
export const SNOWFALL_ATTRIBUTION = 'NOAA National Centers for Environmental Information, U.S. Climate Normals 1991–2020'

export const PRECIP_LEGEND = [
  { label: 'Under 10 in/yr', color: '#b9e7f8', shape: 'square' as const },
  { label: '10–20 in/yr', color: '#4fd0fc', shape: 'square' as const },
  { label: '20–30 in/yr', color: '#007fd8', shape: 'square' as const },
  { label: '30–50 in/yr', color: '#002aa4', shape: 'square' as const },
  { label: '50–70 in/yr', color: '#00008b', shape: 'square' as const },
  { label: '70–100 in/yr', color: '#eed8ea', shape: 'square' as const },
  { label: '100–150 in/yr', color: '#af1589', shape: 'square' as const },
  { label: '150–241 in/yr', color: '#66198a', shape: 'square' as const },
]

export const SNOWFALL_BANDS = [
  { max: 1, label: 'Under 1 in/yr', color: '#e2e8f0' },
  { max: 12, label: '1–12 in/yr', color: '#bae6fd' },
  { max: 24, label: '12–24 in/yr', color: '#7dd3fc' },
  { max: 48, label: '24–48 in/yr', color: '#38bdf8' },
  { max: 96, label: '48–96 in/yr', color: '#0284c7' },
  { max: 200, label: '96–200 in/yr', color: '#1d4ed8' },
  { max: Infinity, label: '200+ in/yr', color: '#1e3a8a' },
] as const

export const SNOWFALL_LEGEND = SNOWFALL_BANDS.map(band => ({
  label: band.label,
  color: band.color,
  shape: 'circle' as const,
}))

export function isClimateViewportDataset(dataset: string | null | undefined): boolean {
  return !!dataset && (CLIMATE_VIEWPORT_DATASETS as readonly string[]).includes(dataset)
}

export function precipIdentifyUrl(lat: number, lng: number): string {
  const geometry = JSON.stringify({
    x: lng,
    y: lat,
    spatialReference: { wkid: 4326 },
  })
  const params = new URLSearchParams({
    geometry,
    geometryType: 'esriGeometryPoint',
    returnGeometry: 'false',
    f: 'json',
  })
  return `${PRECIP_IMAGE}/identify?${params.toString()}`
}

export function parsePrecipIdentify(payload: unknown): number | null {
  if (!payload || typeof payload !== 'object') return null
  const raw = (payload as { value?: unknown }).value
  if (raw == null || raw === '' || raw === 'NoData') return null
  const n = Number(raw)
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null
}

export function precipLine(inches: number | null): string {
  if (inches == null) return ''
  return `Average annual precipitation: ${inches.toFixed(1)} in/yr (1991–2020)`
}

export async function fetchPrecipNormal(
  lat: number,
  lng: number,
  fetcher: typeof fetch = fetch,
  timeoutMs = 7000,
): Promise<number | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  try {
    const res = await fetcher(precipIdentifyUrl(lat, lng), { signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) return null
    return parsePrecipIdentify(await res.json())
  } catch {
    return null
  }
}

export interface ViewBox {
  west: number
  south: number
  east: number
  north: number
}

export function snowfallStationsUrl(box: ViewBox): string {
  const params = new URLSearchParams({
    where: '1=1',
    geometry: `${box.west.toFixed(4)},${box.south.toFixed(4)},${box.east.toFixed(4)},${box.north.toFixed(4)}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'STATION_ID,STATION_NAME,STATE,LATITUDE,LONGITUDE',
    returnGeometry: 'true',
    outSR: '4326',
    resultRecordCount: String(SNOWFALL_MAX_STATIONS),
    f: 'json',
  })
  return `${SNOWFALL_STATIONS}/query?${params.toString()}`
}

export function snowfallValuesUrl(stationIds: readonly string[]): string {
  const params = new URLSearchParams({
    dataset: SNOWFALL_DATASET,
    stations: stationIds.join(','),
    dataTypes: 'ANN-SNOW-NORMAL,ANN-PRCP-NORMAL',
    format: 'json',
    includeStationName: 'true',
  })
  return `${SNOWFALL_VALUES}?${params.toString()}`
}

export interface SnowStation {
  id: string
  name: string
  state: string
  lat: number
  lng: number
}

export function parseSnowStations(payload: unknown): SnowStation[] {
  const rows = payload && typeof payload === 'object' ? (payload as { features?: unknown }).features : null
  if (!Array.isArray(rows)) return []
  const out: SnowStation[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const attrs = (row as { attributes?: Record<string, unknown> }).attributes || {}
    const geom = (row as { geometry?: { x?: unknown; y?: unknown } }).geometry
    const id = String(attrs.STATION_ID || '').trim()
    const lat = Number(attrs.LATITUDE ?? geom?.y)
    const lng = Number(attrs.LONGITUDE ?? geom?.x)
    if (!id || seen.has(id) || !Number.isFinite(lat) || !Number.isFinite(lng)) continue
    seen.add(id)
    out.push({
      id,
      name: String(attrs.STATION_NAME || id).trim(),
      state: String(attrs.STATE || '').trim(),
      lat,
      lng,
    })
  }
  return out
}

function inches(value: unknown): number | null {
  if (value == null) return null
  const text = String(value).trim()
  if (!text || text === 'M' || text === '-9999') return null
  const n = Number(text)
  return Number.isFinite(n) ? n : null
}

export interface SnowNormal {
  station: string
  name: string
  snowIn: number | null
  precipIn: number | null
}

export function parseSnowNormals(payload: unknown): SnowNormal[] {
  if (!Array.isArray(payload)) return []
  const out: SnowNormal[] = []
  for (const row of payload) {
    if (!row || typeof row !== 'object') continue
    const item = row as Record<string, unknown>
    const station = String(item.STATION || '').trim()
    if (!station) continue
    out.push({
      station,
      name: String(item.NAME || station).trim(),
      snowIn: inches(item['ANN-SNOW-NORMAL']),
      precipIn: inches(item['ANN-PRCP-NORMAL']),
    })
  }
  return out
}

export function snowfallBand(inchesYr: number): (typeof SNOWFALL_BANDS)[number] {
  const value = Number.isFinite(inchesYr) ? inchesYr : 0
  return SNOWFALL_BANDS.find(band => value < band.max) || SNOWFALL_BANDS[SNOWFALL_BANDS.length - 1]
}

export interface SnowfallFeature {
  type: 'Feature'
  geometry: { type: 'Point'; coordinates: [number, number] }
  properties: {
    station: string
    name: string
    snow: number
    precip: number | null
    color: string
    label: string
  }
}

export function snowfallFeatures(stations: readonly SnowStation[], normals: readonly SnowNormal[]): SnowfallFeature[] {
  const byId = new Map(normals.map(row => [row.station, row]))
  const out: SnowfallFeature[] = []
  for (const station of stations) {
    const normal = byId.get(station.id)
    if (!normal || normal.snowIn == null) continue
    const band = snowfallBand(normal.snowIn)
    out.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [station.lng, station.lat] },
      properties: {
        station: station.id,
        name: normal.name || station.name,
        snow: Math.round(normal.snowIn * 10) / 10,
        precip: normal.precipIn == null ? null : Math.round(normal.precipIn * 10) / 10,
        color: band.color,
        label: `${Math.round(normal.snowIn)} in`,
      },
    })
  }
  return out
}

export function snowfallCollection(
  stations: readonly SnowStation[],
  normals: readonly SnowNormal[],
): { type: 'FeatureCollection'; features: SnowfallFeature[] } {
  return { type: 'FeatureCollection', features: snowfallFeatures(stations, normals) }
}

export function nearestSnowNormal(
  lat: number,
  lng: number,
  stations: readonly SnowStation[],
  normals: readonly SnowNormal[],
): { station: SnowStation; normal: SnowNormal; miles: number } | null {
  const byId = new Map(normals.map(row => [row.station, row]))
  let best: { station: SnowStation; normal: SnowNormal; miles: number } | null = null
  for (const station of stations) {
    const normal = byId.get(station.id)
    if (!normal || (normal.snowIn == null && normal.precipIn == null)) continue
    const miles = haversineMiles(lat, lng, station.lat, station.lng)
    if (!best || miles < best.miles) best = { station, normal, miles }
  }
  return best
}

function haversineMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function snowfallLine(hit: { station: SnowStation; normal: SnowNormal; miles: number } | null): string {
  if (!hit || hit.normal.snowIn == null) return ''
  const inchesYr = Math.round(hit.normal.snowIn * 10) / 10
  const where = hit.normal.name || hit.station.name
  const dist = hit.miles < 0.15 ? '' : `, ${hit.miles.toFixed(1)} mi away`
  return `Average annual snowfall: ${inchesYr.toFixed(1)} in/yr at ${where}${dist} (1991–2020)`
}

export async function fetchSnowfallView(
  box: ViewBox,
  fetcher: typeof fetch = fetch,
  timeoutMs = 12000,
): Promise<{ type: 'FeatureCollection'; features: SnowfallFeature[] }> {
  const empty = { type: 'FeatureCollection' as const, features: [] as SnowfallFeature[] }
  try {
    const stationRes = await fetcher(snowfallStationsUrl(box), { signal: AbortSignal.timeout(timeoutMs) })
    if (!stationRes.ok) return empty
    const stations = parseSnowStations(await stationRes.json()).slice(0, SNOWFALL_MAX_STATIONS)
    if (!stations.length) return empty
    const normals: SnowNormal[] = []
    for (let i = 0; i < stations.length; i += SNOWFALL_BATCH) {
      const batch = stations.slice(i, i + SNOWFALL_BATCH).map(row => row.id)
      const res = await fetcher(snowfallValuesUrl(batch), { signal: AbortSignal.timeout(timeoutMs) })
      if (!res.ok) continue
      normals.push(...parseSnowNormals(await res.json()))
    }
    return snowfallCollection(stations, normals)
  } catch {
    return empty
  }
}

export async function fetchSnowfallAt(
  lat: number,
  lng: number,
  fetcher: typeof fetch = fetch,
  timeoutMs = 10000,
): Promise<string> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return ''
  const pad = 0.45
  try {
    const box = { west: lng - pad, south: lat - pad, east: lng + pad, north: lat + pad }
    const stationRes = await fetcher(snowfallStationsUrl(box), { signal: AbortSignal.timeout(timeoutMs) })
    if (!stationRes.ok) return ''
    const stations = parseSnowStations(await stationRes.json()).slice(0, 40)
    if (!stations.length) return ''
    const res = await fetcher(snowfallValuesUrl(stations.map(row => row.id)), { signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) return ''
    return snowfallLine(nearestSnowNormal(lat, lng, stations, parseSnowNormals(await res.json())))
  } catch {
    return ''
  }
}
