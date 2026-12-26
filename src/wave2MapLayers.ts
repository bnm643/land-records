/** Wave 2 professional map overlays. CDL and HMS stay behind Pages proxies.
 * FCC mobile hexes and NASA GIBS fire tiles are read from the publishers.
 */

export const CDL_LAYER_ID = 'nass-cdl-2025'
export const FCC_MOBILE_LAYER_ID = 'fcc-mobile-coverage'
export const HMS_SMOKE_LAYER_ID = 'noaa-hms-smoke'
export const VIIRS_HOTSPOT_LAYER_ID = 'nasa-viirs-hotspots'

export const WAVE2_LAYER_IDS = [
  CDL_LAYER_ID,
  FCC_MOBILE_LAYER_ID,
  HMS_SMOKE_LAYER_ID,
  VIIRS_HOTSPOT_LAYER_ID,
] as const

export const WAVE2_VIEWPORT_DATASETS = ['fcc-mobile', 'hms-smoke'] as const

export const CDL_TILES = '/api/cdl-tile?z={z}&x={x}&y={y}'
export const HMS_SMOKE_URL = '/api/hms-smoke'
export const FCC_MOBILE_SERVICE =
  'https://services8.arcgis.com/peDZJliSvYims39Q/arcgis/rest/services/FCC_Mobile_Broadband_Data_Collection_(Latest)/FeatureServer'
export const VIIRS_WMS =
  'https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi'
export const VIIRS_TILES =
  `${VIIRS_WMS}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=VIIRS_NOAA20_Thermal_Anomalies_375m_All&STYLES=&FORMAT=image/png&TRANSPARENT=true&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256&TIME=default`

export const FCC_MOBILE_MIN_ZOOM = 7
export const FCC_MOBILE_FEATURE_CAP = 2000
export const HMS_SMOKE_MIN_ZOOM = 3
export const CDL_MIN_ZOOM = 4
export const VIIRS_MIN_ZOOM = 3

export const FCC_OUT_FIELDS = [
  'OBJECTID',
  'h3_id',
  'state',
  'Best_Available_Tech',
  'mindown_4GLTE',
  'mindown_5GNR',
  'ATT_4GLTE_minsignal',
  'ATT_5GNR_7_1_minsignal',
  'ATT_5GNR_35_3_minsignal',
  'TMobile_4GLTE_minsignal',
  'TMobile_5GNR_7_1_minsignal',
  'TMobile_5GNR_35_3_minsignal',
  'Verizon_4GLTE_minsignal',
  'Verizon_5GNR_7_1_minsignal',
  'Verizon_5GNR_35_3_minsignal',
].join(',')

const NO_SIGNAL = -120
const OFFICIAL_FCC = 'https://broadbandmap.fcc.gov/'
const OFFICIAL_HMS = 'https://www.ospo.noaa.gov/products/land/hms.html'
const OFFICIAL_CDL = 'https://nassgeodata.gmu.edu/CropScape/'
const OFFICIAL_VIIRS = 'https://firms.modaps.eosdis.nasa.gov/'

export interface ViewBox {
  west: number
  south: number
  east: number
  north: number
}

export interface Wave2Row {
  label: string
  value: string
}

export interface Wave2Feature {
  type: 'Feature'
  id?: string
  properties: Record<string, unknown>
  geometry: { type: string; coordinates: unknown }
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

export function isWave2Layer(id: string | null | undefined): boolean {
  if (!id) return false
  return (WAVE2_LAYER_IDS as readonly string[]).includes(id.split('--')[0])
}

export function isWave2ViewportDataset(dataset: string | null | undefined): boolean {
  return !!dataset && (WAVE2_VIEWPORT_DATASETS as readonly string[]).includes(dataset)
}

export function fccMobileResolution(zoom: number): 6 | 7 | 8 {
  if (zoom >= 11) return 8
  if (zoom >= 9) return 7
  return 6
}

export function fccMobileLayerIndex(zoom: number): 0 | 1 | 2 {
  const resolution = fccMobileResolution(zoom)
  if (resolution === 8) return 2
  if (resolution === 7) return 1
  return 0
}

export function fccMobileQueryUrl(box: ViewBox, zoom: number): string {
  const params = new URLSearchParams({
    where: '1=1',
    geometry: `${box.west},${box.south},${box.east},${box.north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: FCC_OUT_FIELDS,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: String(FCC_MOBILE_FEATURE_CAP),
  })
  return `${FCC_MOBILE_SERVICE}/${fccMobileLayerIndex(zoom)}/query?${params.toString()}`
}

export function wave2QueryUrl(dataset: string, box: ViewBox, zoom: number): string | null {
  if (dataset === 'fcc-mobile') return fccMobileQueryUrl(box, zoom)
  if (dataset === 'hms-smoke') return HMS_SMOKE_URL
  return null
}

function signalPresent(value: unknown): boolean {
  const n = finite(value)
  return n != null && n > NO_SIGNAL
}

export function fccTechLabel(props: Record<string, unknown>): string {
  const fiveG = finite(attr(props, 'mindown_5GNR', 'mindown_5gnr'))
  const lte = finite(attr(props, 'mindown_4GLTE', 'mindown_4glte'))
  const tech = finite(attr(props, 'Best_Available_Tech', 'best_available_tech', 'tech'))
  if (fiveG === 35 || tech === 1) return '5G 35/3'
  if (fiveG === 7 || tech === 3) return '5G 7/1'
  if (lte != null || tech === 5) return '4G LTE'
  return 'No published mobile coverage'
}

export function fccCoverageBand(props: Record<string, unknown>): '5g-fast' | '5g' | 'lte' | 'none' {
  const label = fccTechLabel(props)
  if (label === '5G 35/3') return '5g-fast'
  if (label === '5G 7/1') return '5g'
  if (label === '4G LTE') return 'lte'
  return 'none'
}

function carrierTech(props: Record<string, unknown>, prefix: string): string {
  const fiveG35 = signalPresent(attr(props, `${prefix}_5GNR_35_3_minsignal`, `${prefix.toLowerCase()}_5gnr_35_3_minsignal`))
  const fiveG7 = signalPresent(attr(props, `${prefix}_5GNR_7_1_minsignal`, `${prefix.toLowerCase()}_5gnr_7_1_minsignal`))
  const lte = signalPresent(attr(props, `${prefix}_4GLTE_minsignal`, `${prefix.toLowerCase()}_4glte_minsignal`))
  if (fiveG35) return '5G 35/3'
  if (fiveG7) return '5G 7/1'
  if (lte) return '4G LTE'
  return ''
}

export function fccCarrierSummary(props: Record<string, unknown>): string {
  const rows = [
    ['AT&T', carrierTech(props, 'ATT')],
    ['T-Mobile', carrierTech(props, 'TMobile')],
    ['Verizon', carrierTech(props, 'Verizon')],
  ].filter(([, tech]) => tech)
  return rows.map(([name, tech]) => `${name} ${tech}`).join('; ')
}

function asFeatures(payload: unknown): Array<{
  properties?: Record<string, unknown>
  attributes?: Record<string, unknown>
  geometry?: Record<string, unknown>
  id?: unknown
}> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features)
    ? features as Array<{
      properties?: Record<string, unknown>
      attributes?: Record<string, unknown>
      geometry?: Record<string, unknown>
      id?: unknown
    }>
    : []
}

function geojsonGeometry(geometry: Record<string, unknown> | undefined): Wave2Feature['geometry'] | null {
  if (!geometry) return null
  if (typeof geometry.type === 'string' && geometry.coordinates != null) {
    return { type: geometry.type, coordinates: geometry.coordinates }
  }
  const rings = geometry.rings
  if (Array.isArray(rings) && rings.length) return { type: 'Polygon', coordinates: rings }
  return null
}

function inBox(ring: unknown, box: ViewBox): boolean {
  if (!Array.isArray(ring) || !ring.length) return false
  const first = Array.isArray(ring[0]) && typeof ring[0][0] !== 'number' ? ring[0] : ring
  if (!Array.isArray(first)) return false
  return first.some(point => {
    if (!Array.isArray(point)) return false
    const lng = Number(point[0])
    const lat = Number(point[1])
    return Number.isFinite(lng) && Number.isFinite(lat)
      && lng >= box.west && lng <= box.east && lat >= box.south && lat <= box.north
  })
}

export function normalizeFccFeature(props: Record<string, unknown>): Record<string, unknown> {
  const tech = fccTechLabel(props)
  const carriers = fccCarrierSummary(props)
  return {
    name: tech,
    tech,
    band: fccCoverageBand(props),
    carriers,
    hex: text(attr(props, 'h3_id')),
    state: text(attr(props, 'state')),
    href: OFFICIAL_FCC,
  }
}

export function normalizeSmokeFeature(props: Record<string, unknown>): Record<string, unknown> {
  const density = text(attr(props, 'density')) || 'Light'
  return {
    name: text(attr(props, 'name')) || `Smoke (${density})`,
    density,
    satellite: text(attr(props, 'satellite')),
    start: text(attr(props, 'start')),
    end: text(attr(props, 'end')),
    href: OFFICIAL_HMS,
  }
}

export function wave2Features(dataset: string, payload: unknown, box?: ViewBox): Wave2Feature[] {
  const out: Wave2Feature[] = []
  for (const feature of asFeatures(payload)) {
    const geometry = geojsonGeometry(feature.geometry)
    if (!geometry) continue
    const raw = { ...(feature.attributes || {}), ...(feature.properties || {}) }
    if (dataset === 'hms-smoke' && box) {
      const coords = geometry.coordinates
      const ring = Array.isArray(coords) ? coords[0] : null
      if (!inBox(ring, box) && !ringIntersectsBox(ring, box)) continue
    }
    const id = text(attr(raw, 'objectid', 'h3_id')) || text(feature.id)
    out.push({
      type: 'Feature',
      ...(id ? { id } : {}),
      properties: dataset === 'fcc-mobile' ? normalizeFccFeature(raw) : normalizeSmokeFeature(raw),
      geometry,
    })
  }
  return out
}

function ringIntersectsBox(ring: unknown, box: ViewBox): boolean {
  if (!Array.isArray(ring)) return false
  let minLng = Infinity
  let minLat = Infinity
  let maxLng = -Infinity
  let maxLat = -Infinity
  for (const point of ring) {
    if (!Array.isArray(point)) continue
    const lng = Number(point[0])
    const lat = Number(point[1])
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue
    minLng = Math.min(minLng, lng)
    minLat = Math.min(minLat, lat)
    maxLng = Math.max(maxLng, lng)
    maxLat = Math.max(maxLat, lat)
  }
  if (!Number.isFinite(minLng)) return false
  return minLng <= box.east && maxLng >= box.west && minLat <= box.north && maxLat >= box.south
}

function push(rows: Wave2Row[], label: string, value: unknown) {
  const raw = text(value)
  if (!raw) return
  rows.push({ label, value: raw })
}

export function wave2DetailRows(layerId: string, props: Record<string, unknown>): Wave2Row[] {
  const rows: Wave2Row[] = []
  const base = layerId.split('--')[0]
  if (base === FCC_MOBILE_LAYER_ID) {
    push(rows, 'Best technology', attr(props, 'tech', 'name'))
    push(rows, 'Carriers', attr(props, 'carriers'))
    push(rows, 'H3 hex', attr(props, 'hex'))
    push(rows, 'State', attr(props, 'state'))
    return rows
  }
  if (base === HMS_SMOKE_LAYER_ID) {
    push(rows, 'Smoke', attr(props, 'density', 'name'))
    push(rows, 'Satellite', attr(props, 'satellite'))
    push(rows, 'Start', attr(props, 'start'))
    push(rows, 'End', attr(props, 'end'))
    return rows
  }
  return rows
}

export function wave2OfficialHref(layerId: string, props: Record<string, unknown>): string {
  const href = text(props.href)
  if (href.startsWith('https://')) return href
  const base = layerId.split('--')[0]
  if (base === FCC_MOBILE_LAYER_ID) return OFFICIAL_FCC
  if (base === HMS_SMOKE_LAYER_ID) return OFFICIAL_HMS
  if (base === CDL_LAYER_ID) return OFFICIAL_CDL
  if (base === VIIRS_HOTSPOT_LAYER_ID) return OFFICIAL_VIIRS
  return ''
}
