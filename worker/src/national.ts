/** Official national point lookups used by the parcel dossier.
 * Every helper returns a section with source attribution. Timeouts stay partial.
 */

export const LOOKUP_TIMEOUT_MS = 7000

export const FEMA_MAP = 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer'
export const SSURGO_WMS = 'https://SDMDataAccess.sc.egov.usda.gov/Spatial/SDM.wms'
export const NWI_MAP = 'https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer'
export const NID_QUERY =
  'https://geospatial.sec.usace.army.mil/dls/rest/services/NID/National_Inventory_of_Dams_Public_Service/FeatureServer/0/query'
export const OZ_QUERY =
  'https://services.arcgis.com/VTyQ9soqVukalItT/ArcGIS/rest/services/Opportunity_Zones/FeatureServer/13/query'
export const IRA_COAL_QUERY =
  'https://arcgis.netl.doe.gov/server/rest/services/Hosted/2024_Coal_Closure_Energy_Communities/FeatureServer/0/query'
export const IRA_MSA_QUERY =
  'https://arcgis.netl.doe.gov/server/rest/services/Hosted/2024_MSAs_NonMSAs_that_are_Energy_Communities/FeatureServer/0/query'
export const HUBZONE_WFS = 'https://maps.certify.sba.gov/geoserver/hubzone/ows'
export const SUBSTATION_QUERY =
  'https://services5.arcgis.com/HDRa0B57OVrv2E1q/arcgis/rest/services/Electric_Substations/FeatureServer/0/query'
export const TRANSMISSION_QUERY =
  'https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/US_Electric_Power_Transmission_Lines/FeatureServer/0/query'
export const PIPELINE_QUERY =
  'https://geo.dot.gov/server/rest/services/hosted/Natural_Gas_Pipelines_US_EIA/FeatureServer/0/query'

export type SectionStatus = 'ok' | 'empty' | 'timeout' | 'error' | 'unsupported'

export interface DossierSection<T> {
  status: SectionStatus
  source: string
  officialRecord: string
  records: T[]
  error?: string
}

export interface FloodRecord {
  zone: string
  subtype: string
  id: string
}

export interface SoilRecord {
  name: string
  key: string
}

export interface WetlandRecord {
  wetlandType: string
  attribute: string
  acres: number | null
}

export interface DamRecord {
  id: string
  name: string
  state: string
  hazard: string
  heightFt: string
  damType: string
  ownerType: string
  river: string
}

export interface IncentiveRecord {
  program: 'opportunity-zone' | 'energy-community' | 'hubzone'
  id: string
  name: string
  detail: string
}

export interface InfraRecord {
  kind: 'substation' | 'transmission' | 'pipeline'
  name: string
  detail: string
  distanceM: number | null
}

function text(value: unknown): string {
  if (value == null) return ''
  const raw = String(value).replace(/\s+/g, ' ').trim()
  if (!raw || /^(null|undefined|nan|n\/a|none)$/i.test(raw)) return ''
  return raw
}

function finite(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function envelope(lon: number, lat: number, radiusM: number): string {
  const pad = Math.max(radiusM, 25) / 111_320
  return `${lon - pad},${lat - pad},${lon + pad},${lat + pad}`
}

function identifyUrl(map: string, layers: string, lon: number, lat: number, pad = 0.02): string {
  const params = new URLSearchParams({
    geometry: `${lon},${lat}`,
    geometryType: 'esriGeometryPoint',
    sr: '4326',
    layers,
    tolerance: '8',
    mapExtent: `${lon - pad},${lat - pad},${lon + pad},${lat + pad}`,
    imageDisplay: '800,600,96',
    returnGeometry: 'false',
    f: 'json',
  })
  return `${map}/identify?${params.toString()}`
}

function pointQuery(base: string, lon: number, lat: number, radiusM: number, outFields: string, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({
    geometry: envelope(lon, lat, radiusM),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'json',
    resultRecordCount: '12',
    ...extra,
  })
  return `${base}?${params.toString()}`
}

export function femaIdentifyUrl(lon: number, lat: number): string {
  return identifyUrl(FEMA_MAP, 'all:28', lon, lat)
}

export function nwiIdentifyUrl(lon: number, lat: number): string {
  return identifyUrl(NWI_MAP, 'all:0', lon, lat)
}

export function ssurgoInfoUrl(lon: number, lat: number): string {
  const pad = 0.01
  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetFeatureInfo',
    layers: 'mapunitpolyextended',
    query_layers: 'mapunitpolyextended',
    bbox: `${lon - pad},${lat - pad},${lon + pad},${lat + pad}`,
    width: '101',
    height: '101',
    srs: 'EPSG:4326',
    x: '50',
    y: '50',
    info_format: 'text/plain',
  })
  return `${SSURGO_WMS}?${params.toString()}`
}

export function nidQueryUrl(lon: number, lat: number, radiusM = 5000): string {
  return pointQuery(
    NID_QUERY,
    lon,
    lat,
    radiusM,
    'NIDID,NAME,STATE,COUNTYSTATE,DAM_HEIGHT,HAZARD_POTENTIAL,PRIMARY_DAM_TYPE,PRIMARY_OWNER_TYPE,RIVER_OR_STREAM',
  )
}

export function opportunityZoneQueryUrl(lon: number, lat: number): string {
  return pointQuery(OZ_QUERY, lon, lat, 40, 'GEOID10,STATE,COUNTY,TRACT,STUSAB,STATE_NAME,Rural')
}

export function iraCoalQueryUrl(lon: number, lat: number): string {
  return pointQuery(IRA_COAL_QUERY, lon, lat, 40, 'geoid_tract_2020,state_name,county_name,label,mine_closure,generator_closure')
}

export function iraMsaQueryUrl(lon: number, lat: number): string {
  return pointQuery(
    IRA_MSA_QUERY,
    lon,
    lat,
    40,
    'geoid_cty_2020,county_name_2020,state_name,ec_qual_status,msa_nmsa_label,label_ec',
    { where: "ec_qual_status='Yes'" },
  )
}

export function hubzoneWfsUrl(typeName: string, lon: number, lat: number, radiusM = 80): string {
  const pad = Math.max(radiusM, 40) / 111_320
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.1.0',
    request: 'GetFeature',
    typeName,
    outputFormat: 'application/json',
    srsName: 'EPSG:4326',
    bbox: `${lon - pad},${lat - pad},${lon + pad},${lat + pad},EPSG:4326`,
    maxFeatures: '8',
  })
  return `${HUBZONE_WFS}?${params.toString()}`
}

export function infraQueryUrl(kind: 'substation' | 'transmission' | 'pipeline', lon: number, lat: number, radiusM: number): string {
  if (kind === 'substation') {
    return pointQuery(SUBSTATION_QUERY, lon, lat, radiusM, 'NAME,CITY,STATE,STATUS,MAX_VOLT,COUNTY,TYPE', { where: "TYPE='SUBSTATION'" })
  }
  if (kind === 'transmission') {
    return pointQuery(TRANSMISSION_QUERY, lon, lat, radiusM, 'OWNER,VOLTAGE,STATUS,TYPE,SUB_1,SUB_2')
  }
  return pointQuery(PIPELINE_QUERY, lon, lat, radiusM, 'operator,status,typepipe')
}

function timeoutError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const name = String((error as { name?: string }).name || '')
  const message = String((error as { message?: string }).message || error)
  return name === 'TimeoutError' || name === 'AbortError' || /timeout|aborted/i.test(message)
}

export async function fetchTimed(
  fetchImpl: typeof fetch,
  url: string,
  timeoutMs = LOOKUP_TIMEOUT_MS,
): Promise<Response> {
  return fetchImpl(url, {
    headers: { Accept: 'application/json, text/plain, */*' },
    signal: AbortSignal.timeout(timeoutMs),
  })
}

function section<T>(
  source: string,
  officialRecord: string,
  records: T[],
  status: SectionStatus = records.length ? 'ok' : 'empty',
  error?: string,
): DossierSection<T> {
  return { status, source, officialRecord, records, ...(error ? { error } : {}) }
}

async function jsonLookup<T>(
  fetchImpl: typeof fetch,
  url: string,
  source: string,
  officialRecord: string,
  parse: (payload: unknown) => T[],
): Promise<DossierSection<T>> {
  try {
    const response = await fetchTimed(fetchImpl, url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const payload = await response.json() as { error?: { message?: string } }
    if (payload && typeof payload === 'object' && payload.error) {
      throw new Error(payload.error.message || 'upstream_error')
    }
    return section(source, officialRecord, parse(payload))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'lookup_failed'
    return section(source, officialRecord, [], timeoutError(error) ? 'timeout' : 'error', message)
  }
}

export function parseFloodZones(payload: unknown): FloodRecord[] {
  const results = payload && typeof payload === 'object' ? (payload as { results?: unknown }).results : null
  if (!Array.isArray(results)) return []
  const out: FloodRecord[] = []
  const seen = new Set<string>()
  for (const row of results) {
    if (!row || typeof row !== 'object') continue
    const attrs = (row as { attributes?: Record<string, unknown> }).attributes || {}
    const zone = text(attrs.FLD_ZONE)
    const subtype = text(attrs.ZONE_SUBTY)
    const id = text(attrs.FLD_AR_ID)
    const key = `${zone}|${subtype}|${id}`
    if (!zone || seen.has(key)) continue
    seen.add(key)
    out.push({ zone, subtype, id })
  }
  return out
}

export function parseSoilText(body: string): SoilRecord[] {
  const name = /muname\s*=\s*'([^']*)'/.exec(body)?.[1]?.trim() || ''
  const key = /mukey\s*=\s*'([^']*)'/.exec(body)?.[1]?.trim() || ''
  if (!name && !key) return []
  return [{ name, key }]
}

export function parseWetlands(payload: unknown): WetlandRecord[] {
  const results = payload && typeof payload === 'object' ? (payload as { results?: unknown }).results : null
  if (!Array.isArray(results)) return []
  const out: WetlandRecord[] = []
  for (const row of results) {
    if (!row || typeof row !== 'object') continue
    const attrs = (row as { attributes?: Record<string, unknown> }).attributes || {}
    const wetlandType = text(attrs.WETLAND_TYPE)
    const attribute = text(attrs.ATTRIBUTE)
    if (!wetlandType && !attribute) continue
    out.push({ wetlandType, attribute, acres: finite(attrs.ACRES) })
  }
  return out
}

function featureAttrs(payload: unknown): Record<string, unknown>[] {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  if (!Array.isArray(features)) return []
  return features.map(feature => {
    if (!feature || typeof feature !== 'object') return {}
    const row = feature as { attributes?: Record<string, unknown>; properties?: Record<string, unknown> }
    return { ...(row.attributes || {}), ...(row.properties || {}) }
  })
}

export function parseDams(payload: unknown): DamRecord[] {
  return featureAttrs(payload).map(attrs => ({
    id: text(attrs.NIDID),
    name: text(attrs.NAME) || 'Dam',
    state: text(attrs.STATE),
    hazard: text(attrs.HAZARD_POTENTIAL),
    heightFt: text(attrs.DAM_HEIGHT),
    damType: text(attrs.PRIMARY_DAM_TYPE),
    ownerType: text(attrs.PRIMARY_OWNER_TYPE),
    river: text(attrs.RIVER_OR_STREAM),
  })).filter(row => row.id || row.name !== 'Dam')
}

export function parseOpportunityZones(payload: unknown): IncentiveRecord[] {
  return featureAttrs(payload).map(attrs => ({
    program: 'opportunity-zone' as const,
    id: text(attrs.GEOID10) || text(attrs.TRACT),
    name: [text(attrs.STATE_NAME), text(attrs.COUNTY), text(attrs.TRACT)].filter(Boolean).join(' · ') || 'Opportunity Zone',
    detail: text(attrs.Rural) ? `Rural ${text(attrs.Rural)}` : 'Qualified Opportunity Zone',
  })).filter(row => row.id || row.name)
}

export function parseIraCoal(payload: unknown): IncentiveRecord[] {
  return featureAttrs(payload).map(attrs => ({
    program: 'energy-community' as const,
    id: text(attrs.geoid_tract_2020),
    name: [text(attrs.county_name), text(attrs.state_name)].filter(Boolean).join(', ') || 'Energy community',
    detail: text(attrs.label) || 'IRA coal-closure energy community',
  })).filter(row => row.id || row.name)
}

export function parseIraMsa(payload: unknown): IncentiveRecord[] {
  return featureAttrs(payload)
    .filter(attrs => /^yes$/i.test(text(attrs.ec_qual_status)) || !text(attrs.ec_qual_status))
    .map(attrs => ({
      program: 'energy-community' as const,
      id: text(attrs.geoid_cty_2020),
      name: text(attrs.msa_nmsa_label) || [text(attrs.county_name_2020), text(attrs.state_name)].filter(Boolean).join(', ') || 'Energy community',
      detail: text(attrs.label_ec) || 'IRA statistical-area energy community',
    }))
    .filter(row => row.id || row.name)
}

export function parseHubzones(payload: unknown, kind: string): IncentiveRecord[] {
  return featureAttrs(payload).map(attrs => ({
    program: 'hubzone' as const,
    id: text(attrs.tract_fips) || text(attrs.county_fips) || text(attrs.gid),
    name: [text(attrs.county), text(attrs.state)].filter(Boolean).join(', ') || 'HUBZone',
    detail: text(attrs.current_status) || kind,
  })).filter(row => row.id || row.name)
}

function featureDistanceM(lon: number, lat: number, feature: { geometry?: { x?: number; y?: number; coordinates?: unknown } }): number | null {
  const geometry = feature.geometry
  if (!geometry) return null
  const x = Number(geometry.x)
  const y = Number(geometry.y)
  if (Number.isFinite(x) && Number.isFinite(y)) {
    const dLat = (y - lat) * 111_320
    const dLon = (x - lon) * 111_320 * Math.cos((lat * Math.PI) / 180)
    return Math.round(Math.hypot(dLat, dLon) * 10) / 10
  }
  return null
}

export function parseInfra(kind: InfraRecord['kind'], payload: unknown, lon: number, lat: number): InfraRecord[] {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: Array<{ attributes?: Record<string, unknown>; properties?: Record<string, unknown>; geometry?: { x?: number; y?: number } }> }).features
  if (!Array.isArray(features)) return []
  const out: InfraRecord[] = []
  for (const feature of features) {
    const attrs = { ...(feature.attributes || {}), ...(feature.properties || {}) }
    if (kind === 'substation') {
      out.push({
        kind,
        name: text(attrs.NAME) || 'Electric substation',
        detail: [text(attrs.MAX_VOLT) ? `${text(attrs.MAX_VOLT)} kV` : '', text(attrs.STATUS), text(attrs.COUNTY), text(attrs.STATE)].filter(Boolean).join(' · '),
        distanceM: featureDistanceM(lon, lat, feature),
      })
    } else if (kind === 'transmission') {
      const ends = [text(attrs.SUB_1), text(attrs.SUB_2)].filter(Boolean).join(' – ')
      out.push({
        kind,
        name: ends || 'Transmission line',
        detail: [text(attrs.VOLTAGE) ? `${text(attrs.VOLTAGE)} kV` : '', text(attrs.OWNER), text(attrs.STATUS)].filter(Boolean).join(' · '),
        distanceM: featureDistanceM(lon, lat, feature),
      })
    } else {
      out.push({
        kind,
        name: text(attrs.operator) || 'Natural gas pipeline',
        detail: [text(attrs.typepipe), text(attrs.status)].filter(Boolean).join(' · '),
        distanceM: featureDistanceM(lon, lat, feature),
      })
    }
  }
  return out.slice(0, 8)
}

export async function lookupFlood(fetchImpl: typeof fetch, lon: number, lat: number): Promise<DossierSection<FloodRecord>> {
  return jsonLookup(fetchImpl, femaIdentifyUrl(lon, lat), 'Federal Emergency Management Agency National Flood Hazard Layer', 'https://msc.fema.gov/portal/home', parseFloodZones)
}

export async function lookupWetlands(fetchImpl: typeof fetch, lon: number, lat: number): Promise<DossierSection<WetlandRecord>> {
  return jsonLookup(fetchImpl, nwiIdentifyUrl(lon, lat), 'U.S. Fish and Wildlife Service National Wetlands Inventory', 'https://www.fws.gov/program/national-wetlands-inventory', parseWetlands)
}

export async function lookupDams(fetchImpl: typeof fetch, lon: number, lat: number): Promise<DossierSection<DamRecord>> {
  return jsonLookup(
    fetchImpl,
    nidQueryUrl(lon, lat),
    'U.S. Army Corps of Engineers National Inventory of Dams',
    'https://nid.sec.usace.army.mil/',
    parseDams,
  )
}

export async function lookupSoils(fetchImpl: typeof fetch, lon: number, lat: number): Promise<DossierSection<SoilRecord>> {
  const source = 'U.S. Department of Agriculture SSURGO'
  const officialRecord = 'https://websoilsurvey.nrcs.usda.gov/app/'
  try {
    const response = await fetchTimed(fetchImpl, ssurgoInfoUrl(lon, lat))
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return section(source, officialRecord, parseSoilText(await response.text()))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'lookup_failed'
    return section(source, officialRecord, [], timeoutError(error) ? 'timeout' : 'error', message)
  }
}

export async function lookupIncentives(fetchImpl: typeof fetch, lon: number, lat: number): Promise<DossierSection<IncentiveRecord>> {
  const source = 'HUD Opportunity Zones, DOE IRA Energy Communities, and SBA HUBZones'
  const officialRecord = 'https://www.cdfifund.gov/opportunity-zones'
  const jobs = await Promise.allSettled([
    fetchTimed(fetchImpl, opportunityZoneQueryUrl(lon, lat)).then(async res => {
      if (!res.ok) throw new Error(`Opportunity Zones HTTP ${res.status}`)
      return parseOpportunityZones(await res.json())
    }),
    fetchTimed(fetchImpl, iraCoalQueryUrl(lon, lat)).then(async res => {
      if (!res.ok) throw new Error(`IRA coal HTTP ${res.status}`)
      return parseIraCoal(await res.json())
    }),
    fetchTimed(fetchImpl, iraMsaQueryUrl(lon, lat)).then(async res => {
      if (!res.ok) throw new Error(`IRA MSA HTTP ${res.status}`)
      return parseIraMsa(await res.json())
    }),
    fetchTimed(fetchImpl, hubzoneWfsUrl('hubzone:qct_e', lon, lat)).then(async res => {
      if (!res.ok) throw new Error(`HUBZone tract HTTP ${res.status}`)
      return parseHubzones(await res.json(), 'Qualified census tract')
    }),
    fetchTimed(fetchImpl, hubzoneWfsUrl('hubzone:qnmc_e', lon, lat)).then(async res => {
      if (!res.ok) throw new Error(`HUBZone county HTTP ${res.status}`)
      return parseHubzones(await res.json(), 'Qualified non-metropolitan county')
    }),
    fetchTimed(fetchImpl, hubzoneWfsUrl('hubzone:indian_lands', lon, lat)).then(async res => {
      if (!res.ok) throw new Error(`HUBZone Indian lands HTTP ${res.status}`)
      return parseHubzones(await res.json(), 'Indian lands')
    }),
  ])
  const records: IncentiveRecord[] = []
  const errors: string[] = []
  let timedOut = 0
  for (const job of jobs) {
    if (job.status === 'fulfilled') records.push(...job.value)
    else {
      errors.push(job.reason instanceof Error ? job.reason.message : 'lookup_failed')
      if (timeoutError(job.reason)) timedOut += 1
    }
  }
  if (!records.length && errors.length === jobs.length) {
    return section(source, officialRecord, [], timedOut === jobs.length ? 'timeout' : 'error', errors[0])
  }
  return section(source, officialRecord, records, records.length ? 'ok' : 'empty', errors.length ? errors.join('; ') : undefined)
}

export async function lookupInfrastructure(fetchImpl: typeof fetch, lon: number, lat: number): Promise<DossierSection<InfraRecord>> {
  const source = 'HIFLD / EIA electric substations and transmission, EIA natural gas pipelines'
  const officialRecord = 'https://atlas.eia.gov/'
  const jobs = await Promise.allSettled([
    fetchTimed(fetchImpl, infraQueryUrl('substation', lon, lat, 8000)).then(async res => {
      if (!res.ok) throw new Error(`substations HTTP ${res.status}`)
      return parseInfra('substation', await res.json(), lon, lat)
    }),
    fetchTimed(fetchImpl, infraQueryUrl('transmission', lon, lat, 4000)).then(async res => {
      if (!res.ok) throw new Error(`transmission HTTP ${res.status}`)
      return parseInfra('transmission', await res.json(), lon, lat)
    }),
    fetchTimed(fetchImpl, infraQueryUrl('pipeline', lon, lat, 4000)).then(async res => {
      if (!res.ok) throw new Error(`pipelines HTTP ${res.status}`)
      return parseInfra('pipeline', await res.json(), lon, lat)
    }),
  ])
  const records: InfraRecord[] = []
  const errors: string[] = []
  let timedOut = 0
  for (const job of jobs) {
    if (job.status === 'fulfilled') records.push(...job.value)
    else {
      errors.push(job.reason instanceof Error ? job.reason.message : 'lookup_failed')
      if (timeoutError(job.reason)) timedOut += 1
    }
  }
  records.sort((a, b) => (a.distanceM ?? 1e12) - (b.distanceM ?? 1e12))
  if (!records.length && errors.length === jobs.length) {
    return section(source, officialRecord, [], timedOut === jobs.length ? 'timeout' : 'error', errors[0])
  }
  return section(source, officialRecord, records.slice(0, 12), records.length ? 'ok' : 'empty', errors.length ? errors.join('; ') : undefined)
}
