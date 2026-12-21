/** Live viewport ArcGIS layers for states without a published tile archive.
 * Queries fire only for catalog states that intersect the current view.
 * Mailing addresses, phones, and emails stay out.
 */

export const LIVE_PARCEL_MIN_ZOOM = 13
export const LIVE_POINT_MIN_ZOOM = 8
export const LIVE_PADUS_MIN_ZOOM = 4
export const LIVE_FEATURE_CAP = 800
export const STATE_FEED_COMING_SOON = 'Federal layers active; state parcel/water feed coming soon'

/** Tile archives already cover these states. Live PAD-US fills the rest. */
export const PADUS_TILE_STATES = ['ID', 'CO', 'UT', 'MT', 'WY', 'OR', 'NV'] as const

export type LiveKind = 'parcels' | 'wells' | 'pods' | 'padus'

export interface LiveSource {
  id: string
  state: string
  kind: LiveKind
  queryUrl: string
  outFields: string
  attribution: string
  note: string
  omitRecordCount?: boolean
  timeoutMs?: number
}

export interface LiveCoverageLayer {
  id: string
  state?: string | null
  sourceLayer?: string | null
  ready?: boolean
}

const PII_KEY = /(mail|phone|email|owner_?add|ownadd|mailaddres|mailcity|mailstate|mailzip|owner_city|owner_address|pstladress|own_add)/i

export const LIVE_SOURCES: LiveSource[] = [
  {
    id: 'ne-parcels',
    state: 'NE',
    kind: 'parcels',
    queryUrl: 'https://giscat.ne.gov/enterprise/rest/services/StatewideParcelsExternal/MapServer/0',
    outFields: 'Parcel_ID,GIS_Acres,County_ID,Situs_Address,Total_Assessed_Value,Land_Value,Improvements_Value',
    attribution: 'Nebraska Department of Revenue Property Assessment Division',
    note: 'Nebraska statewide parcels publish parcel id, acres, county, situs, and assessed values. Owner names are not on this public layer.',
  },
  {
    id: 'nd-parcels',
    state: 'ND',
    kind: 'parcels',
    queryUrl: 'https://services1.arcgis.com/GOcSXpzwBHyk2nog/arcgis/rest/services/NDGISHUB_Parcels/FeatureServer/0',
    outFields: 'GISID,CalculatedAcres,CountyName,Ownership',
    attribution: 'North Dakota GIS Hub',
    note: 'North Dakota GIS Hub parcels publish parcel id, acres, and county. An owner appears when the county record includes Ownership.',
  },
  {
    id: 'wi-parcels',
    state: 'WI',
    kind: 'parcels',
    queryUrl: 'https://services3.arcgis.com/n6uYoouQZW75n5WI/arcgis/rest/services/Wisconsin_Statewide_Parcels_DB/FeatureServer/0',
    outFields: 'PARCELID,OWNERNME1,OWNERNME2,SITEADRESS,CONAME,LNDVALUE,IMPVALUE,CNTASSDVALUE,ASSDACRES,GISACRES',
    attribution: 'Wisconsin State Cartographer\'s Office',
    note: 'Wisconsin statewide parcels publish parcel id, owner, acres, situs, county, and assessed values.',
  },
  {
    id: 'mn-parcels',
    state: 'MN',
    kind: 'parcels',
    queryUrl: 'https://enterprise.gisdata.mn.gov/aghost/rest/services/us_mn_state_mngeo/plan_parcels_open/FeatureServer/0',
    outFields: 'state_pin,owner_name,acres_poly,co_name,emv_land,emv_bldg,emv_total,anumber,st_name',
    attribution: 'Minnesota Geospatial Information Office',
    note: 'Minnesota open parcels cover the counties that opt in. Parcel id, owner, acres, and estimated market values appear where the county publishes them.',
  },
  {
    id: 'in-parcels',
    state: 'IN',
    kind: 'parcels',
    queryUrl: 'https://gisdata.in.gov/server/rest/services/Hosted/Parcel_Boundaries_of_Indiana_Current/FeatureServer/0',
    outFields: 'parcel_id,prop_add,tax_county',
    attribution: 'Indiana Geographic Information Office',
    note: 'Indiana parcel boundaries publish parcel id and situs. Owner names are not on this public layer.',
  },
  {
    id: 'oh-parcels',
    state: 'OH',
    kind: 'parcels',
    queryUrl: 'https://services2.arcgis.com/MlJ0G8iWUyC7jAmu/ArcGIS/rest/services/OhioStatewidePacels_full_view/FeatureServer/0',
    outFields: 'LocalParcelID,StateParcelID,County,SitusAddressAll,LandArea',
    attribution: 'Ohio Geographically Referenced Information Program',
    note: 'Ohio statewide parcels publish parcel id, county, situs, and land area. Owner names are not on this public view.',
    omitRecordCount: true,
    timeoutMs: 25000,
  },
  {
    id: 'nc-parcels',
    state: 'NC',
    kind: 'parcels',
    queryUrl: 'https://services.nconemap.gov/secure/rest/services/NC1Map_Parcels/FeatureServer/1',
    outFields: 'parno,ownname,gisacres,cntyname,siteadd,landval,improvval,parval',
    attribution: 'North Carolina Center for Geographic Information and Analysis',
    note: 'North Carolina statewide parcels publish parcel id, owner, acres, situs, county, and assessed values.',
  },
  {
    id: 'va-parcels',
    state: 'VA',
    kind: 'parcels',
    queryUrl: 'https://vginmaps.vdem.virginia.gov/arcgis/rest/services/VA_Base_Layers/VA_Parcels/FeatureServer/0',
    outFields: 'PARCELID,LOCALITY',
    attribution: 'Virginia Geographic Information Network',
    note: 'Virginia parcels on this map are geometry, parcel id, and locality. Owner names and assessed values are not on this public layer.',
  },
  {
    id: 'ny-parcels',
    state: 'NY',
    kind: 'parcels',
    queryUrl: 'https://nysgeohub.ny.gov/arcgis/rest/services/Parcels/NYS_Tax_Parcels_Public/FeatureServer/1',
    outFields: 'PRINT_KEY,PRIMARY_OWNER,ACRES,COUNTY_NAME,TOTAL_AV,PARCEL_ADDR',
    attribution: 'New York State Office of Information Technology Services',
    note: 'New York public tax parcels cover the counties that publish on the state service. Parcel id, owner, acres, county, situs, and assessed value appear where present.',
  },
  {
    id: 'pa-parcels',
    state: 'PA',
    kind: 'parcels',
    queryUrl: 'https://apps.pasda.psu.edu/arcgis/rest/services/PA_Parcels/MapServer/1',
    outFields: 'PIN,Source',
    attribution: 'Pennsylvania Spatial Data Access',
    note: 'Pennsylvania parcels on this map are the PASDA compiled layer. Coverage follows the counties that publish to that service. Owner names are not on this public layer.',
  },
  {
    id: 'ne-wells',
    state: 'NE',
    kind: 'wells',
    queryUrl: 'https://giscat.ne.gov/enterprise/rest/services/Groundwater_Wells_DNR/FeatureServer/0',
    outFields: 'WellID,RegistrationNumber,CountyName,PumpRate,StaticWaterLevel,TotalDepth',
    attribution: 'Nebraska Department of Natural Resources',
    note: 'Nebraska registered groundwater wells from the Department of Natural Resources.',
  },
  {
    id: 'tx-wells',
    state: 'TX',
    kind: 'wells',
    queryUrl: 'https://services.twdb.texas.gov/arcgis/rest/services/Public/TWDB_Groundwater_database/FeatureServer/0',
    outFields: 'StateWellNumber,OwnerName,WellDepth,CountyName',
    attribution: 'Texas Water Development Board',
    note: 'Texas Water Development Board groundwater database wells.',
  },
  {
    id: 'ok-wells',
    state: 'OK',
    kind: 'wells',
    queryUrl: 'https://gis.occ.ok.gov/server/rest/services/Hosted/OWRB_Wells/FeatureServer/0',
    outFields: 'well_id,owner_name,county,total_depth__ft_,approximate_yield__gpm_',
    attribution: 'Oklahoma Water Resources Board',
    note: 'Oklahoma Water Resources Board wells.',
  },
  {
    id: 'ks-pods',
    state: 'KS',
    kind: 'pods',
    queryUrl: 'https://services.kansasgis.org/arcgis/rest/services/wimas/wimas_pd/FeatureServer/0',
    outFields: 'WR_ID,PDIV_ID,DWR_ID,UMW_CODE',
    attribution: 'Kansas Department of Agriculture Division of Water Resources',
    note: 'Kansas WIMAS points of diversion from the Division of Water Resources.',
  },
  {
    id: 'nv-parcels',
    state: 'NV',
    kind: 'parcels',
    queryUrl: 'https://gis.dot.nv.gov/agsphs/rest/services/Reference/Statewide_Parcels/MapServer/0',
    outFields: 'APN,OwnerName,Acres,County,SiteAddress',
    attribution: 'Nevada Department of Transportation',
    note: 'Nevada statewide parcels publish parcel number, owner, acres, county, and situs from the Department of Transportation compilation dated 2018-12-31.',
  },
  {
    id: 'az-parcels',
    state: 'AZ',
    kind: 'parcels',
    queryUrl: 'https://azgeo.az.gov/arcgis/rest/services/TerraSystems/AZParcelFeatures/FeatureServer/0',
    outFields: 'AZ_APN,AZ_PlaceName,AZ_Address',
    attribution: 'AZGeo / Arizona State Land Department cache',
    note: 'Arizona statewide parcels publish parcel number, place name, and situs. Owner names are absent from this public cache.',
  },
  {
    id: 'ca-parcels',
    state: 'CA',
    kind: 'parcels',
    queryUrl: 'https://gis.water.ca.gov/arcgis/rest/services/Planning/i15_Parcels_Assessor_Lightbox/MapServer/0',
    outFields: 'PARCEL_APN,TAXAPN,COUNTYNAME,SITE_ADDR',
    attribution: 'California Department of Water Resources',
    note: 'California assessor parcels publish parcel number, county, and situs. Owner names are absent from this public Department of Water Resources layer.',
    timeoutMs: 25000,
  },
  {
    id: 'ks-wells',
    state: 'KS',
    kind: 'wells',
    queryUrl: 'https://services2.arcgis.com/ZOdjAzAQ2B0f85zi/arcgis/rest/services/Water_Wells_WWC5/FeatureServer/0',
    outFields: 'WELL_KID,OWNER_NAME,COUNTY,DEPTH_OF_COMPLETED_WELL,STATIC_WATER_LEVEL,ESTIMETED_YIELD,USE_DESC',
    attribution: 'Kansas Geological Survey',
    note: 'Kansas WWC5 water wells from the Kansas Geological Survey. Depth, static water level, and yield appear where the log publishes them.',
  },
  {
    id: 'sd-wells',
    state: 'SD',
    kind: 'wells',
    queryUrl: 'https://sdgis.sd.gov/danr/rest/services/BIT_Systems/NR68_WellLogs_Public/MapServer/0',
    outFields: 'GUID,PERMIT_NO,FIRST_NAME,LAST_NAME,BUSINESS,COUNTY_SN,DEPTH,WELL_TYPE',
    attribution: 'South Dakota Department of Agriculture and Natural Resources',
    note: 'South Dakota well logs publish well owner, county, depth, and well type.',
  },
  {
    id: 'ne-pods',
    state: 'NE',
    kind: 'pods',
    queryUrl: 'https://giscat.ne.gov/enterprise/rest/services/SurfaceWaterRightsDiversionsExternal_DNR/FeatureServer/0',
    outFields: 'RightId,ApplicationNumber,RightStatus,SourceName,CountyName,GallonsPerMinute',
    attribution: 'Nebraska Department of Natural Resources',
    note: 'Nebraska surface-water right diversion points publish the application number, status, source, and county.',
  },
  {
    id: 'sd-pods',
    state: 'SD',
    kind: 'pods',
    queryUrl: 'https://services.arcgis.com/4fG3YBzBoefRGq66/arcgis/rest/services/South_Dakota_Water_Rights/FeatureServer/0',
    outFields: 'permit,name,status,use_,priority,source,cfs,acres,county,link',
    attribution: 'South Dakota Department of Agriculture and Natural Resources',
    note: 'South Dakota water-right points publish the permit number, holder, status, use, priority date, source, and diversion rate.',
  },
]

export const PADUS_QUERY_URL = 'https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/Fee_Managers_PADUS/FeatureServer/0'

const PADUS_NAME: Record<string, string> = {
  TVA: 'Tennessee Valley Authority',
  BLM: 'Bureau of Land Management',
  BOEM: 'Bureau of Ocean Energy Management',
  USBR: 'Bureau of Reclamation',
  FWS: 'U.S. Fish and Wildlife Service',
  USFS: 'Forest Service',
  DOD: 'Department of Defense',
  USACE: 'Army Corps of Engineers',
  DOE: 'Department of Energy',
  NPS: 'National Park Service',
  NRCS: 'Natural Resources Conservation Service',
  ARS: 'Agricultural Research Service',
  BIA: 'Bureau of Indian Affairs',
  NOAA: 'National Oceanic and Atmospheric Administration',
  BPA: 'Bonneville Power Administration',
  OTHF: 'Other or Unknown Federal Land',
  TRIB: 'American Indian Lands',
  SPR: 'State Park and Recreation',
  SDC: 'State Department of Conservation',
  SLB: 'State Land Board',
  SFW: 'State Fish and Wildlife',
  SDNR: 'State Department of Natural Resources',
  SDOL: 'State Department of Land',
  OTHS: 'Other or Unknown State Land',
  REG: 'Regional Agency Land',
  RWD: 'Regional Water Districts',
  CITY: 'City Land',
  CNTY: 'County Land',
  UNKL: 'Other or Unknown Local Government',
  NGO: 'Non-Governmental Organization',
  PVT: 'Private',
  JNT: 'Joint',
  OTHR: 'Other',
  UNK: 'Unknown',
  DESG: 'Designation',
}

const PADUS_TYPE: Record<string, string> = {
  FED: 'Federal',
  TRIB: 'American Indian Lands',
  STAT: 'State',
  DIST: 'Regional Agency Special District',
  LOC: 'Local Government',
  NGO: 'Non-Governmental Organization',
  PVT: 'Private',
  JNT: 'Joint',
  UNK: 'Unknown',
  TERR: 'Territorial',
  DESG: 'Designation',
}

const AGENCY_CLASS: Record<string, string> = {
  BLM: 'BLM',
  USFS: 'USFS',
  FWS: 'FWS',
  NPS: 'NPS',
  USBR: 'BOR',
  DOD: 'DOD',
  USACE: 'DOD',
  BIA: 'TRIBAL',
  TRIB: 'TRIBAL',
}

const TYPE_CLASS: Record<string, string> = {
  STAT: 'STATE',
  TRIB: 'TRIBAL',
  LOC: 'LOCAL',
  DIST: 'LOCAL',
  FED: 'FED',
}

const GENERIC_MANAGER = new Set([
  'CITY', 'CNTY', 'UNKL', 'REG', 'RWD', 'SFW', 'SPR', 'SDC', 'SLB', 'SDNR',
  'SDOL', 'OTHS', 'NGO', 'PVT', 'JNT', 'UNK', 'OTHR', 'OTHF', 'DESG',
])

export function liveSourceById(id: string): LiveSource | undefined {
  return LIVE_SOURCES.find(source => source.id === id)
}

export function liveParcelSource(state: string): LiveSource | undefined {
  return LIVE_SOURCES.find(source => source.state === state && source.kind === 'parcels')
}

export function liveSourcesForStates(states: readonly string[], kind?: LiveKind): LiveSource[] {
  const wanted = new Set(states.map(id => id.trim().toUpperCase()))
  return LIVE_SOURCES.filter(source => wanted.has(source.state) && (!kind || source.kind === kind))
}

export function padusLiveStates(viewportIds: readonly string[]): string[] {
  const tiled = new Set<string>(PADUS_TILE_STATES)
  return viewportIds.filter(id => !tiled.has(id))
}

export function livePadusStateList(catalogIds: readonly string[]): string {
  const tiled = new Set<string>(PADUS_TILE_STATES)
  return catalogIds.filter(id => !tiled.has(id)).join(',')
}

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).replace(/\s+/g, ' ').trim()
}

function acres(value: unknown): string {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return ''
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

function dropPii(attrs: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(attrs)) {
    if (PII_KEY.test(key)) continue
    out[key] = value
  }
  return out
}

function joinOwner(...parts: unknown[]): string {
  const kept: string[] = []
  for (const part of parts) {
    const name = text(part)
    if (name && !kept.includes(name)) kept.push(name)
  }
  return kept.join('; ')
}

function envelopeParams(
  west: number,
  south: number,
  east: number,
  north: number,
  fields: string,
  omitRecordCount: boolean,
): URLSearchParams {
  const params = new URLSearchParams({
    geometry: `${west},${south},${east},${north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: fields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'json',
  })
  if (!omitRecordCount) params.set('resultRecordCount', String(LIVE_FEATURE_CAP))
  return params
}

export function liveViewUrl(
  source: LiveSource,
  west: number,
  south: number,
  east: number,
  north: number,
): string {
  return `${source.queryUrl}/query?${envelopeParams(west, south, east, north, source.outFields, Boolean(source.omitRecordCount)).toString()}`
}

export function padusViewUrl(
  west: number,
  south: number,
  east: number,
  north: number,
  states: readonly string[],
): string | null {
  if (!states.length) return null
  const params = envelopeParams(
    west, south, east, north,
    'Unit_Nm,Mang_Name,Loc_Mang,Mang_Type,Own_Name,Loc_Own,GIS_Acres,State_Nm',
    false,
  )
  const quoted = states.map(id => `'${id.replace(/'/g, '')}'`).join(',')
  params.set('where', `State_Nm IN (${quoted})`)
  return `${PADUS_QUERY_URL}/query?${params.toString()}`
}

function asFeatures(payload: unknown): Array<{ attributes?: Record<string, unknown>; geometry?: { rings?: number[][][]; x?: number; y?: number } }> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features)
    ? features as Array<{ attributes?: Record<string, unknown>; geometry?: { rings?: number[][][]; x?: number; y?: number } }>
    : []
}

export interface ParcelAttrs {
  pid: string
  owner: string
  acres: string
  situs: string
  county: string
  src: string
}

export function parseLiveParcel(state: string, raw: Record<string, unknown> | null | undefined): ParcelAttrs | null {
  if (!raw) return null
  const attrs = dropPii(raw)
  const record: ParcelAttrs = { pid: '', owner: '', acres: '', situs: '', county: '', src: liveParcelSource(state)?.attribution || '' }
  if (state === 'NE') {
    record.pid = text(attrs.Parcel_ID)
    record.acres = acres(attrs.GIS_Acres)
    record.county = text(attrs.County_ID)
    record.situs = text(attrs.Situs_Address)
  } else if (state === 'ND') {
    record.pid = text(attrs.GISID)
    record.acres = acres(attrs.CalculatedAcres)
    record.county = text(attrs.CountyName)
    record.owner = text(attrs.Ownership)
  } else if (state === 'WI') {
    record.pid = text(attrs.PARCELID)
    record.owner = joinOwner(attrs.OWNERNME1, attrs.OWNERNME2)
    record.acres = acres(attrs.GISACRES) || acres(attrs.ASSDACRES)
    record.situs = text(attrs.SITEADRESS)
    record.county = text(attrs.CONAME)
  } else if (state === 'MN') {
    record.pid = text(attrs.state_pin)
    record.owner = text(attrs.owner_name)
    record.acres = acres(attrs.acres_poly)
    record.county = text(attrs.co_name)
    record.situs = [text(attrs.anumber), text(attrs.st_name)].filter(Boolean).join(' ')
  } else if (state === 'IN') {
    record.pid = text(attrs.parcel_id)
    record.situs = text(attrs.prop_add)
    record.county = text(attrs.tax_county)
  } else if (state === 'OH') {
    record.pid = text(attrs.StateParcelID) || text(attrs.LocalParcelID)
    record.county = text(attrs.County)
    record.situs = text(attrs.SitusAddressAll)
    record.acres = acres(attrs.LandArea)
  } else if (state === 'NC') {
    record.pid = text(attrs.parno)
    record.owner = text(attrs.ownname)
    record.acres = acres(attrs.gisacres)
    record.county = text(attrs.cntyname)
    record.situs = text(attrs.siteadd)
  } else if (state === 'VA') {
    record.pid = text(attrs.PARCELID)
    record.county = text(attrs.LOCALITY)
  } else if (state === 'NY') {
    record.pid = text(attrs.PRINT_KEY)
    record.owner = text(attrs.PRIMARY_OWNER)
    record.acres = acres(attrs.ACRES)
    record.county = text(attrs.COUNTY_NAME)
    record.situs = text(attrs.PARCEL_ADDR)
  } else if (state === 'PA') {
    record.pid = text(attrs.PIN)
    record.county = text(attrs.Source)
  } else if (state === 'NV') {
    record.pid = text(attrs.APN)
    record.owner = text(attrs.OwnerName)
    record.acres = acres(attrs.Acres)
    record.county = text(attrs.County)
    record.situs = text(attrs.SiteAddress)
  } else if (state === 'AZ') {
    record.pid = text(attrs.AZ_APN)
    record.county = text(attrs.AZ_PlaceName)
    record.situs = text(attrs.AZ_Address)
  } else if (state === 'CA') {
    record.pid = text(attrs.PARCEL_APN) || text(attrs.TAXAPN)
    record.county = text(attrs.COUNTYNAME)
    record.situs = text(attrs.SITE_ADDR)
  } else {
    return null
  }
  if (!record.pid && !record.owner && !record.acres && !record.situs) return null
  return record
}

function managerClass(mangName: unknown, mangType: unknown): string {
  const name = text(mangName).toUpperCase()
  if (AGENCY_CLASS[name]) return AGENCY_CLASS[name]
  return TYPE_CLASS[text(mangType).toUpperCase()] || 'OTHER'
}

function managerLabel(mangName: unknown, locMang: unknown): string {
  const code = text(mangName).toUpperCase()
  const local = text(locMang)
  if (local && (!code || GENERIC_MANAGER.has(code))) return local
  if (PADUS_NAME[code]) return PADUS_NAME[code]
  return text(mangName) || local
}

export function parsePadus(raw: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!raw) return null
  const nameCode = raw.Mang_Name ?? raw.mang_name
  const typeCode = raw.Mang_Type ?? raw.mang_type
  if (!text(nameCode) && !text(typeCode)) return null
  const ownerCode = raw.Own_Name ?? raw.own_name
  const owner = managerLabel(ownerCode, raw.Loc_Own ?? raw.loc_own)
  const manager = managerLabel(nameCode, raw.Loc_Mang ?? raw.loc_mang)
  const kind = PADUS_TYPE[text(typeCode).toUpperCase()] || text(typeCode)
  const unit = text(raw.Unit_Nm ?? raw.unit_nm)
  const acresN = Number(raw.GIS_Acres ?? raw.gis_acres)
  const out: Record<string, unknown> = { mgr: managerClass(nameCode, typeCode) }
  if (manager) out.mname = manager
  if (kind) out.mtype = kind
  if (owner && owner !== manager && !['DESG', 'UNK'].includes(text(ownerCode).toUpperCase())) out.oname = owner
  if (unit) out.unit = unit
  if (Number.isFinite(acresN) && acresN > 0) out.ac = Math.round(acresN * 100) / 100
  return out
}

function cap<T>(rows: T[]): T[] {
  return rows.length > LIVE_FEATURE_CAP ? rows.slice(0, LIVE_FEATURE_CAP) : rows
}

export function liveParcelsToGeoJSON(state: string, payload: unknown): { type: 'FeatureCollection'; features: Array<Record<string, unknown>> } {
  const features: Array<Record<string, unknown>> = []
  for (const feature of asFeatures(payload)) {
    const rings = feature.geometry?.rings
    if (!rings?.length) continue
    const record = parseLiveParcel(state, feature.attributes || {})
    if (!record) continue
    features.push({
      type: 'Feature',
      properties: {
        gid: record.pid,
        pid: record.pid,
        o: record.owner,
        ac: record.acres,
        cty: record.county,
        situs: record.situs,
        src: record.src,
      },
      geometry: { type: 'Polygon', coordinates: rings },
    })
  }
  return { type: 'FeatureCollection', features: cap(features) }
}

export function livePointsToGeoJSON(source: LiveSource, payload: unknown): { type: 'FeatureCollection'; features: Array<Record<string, unknown>> } {
  const features: Array<Record<string, unknown>> = []
  for (const feature of asFeatures(payload)) {
    const x = Number(feature.geometry?.x)
    const y = Number(feature.geometry?.y)
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    const attrs = dropPii(feature.attributes || {})
    const props: Record<string, unknown> = {}
    if (source.state === 'NE' && source.kind === 'wells') {
      props.id = text(attrs.RegistrationNumber) || text(attrs.WellID)
      props.cty = text(attrs.CountyName)
      props.gpm = text(attrs.PumpRate)
      props.dep = text(attrs.TotalDepth)
      props.swl = text(attrs.StaticWaterLevel)
    } else if (source.state === 'TX') {
      props.id = text(attrs.StateWellNumber)
      props.o = text(attrs.OwnerName)
      props.dep = text(attrs.WellDepth)
      props.cty = text(attrs.CountyName)
    } else if (source.state === 'OK') {
      props.id = text(attrs.well_id)
      props.o = text(attrs.owner_name)
      props.cty = text(attrs.county)
      props.dep = text(attrs.total_depth__ft_)
      props.gpm = text(attrs.approximate_yield__gpm_)
    } else if (source.id === 'ks-pods') {
      props.wr = text(attrs.WR_ID)
      props.id = text(attrs.PDIV_ID) || text(attrs.DWR_ID)
      props.src = text(attrs.UMW_CODE)
    } else if (source.id === 'ks-wells') {
      props.id = text(attrs.WELL_KID)
      props.o = text(attrs.OWNER_NAME)
      props.cty = text(attrs.COUNTY)
      props.dep = text(attrs.DEPTH_OF_COMPLETED_WELL)
      props.swl = text(attrs.STATIC_WATER_LEVEL)
      props.gpm = text(attrs.ESTIMETED_YIELD)
      props.use = text(attrs.USE_DESC)
    } else if (source.id === 'sd-wells') {
      props.id = text(attrs.PERMIT_NO) || text(attrs.GUID).replace(/[{}]/g, '')
      props.o = text(attrs.BUSINESS) || [text(attrs.FIRST_NAME), text(attrs.LAST_NAME)].filter(Boolean).join(' ')
      props.cty = text(attrs.COUNTY_SN)
      props.dep = text(attrs.DEPTH)
      props.use = text(attrs.WELL_TYPE)
    } else if (source.id === 'ne-pods') {
      props.wr = text(attrs.ApplicationNumber) || text(attrs.RightId)
      props.id = text(attrs.RightId)
      props.st = text(attrs.RightStatus)
      props.src = text(attrs.SourceName)
      props.cty = text(attrs.CountyName)
      const gpm = Number(attrs.GallonsPerMinute)
      if (Number.isFinite(gpm) && gpm > 0) props.gpm = String(gpm)
    } else if (source.id === 'sd-pods') {
      props.wr = text(attrs.permit)
      props.o = text(attrs.name)
      props.st = text(attrs.status)
      props.use = text(attrs.use_)
      props.pd = text(attrs.priority)
      props.src = text(attrs.source)
      props.cfs = text(attrs.cfs)
      props.ac = text(attrs.acres)
      props.cty = text(attrs.county)
      const href = text(attrs.link)
      if (href.startsWith('https://')) props.doc = href
    }
    if (!props.id && !props.wr && !props.o) continue
    features.push({
      type: 'Feature',
      properties: props,
      geometry: { type: 'Point', coordinates: [x, y] },
    })
  }
  return { type: 'FeatureCollection', features: cap(features) }
}

export function padusToGeoJSON(payload: unknown): { type: 'FeatureCollection'; features: Array<Record<string, unknown>> } {
  const features: Array<Record<string, unknown>> = []
  let index = 0
  for (const feature of asFeatures(payload)) {
    const rings = feature.geometry?.rings
    if (!rings?.length) continue
    const parsed = parsePadus(feature.attributes || {})
    if (!parsed) continue
    index += 1
    features.push({
      type: 'Feature',
      properties: { gid: String(parsed.unit || index), ...parsed },
      geometry: { type: 'Polygon', coordinates: rings },
    })
  }
  return { type: 'FeatureCollection', features: cap(features) }
}

function layerCoversState(layer: LiveCoverageLayer, state: string): boolean {
  if (layer.ready === false) return false
  const raw = (layer.state || '').trim()
  if (!raw || raw === 'US') return false
  return raw.split(',').some(part => part.trim() === state)
}

function isParcelOrWaterFeed(layer: LiveCoverageLayer): boolean {
  const source = layer.sourceLayer || ''
  if (source === 'parcels' || source === 'wells' || source === 'pods' || source === 'pou') return true
  return /-(parcels|wells|pods|pou)$/.test(layer.id)
}

export function stateHasParcelOrWaterFeed(state: string, layers: readonly LiveCoverageLayer[]): boolean {
  return layers.some(layer => layerCoversState(layer, state) && isParcelOrWaterFeed(layer))
}

export function stateFeedNote(state: string, layers: readonly LiveCoverageLayer[]): string | null {
  if (!state) return null
  return stateHasParcelOrWaterFeed(state, layers) ? null : STATE_FEED_COMING_SOON
}

export function isLiveViewportDataset(dataset: string | null | undefined): boolean {
  return dataset === 'parcels' || dataset === 'wells' || dataset === 'pods' || dataset === 'padus'
}
