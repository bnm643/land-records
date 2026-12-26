/** Wave 1 professional map overlays. Agency servers stay on the publisher.
 * Mineral-right `casename` and recreation `site_contact_notes` stay out of
 * queries, rendered properties, and inspect rows.
 */

export const WBD_HUC8_LAYER_ID = 'usgs-wbd-huc8'
export const WBD_HUC10_LAYER_ID = 'usgs-wbd-huc10'
export const WBD_HUC12_LAYER_ID = 'usgs-wbd-huc12'
export const RAP_COVER_LAYER_ID = 'rap-cover-2025'
export const USFS_WILDERNESS_LAYER_ID = 'usfs-wilderness'
export const BLM_WILDERNESS_LAYER_ID = 'blm-wilderness'
export const BLM_WSA_LAYER_ID = 'blm-wsa'
export const USFS_ROADLESS_LAYER_ID = 'usfs-roadless'
export const SLOPE_ANGLE_LAYER_ID = 'usgs-slope-angle'
export const WILD_HORSE_HMA_LAYER_ID = 'blm-wild-horse-hma'
export const MINERAL_RIGHTS_LAYER_ID = 'usfs-mineral-rights'
export const QUATERNARY_FAULTS_LAYER_ID = 'usgs-quaternary-faults'
export const EARTHQUAKES_LAYER_ID = 'usgs-earthquakes'
export const REC_SITES_LAYER_ID = 'usfs-rec-sites'
export const NFS_TRAILS_LAYER_ID = 'usfs-nfs-trails'
export const LANDFIRE_LAYER_ID = 'landfire-fbfm40'
export const WUI_LAYER_ID = 'usfs-wui'
export const USGS_TOPO_LAYER_ID = 'usgs-topo'

export const PRO_MAP_LAYER_IDS = [
  WBD_HUC8_LAYER_ID,
  WBD_HUC10_LAYER_ID,
  WBD_HUC12_LAYER_ID,
  RAP_COVER_LAYER_ID,
  USFS_WILDERNESS_LAYER_ID,
  BLM_WILDERNESS_LAYER_ID,
  BLM_WSA_LAYER_ID,
  USFS_ROADLESS_LAYER_ID,
  SLOPE_ANGLE_LAYER_ID,
  WILD_HORSE_HMA_LAYER_ID,
  MINERAL_RIGHTS_LAYER_ID,
  QUATERNARY_FAULTS_LAYER_ID,
  EARTHQUAKES_LAYER_ID,
  REC_SITES_LAYER_ID,
  NFS_TRAILS_LAYER_ID,
  LANDFIRE_LAYER_ID,
  WUI_LAYER_ID,
  USGS_TOPO_LAYER_ID,
] as const

export const PRO_MAP_VIEWPORT_DATASETS = [
  'wbd-huc8',
  'wbd-huc10',
  'wbd-huc12',
  'wilderness-usfs',
  'wilderness-blm',
  'wsa-blm',
  'roadless-usfs',
  'wild-horse-hma',
  'mineral-rights',
  'quaternary-faults',
  'earthquakes',
  'rec-sites',
  'nfs-trails',
  'wui',
] as const

export const PRO_MAP_POINT_LAYER_IDS = [EARTHQUAKES_LAYER_ID, REC_SITES_LAYER_ID] as const

export const WBD_MAP = 'https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer'
export const WBD_HUC8_URL = `${WBD_MAP}/4`
export const WBD_HUC10_URL = `${WBD_MAP}/5`
export const WBD_HUC12_URL = `${WBD_MAP}/6`
export const RAP_COVER_TILES =
  'https://storage.googleapis.com/usda-rap-tiles-cover-v3/unmasked/afg/2025/{z}/{x}/{y}.png'
export const USFS_WILDERNESS_URL =
  'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_Wilderness_01/MapServer/0'
export const USFS_ROADLESS_URL =
  'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_InventoriedRoadlessAreas2001_01/MapServer/0'
export const BLM_WILDERNESS_URL =
  'https://gis.blm.gov/natl/rest/services/lands/BLM_Natl_NLCS_WLD_WSA/MapServer/0'
export const BLM_WSA_URL =
  'https://gis.blm.gov/natl/rest/services/lands/BLM_Natl_NLCS_WLD_WSA/MapServer/1'
export const WILD_HORSE_HMA_URL =
  'https://services1.arcgis.com/KbxwQRRfWyEYLgp4/arcgis/rest/services/BLM_Natl_Wild_Horse_and_Burro_Heard_Mgmt_Area_Polygons/FeatureServer/0'
export const MINERAL_RIGHTS_URL =
  'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_MineralRights_01/MapServer/0'
export const QUATERNARY_FAULTS_URL =
  'https://services.arcgis.com/v01gqwM5QqNysAAi/ArcGIS/rest/services/USGS_Quaternary_Fault_and_Fold_Database/FeatureServer/5'
export const EARTHQUAKES_FEED =
  'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson'
export const REC_SITES_URL =
  'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_RecInfraRecreationSites_02/MapServer/0'
export const NFS_TRAILS_URL =
  'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_TrailNFSPublish_01/MapServer/0'
export const LANDFIRE_IMAGE_SERVER =
  'https://lfps.usgs.gov/arcgis/rest/services/Landfire_LF2024/LF2024_FBFM40_CONUS/ImageServer'
export const LANDFIRE_TILES =
  `${LANDFIRE_IMAGE_SERVER}/exportImage?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image`
export const WUI_URL =
  'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_WUI_2020_01/MapServer/0'
export const USGS_TOPO_TILES =
  'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}'

export const SLOPE_ANGLE_PROTOCOL = 'terrarium-slope-angle'
export const SLOPE_ANGLE_TILES = `${SLOPE_ANGLE_PROTOCOL}://{z}/{x}/{y}`

export const PRO_MAP_FEATURE_CAP = 800

const BLOCKED = /casename|site_contact_notes|address|phone|email|mail/i
const PLACEHOLDER = /^(unknown|not available|n\/a|none|null|-999999|no data)$/i

export interface ViewBox {
  west: number
  south: number
  east: number
  north: number
}

export interface ProMapRow {
  label: string
  value: string
}

export interface ProMapFeature {
  type: 'Feature'
  id?: string
  properties: Record<string, unknown>
  geometry: { type: string; coordinates: unknown }
}

interface DatasetSpec {
  id: string
  dataset: string
  url: string
  outFields: string
  where: string
  official: string
  minzoom: number
  geometry: 'polygon' | 'line' | 'point' | 'quake'
}

const DATASETS: Record<string, DatasetSpec> = {
  'wbd-huc8': {
    id: WBD_HUC8_LAYER_ID,
    dataset: 'wbd-huc8',
    url: WBD_HUC8_URL,
    outFields: 'objectid,huc8,name,areasqkm,states',
    where: '1=1',
    official: 'https://www.usgs.gov/national-hydrography/watershed-boundary-dataset',
    minzoom: 5,
    geometry: 'polygon',
  },
  'wbd-huc10': {
    id: WBD_HUC10_LAYER_ID,
    dataset: 'wbd-huc10',
    url: WBD_HUC10_URL,
    outFields: 'objectid,huc10,name,areasqkm,states',
    where: '1=1',
    official: 'https://www.usgs.gov/national-hydrography/watershed-boundary-dataset',
    minzoom: 7,
    geometry: 'polygon',
  },
  'wbd-huc12': {
    id: WBD_HUC12_LAYER_ID,
    dataset: 'wbd-huc12',
    url: WBD_HUC12_URL,
    outFields: 'objectid,huc12,name,areasqkm,states,tohuc',
    where: '1=1',
    official: 'https://www.usgs.gov/national-hydrography/watershed-boundary-dataset',
    minzoom: 8,
    geometry: 'polygon',
  },
  'wilderness-usfs': {
    id: USFS_WILDERNESS_LAYER_ID,
    dataset: 'wilderness-usfs',
    url: USFS_WILDERNESS_URL,
    outFields: 'objectid,wildernessname,gis_acres,boundarystatus,wid',
    where: '1=1',
    official: 'https://www.fs.usda.gov/managing-land/wilderness',
    minzoom: 6,
    geometry: 'polygon',
  },
  'wilderness-blm': {
    id: BLM_WILDERNESS_LAYER_ID,
    dataset: 'wilderness-blm',
    url: BLM_WILDERNESS_URL,
    outFields: 'OBJECTID,NLCS_NAME,NLCS_ID,ADMIN_ST,DESIG_DATE',
    where: '1=1',
    official: 'https://www.blm.gov/programs/national-conservation-lands/wilderness',
    minzoom: 6,
    geometry: 'polygon',
  },
  'wsa-blm': {
    id: BLM_WSA_LAYER_ID,
    dataset: 'wsa-blm',
    url: BLM_WSA_URL,
    outFields: 'OBJECTID,NLCS_NAME,NLCS_ID,ADMIN_ST,WSA_RCMND',
    where: '1=1',
    official: 'https://www.blm.gov/programs/national-conservation-lands/wilderness',
    minzoom: 6,
    geometry: 'polygon',
  },
  'roadless-usfs': {
    id: USFS_ROADLESS_LAYER_ID,
    dataset: 'roadless-usfs',
    url: USFS_ROADLESS_URL,
    outFields: 'objectid,name,forest,state,category,acres',
    where: '1=1',
    official: 'https://www.fs.usda.gov/managing-land/planning/roadless',
    minzoom: 6,
    geometry: 'polygon',
  },
  'wild-horse-hma': {
    id: WILD_HORSE_HMA_LAYER_ID,
    dataset: 'wild-horse-hma',
    url: WILD_HORSE_HMA_URL,
    outFields: 'OBJECTID,HMA_NAME,HMA_ID,ADMIN_ST,ADMIN_AGCY,HERD_TYPE,BLM_ACRES',
    where: '1=1',
    official: 'https://www.blm.gov/programs/wild-horse-and-burro',
    minzoom: 5,
    geometry: 'polygon',
  },
  'mineral-rights': {
    id: MINERAL_RIGHTS_LAYER_ID,
    dataset: 'mineral-rights',
    url: MINERAL_RIGHTS_URL,
    outFields: 'objectid,righttype,statusmethod,minerals,official_acres,gis_acres,caseclass',
    where: '1=1',
    official: 'https://data.fs.usda.gov/geodata/edw/datasets.php',
    minzoom: 8,
    geometry: 'polygon',
  },
  'quaternary-faults': {
    id: QUATERNARY_FAULTS_LAYER_ID,
    dataset: 'quaternary-faults',
    url: QUATERNARY_FAULTS_URL,
    outFields: 'OBJECTID,fault_name,section_name,age,slip_rate,slip_sense,linetype,fault_url',
    where: '1=1',
    official: 'https://www.usgs.gov/programs/earthquake-hazards/faults',
    minzoom: 6,
    geometry: 'line',
  },
  earthquakes: {
    id: EARTHQUAKES_LAYER_ID,
    dataset: 'earthquakes',
    url: EARTHQUAKES_FEED,
    outFields: '',
    where: '1=1',
    official: 'https://earthquake.usgs.gov/earthquakes/map/',
    minzoom: 3,
    geometry: 'quake',
  },
  'rec-sites': {
    id: REC_SITES_LAYER_ID,
    dataset: 'rec-sites',
    url: REC_SITES_URL,
    outFields: 'objectid,site_name,public_site_name,site_type,seasonal_operational_status,recarea_name,fee_charged,open_season,rec1stop_url',
    where: '1=1',
    official: 'https://www.fs.usda.gov/visit',
    minzoom: 8,
    geometry: 'point',
  },
  'nfs-trails': {
    id: NFS_TRAILS_LAYER_ID,
    dataset: 'nfs-trails',
    url: NFS_TRAILS_URL,
    outFields: 'objectid,trail_name,trail_no,trail_type,trail_class,terra_motorized,allowed_terra_use,hiker_pedestrian_managed,bicycle_managed,gis_miles',
    where: '1=1',
    official: 'https://www.fs.usda.gov/managing-land/trails',
    minzoom: 9,
    geometry: 'line',
  },
  wui: {
    id: WUI_LAYER_ID,
    dataset: 'wui',
    url: WUI_URL,
    outFields: 'objectid,wuiclass2020,wuiflag2020,state,huden2020,popden2020',
    where: 'wuiflag2020=1',
    official: 'https://www.fs.usda.gov/rds/archive/catalog/RDS-2015-0012-3',
    minzoom: 9,
    geometry: 'polygon',
  },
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

function clean(value: unknown): string {
  const raw = text(value)
  return !raw || PLACEHOLDER.test(raw) ? '' : raw
}

function acresLabel(value: unknown): string {
  const n = finite(value)
  if (n == null || n <= 0) return ''
  return n >= 100 ? Math.round(n).toLocaleString('en-US') : (Math.round(n * 10) / 10).toLocaleString('en-US')
}

function titleCase(raw: string): string {
  return raw.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_all, lead: string, ch: string) => lead + ch.toUpperCase())
}

export function isProMapLayer(id: string | null | undefined): boolean {
  if (!id) return false
  return (PRO_MAP_LAYER_IDS as readonly string[]).includes(id.split('--')[0])
}

export function isProMapViewportDataset(dataset: string | null | undefined): boolean {
  return !!dataset && (PRO_MAP_VIEWPORT_DATASETS as readonly string[]).includes(dataset)
}

export function isProMapPointLayer(id: string | null | undefined): boolean {
  if (!id) return false
  return (PRO_MAP_POINT_LAYER_IDS as readonly string[]).includes(id.split('--')[0])
}

export function proMapMinZoom(dataset: string): number {
  return DATASETS[dataset]?.minzoom ?? 6
}

export function proMapOffsetDegrees(zoom: number): number {
  if (zoom < 8) return 0.004
  if (zoom < 10) return 0.0015
  if (zoom < 12) return 0.0006
  return 0.0002
}

export function stripProMapFields(props: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(props)) {
    if (BLOCKED.test(key)) continue
    out[key] = value
  }
  return out
}

export function mineralRightsOutFields(): string {
  return DATASETS['mineral-rights'].outFields
}

export function recSitesOutFields(): string {
  return DATASETS['rec-sites'].outFields
}

export function proMapQueryUrl(dataset: string, box: ViewBox, zoom: number): string | null {
  const spec = DATASETS[dataset]
  if (!spec) return null
  if (spec.geometry === 'quake') return spec.url
  const params = new URLSearchParams({
    where: spec.where,
    geometry: `${box.west},${box.south},${box.east},${box.north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: spec.outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: String(PRO_MAP_FEATURE_CAP),
    maxAllowableOffset: String(proMapOffsetDegrees(zoom)),
  })
  return `${spec.url}/query?${params.toString()}`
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

function geojsonGeometry(geometry: Record<string, unknown> | undefined): ProMapFeature['geometry'] | null {
  if (!geometry) return null
  if (typeof geometry.type === 'string' && geometry.coordinates != null) {
    return { type: geometry.type, coordinates: geometry.coordinates }
  }
  const rings = geometry.rings
  if (Array.isArray(rings) && rings.length) return { type: 'Polygon', coordinates: rings }
  const paths = geometry.paths
  if (Array.isArray(paths) && paths.length) return { type: 'MultiLineString', coordinates: paths }
  if (typeof geometry.x === 'number' && typeof geometry.y === 'number') {
    return { type: 'Point', coordinates: [geometry.x, geometry.y] }
  }
  return null
}

function inBox(lng: number, lat: number, box: ViewBox): boolean {
  return lng >= box.west && lng <= box.east && lat >= box.south && lat <= box.north
}

function quakeMag(value: unknown): number | null {
  const n = finite(value)
  return n == null ? null : n
}

function normalize(dataset: string, props: Record<string, unknown>): Record<string, unknown> {
  const official = DATASETS[dataset]?.official || ''
  if (dataset === 'wbd-huc8' || dataset === 'wbd-huc10' || dataset === 'wbd-huc12') {
    const code = clean(attr(props, 'huc12', 'huc10', 'huc8'))
    const name = clean(attr(props, 'name'))
    const sqkm = finite(attr(props, 'areasqkm'))
    return {
      name: name || (code ? `HUC ${code}` : 'Watershed'),
      huc: code,
      area: sqkm != null ? `${Math.round(sqkm).toLocaleString('en-US')} km²` : '',
      states: clean(attr(props, 'states')),
      downstream: clean(attr(props, 'tohuc')),
      href: official,
    }
  }
  if (dataset === 'wilderness-usfs') {
    return {
      name: clean(attr(props, 'wildernessname')) || 'Wilderness',
      acres: acresLabel(attr(props, 'gis_acres')),
      status: clean(attr(props, 'boundarystatus')),
      kind: 'Forest Service wilderness',
      href: official,
    }
  }
  if (dataset === 'wilderness-blm') {
    return {
      name: clean(attr(props, 'nlcs_name')) || 'Wilderness',
      code: clean(attr(props, 'nlcs_id')),
      state: clean(attr(props, 'admin_st')),
      kind: 'BLM wilderness',
      href: official,
    }
  }
  if (dataset === 'wsa-blm') {
    return {
      name: clean(attr(props, 'nlcs_name')) || 'Wilderness study area',
      code: clean(attr(props, 'nlcs_id')),
      state: clean(attr(props, 'admin_st')),
      recommendation: clean(attr(props, 'wsa_rcmnd')),
      kind: 'BLM wilderness study area',
      href: official,
    }
  }
  if (dataset === 'roadless-usfs') {
    return {
      name: clean(attr(props, 'name')) || 'Inventoried roadless area',
      forest: clean(attr(props, 'forest')),
      state: clean(attr(props, 'state')),
      category: clean(attr(props, 'category')),
      acres: acresLabel(attr(props, 'acres')),
      kind: 'Inventoried roadless area',
      href: official,
    }
  }
  if (dataset === 'wild-horse-hma') {
    return {
      name: clean(attr(props, 'hma_name')) || 'Wild horse and burro herd management area',
      code: clean(attr(props, 'hma_id')),
      state: clean(attr(props, 'admin_st')),
      agency: clean(attr(props, 'admin_agcy')),
      herd: clean(attr(props, 'herd_type')),
      acres: acresLabel(attr(props, 'blm_acres')),
      href: official,
    }
  }
  if (dataset === 'mineral-rights') {
    return {
      name: clean(attr(props, 'righttype')) || 'Split-estate mineral rights',
      rightType: clean(attr(props, 'righttype')),
      status: clean(attr(props, 'statusmethod')),
      minerals: clean(attr(props, 'minerals')),
      acres: acresLabel(attr(props, 'official_acres', 'gis_acres')),
      caseClass: clean(attr(props, 'caseclass')),
      href: official,
    }
  }
  if (dataset === 'quaternary-faults') {
    const fault = clean(attr(props, 'fault_name'))
    const section = clean(attr(props, 'section_name'))
    const href = clean(attr(props, 'fault_url'))
    return {
      name: fault || 'Quaternary fault',
      section,
      age: clean(attr(props, 'age')),
      slipRate: clean(attr(props, 'slip_rate')),
      slipSense: clean(attr(props, 'slip_sense')),
      lineType: clean(attr(props, 'linetype')),
      href: href.startsWith('https://') ? href : official,
    }
  }
  if (dataset === 'earthquakes') {
    const mag = quakeMag(attr(props, 'mag'))
    const place = clean(attr(props, 'place'))
    const href = clean(attr(props, 'url'))
    return {
      name: mag != null ? `M ${mag.toFixed(1)}${place ? ` · ${place}` : ''}` : place || 'Earthquake',
      mag: mag != null ? mag.toFixed(1) : '',
      magValue: mag ?? 0,
      place,
      time: finite(attr(props, 'time')),
      href: href.startsWith('https://') ? href : official,
    }
  }
  if (dataset === 'rec-sites') {
    const name = clean(attr(props, 'public_site_name', 'site_name', 'recarea_name'))
    const href = clean(attr(props, 'rec1stop_url'))
    return {
      name: name ? titleCase(name) : 'Recreation site',
      kind: clean(attr(props, 'site_type')) ? titleCase(clean(attr(props, 'site_type'))) : '',
      status: clean(attr(props, 'seasonal_operational_status')),
      fee: clean(attr(props, 'fee_charged')),
      season: clean(attr(props, 'open_season')),
      href: href.startsWith('https://') ? href : official,
    }
  }
  if (dataset === 'nfs-trails') {
    const name = clean(attr(props, 'trail_name'))
    const number = clean(attr(props, 'trail_no'))
    const uses = [
      clean(attr(props, 'hiker_pedestrian_managed')) === 'Y' ? 'hiking' : '',
      clean(attr(props, 'bicycle_managed')) === 'Y' ? 'bicycle' : '',
      clean(attr(props, 'terra_motorized')) === 'Y' ? 'motorized' : '',
      clean(attr(props, 'allowed_terra_use')),
    ].filter(Boolean)
    return {
      name: name ? titleCase(name) : (number ? `Trail ${number}` : 'National Forest trail'),
      number,
      kind: clean(attr(props, 'trail_type')),
      trailClass: clean(attr(props, 'trail_class')),
      uses: [...new Set(uses)].join(', '),
      miles: finite(attr(props, 'gis_miles')) != null ? String(Math.round((finite(attr(props, 'gis_miles')) as number) * 10) / 10) : '',
      href: official,
    }
  }
  if (dataset === 'wui') {
    const klass = clean(attr(props, 'wuiclass2020'))
    return {
      name: klass ? titleCase(klass.replace(/_/g, ' ')) : 'Wildland-urban interface',
      wuiClass: klass,
      state: clean(attr(props, 'state')),
      housingDensity: finite(attr(props, 'huden2020')) != null ? String(Math.round(finite(attr(props, 'huden2020')) as number)) : '',
      href: official,
    }
  }
  return { href: official }
}

export function earthquakeFeatures(payload: unknown, box: ViewBox): ProMapFeature[] {
  const out: ProMapFeature[] = []
  for (const feature of asFeatures(payload)) {
    const geometry = geojsonGeometry(feature.geometry)
    if (!geometry || geometry.type !== 'Point' || !Array.isArray(geometry.coordinates)) continue
    const lng = Number(geometry.coordinates[0])
    const lat = Number(geometry.coordinates[1])
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || !inBox(lng, lat, box)) continue
    const raw = stripProMapFields({ ...(feature.attributes || {}), ...(feature.properties || {}) })
    const id = text(feature.id) || text(attr(raw, 'code', 'ids'))
    out.push({
      type: 'Feature',
      ...(id ? { id } : {}),
      properties: normalize('earthquakes', raw),
      geometry,
    })
  }
  return out
}

export function proMapFeatures(dataset: string, payload: unknown, box?: ViewBox): ProMapFeature[] {
  if (dataset === 'earthquakes') {
    return earthquakeFeatures(payload, box || { west: -180, south: -90, east: 180, north: 90 })
  }
  const out: ProMapFeature[] = []
  for (const feature of asFeatures(payload)) {
    const raw = stripProMapFields({ ...(feature.attributes || {}), ...(feature.properties || {}) })
    const geometry = geojsonGeometry(feature.geometry)
    if (!geometry) continue
    const id = text(attr(raw, 'objectid')) || text(feature.id)
    out.push({
      type: 'Feature',
      ...(id ? { id } : {}),
      properties: normalize(dataset, raw),
      geometry,
    })
  }
  return out
}

function push(rows: ProMapRow[], label: string, value: unknown) {
  const raw = text(value)
  if (!raw) return
  rows.push({ label, value: raw })
}

export function proMapDetailRows(layerId: string, props: Record<string, unknown>): ProMapRow[] {
  const safe = stripProMapFields(props)
  const rows: ProMapRow[] = []
  const base = layerId.split('--')[0]
  if (base === WBD_HUC8_LAYER_ID || base === WBD_HUC10_LAYER_ID || base === WBD_HUC12_LAYER_ID) {
    push(rows, 'Watershed', attr(safe, 'name'))
    push(rows, 'HUC', attr(safe, 'huc'))
    push(rows, 'Area', attr(safe, 'area'))
    push(rows, 'States', attr(safe, 'states'))
    push(rows, 'Drains to HUC', attr(safe, 'downstream'))
    return rows
  }
  if (base === USFS_WILDERNESS_LAYER_ID || base === BLM_WILDERNESS_LAYER_ID || base === BLM_WSA_LAYER_ID || base === USFS_ROADLESS_LAYER_ID) {
    push(rows, 'Name', attr(safe, 'name'))
    push(rows, 'Kind', attr(safe, 'kind'))
    push(rows, 'Forest', attr(safe, 'forest'))
    push(rows, 'State', attr(safe, 'state'))
    push(rows, 'Category', attr(safe, 'category'))
    push(rows, 'Recommendation', attr(safe, 'recommendation'))
    push(rows, 'Status', attr(safe, 'status'))
    push(rows, 'Acres', attr(safe, 'acres'))
    return rows
  }
  if (base === WILD_HORSE_HMA_LAYER_ID) {
    push(rows, 'Herd management area', attr(safe, 'name'))
    push(rows, 'HMA id', attr(safe, 'code'))
    push(rows, 'Herd type', attr(safe, 'herd'))
    push(rows, 'Agency', attr(safe, 'agency'))
    push(rows, 'State', attr(safe, 'state'))
    push(rows, 'BLM acres', attr(safe, 'acres'))
    return rows
  }
  if (base === MINERAL_RIGHTS_LAYER_ID) {
    push(rows, 'Right type', attr(safe, 'rightType', 'name'))
    push(rows, 'Status', attr(safe, 'status'))
    push(rows, 'Minerals', attr(safe, 'minerals'))
    push(rows, 'Acres', attr(safe, 'acres'))
    push(rows, 'Case class', attr(safe, 'caseClass'))
    return rows
  }
  if (base === QUATERNARY_FAULTS_LAYER_ID) {
    push(rows, 'Fault', attr(safe, 'name'))
    push(rows, 'Section', attr(safe, 'section'))
    push(rows, 'Age', attr(safe, 'age'))
    push(rows, 'Slip rate', attr(safe, 'slipRate'))
    push(rows, 'Slip sense', attr(safe, 'slipSense'))
    push(rows, 'Mapping', attr(safe, 'lineType'))
    return rows
  }
  if (base === EARTHQUAKES_LAYER_ID) {
    push(rows, 'Magnitude', attr(safe, 'mag'))
    push(rows, 'Place', attr(safe, 'place'))
    return rows
  }
  if (base === REC_SITES_LAYER_ID) {
    push(rows, 'Site', attr(safe, 'name'))
    push(rows, 'Type', attr(safe, 'kind'))
    push(rows, 'Status', attr(safe, 'status'))
    push(rows, 'Fee', attr(safe, 'fee'))
    push(rows, 'Season', attr(safe, 'season'))
    return rows
  }
  if (base === NFS_TRAILS_LAYER_ID) {
    push(rows, 'Trail', attr(safe, 'name'))
    push(rows, 'Trail number', attr(safe, 'number'))
    push(rows, 'Class', attr(safe, 'trailClass'))
    push(rows, 'Allowed uses', attr(safe, 'uses'))
    push(rows, 'Miles', attr(safe, 'miles'))
    return rows
  }
  if (base === WUI_LAYER_ID) {
    push(rows, 'WUI class', attr(safe, 'name'))
    push(rows, 'State', attr(safe, 'state'))
    push(rows, 'Housing units per km²', attr(safe, 'housingDensity'))
    return rows
  }
  return rows
}

export function proMapOfficialHref(layerId: string, props: Record<string, unknown>): string {
  const href = text(props.href)
  if (href.startsWith('https://')) return href
  const base = layerId.split('--')[0]
  for (const spec of Object.values(DATASETS)) {
    if (spec.id === base) return spec.official
  }
  if (base === RAP_COVER_LAYER_ID) return 'https://rangelands.app/'
  if (base === LANDFIRE_LAYER_ID) return 'https://landfire.gov/'
  if (base === USGS_TOPO_LAYER_ID) return 'https://www.usgs.gov/programs/national-geospatial-program/topographic-maps'
  if (base === SLOPE_ANGLE_LAYER_ID) return 'https://www.usgs.gov/3d-elevation-program'
  return ''
}

export function proMapSpotLabel(layerId: string, props: Record<string, unknown>, title: string): { label: string; detail: string } {
  const rows = proMapDetailRows(layerId, props)
  const name = text(props.name) || rows[0]?.value || title
  const detail = rows.slice(1).map(row => row.value).filter(Boolean).slice(0, 3).join(' · ')
  return { label: name, detail }
}
