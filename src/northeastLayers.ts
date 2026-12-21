/** Northeast and Mid-Atlantic viewport overlays.
 * Oil and gas wells, state public land, conserved land, and the live query helpers.
 * Mailing addresses, phones, and emails stay out.
 */

export const NORTHEAST_FEATURE_CAP = 800

export const NORTHEAST_VIEWPORT_DATASETS = [
  'pa-oil-gas',
  'ny-oil-gas',
  'pa-game-lands',
  'pa-state-forests',
  'ny-dec-lands',
  'md-protected-lands',
  'ma-open-space',
  'vt-conserved',
  'nh-conserved',
  'me-conserved',
  'wv-wma',
] as const

export type NortheastDataset = typeof NORTHEAST_VIEWPORT_DATASETS[number]

export interface ViewBox {
  west: number
  south: number
  east: number
  north: number
}

export interface NortheastRow {
  label: string
  value: string
}

interface DatasetSpec {
  id: string
  dataset: NortheastDataset
  state: string
  url: string
  outFields: string
  minzoom: number
  point: boolean
}

const DATASETS: Record<NortheastDataset, DatasetSpec> = {
  'pa-oil-gas': {
    id: 'pa-oil-gas',
    dataset: 'pa-oil-gas',
    state: 'PA',
    url: 'https://gis.dep.pa.gov/depgisprd/rest/services/OilGas_Collector/OG_Layers_OG_Well_Data/FeatureServer/0',
    outFields: 'PERMIT_NUMBER,WELL_NAME,OPERATOR,WELL_TYPE,WELL_STATUS,COUNTY,UNCONVENTIONAL_IND',
    minzoom: 8,
    point: true,
  },
  'ny-oil-gas': {
    id: 'ny-oil-gas',
    dataset: 'ny-oil-gas',
    state: 'NY',
    url: 'https://services6.arcgis.com/DZHaqZm9cxOD4CWM/arcgis/rest/services/Oil_Gas_and_Other_Regulated_Wells/FeatureServer/0',
    outFields: 'API_WELLNO,WELL_NAME,COMPANY_NAME,WELL_TYPE,GENERALWELLSTATUS',
    minzoom: 8,
    point: true,
  },
  'pa-game-lands': {
    id: 'pa-game-lands',
    dataset: 'pa-game-lands',
    state: 'PA',
    url: 'https://mapservices.pasda.psu.edu/server/rest/services/pasda/PennsylvaniaGameCommission/MapServer/4',
    outFields: 'SGL,NAME,ACRES',
    minzoom: 7,
    point: false,
  },
  'pa-state-forests': {
    id: 'pa-state-forests',
    dataset: 'pa-state-forests',
    state: 'PA',
    url: 'https://maps.dcnr.pa.gov/agsprod/rest/services/BOF/StateForests/FeatureServer/0',
    outFields: 'SF_Name,Acreage,LandManager,DistrictName',
    minzoom: 7,
    point: false,
  },
  'ny-dec-lands': {
    id: 'ny-dec-lands',
    dataset: 'ny-dec-lands',
    state: 'NY',
    url: 'https://services6.arcgis.com/DZHaqZm9cxOD4CWM/arcgis/rest/services/NYS_DEC_Lands/FeatureServer/0',
    outFields: 'CATEGORY,FACILITY,COUNTY,ACRES,PUBLICUSE,MANAGE_BY,URL',
    minzoom: 7,
    point: false,
  },
  'md-protected-lands': {
    id: 'md-protected-lands',
    dataset: 'md-protected-lands',
    state: 'MD',
    url: 'https://mdgeodata.md.gov/imap/rest/services/Environment/MD_ProtectedLands/FeatureServer/0',
    outFields: 'DNRName,ManagedBy,County,DNRType,LandIntere',
    minzoom: 7,
    point: false,
  },
  'ma-open-space': {
    id: 'ma-open-space',
    dataset: 'ma-open-space',
    state: 'MA',
    url: 'https://gis.eea.mass.gov/server/rest/services/Protected_and_Recreational_OpenSpace_Polygons/FeatureServer/0',
    outFields: 'SITE_NAME,FEE_OWNER,MANAGER,PUB_ACCESS,LEV_PROT,GIS_ACRES',
    minzoom: 8,
    point: false,
  },
  'vt-conserved': {
    id: 'vt-conserved',
    dataset: 'vt-conserved',
    state: 'VT',
    url: 'https://services5.arcgis.com/Uzks6LSde6r23wwG/arcgis/rest/services/Conserved_Land_Inventory_Public_View/FeatureServer/0',
    outFields: 'AREA_NAME,FEE_OWNER,INT_HOLDER,INT_TYPE',
    minzoom: 8,
    point: false,
  },
  'nh-conserved': {
    id: 'nh-conserved',
    dataset: 'nh-conserved',
    state: 'NH',
    url: 'https://nhgeodata.unh.edu/hosting/rest/services/Hosted/CV_EnvironmentAndConservation_/FeatureServer/0',
    outFields: 'name,csize,level_,pptype,access',
    minzoom: 8,
    point: false,
  },
  'me-conserved': {
    id: 'me-conserved',
    dataset: 'me-conserved',
    state: 'ME',
    url: 'https://services6.arcgis.com/HvbabY0grzgZwGW1/arcgis/rest/services/Maine_Conserved_Lands/FeatureServer/0',
    outFields: 'PROJECT,PARCEL_NAM,HOLD1_NAME,CONS1_TYPE,CALC_AC,PUB_ACCESS,ACQ_YEAR',
    minzoom: 8,
    point: false,
  },
  'wv-wma': {
    id: 'wv-wma',
    dataset: 'wv-wma',
    state: 'WV',
    url: 'https://services9.arcgis.com/SQbkdxLkuQJuLGtx/ArcGIS/rest/services/WV_Public_Lands/FeatureServer/1',
    outFields: 'DNRName,ACRES,ManagedBy,ManagedAs,County1',
    minzoom: 7,
    point: false,
  },
}

export const NORTHEAST_LAYER_IDS = NORTHEAST_VIEWPORT_DATASETS.map(dataset => DATASETS[dataset].id)

export const NORTHEAST_POINT_LAYER_IDS = ['pa-oil-gas', 'ny-oil-gas'] as const

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).replace(/\s+/g, ' ').trim()
}

function acres(value: unknown): number | '' {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return ''
  return Math.round(n * 100) / 100
}

export function isNortheastLayer(id: string | null | undefined): boolean {
  if (!id) return false
  const base = id.split('--')[0]
  return (NORTHEAST_LAYER_IDS as readonly string[]).includes(base)
}

export function isNortheastViewportDataset(dataset: string | null | undefined): boolean {
  return !!dataset && (NORTHEAST_VIEWPORT_DATASETS as readonly string[]).includes(dataset)
}

export function isNortheastPointLayer(id: string | null | undefined): boolean {
  if (!id) return false
  const base = id.split('--')[0]
  return (NORTHEAST_POINT_LAYER_IDS as readonly string[]).includes(base)
}

export function northeastSourceUrl(dataset: string): string | null {
  return DATASETS[dataset as NortheastDataset]?.url || null
}

export function northeastQueryUrl(dataset: string, box: ViewBox): string | null {
  const spec = DATASETS[dataset as NortheastDataset]
  if (!spec) return null
  const params = new URLSearchParams({
    where: '1=1',
    geometry: `${box.west},${box.south},${box.east},${box.north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: spec.outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: String(NORTHEAST_FEATURE_CAP),
  })
  return `${spec.url}/query?${params.toString()}`
}

function asFeatures(payload: unknown): Array<{ properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } }> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features)
    ? features as Array<{ properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } }>
    : []
}

function publicProps(unit: string, manager: string, kind: string, owner: string, area: unknown, gid: string): Record<string, unknown> {
  const props: Record<string, unknown> = { gid, mgr: 'STATE' }
  if (unit) props.unit = unit
  if (manager) props.mname = manager
  if (kind) props.mtype = kind
  if (owner && owner !== manager) props.oname = owner
  const ac = acres(area)
  if (ac !== '') props.ac = ac
  return props
}

function easementProps(name: string, holder: string, purpose: string, area: unknown, year: unknown): Record<string, unknown> {
  const props: Record<string, unknown> = {}
  if (name) props.name = name
  if (holder) props.holder = holder
  if (purpose) props.purpose = purpose
  const ac = acres(area)
  if (ac !== '') props.ac = ac
  const y = Number(year)
  if (Number.isFinite(y) && y >= 1600 && y <= 2100) props.y = Math.trunc(y)
  return props
}

export function normalizeNortheastProperties(dataset: string, raw: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!raw) return null
  if (dataset === 'pa-oil-gas') {
    const id = text(raw.PERMIT_NUMBER)
    const name = text(raw.WELL_NAME)
    if (!id && !name) return null
    return {
      id: id || name,
      name: name || id,
      o: text(raw.OPERATOR),
      use: text(raw.WELL_TYPE),
      st: text(raw.WELL_STATUS),
      cty: text(raw.COUNTY),
      src: text(raw.UNCONVENTIONAL_IND) === 'Y' ? 'Unconventional' : 'Conventional',
    }
  }
  if (dataset === 'ny-oil-gas') {
    const id = text(raw.API_WELLNO)
    const name = text(raw.WELL_NAME)
    if (!id && !name) return null
    return {
      id: id || name,
      name: name || id,
      o: text(raw.COMPANY_NAME),
      use: text(raw.WELL_TYPE),
      st: text(raw.GENERALWELLSTATUS),
    }
  }
  if (dataset === 'pa-game-lands') {
    const unit = text(raw.NAME) ? `State Game Lands ${text(raw.NAME)}` : (text(raw.SGL) ? `State Game Lands ${text(raw.SGL)}` : '')
    if (!unit) return null
    return publicProps(unit, 'Pennsylvania Game Commission', 'State Game Lands', 'Pennsylvania Game Commission', raw.ACRES, text(raw.SGL) || unit)
  }
  if (dataset === 'pa-state-forests') {
    const unit = text(raw.SF_Name)
    if (!unit) return null
    return publicProps(unit, text(raw.LandManager) || 'Pennsylvania DCNR', 'State forest', 'Pennsylvania DCNR', raw.Acreage, unit)
  }
  if (dataset === 'ny-dec-lands') {
    const unit = text(raw.FACILITY)
    if (!unit) return null
    return publicProps(unit, text(raw.MANAGE_BY) || 'New York DEC', text(raw.CATEGORY) || 'DEC land', 'New York State', raw.ACRES, unit)
  }
  if (dataset === 'md-protected-lands') {
    const unit = text(raw.DNRName)
    if (!unit) return null
    return publicProps(unit, text(raw.ManagedBy) || 'Maryland DNR', text(raw.DNRType) || text(raw.LandIntere), 'Maryland DNR', raw.Acres, unit)
  }
  if (dataset === 'ma-open-space') {
    const unit = text(raw.SITE_NAME)
    if (!unit) return null
    return publicProps(unit, text(raw.MANAGER) || text(raw.FEE_OWNER), text(raw.LEV_PROT) || 'Open space', text(raw.FEE_OWNER), raw.GIS_ACRES, unit)
  }
  if (dataset === 'vt-conserved') {
    const name = text(raw.AREA_NAME)
    if (!name) return null
    return easementProps(name, text(raw.INT_HOLDER) || text(raw.FEE_OWNER), text(raw.INT_TYPE), '', '')
  }
  if (dataset === 'nh-conserved') {
    const name = text(raw.name)
    if (!name) return null
    return easementProps(name, text(raw.level_) ? `Protection level ${text(raw.level_)}` : '', text(raw.pptype), raw.csize, '')
  }
  if (dataset === 'me-conserved') {
    const name = text(raw.PROJECT) || text(raw.PARCEL_NAM)
    if (!name) return null
    return easementProps(name, text(raw.HOLD1_NAME), text(raw.CONS1_TYPE), raw.CALC_AC, raw.ACQ_YEAR)
  }
  if (dataset === 'wv-wma') {
    const unit = text(raw.DNRName)
    if (!unit) return null
    return publicProps(unit, text(raw.ManagedBy) || 'West Virginia DNR', text(raw.ManagedAs) || 'Wildlife Management Area', 'West Virginia DNR', raw.ACRES, unit)
  }
  return null
}

export function northeastFeatures(dataset: string, payload: unknown): Array<{ type: 'Feature'; properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } }> {
  const spec = DATASETS[dataset as NortheastDataset]
  if (!spec) return []
  const out: Array<{ type: 'Feature'; properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } }> = []
  for (const feature of asFeatures(payload)) {
    const geometry = feature.geometry
    if (!geometry?.type || geometry.coordinates == null) continue
    if (spec.point && geometry.type !== 'Point') continue
    if (!spec.point && geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') continue
    const props = normalizeNortheastProperties(dataset, feature.properties || {})
    if (!props) continue
    out.push({ type: 'Feature', properties: props, geometry: { type: geometry.type, coordinates: geometry.coordinates } })
    if (out.length >= NORTHEAST_FEATURE_CAP) break
  }
  return out
}

export function northeastDetailRows(dataset: string, props: Record<string, unknown>): NortheastRow[] {
  const rows: NortheastRow[] = []
  const add = (label: string, value: unknown) => {
    const shown = text(value)
    if (shown) rows.push({ label, value: shown })
  }
  if (dataset === 'pa-oil-gas' || dataset === 'ny-oil-gas') {
    add('Well', props.name)
    add('API or permit', props.id)
    add('Operator', props.o)
    add('Well type', props.use)
    add('Status', props.st)
    add('County', props.cty)
    add('Class', props.src)
    return rows
  }
  return rows
}

export function northeastSpotLabel(props: Record<string, unknown>, title: string): { label: string; detail: string } {
  const name = text(props.name || props.unit)
  return {
    label: name || title,
    detail: [text(props.o), text(props.use), text(props.st), text(props.mname), text(props.holder)].filter(Boolean).join(' · '),
  }
}
