/** Nationwide infrastructure overlays. Agency FeatureServers stay on the publisher.
 * Street addresses, phones, and emails stay out of the inspect panel.
 */

export const TRANSMISSION_LAYER_ID = 'infra-transmission'
export const SUBSTATION_LAYER_ID = 'infra-substations'
export const PIPELINE_LAYER_ID = 'infra-pipelines'
export const RAIL_LAYER_ID = 'infra-rail'
export const CELL_LAYER_ID = 'infra-cell-towers'
export const ASR_LAYER_ID = 'infra-asr-towers'
export const BROADBAND_LAYER_ID = 'infra-broadband'
export const AIRPORT_LAYER_ID = 'infra-airports'
export const FIRE_STATION_LAYER_ID = 'infra-fire-stations'
export const HOSPITAL_LAYER_ID = 'infra-hospitals'

export const INFRA_LAYER_IDS = [
  TRANSMISSION_LAYER_ID,
  SUBSTATION_LAYER_ID,
  PIPELINE_LAYER_ID,
  RAIL_LAYER_ID,
  CELL_LAYER_ID,
  ASR_LAYER_ID,
  BROADBAND_LAYER_ID,
  AIRPORT_LAYER_ID,
  FIRE_STATION_LAYER_ID,
  HOSPITAL_LAYER_ID,
] as const

export const INFRA_VIEWPORT_DATASETS = [
  'transmission',
  'substations',
  'pipelines',
  'rail',
  'cell-towers',
  'asr-towers',
  'broadband',
  'airports',
  'fire-stations',
  'hospitals',
] as const

export const INFRA_POINT_LAYER_IDS = [
  SUBSTATION_LAYER_ID,
  CELL_LAYER_ID,
  ASR_LAYER_ID,
  AIRPORT_LAYER_ID,
  FIRE_STATION_LAYER_ID,
  HOSPITAL_LAYER_ID,
] as const

/** Verified public FeatureServer / MapServer layers. No API key. CORS open. */
export const TRANSMISSION_URL =
  'https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/US_Electric_Power_Transmission_Lines/FeatureServer/0'
export const SUBSTATION_URL =
  'https://services5.arcgis.com/HDRa0B57OVrv2E1q/arcgis/rest/services/Electric_Substations/FeatureServer/0'
export const PIPELINE_URL =
  'https://geo.dot.gov/server/rest/services/hosted/Natural_Gas_Pipelines_US_EIA/FeatureServer/0'
export const RAIL_URL =
  'https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_North_American_Rail_Network_Lines/FeatureServer/0'
export const CELL_URL =
  'https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/Cellular_Towers_in_the_United_States/FeatureServer/0'
/** FCC Antenna Structure Registration sites, rebuilt weekly from FCC ASR and ULS. Public, no key. */
export const ASR_URL =
  'https://services.arcgis.com/B7X7NCOKKXditlwZ/arcgis/rest/services/Communication_Tower_Sites_and_Radio_Licenses_(United_States)/FeatureServer/0'
/** FCC Broadband Data Collection census-block availability. Public Esri Living Atlas view, no key. */
export const BROADBAND_URL =
  'https://services8.arcgis.com/peDZJliSvYims39Q/arcgis/rest/services/FCC_Broadband_Data_Collection_December_2024_View/FeatureServer/4'
export const AIRPORT_URL =
  'https://services.arcgis.com/xOi1kZaI0eWDREZv/ArcGIS/rest/services/NTAD_Aviation_Facilities/FeatureServer/0'
export const FIRE_STATION_URL =
  'https://carto.nationalmap.gov/arcgis/rest/services/structures/MapServer/51'
export const HOSPITAL_URL =
  'https://carto.nationalmap.gov/arcgis/rest/services/structures/MapServer/49'

export const TRANSMISSION_MIN_ZOOM = 6
export const SUBSTATION_MIN_ZOOM = 8
export const PIPELINE_MIN_ZOOM = 7
export const RAIL_MIN_ZOOM = 7
export const CELL_MIN_ZOOM = 10
export const ASR_MIN_ZOOM = 9
export const BROADBAND_MIN_ZOOM = 11
export const AIRPORT_MIN_ZOOM = 7
export const FIRE_STATION_MIN_ZOOM = 10
export const HOSPITAL_MIN_ZOOM = 9

export const EIA_ATLAS = 'https://atlas.eia.gov/'
export const BTS_NTAD = 'https://www.bts.gov/ntad'
export const FCC_ULS = 'https://www.fcc.gov/wireless/systems-utilities/universal-licensing-system'
export const FCC_ASR = 'https://www.fcc.gov/wireless/antenna-structure-registration'
export const FCC_BROADBAND = 'https://broadbandmap.fcc.gov/'
export const USGS_STRUCTURES = 'https://www.usgs.gov/programs/national-geospatial-program/national-map'

const BLOCKED = /address|phone|email|locadd|loc_add|mail/i
const PLACEHOLDER = /^(unknown|not available|n\/a|none|null|-999999)$/i
const TAP_NAME = /^(unknown|tap|deadend|riser)\d*$/i

export interface ViewBox {
  west: number
  south: number
  east: number
  north: number
}

export interface InfraRow {
  label: string
  value: string
}

export interface InfraFeature {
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
  where?: string
  official: string
  minzoom: number
}

const DATASETS: Record<string, DatasetSpec> = {
  transmission: {
    id: TRANSMISSION_LAYER_ID,
    dataset: 'transmission',
    url: TRANSMISSION_URL,
    outFields: 'OBJECTID,ID,TYPE,STATUS,OWNER,VOLTAGE,VOLT_CLASS,SUB_1,SUB_2',
    official: EIA_ATLAS,
    minzoom: TRANSMISSION_MIN_ZOOM,
  },
  substations: {
    id: SUBSTATION_LAYER_ID,
    dataset: 'substations',
    url: SUBSTATION_URL,
    outFields: 'OBJECTID,ID,NAME,CITY,STATE,TYPE,STATUS,MAX_VOLT,MIN_VOLT,COUNTY,LINES',
    where: "TYPE='SUBSTATION'",
    official: EIA_ATLAS,
    minzoom: SUBSTATION_MIN_ZOOM,
  },
  pipelines: {
    id: PIPELINE_LAYER_ID,
    dataset: 'pipelines',
    url: PIPELINE_URL,
    outFields: 'objectid,typepipe,operator,status',
    official: 'https://www.eia.gov/naturalgas/',
    minzoom: PIPELINE_MIN_ZOOM,
  },
  rail: {
    id: RAIL_LAYER_ID,
    dataset: 'rail',
    url: RAIL_URL,
    outFields: 'OBJECTID,FRAARCID,RROWNER1,RROWNER2,TRKRGHTS1,STATEAB,NET,PASSNGR',
    official: BTS_NTAD,
    minzoom: RAIL_MIN_ZOOM,
  },
  'cell-towers': {
    id: CELL_LAYER_ID,
    dataset: 'cell-towers',
    url: CELL_URL,
    outFields: 'OBJECTID,UniqSysID,Licensee,Callsign,LocCity,LocCounty,LocState,StrucType,LicStatus,TowReg,AllStruc,SupStruc,url',
    official: FCC_ULS,
    minzoom: CELL_MIN_ZOOM,
  },
  'asr-towers': {
    id: ASR_LAYER_ID,
    dataset: 'asr-towers',
    url: ASR_URL,
    outFields: 'OBJECTID,SITE_ID,SITE_TYPE,ASR_NUM,ASR_STATUS,STRUCTURE_HEIGHT_M,ASR_STRUCT_HEIGHT_M,STRUCTURE_TYPE,CITY,STATE',
    where: "SITE_TYPE='Registered structure (ASR)'",
    official: FCC_ASR,
    minzoom: ASR_MIN_ZOOM,
  },
  broadband: {
    id: BROADBAND_LAYER_ID,
    dataset: 'broadband',
    url: BROADBAND_URL,
    outFields: 'OBJECTID,GEOID,CountyName,StateAbbr,TotalBSLs,ServedBSLs,UnderservedBSLs,UnservedBSLs',
    official: FCC_BROADBAND,
    minzoom: BROADBAND_MIN_ZOOM,
  },
  airports: {
    id: AIRPORT_LAYER_ID,
    dataset: 'airports',
    url: AIRPORT_URL,
    outFields: 'OBJECTID,ARPT_ID,ARPT_NAME,CITY,STATE_CODE,COUNTY_NAME,OWNERSHIP_TYPE_CODE,FACILITY_USE_CODE,SITE_TYPE_CODE',
    official: 'https://www.faa.gov/airports',
    minzoom: AIRPORT_MIN_ZOOM,
  },
  'fire-stations': {
    id: FIRE_STATION_LAYER_ID,
    dataset: 'fire-stations',
    url: FIRE_STATION_URL,
    outFields: 'OBJECTID,PERMANENT_IDENTIFIER,NAME,CITY,STATE,FCODE',
    official: USGS_STRUCTURES,
    minzoom: FIRE_STATION_MIN_ZOOM,
  },
  hospitals: {
    id: HOSPITAL_LAYER_ID,
    dataset: 'hospitals',
    url: HOSPITAL_URL,
    outFields: 'OBJECTID,PERMANENT_IDENTIFIER,NAME,CITY,STATE,FCODE',
    official: USGS_STRUCTURES,
    minzoom: HOSPITAL_MIN_ZOOM,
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

function cleanName(value: unknown): string {
  const raw = text(value)
  if (!raw || PLACEHOLDER.test(raw) || TAP_NAME.test(raw.replace(/\s+/g, ''))) return ''
  return raw
}

function kvLabel(value: unknown): string {
  const n = finite(value)
  if (n == null || n <= 0 || n <= -99999) return ''
  const rounded = Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1)
  return `${rounded} kV`
}

/** Whole-number count (transmission lines into a substation). Blank when missing or a sentinel. */
function countLabel(value: unknown): string {
  const n = finite(value)
  if (n == null || n < 0 || n <= -99999) return ''
  return String(Math.round(n))
}

export function isInfraLayer(id: string | null | undefined): boolean {
  return !!id && (INFRA_LAYER_IDS as readonly string[]).includes(id)
}

export function isInfraViewportDataset(dataset: string | null | undefined): boolean {
  return !!dataset && (INFRA_VIEWPORT_DATASETS as readonly string[]).includes(dataset)
}

export function isInfraPointLayer(id: string | null | undefined): boolean {
  if (!id) return false
  const base = id.split('--')[0]
  return (INFRA_POINT_LAYER_IDS as readonly string[]).includes(base)
}

export function infraDatasetForLayer(layerId: string): string | null {
  for (const spec of Object.values(DATASETS)) {
    if (spec.id === layerId) return spec.dataset
  }
  return null
}

export function infraMinZoom(dataset: string): number {
  return DATASETS[dataset]?.minzoom ?? 8
}

export function infraOffsetDegrees(zoom: number): number {
  if (zoom < 7) return 0.02
  if (zoom < 9) return 0.006
  if (zoom < 11) return 0.002
  return 0.0004
}

function envelopeQuery(spec: DatasetSpec, box: ViewBox, zoom: number): string {
  const params = new URLSearchParams({
    where: spec.where || '1=1',
    geometry: `${box.west},${box.south},${box.east},${box.north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: spec.outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: '2000',
  })
  if (spec.dataset === 'transmission' || spec.dataset === 'pipelines' || spec.dataset === 'rail' || spec.dataset === 'broadband') {
    params.set('maxAllowableOffset', String(infraOffsetDegrees(zoom)))
  }
  return `${spec.url}/query?${params.toString()}`
}

export function infraQueryUrl(dataset: string, box: ViewBox, zoom: number): string | null {
  const spec = DATASETS[dataset]
  if (!spec) return null
  return envelopeQuery(spec, box, zoom)
}

function asFeatures(payload: unknown): Array<{ properties?: Record<string, unknown>; attributes?: Record<string, unknown>; geometry?: Record<string, unknown>; id?: unknown }> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as Array<{ properties?: Record<string, unknown>; attributes?: Record<string, unknown>; geometry?: Record<string, unknown>; id?: unknown }> : []
}

function geojsonGeometry(geometry: Record<string, unknown> | undefined): InfraFeature['geometry'] | null {
  if (!geometry) return null
  if (typeof geometry.type === 'string' && geometry.coordinates != null) {
    return { type: geometry.type, coordinates: geometry.coordinates }
  }
  const paths = geometry.paths
  if (Array.isArray(paths) && paths.length) {
    return { type: 'MultiLineString', coordinates: paths }
  }
  if (typeof geometry.x === 'number' && typeof geometry.y === 'number') {
    return { type: 'Point', coordinates: [geometry.x, geometry.y] }
  }
  return null
}

function featureId(props: Record<string, unknown>, fallback: unknown): string {
  return text(attr(props, 'id', 'permanent_identifier', 'fraarcid', 'objectid', 'uniqsysid', 'arpt_id', 'site_id', 'asr_num', 'geoid')) || text(fallback)
}

function metersLabel(value: unknown): string {
  const n = finite(value)
  if (n == null || n <= 0) return ''
  const rounded = Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1)
  return `${rounded} m`
}

function registrationLabel(value: unknown): string {
  const raw = text(value)
  if (!raw || PLACEHOLDER.test(raw) || raw === '0') return ''
  return raw.replace(/\.0+$/, '')
}

function normalize(dataset: string, props: Record<string, unknown>): Record<string, unknown> {
  const spec = DATASETS[dataset]
  const official = spec?.official || ''
  if (dataset === 'transmission') {
    const voltage = kvLabel(attr(props, 'voltage'))
    return {
      name: cleanName(attr(props, 'sub_1')) && cleanName(attr(props, 'sub_2'))
        ? `${cleanName(attr(props, 'sub_1'))} – ${cleanName(attr(props, 'sub_2'))}`
        : 'Transmission line',
      owner: cleanName(attr(props, 'owner')),
      voltage,
      status: cleanName(attr(props, 'status')),
      kind: cleanName(attr(props, 'type')),
      voltClass: cleanName(attr(props, 'volt_class')),
      href: official,
    }
  }
  if (dataset === 'substations') {
    return {
      name: cleanName(attr(props, 'name')) || 'Substation',
      voltage: kvLabel(attr(props, 'max_volt')),
      minVoltage: kvLabel(attr(props, 'min_volt')),
      status: cleanName(attr(props, 'status')),
      city: cleanName(attr(props, 'city')),
      state: cleanName(attr(props, 'state')),
      county: cleanName(attr(props, 'county')),
      lines: countLabel(attr(props, 'lines')),
      href: official,
    }
  }
  if (dataset === 'pipelines') {
    return {
      name: cleanName(attr(props, 'operator')) || 'Natural gas pipeline',
      operator: cleanName(attr(props, 'operator')),
      status: cleanName(attr(props, 'status')),
      kind: cleanName(attr(props, 'typepipe')),
      href: official,
    }
  }
  if (dataset === 'rail') {
    return {
      name: cleanName(attr(props, 'rrowner1')) || 'Rail line',
      owner: cleanName(attr(props, 'rrowner1')),
      owner2: cleanName(attr(props, 'rrowner2')),
      trackage: cleanName(attr(props, 'trkrghts1')),
      state: cleanName(attr(props, 'stateab')),
      href: official,
    }
  }
  if (dataset === 'cell-towers') {
    const page = text(attr(props, 'url'))
    return {
      name: cleanName(attr(props, 'callsign')) || cleanName(attr(props, 'licensee')) || 'Cell tower',
      owner: cleanName(attr(props, 'licensee')),
      callsign: cleanName(attr(props, 'callsign')),
      status: cleanName(attr(props, 'licstatus')),
      kind: cleanName(attr(props, 'structype')),
      registration: registrationLabel(attr(props, 'towreg')),
      height: metersLabel(attr(props, 'allstruc', 'supstruc')),
      city: cleanName(attr(props, 'loccity')),
      county: cleanName(attr(props, 'loccounty')),
      state: cleanName(attr(props, 'locstate')),
      href: page.startsWith('https://') ? page : official,
    }
  }
  if (dataset === 'asr-towers') {
    const registration = registrationLabel(attr(props, 'asr_num'))
    const site = cleanName(attr(props, 'site_id'))
    return {
      name: registration ? `ASR ${registration}` : site || 'Antenna structure',
      registration,
      status: cleanName(attr(props, 'asr_status')),
      height: metersLabel(attr(props, 'asr_struct_height_m', 'structure_height_m')),
      kind: cleanName(attr(props, 'structure_type')),
      city: cleanName(attr(props, 'city')),
      state: cleanName(attr(props, 'state')),
      href: registration ? `https://wireless2.fcc.gov/UlsApp/AsrSearch/asrRegistration.jsp?regKey=${encodeURIComponent(registration)}` : official,
    }
  }
  if (dataset === 'broadband') {
    const geoid = cleanName(attr(props, 'geoid'))
    const served = countLabel(attr(props, 'servedbsls'))
    const underserved = countLabel(attr(props, 'underservedbsls'))
    const unserved = countLabel(attr(props, 'unservedbsls'))
    const total = countLabel(attr(props, 'totalbsls'))
    return {
      name: geoid ? `Census block ${geoid}` : 'Broadband availability',
      geoid,
      county: cleanName(attr(props, 'countyname')),
      state: cleanName(attr(props, 'stateabbr')),
      served,
      underserved,
      unserved,
      total,
      href: official,
    }
  }
  if (dataset === 'airports') {
    const ident = cleanName(attr(props, 'arpt_id'))
    const facility = cleanName(attr(props, 'arpt_name'))
    return {
      name: facility || ident || 'Airport',
      ident,
      city: cleanName(attr(props, 'city')),
      county: cleanName(attr(props, 'county_name')),
      state: cleanName(attr(props, 'state_code')),
      ownership: cleanName(attr(props, 'ownership_type_code')),
      use: cleanName(attr(props, 'facility_use_code')),
      kind: cleanName(attr(props, 'site_type_code')) === 'H' ? 'Heliport' : 'Airport',
      href: ident ? `https://www.faa.gov/airports/airport_safety/airportdata_5010/` : official,
    }
  }
  if (dataset === 'fire-stations' || dataset === 'hospitals') {
    return {
      name: cleanName(attr(props, 'name')) || (dataset === 'hospitals' ? 'Hospital' : 'Fire station'),
      city: cleanName(attr(props, 'city')),
      state: cleanName(attr(props, 'state')),
      href: official,
    }
  }
  return { href: official }
}

export function stripInfraFields(props: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(props)) {
    if (BLOCKED.test(key)) continue
    out[key] = value
  }
  return out
}

export function infraFeatures(dataset: string, payload: unknown): InfraFeature[] {
  const out: InfraFeature[] = []
  for (const feature of asFeatures(payload)) {
    const raw = stripInfraFields({ ...(feature.attributes || {}), ...(feature.properties || {}) })
    const geometry = geojsonGeometry(feature.geometry)
    if (!geometry) continue
    const properties = normalize(dataset, raw)
    const id = featureId(raw, feature.id)
    out.push({
      type: 'Feature',
      ...(id ? { id } : {}),
      properties,
      geometry,
    })
  }
  return out
}

function push(rows: InfraRow[], label: string, value: unknown) {
  const raw = text(value)
  if (!raw) return
  rows.push({ label, value: raw })
}

export function infraDetailRows(layerId: string, props: Record<string, unknown>): InfraRow[] {
  const clean = stripInfraFields(props)
  const rows: InfraRow[] = []
  if (layerId === TRANSMISSION_LAYER_ID) {
    push(rows, 'Voltage', attr(clean, 'voltage'))
    push(rows, 'Owner', attr(clean, 'owner'))
    push(rows, 'Status', attr(clean, 'status'))
    push(rows, 'Type', attr(clean, 'kind'))
    push(rows, 'Voltage class', attr(clean, 'voltClass', 'volt_class'))
    return rows
  }
  if (layerId === SUBSTATION_LAYER_ID) {
    push(rows, 'Facility', attr(clean, 'name'))
    push(rows, 'Max voltage', attr(clean, 'voltage'))
    push(rows, 'Min voltage', attr(clean, 'minVoltage', 'min_voltage'))
    push(rows, 'Transmission lines', attr(clean, 'lines'))
    push(rows, 'Status', attr(clean, 'status'))
    push(rows, 'City', attr(clean, 'city'))
    push(rows, 'County', attr(clean, 'county'))
    push(rows, 'State', attr(clean, 'state'))
    return rows
  }
  if (layerId === PIPELINE_LAYER_ID) {
    push(rows, 'Operator', attr(clean, 'operator', 'name'))
    push(rows, 'Status', attr(clean, 'status'))
    push(rows, 'Type', attr(clean, 'kind'))
    return rows
  }
  if (layerId === RAIL_LAYER_ID) {
    push(rows, 'Owner', attr(clean, 'owner', 'name'))
    push(rows, 'Second owner', attr(clean, 'owner2'))
    push(rows, 'Trackage rights', attr(clean, 'trackage'))
    push(rows, 'State', attr(clean, 'state'))
    return rows
  }
  if (layerId === CELL_LAYER_ID) {
    push(rows, 'Call sign', attr(clean, 'callsign', 'name'))
    push(rows, 'Licensee', attr(clean, 'owner'))
    push(rows, 'Registration', attr(clean, 'registration'))
    push(rows, 'Height', attr(clean, 'height'))
    push(rows, 'Status', attr(clean, 'status'))
    push(rows, 'Structure', attr(clean, 'kind'))
    push(rows, 'City', attr(clean, 'city'))
    push(rows, 'County', attr(clean, 'county'))
    push(rows, 'State', attr(clean, 'state'))
    return rows
  }
  if (layerId === ASR_LAYER_ID) {
    push(rows, 'Registration', attr(clean, 'registration', 'name'))
    push(rows, 'Height', attr(clean, 'height'))
    push(rows, 'Status', attr(clean, 'status'))
    push(rows, 'Structure', attr(clean, 'kind'))
    push(rows, 'City', attr(clean, 'city'))
    push(rows, 'State', attr(clean, 'state'))
    return rows
  }
  if (layerId === BROADBAND_LAYER_ID) {
    push(rows, 'Census block', attr(clean, 'geoid', 'name'))
    push(rows, 'Served locations', attr(clean, 'served'))
    push(rows, 'Underserved locations', attr(clean, 'underserved'))
    push(rows, 'Unserved locations', attr(clean, 'unserved'))
    push(rows, 'Serviceable locations', attr(clean, 'total'))
    push(rows, 'County', attr(clean, 'county'))
    push(rows, 'State', attr(clean, 'state'))
    return rows
  }
  if (layerId === AIRPORT_LAYER_ID) {
    push(rows, 'Facility', attr(clean, 'name'))
    push(rows, 'Identifier', attr(clean, 'ident'))
    push(rows, 'Type', attr(clean, 'kind'))
    push(rows, 'City', attr(clean, 'city'))
    push(rows, 'County', attr(clean, 'county'))
    push(rows, 'State', attr(clean, 'state'))
    return rows
  }
  if (layerId === FIRE_STATION_LAYER_ID || layerId === HOSPITAL_LAYER_ID) {
    push(rows, 'Facility', attr(clean, 'name'))
    push(rows, 'City', attr(clean, 'city'))
    push(rows, 'State', attr(clean, 'state'))
    return rows
  }
  return rows
}

export function infraSpotLabel(layerId: string, props: Record<string, unknown>, title: string): { label: string; detail: string } {
  const rows = infraDetailRows(layerId, props)
  const name = text(props.name) || rows[0]?.value || title
  const detail = rows
    .filter(row => row.value !== name)
    .slice(0, 3)
    .map(row => row.value)
    .join(' · ')
  return { label: name, detail }
}

export function infraOfficialHref(layerId: string, props: Record<string, unknown>): string {
  const href = text(props.href)
  if (href.startsWith('https://')) return href
  const dataset = infraDatasetForLayer(layerId)
  return dataset ? DATASETS[dataset].official : ''
}
