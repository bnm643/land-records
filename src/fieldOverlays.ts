/** Western field overlays. National agency services stay on the publisher.
 * Permittee identifiers and incident commander names are dropped before a popup.
 */

export const FIRE_LAYER_ID = 'nifc-fires'
export const SNOTEL_LAYER_ID = 'snotel-stations'
export const DROUGHT_LAYER_ID = 'usdm-drought'
export const MVUM_LAYER_ID = 'usfs-mvum'
export const BLM_ROUTES_LAYER_ID = 'blm-gtlf'
export const WETLANDS_LAYER_ID = 'nwi-wetlands'
export const RANGE_LAYER_ID = 'usfs-range'

export const FIELD_LAYER_IDS = [
  FIRE_LAYER_ID,
  SNOTEL_LAYER_ID,
  DROUGHT_LAYER_ID,
  MVUM_LAYER_ID,
  BLM_ROUTES_LAYER_ID,
  WETLANDS_LAYER_ID,
  RANGE_LAYER_ID,
] as const

export const FIELD_VIEWPORT_DATASETS = ['fires', 'snotel', 'drought'] as const
export const FIELD_RASTER_DATASETS = ['mvum', 'blm-routes', 'wetlands', 'range'] as const

export const FIRE_HISTORY =
  'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/InterAgencyFirePerimeterHistory_All_Years_View/FeatureServer/0'
export const FIRE_CURRENT_PERIMETERS =
  'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters_Current/FeatureServer/0'
export const FIRE_CURRENT_INCIDENTS =
  'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0'
export const SNOTEL_STATIONS = 'https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/stations'
export const SNOTEL_DATA = 'https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/data'
export const DROUGHT_GEOJSON = 'https://droughtmonitor.unl.edu/data/json/usdm_current.json'
export const MVUM_MAP = 'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_MVUM_01/MapServer'
export const BLM_GTLF_MAP = 'https://gis.blm.gov/arcgis/rest/services/transportation/BLM_Natl_GTLF_Public_Display/MapServer'
export const WETLANDS_MAP = 'https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer'
export const RANGE_MAP = 'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_RangeManagement_01/MapServer'

export const FIRE_MIN_ZOOM = 5
export const SNOTEL_MIN_ZOOM = 6
export const DROUGHT_MIN_ZOOM = 3
export const MVUM_MIN_ZOOM = 8
export const BLM_MIN_ZOOM = 7
export const WETLANDS_MIN_ZOOM = 10
export const RANGE_MIN_ZOOM = 6

export const SNOTEL_COLOR = '#0284c7'
export const FIRE_ACTIVE_COLOR = '#dc2626'
export const FIRE_CURRENT_COLOR = '#ea580c'
export const FIRE_RECENT_COLOR = '#d97706'
export const FIRE_MID_COLOR = '#ca8a04'
export const FIRE_OLD_COLOR = '#78716c'

export const DROUGHT_BANDS = [
  { dm: 0, label: 'D0 Abnormally dry', color: '#ffff00' },
  { dm: 1, label: 'D1 Moderate drought', color: '#fcd37f' },
  { dm: 2, label: 'D2 Severe drought', color: '#ffaa00' },
  { dm: 3, label: 'D3 Extreme drought', color: '#e60000' },
  { dm: 4, label: 'D4 Exceptional drought', color: '#730000' },
] as const

export const FIRE_BANDS = [
  { id: 'active', label: 'Active perimeter or incident', color: FIRE_ACTIVE_COLOR },
  { id: 'current', label: 'Burned this year or last year', color: FIRE_CURRENT_COLOR },
  { id: 'recent', label: 'Burned 1–3 years ago', color: FIRE_RECENT_COLOR },
  { id: 'mid', label: 'Burned 4–7 years ago', color: FIRE_MID_COLOR },
  { id: 'old', label: 'Burned more than 7 years ago', color: FIRE_OLD_COLOR },
] as const

const WESTERN_SNOTEL =
  '*:ID:SNTL,*:CO:SNTL,*:UT:SNTL,*:MT:SNTL,*:WY:SNTL,*:OR:SNTL,*:NV:SNTL,*:AZ:SNTL,*:WA:SNTL,*:NM:SNTL,*:CA:SNTL'

const BLOCKED_FIELD = /permittee|permit_id|permit_cn|permit_status|commander|createdby|modifiedby|phone|email|address/i

export type FireAgeBand = 'active' | 'current' | 'recent' | 'mid' | 'old'

export interface ViewBox {
  west: number
  south: number
  east: number
  north: number
}

export interface FieldRow {
  label: string
  value: string
}

export interface SnotelStation {
  stationTriplet: string
  name: string
  stateCode: string
  elevation: number | null
  latitude: number
  longitude: number
}

export interface SnotelReading {
  date: string
  snowWaterEq: number | null
  snowDepth: number | null
}

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).trim()
}

function finite(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

function attr(props: Record<string, unknown>, ...keys: string[]): unknown {
  const lower = new Map(Object.entries(props).map(([key, value]) => [key.toLowerCase().replace(/\s+/g, '_'), value]))
  for (const key of keys) {
    const hit = lower.get(key.toLowerCase().replace(/\s+/g, '_'))
    if (hit != null && hit !== '') return hit
  }
  return undefined
}

export function isFieldOverlayLayer(id: string | null | undefined): boolean {
  return !!id && (FIELD_LAYER_IDS as readonly string[]).includes(id)
}

export function isFieldViewportDataset(dataset: string | null | undefined): boolean {
  return !!dataset && (FIELD_VIEWPORT_DATASETS as readonly string[]).includes(dataset)
}

export function isFieldRasterDataset(dataset: string | null | undefined): boolean {
  return !!dataset && (FIELD_RASTER_DATASETS as readonly string[]).includes(dataset)
}

export function fireAgeBand(year: unknown, currentYear: number): FireAgeBand {
  const n = finite(year)
  if (n == null) return 'old'
  const age = currentYear - n
  if (age <= 1) return 'current'
  if (age <= 3) return 'recent'
  if (age <= 7) return 'mid'
  return 'old'
}

export function fireFillColor(): unknown[] {
  const expr: unknown[] = ['match', ['get', 'ageBand']]
  for (const band of FIRE_BANDS) expr.push(band.id, band.color)
  expr.push(FIRE_OLD_COLOR)
  return expr
}

export function droughtFillColor(): unknown[] {
  const expr: unknown[] = ['match', ['to-number', ['get', 'DM']]]
  for (const band of DROUGHT_BANDS) expr.push(band.dm, band.color)
  expr.push(DROUGHT_BANDS[0].color)
  return expr
}

export function historicYearFloor(zoom: number, currentYear: number): number | null {
  if (zoom < 6) return currentYear - 10
  if (zoom < 8) return currentYear - 20
  return null
}

export function fireOffsetDegrees(zoom: number): number {
  if (zoom < 6) return 0.02
  if (zoom < 8) return 0.008
  if (zoom < 10) return 0.002
  return 0.0004
}

function envelopeQuery(
  base: string,
  box: ViewBox,
  outFields: string,
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams({
    where: extra.where || '1=1',
    geometry: `${box.west},${box.south},${box.east},${box.north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: extra.resultRecordCount || '2000',
  })
  for (const [key, value] of Object.entries(extra)) {
    if (key === 'where' || key === 'resultRecordCount') continue
    params.set(key, value)
  }
  return `${base}/query?${params.toString()}`
}

export function historicFireQueryUrl(box: ViewBox, zoom: number, currentYear: number): string {
  const floor = historicYearFloor(zoom, currentYear)
  return envelopeQuery(FIRE_HISTORY, box, 'OBJECTID,INCIDENT,GIS_ACRES,FIRE_YEAR,FIRE_YEAR_INT', {
    where: floor == null ? '1=1' : `FIRE_YEAR_INT>=${floor}`,
    maxAllowableOffset: String(fireOffsetDegrees(zoom)),
    orderByFields: 'FIRE_YEAR_INT DESC',
  })
}

export function currentPerimeterQueryUrl(box: ViewBox, zoom: number): string {
  return envelopeQuery(
    FIRE_CURRENT_PERIMETERS,
    box,
    'OBJECTID,poly_IncidentName,poly_GISAcres,poly_DateCurrent,attr_IncidentName,attr_IncidentTypeCategory,attr_PercentContained,attr_IncidentSize,attr_FireDiscoveryDateTime',
    { maxAllowableOffset: String(fireOffsetDegrees(zoom)) },
  )
}

export function currentIncidentQueryUrl(box: ViewBox): string {
  return envelopeQuery(
    FIRE_CURRENT_INCIDENTS,
    box,
    'OBJECTID,IncidentName,IncidentTypeCategory,IncidentSize,PercentContained,FireDiscoveryDateTime,POOState,POOCounty',
  )
}

export function snotelStationsUrl(): string {
  const params = new URLSearchParams({
    stationTriplets: WESTERN_SNOTEL,
    activeOnly: 'true',
  })
  return `${SNOTEL_STATIONS}?${params.toString()}`
}

export function snotelDataUrl(triplet: string, beginDate: string, endDate: string): string {
  const params = new URLSearchParams({
    stationTriplets: triplet,
    elements: 'WTEQ,SNWD',
    duration: 'DAILY',
    beginDate,
    endDate,
  })
  return `${SNOTEL_DATA}?${params.toString()}`
}

export function identifyUrl(
  map: string,
  layers: string,
  lng: number,
  lat: number,
  pad = 0.04,
): string {
  const params = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    sr: '4326',
    layers,
    tolerance: '8',
    mapExtent: `${lng - pad},${lat - pad},${lng + pad},${lat + pad}`,
    imageDisplay: '800,600,96',
    returnGeometry: 'false',
    f: 'json',
  })
  return `${map}/identify?${params.toString()}`
}

export function mvumIdentifyUrl(lng: number, lat: number): string {
  return identifyUrl(MVUM_MAP, 'all:1,2', lng, lat)
}

export function blmIdentifyUrl(lng: number, lat: number): string {
  return identifyUrl(BLM_GTLF_MAP, 'all:0,1,2,3,4,5,6,7', lng, lat)
}

export function wetlandsIdentifyUrl(lng: number, lat: number): string {
  return identifyUrl(WETLANDS_MAP, 'all:0', lng, lat, 0.02)
}

export function rangeIdentifyUrl(lng: number, lat: number): string {
  return identifyUrl(RANGE_MAP, 'all:0,1,2,3', lng, lat)
}

export function mvumTiles(): string {
  return `${MVUM_MAP}/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:1,2&f=image`
}

export function blmTiles(): string {
  return `${BLM_GTLF_MAP}/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:0,1,2,3,4,5,6,7&f=image`
}

export function wetlandsTiles(): string {
  return `${WETLANDS_MAP}/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:0&f=image`
}

export function rangeTiles(): string {
  return `${RANGE_MAP}/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:0,1,2,3&f=image`
}

function asCollection(payload: unknown): GeoJSON.Feature[] {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as GeoJSON.Feature[] : []
}

function pointOrShape(feature: GeoJSON.Feature): GeoJSON.Geometry | null {
  const geometry = feature.geometry
  if (!geometry || geometry.type === 'GeometryCollection') return null
  return geometry
}

export function historicFireFeatures(payload: unknown, currentYear: number): GeoJSON.Feature[] {
  const out: GeoJSON.Feature[] = []
  for (const feature of asCollection(payload)) {
    const geometry = pointOrShape(feature)
    if (!geometry) continue
    const props = (feature.properties || {}) as Record<string, unknown>
    const year = finite(attr(props, 'FIRE_YEAR_INT', 'FIRE_YEAR'))
    const incident = text(attr(props, 'INCIDENT')) || 'Fire perimeter'
    out.push({
      type: 'Feature',
      id: text(attr(props, 'OBJECTID', 'UNQE_FIRE_ID')) || undefined,
      geometry,
      properties: {
        kind: 'historic',
        incident,
        year,
        acres: finite(attr(props, 'GIS_ACRES')),
        ageBand: fireAgeBand(year, currentYear),
      },
    })
  }
  return out
}

export function currentPerimeterFeatures(payload: unknown): GeoJSON.Feature[] {
  const out: GeoJSON.Feature[] = []
  for (const feature of asCollection(payload)) {
    const geometry = pointOrShape(feature)
    if (!geometry) continue
    const props = (feature.properties || {}) as Record<string, unknown>
    const incident = text(attr(props, 'poly_IncidentName', 'attr_IncidentName')) || 'Active fire'
    out.push({
      type: 'Feature',
      id: text(attr(props, 'OBJECTID')) || undefined,
      geometry,
      properties: {
        kind: 'current',
        incident,
        acres: finite(attr(props, 'poly_GISAcres', 'attr_IncidentSize')),
        contained: finite(attr(props, 'attr_PercentContained')),
        category: text(attr(props, 'attr_IncidentTypeCategory')),
        ageBand: 'active',
      },
    })
  }
  return out
}

export function currentIncidentFeatures(payload: unknown): GeoJSON.Feature[] {
  const out: GeoJSON.Feature[] = []
  for (const feature of asCollection(payload)) {
    const geometry = pointOrShape(feature)
    if (!geometry || geometry.type !== 'Point') continue
    const props = stripPrivateFields((feature.properties || {}) as Record<string, unknown>)
    const incident = text(attr(props, 'IncidentName')) || 'Active incident'
    out.push({
      type: 'Feature',
      id: text(attr(props, 'OBJECTID')) || undefined,
      geometry,
      properties: {
        kind: 'incident',
        incident,
        acres: finite(attr(props, 'IncidentSize')),
        contained: finite(attr(props, 'PercentContained')),
        category: text(attr(props, 'IncidentTypeCategory')),
        state: text(attr(props, 'POOState')),
        county: text(attr(props, 'POOCounty')),
        ageBand: 'active',
      },
    })
  }
  return out
}

export function parseSnotelStations(payload: unknown): SnotelStation[] {
  if (!Array.isArray(payload)) return []
  const out: SnotelStation[] = []
  for (const row of payload) {
    if (!row || typeof row !== 'object') continue
    const item = row as Record<string, unknown>
    const latitude = finite(item.latitude)
    const longitude = finite(item.longitude)
    const stationTriplet = text(item.stationTriplet)
    if (!stationTriplet || latitude == null || longitude == null) continue
    if (text(item.networkCode) && text(item.networkCode) !== 'SNTL') continue
    out.push({
      stationTriplet,
      name: text(item.name) || stationTriplet,
      stateCode: text(item.stateCode),
      elevation: finite(item.elevation),
      latitude,
      longitude,
    })
  }
  return out
}

export function snotelInView(stations: SnotelStation[], box: ViewBox): SnotelStation[] {
  return stations.filter(station =>
    station.longitude >= box.west
    && station.longitude <= box.east
    && station.latitude >= box.south
    && station.latitude <= box.north)
}

export function snotelCollection(stations: SnotelStation[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: stations.map(station => ({
      type: 'Feature',
      id: station.stationTriplet,
      geometry: { type: 'Point', coordinates: [station.longitude, station.latitude] },
      properties: {
        id: station.stationTriplet.split(':')[0] || station.stationTriplet,
        stationTriplet: station.stationTriplet,
        name: station.name,
        state: station.stateCode,
        elevation: station.elevation,
      },
    })),
  }
}

export function parseSnotelReadings(payload: unknown): SnotelReading[] {
  if (!Array.isArray(payload) || !payload[0] || typeof payload[0] !== 'object') return []
  const data = (payload[0] as { data?: unknown }).data
  if (!Array.isArray(data)) return []
  const byDate = new Map<string, SnotelReading>()
  for (const series of data) {
    if (!series || typeof series !== 'object') continue
    const element = text((series as { stationElement?: { elementCode?: unknown } }).stationElement?.elementCode)
    const values = (series as { values?: unknown }).values
    if (!Array.isArray(values)) continue
    for (const row of values) {
      if (!row || typeof row !== 'object') continue
      const date = text((row as { date?: unknown }).date)
      if (!date) continue
      const current = byDate.get(date) || { date, snowWaterEq: null, snowDepth: null }
      const value = finite((row as { value?: unknown }).value)
      if (element === 'WTEQ') current.snowWaterEq = value
      if (element === 'SNWD') current.snowDepth = value
      byDate.set(date, current)
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export function droughtCollection(payload: unknown): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  for (const feature of asCollection(payload)) {
    const geometry = pointOrShape(feature)
    if (!geometry) continue
    const props = (feature.properties || {}) as Record<string, unknown>
    const dm = finite(attr(props, 'DM'))
    if (dm == null || dm < 0 || dm > 4) continue
    features.push({
      type: 'Feature',
      id: feature.id,
      geometry,
      properties: { DM: dm },
    })
  }
  return { type: 'FeatureCollection', features }
}

export function droughtInView(collection: GeoJSON.FeatureCollection, box: ViewBox): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: collection.features.filter(feature => geometryHitsView(feature.geometry, box)),
  }
}

function geometryHitsView(geometry: GeoJSON.Geometry | null, box: ViewBox): boolean {
  if (!geometry || geometry.type === 'GeometryCollection') return false
  const coords: number[][] = []
  const walk = (value: unknown) => {
    if (!Array.isArray(value) || !value.length) return
    if (typeof value[0] === 'number' && typeof value[1] === 'number') {
      coords.push(value as number[])
      return
    }
    for (const item of value) walk(item)
  }
  walk((geometry as { coordinates?: unknown }).coordinates)
  if (!coords.length) return true
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const pair of coords) {
    west = Math.min(west, pair[0])
    east = Math.max(east, pair[0])
    south = Math.min(south, pair[1])
    north = Math.max(north, pair[1])
  }
  return west <= box.east && east >= box.west && south <= box.north && north >= box.south
}

export function stripPrivateFields(props: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(props)) {
    if (BLOCKED_FIELD.test(key)) continue
    out[key] = value
  }
  return out
}

export interface IdentifyHit {
  layerId: string
  title: string
  sourceLayer: string
  properties: Record<string, unknown>
}

function identifyResults(payload: unknown): Array<{ layerId?: unknown; layerName?: unknown; attributes?: Record<string, unknown> }> {
  if (!payload || typeof payload !== 'object') return []
  const results = (payload as { results?: unknown }).results
  return Array.isArray(results) ? results as Array<{ layerId?: unknown; layerName?: unknown; attributes?: Record<string, unknown> }> : []
}

export function parseMvumIdentify(payload: unknown): IdentifyHit[] {
  return identifyResults(payload).map(result => {
    const props = stripPrivateFields(result.attributes || {})
    return {
      layerId: MVUM_LAYER_ID,
      title: 'Forest roads and trails',
      sourceLayer: 'mvum',
      properties: {
        name: text(attr(props, 'name', 'id')),
        seasonal: text(attr(props, 'seasonal')),
        surfacetype: text(attr(props, 'surfacetype')),
        symbol: text(attr(props, 'mvum_symbol_name')),
        passenger_dates: text(attr(props, 'passengervehicle_datesopen')),
        highclearance_dates: text(attr(props, 'highclearancevehicle_datesopen')),
        atv_dates: text(attr(props, 'atv_datesopen')),
        motorcycle_dates: text(attr(props, 'motorcycle_datesopen')),
        forest: text(attr(props, 'forestname')),
        kind: Number(result.layerId) === 2 ? 'trail' : 'road',
      },
    }
  }).filter(hit => hit.properties.name || hit.properties.seasonal)
}

export function parseBlmIdentify(payload: unknown): IdentifyHit[] {
  return identifyResults(payload).map(result => {
    const props = stripPrivateFields(result.attributes || {})
    return {
      layerId: BLM_ROUTES_LAYER_ID,
      title: 'BLM routes',
      sourceLayer: 'blm-routes',
      properties: {
        name: text(attr(props, 'ROUTE_PRMRY_NM', 'route_prmry_nm')),
        use: text(result.layerName),
        designation: text(attr(props, 'PLAN_OHV_ROUTE_DSGNTN')),
        surface: text(attr(props, 'OBSRVE_SRFCE_TYPE')),
        season: text(attr(props, 'PLAN_SEASON_RSTRCT_CODE')),
      },
    }
  })
}

export function parseWetlandsIdentify(payload: unknown): IdentifyHit[] {
  return identifyResults(payload).map(result => {
    const props = stripPrivateFields(result.attributes || {})
    return {
      layerId: WETLANDS_LAYER_ID,
      title: 'Wetlands',
      sourceLayer: 'wetlands',
      properties: {
        wetland_type: text(attr(props, 'WETLAND_TYPE')),
        attribute: text(attr(props, 'ATTRIBUTE')),
        acres: finite(attr(props, 'ACRES')),
      },
    }
  }).filter(hit => hit.properties.wetland_type || hit.properties.attribute)
}

export function parseRangeIdentify(payload: unknown): IdentifyHit[] {
  return identifyResults(payload).map(result => {
    const props = stripPrivateFields(result.attributes || {})
    return {
      layerId: RANGE_LAYER_ID,
      title: 'Forest Service range',
      sourceLayer: 'range',
      properties: {
        allot_name: text(attr(props, 'allot_name')),
        pasture_name: text(attr(props, 'pasture_name')),
        feature_type: text(attr(props, 'feature_type')) || text(result.layerName),
        fea_cond_rating: text(attr(props, 'fea_cond_rating')),
        date_last_inspected: text(attr(props, 'date_last_inspected')),
      },
    }
  }).filter(hit =>
    hit.properties.allot_name
    || hit.properties.pasture_name
    || hit.properties.feature_type
    || hit.properties.fea_cond_rating)
}

function push(rows: FieldRow[], label: string, value: unknown, suffix = '') {
  const raw = text(value)
  if (!raw) return
  rows.push({ label, value: suffix ? `${raw}${suffix}` : raw })
}

export function fieldDetailRows(layerId: string, props: Record<string, unknown>): FieldRow[] {
  const clean = stripPrivateFields(props)
  const rows: FieldRow[] = []
  if (layerId === FIRE_LAYER_ID) {
    push(rows, 'Incident', attr(clean, 'incident'))
    const kind = text(attr(clean, 'kind'))
    if (kind === 'historic') push(rows, 'Year', attr(clean, 'year'))
    if (kind === 'current') rows.push({ label: 'Status', value: 'Active perimeter' })
    if (kind === 'incident') rows.push({ label: 'Status', value: 'Active incident' })
    const acres = finite(attr(clean, 'acres'))
    if (acres != null) rows.push({ label: 'Acres', value: acres.toLocaleString('en-US') })
    const contained = finite(attr(clean, 'contained'))
    if (contained != null) rows.push({ label: 'Percent contained', value: String(contained) })
    push(rows, 'Type', attr(clean, 'category'))
    push(rows, 'County', attr(clean, 'county'))
    push(rows, 'State', attr(clean, 'state'))
    return rows
  }
  if (layerId === SNOTEL_LAYER_ID) {
    push(rows, 'Station', attr(clean, 'name'))
    push(rows, 'Station id', attr(clean, 'stationTriplet'))
    const elevation = finite(attr(clean, 'elevation'))
    if (elevation != null) rows.push({ label: 'Elevation', value: `${Math.round(elevation).toLocaleString('en-US')} ft` })
    push(rows, 'State', attr(clean, 'state'))
    return rows
  }
  if (layerId === DROUGHT_LAYER_ID) {
    const dm = finite(attr(clean, 'DM'))
    const band = DROUGHT_BANDS.find(item => item.dm === dm)
    rows.push({ label: 'Drought class', value: band?.label || 'Drought' })
    return rows
  }
  if (layerId === MVUM_LAYER_ID) {
    push(rows, 'Name', attr(clean, 'name'))
    push(rows, 'Kind', attr(clean, 'kind'))
    push(rows, 'Seasonal', attr(clean, 'seasonal'))
    push(rows, 'Surface', attr(clean, 'surfacetype'))
    push(rows, 'Symbol', attr(clean, 'symbol'))
    push(rows, 'Passenger vehicles open', attr(clean, 'passenger_dates'))
    push(rows, 'High-clearance open', attr(clean, 'highclearance_dates'))
    push(rows, 'ATV open', attr(clean, 'atv_dates'))
    push(rows, 'Motorcycle open', attr(clean, 'motorcycle_dates'))
    push(rows, 'Forest', attr(clean, 'forest'))
    return rows
  }
  if (layerId === BLM_ROUTES_LAYER_ID) {
    push(rows, 'Route', attr(clean, 'name'))
    push(rows, 'Use', attr(clean, 'use'))
    push(rows, 'Designation', attr(clean, 'designation'))
    push(rows, 'Surface', attr(clean, 'surface'))
    push(rows, 'Season', attr(clean, 'season'))
    return rows
  }
  if (layerId === WETLANDS_LAYER_ID) {
    push(rows, 'Wetland type', attr(clean, 'wetland_type'))
    push(rows, 'Attribute', attr(clean, 'attribute'))
    const acres = finite(attr(clean, 'acres'))
    if (acres != null) rows.push({ label: 'Acres', value: acres.toLocaleString('en-US') })
    return rows
  }
  if (layerId === RANGE_LAYER_ID) {
    push(rows, 'Allotment', attr(clean, 'allot_name'))
    push(rows, 'Pasture', attr(clean, 'pasture_name'))
    push(rows, 'Feature', attr(clean, 'feature_type'))
    push(rows, 'Condition', attr(clean, 'fea_cond_rating'))
    push(rows, 'Last inspected', attr(clean, 'date_last_inspected'))
    return rows
  }
  return rows
}

export function fieldSpotLabel(layerId: string, props: Record<string, unknown>, title: string): { label: string; detail: string } {
  const rows = fieldDetailRows(layerId, props)
  return {
    label: rows[0]?.value || title,
    detail: rows.slice(1, 3).map(row => row.value).join(' · '),
  }
}
