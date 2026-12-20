/** Viewport lookups for critical habitat and big-game migration corridors.
 * Agency geometry stays on the publisher. The map asks for the current view.
 */

import {
  geometryFromPaths,
  geometryFromPoint,
  geometryFromRings,
  outlineOffsetDegrees,
} from './huntAccess'

export const CRITICAL_HABITAT_LAYER_ID = 'usfws-critical-habitat'
export const ID_MIGRATION_LAYER_ID = 'id-migration'
export const CO_MIGRATION_LAYER_ID = 'co-migration'
export const WY_MIGRATION_LAYER_ID = 'wy-migration'

export const WILDLIFE_ACCESS_LAYER_IDS = [
  CRITICAL_HABITAT_LAYER_ID,
  ID_MIGRATION_LAYER_ID,
  CO_MIGRATION_LAYER_ID,
  WY_MIGRATION_LAYER_ID,
] as const

export const HABITAT_MIN_ZOOM = 6
export const MIGRATION_MIN_ZOOM = 6
export const HABITAT_MAX_SPAN = 8
export const MIGRATION_MAX_SPAN = 8

export const CRITICAL_HABITAT_QUERY =
  'https://services.arcgis.com/QVENGdaPbd4LUkLV/arcgis/rest/services/USFWS_Critical_Habitat/FeatureServer/0/query'

export interface WildlifeAccessRecord {
  name: string
  kind: string
  species: string
  scientific: string
  status: string
  unit: string
  herd: string
  use: string
  agency: string
  program: string
  href: string
}

interface HabitatService {
  id: string
  query: string
  outFields: string
  agency: string
  program: string
  href: string
  cap: string
  kind: 'habitat' | 'migration'
  species?: string
}

const SERVICES: HabitatService[] = [
  {
    id: CRITICAL_HABITAT_LAYER_ID,
    query: CRITICAL_HABITAT_QUERY,
    outFields: 'OBJECTID,comname,sciname,unit,unitname,status,listing_status,spcode',
    agency: 'U.S. Fish and Wildlife Service',
    program: 'Critical habitat',
    href: 'https://www.fws.gov/program/critical-habitat',
    cap: '400',
    kind: 'habitat',
  },
  {
    id: ID_MIGRATION_LAYER_ID,
    query: 'https://gist.itd.idaho.gov/hosting/rest/services/WVC_Layers/MapServer/18/query',
    outFields: 'OBJECTID,Herd,MigrationClass,Stopover,Symbol',
    agency: 'Idaho Fish and Game',
    program: 'Mule deer migration',
    href: 'https://idfg.idaho.gov/conservation/big-game',
    cap: '400',
    kind: 'migration',
    species: 'Mule deer',
  },
  {
    id: `${CO_MIGRATION_LAYER_ID}-elk`,
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWSpeciesData/FeatureServer/40/query',
    outFields: 'FID,ACTIVITYCO',
    agency: 'Colorado Parks and Wildlife',
    program: 'Elk migration corridor',
    href: 'https://cpw.state.co.us/learn/Pages/KMZ-Maps.aspx',
    cap: '300',
    kind: 'migration',
    species: 'Elk',
  },
  {
    id: `${CO_MIGRATION_LAYER_ID}-mule-deer`,
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWSpeciesData/FeatureServer/102/query',
    outFields: 'FID,ACTIVITYCO',
    agency: 'Colorado Parks and Wildlife',
    program: 'Mule deer migration corridor',
    href: 'https://cpw.state.co.us/learn/Pages/KMZ-Maps.aspx',
    cap: '300',
    kind: 'migration',
    species: 'Mule deer',
  },
  {
    id: `${CO_MIGRATION_LAYER_ID}-pronghorn`,
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWSpeciesData/FeatureServer/119/query',
    outFields: 'FID,ACTIVITYCO',
    agency: 'Colorado Parks and Wildlife',
    program: 'Pronghorn migration corridor',
    href: 'https://cpw.state.co.us/learn/Pages/KMZ-Maps.aspx',
    cap: '300',
    kind: 'migration',
    species: 'Pronghorn',
  },
  {
    id: `${WY_MIGRATION_LAYER_ID}-antelope`,
    query: 'https://gis.deq.wyo.gov/arcgis/rest/services/WY_WILDLIFE_LAYERS/MapServer/4/query',
    outFields: 'OBJECTID,SPECIES',
    agency: 'Wyoming Game and Fish Department',
    program: 'Antelope migration route',
    href: 'https://wgfd.wyo.gov/wyoming-wildlife/movement-matters/big-game-migration',
    cap: '400',
    kind: 'migration',
    species: 'Antelope',
  },
  {
    id: `${WY_MIGRATION_LAYER_ID}-elk`,
    query: 'https://gis.deq.wyo.gov/arcgis/rest/services/WY_WILDLIFE_LAYERS/MapServer/7/query',
    outFields: 'OBJECTID,SPECIES',
    agency: 'Wyoming Game and Fish Department',
    program: 'Elk migration route',
    href: 'https://wgfd.wyo.gov/wyoming-wildlife/movement-matters/big-game-migration',
    cap: '400',
    kind: 'migration',
    species: 'Elk',
  },
  {
    id: `${WY_MIGRATION_LAYER_ID}-mule-deer`,
    query: 'https://gis.deq.wyo.gov/arcgis/rest/services/WY_WILDLIFE_LAYERS/MapServer/11/query',
    outFields: 'OBJECTID,SPECIES',
    agency: 'Wyoming Game and Fish Department',
    program: 'Mule deer migration route',
    href: 'https://wgfd.wyo.gov/wyoming-wildlife/movement-matters/big-game-migration',
    cap: '400',
    kind: 'migration',
    species: 'Mule deer',
  },
]

const LAYER_SERVICES: Record<string, string[]> = {
  [CRITICAL_HABITAT_LAYER_ID]: [CRITICAL_HABITAT_LAYER_ID],
  [ID_MIGRATION_LAYER_ID]: [ID_MIGRATION_LAYER_ID],
  [CO_MIGRATION_LAYER_ID]: [
    `${CO_MIGRATION_LAYER_ID}-elk`,
    `${CO_MIGRATION_LAYER_ID}-mule-deer`,
    `${CO_MIGRATION_LAYER_ID}-pronghorn`,
  ],
  [WY_MIGRATION_LAYER_ID]: [
    `${WY_MIGRATION_LAYER_ID}-antelope`,
    `${WY_MIGRATION_LAYER_ID}-elk`,
    `${WY_MIGRATION_LAYER_ID}-mule-deer`,
  ],
}

const byId = new Map(SERVICES.map(service => [service.id, service]))

function text(value: unknown): string {
  if (value == null) return ''
  const raw = String(value).trim()
  if (!raw || raw.toLowerCase() === 'null') return ''
  return raw
}

export function isWildlifeAccessLayer(id: string | null | undefined): boolean {
  return !!id && (WILDLIFE_ACCESS_LAYER_IDS as readonly string[]).includes(id)
}

export function isWildlifeAccessSource(sourceLayer: string | null | undefined): boolean {
  return sourceLayer === 'habitat' || sourceLayer === 'migration'
}

export function isWildlifeAccessDataset(dataset: string | null | undefined): boolean {
  return dataset === 'habitat' || dataset === 'migration'
}

export function wildlifeAccessInView(kind: 'habitat' | 'migration', zoom: number, spanDeg: number): boolean {
  if (!Number.isFinite(zoom) || !Number.isFinite(spanDeg) || spanDeg <= 0) return false
  if (kind === 'habitat') return zoom >= HABITAT_MIN_ZOOM && spanDeg <= HABITAT_MAX_SPAN
  return zoom >= MIGRATION_MIN_ZOOM && spanDeg <= MIGRATION_MAX_SPAN
}

export function wildlifeOffsetDegrees(zoom: number): number {
  return outlineOffsetDegrees(zoom)
}

function queryParams(
  service: HabitatService,
  geometry: string,
  geometryType: 'esriGeometryPoint' | 'esriGeometryEnvelope',
  offset?: number,
): string {
  const params = new URLSearchParams({
    where: '1=1',
    geometry,
    geometryType,
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: service.outFields,
    returnGeometry: geometryType === 'esriGeometryPoint' ? 'false' : 'true',
    outSR: '4326',
    returnZ: 'false',
    returnM: 'false',
    resultRecordCount: geometryType === 'esriGeometryPoint' ? '8' : service.cap,
    f: 'json',
  })
  if (offset != null) params.set('maxAllowableOffset', String(offset))
  return `${service.query}?${params.toString()}`
}

export function wildlifeViewQueryUrls(
  layerId: string,
  west: number,
  south: number,
  east: number,
  north: number,
  offsetDegrees: number,
): string[] {
  if (![west, south, east, north, offsetDegrees].every(Number.isFinite)) return []
  const ids = LAYER_SERVICES[layerId] || []
  return ids.flatMap(id => {
    const service = byId.get(id)
    if (!service) return []
    return [queryParams(service, `${west},${south},${east},${north}`, 'esriGeometryEnvelope', offsetDegrees)]
  })
}

export function wildlifePointQueryUrls(layerId: string, lng: number, lat: number): string[] {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return []
  const ids = LAYER_SERVICES[layerId] || []
  return ids.flatMap(id => {
    const service = byId.get(id)
    if (!service) return []
    return [queryParams(service, `${lng},${lat}`, 'esriGeometryPoint')]
  })
}

function blank(service: HabitatService, patch: Partial<WildlifeAccessRecord>): WildlifeAccessRecord {
  return {
    name: '',
    kind: service.kind,
    species: service.species || '',
    scientific: '',
    status: '',
    unit: '',
    herd: '',
    use: '',
    agency: service.agency,
    program: service.program,
    href: service.href,
    ...patch,
  }
}

function idahoUse(attrs: Record<string, unknown>): string {
  const stopover = text(attrs.Stopover)
  if (stopover === '1') return 'Stopover'
  const raw = text(attrs.MigrationClass) || text(attrs.Symbol)
  if (raw === '1 individual') return 'Low use, 1 collared animal'
  if (raw === '10 to 20%') return 'Medium use, 10 to 20% of collared animals'
  if (raw === 'greater than 20%') return 'High use, more than 20% of collared animals'
  return raw
}

export function recordFromAttributes(serviceId: string, attrs: Record<string, unknown>): WildlifeAccessRecord | null {
  const service = byId.get(serviceId)
  if (!service) return null
  if (service.id === CRITICAL_HABITAT_LAYER_ID) {
    const species = text(attrs.comname)
    if (!species) return null
    const unit = text(attrs.unitname) || text(attrs.unit)
    const status = text(attrs.listing_status) || text(attrs.status)
    return blank(service, {
      name: species,
      species,
      scientific: text(attrs.sciname),
      status,
      unit,
    })
  }
  if (service.id === ID_MIGRATION_LAYER_ID) {
    const herd = text(attrs.Herd)
    const use = idahoUse(attrs)
    if (!herd && !use) return null
    return blank(service, {
      name: herd ? `${herd} mule deer` : 'Mule deer migration',
      herd,
      use,
    })
  }
  if (service.kind === 'migration') {
    const species = text(attrs.SPECIES) || service.species || ''
    if (!species) return null
    return blank(service, {
      name: `${species} migration`,
      species,
    })
  }
  return null
}

interface EsriFeature {
  attributes?: Record<string, unknown>
  properties?: Record<string, unknown>
  geometry?: { rings?: number[][][]; paths?: number[][][]; x?: number; y?: number; type?: string; coordinates?: unknown }
}

function asFeatures(payload: unknown): EsriFeature[] {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as EsriFeature[] : []
}

function geometryFromGeoJson(geometry: EsriFeature['geometry']): GeoJSON.Geometry | null {
  if (!geometry || !geometry.type) return null
  if (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon' || geometry.type === 'LineString' || geometry.type === 'MultiLineString' || geometry.type === 'Point') {
    return geometry as GeoJSON.Geometry
  }
  return null
}

export function featuresFromWildlifePayload(serviceId: string, payload: unknown): GeoJSON.Feature[] {
  const features: GeoJSON.Feature[] = []
  let index = 0
  for (const feature of asFeatures(payload)) {
    const attrs = feature.attributes || feature.properties || {}
    const record = recordFromAttributes(serviceId, attrs)
    const geometry = geometryFromRings(feature.geometry?.rings)
      || geometryFromPaths(feature.geometry?.paths)
      || geometryFromPoint(feature.geometry?.x, feature.geometry?.y)
      || geometryFromGeoJson(feature.geometry)
    if (!record || !geometry) continue
    index += 1
    features.push({
      type: 'Feature',
      id: `${serviceId}:${index}`,
      properties: { ...record },
      geometry,
    })
  }
  return features
}

export function recordsFromWildlifePayload(serviceId: string, payload: unknown): WildlifeAccessRecord[] {
  const rows: WildlifeAccessRecord[] = []
  const seen = new Set<string>()
  for (const feature of asFeatures(payload)) {
    const record = recordFromAttributes(serviceId, feature.attributes || feature.properties || {})
    if (!record) continue
    const key = `${record.program}|${record.name}|${record.unit}|${record.use}`
    if (seen.has(key)) continue
    seen.add(key)
    rows.push(record)
  }
  return rows
}

export function serviceIdForQueryUrl(url: string): string | null {
  for (const service of SERVICES) {
    if (url.startsWith(service.query)) return service.id
  }
  return null
}

export function wildlifeAccessDetailRows(props: Record<string, unknown>): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = []
  const push = (label: string, value: unknown) => {
    const shown = text(value)
    if (shown) rows.push({ label, value: shown })
  }
  const kind = text(props.kind)
  if (kind === 'habitat') {
    push('Species', props.species || props.name)
    push('Scientific name', props.scientific)
    push('Listing status', props.status)
    push('Habitat unit', props.unit)
    push('Program', props.program)
    push('Agency', props.agency)
    return rows
  }
  push('Corridor', props.name)
  push('Species', props.species)
  push('Herd', props.herd)
  push('Migration use', props.use)
  push('Program', props.program)
  push('Agency', props.agency)
  return rows
}

export function wildlifeAccessSpotLabel(props: Record<string, unknown>, title: string): { label: string; detail: string } {
  const rows = wildlifeAccessDetailRows(props)
  return {
    label: rows[0]?.value || title,
    detail: rows.slice(1, 3).map(row => row.value).join(' · '),
  }
}
