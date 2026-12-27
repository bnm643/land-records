/** Live ArcGIS point queries for viewport state services.
 * Mailing addresses, phones, and emails stay out of the response.
 */

import { featureMatchesPoint, type GeoJsonGeometry } from './geo'
import type { RegistryLayer } from './catalog'
import type { LayerQueryResult, MatchedFeature } from './pmtiles'

const PII_KEY = /(mail|phone|email|owner_?add|ownadd|mailaddres|mailcity|mailstate|mailzip|owner_city|owner_address|pstladress|own_add|situs|address)/i

const LIVE_DATASETS = new Set(['parcels', 'wells', 'pods', 'afo', 'oilgas', 'ogwells', 'springs'])

export function isLiveQueryable(layer: RegistryLayer): boolean {
  if (layer.kind !== 'service' || !layer.sourceUrl) return false
  const dataset = layer.service?.dataset || layer.sourceLayer || ''
  return LIVE_DATASETS.has(dataset)
}

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).replace(/\s+/g, ' ').trim()
}

function dropPii(attrs: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(attrs)) {
    if (PII_KEY.test(key)) continue
    if (value == null || value === '') continue
    out[key] = value
  }
  return out
}

function envelope(lon: number, lat: number, radiusM: number): string {
  const pad = Math.max(radiusM, 25) / 111_320
  return `${lon - pad},${lat - pad},${lon + pad},${lat + pad}`
}

function geometryOf(feature: { geometry?: { rings?: number[][][]; x?: number; y?: number } }): GeoJsonGeometry | null {
  const geometry = feature.geometry
  if (!geometry) return null
  if (geometry.rings?.length) return { type: 'Polygon', coordinates: geometry.rings }
  const x = Number(geometry.x)
  const y = Number(geometry.y)
  if (Number.isFinite(x) && Number.isFinite(y)) return { type: 'Point', coordinates: [x, y] }
  return null
}

export function normalizeLiveProperties(layerId: string, raw: Record<string, unknown>): Record<string, unknown> {
  const attrs = dropPii(raw)
  const props: Record<string, unknown> = {}
  if (layerId === 'ne-parcels') {
    props.pid = text(attrs.Parcel_ID)
    props.ac = text(attrs.GIS_Acres)
    props.cty = text(attrs.County_ID)
  } else if (layerId === 'nv-parcels') {
    props.pid = text(attrs.APN)
    props.o = text(attrs.OwnerName)
    props.ac = text(attrs.Acres)
    props.cty = text(attrs.County)
  } else if (layerId === 'az-parcels') {
    props.pid = text(attrs.AZ_APN)
    props.cty = text(attrs.AZ_PlaceName)
  } else if (layerId === 'ca-parcels') {
    props.pid = text(attrs.PARCEL_APN) || text(attrs.TAXAPN)
    props.cty = text(attrs.COUNTYNAME)
  } else if (layerId === 'fl-parcels') {
    props.pid = text(attrs.PARCEL_ID)
    props.o = text(attrs.OWN_NAME)
    props.cty = text(attrs.CO_NO)
  } else if (layerId === 'ar-parcels') {
    props.pid = text(attrs.parcelid)
    props.o = text(attrs.ownername)
  } else if (layerId === 'tn-parcels') {
    props.pid = text(attrs.PARCELID) || text(attrs.GISLINK)
    props.o = text(attrs.OWNER)
    props.ac = text(attrs.DEEDAC)
    props.cty = text(attrs.COUNTY_NAME)
  } else if (layerId.endsWith('-parcels')) {
    props.pid = text(attrs.GISID || attrs.PARCELID || attrs.state_pin || attrs.parcel_id || attrs.StateParcelID || attrs.parno || attrs.PARCELID || attrs.PRINT_KEY || attrs.PIN || attrs.pid || attrs.PAMS_PIN || attrs.ACCTID || attrs.GISPID || attrs.SPAN || attrs.MAP_PAR_ID || attrs.Parcel_ID || attrs.STATE_ID)
    props.o = text(attrs.Ownership || attrs.OWNERNME1 || attrs.owner_name || attrs.ownname || attrs.PRIMARY_OWNER || attrs.o || attrs.OWNER1 || attrs.Owner || attrs.FullOwnerName)
    props.ac = text(attrs.CalculatedAcres || attrs.GISACRES || attrs.acres_poly || attrs.LandArea || attrs.gisacres || attrs.ACRES || attrs.ac || attrs.CALC_ACRE || attrs.POLYACRES || attrs.LOT_SIZE || attrs.ACRESGL || attrs.Land_Acres)
    props.cty = text(attrs.CountyName || attrs.CONAME || attrs.co_name || attrs.tax_county || attrs.County || attrs.cntyname || attrs.LOCALITY || attrs.COUNTY_NAME || attrs.Source || attrs.cty || attrs.COUNTY || attrs.JURSCODE || attrs.TOWN || attrs.town || attrs.CITY || attrs.Town_Name)
  } else if (layerId === 'tx-wells') {
    props.id = text(attrs.StateWellNumber)
    props.o = text(attrs.OwnerName)
    props.dep = text(attrs.WellDepth)
    props.cty = text(attrs.CountyName)
  } else if (layerId === 'ok-wells') {
    props.id = text(attrs.well_id)
    props.o = text(attrs.owner_name)
    props.cty = text(attrs.county)
    props.dep = text(attrs.total_depth__ft_)
    props.gpm = text(attrs.approximate_yield__gpm_)
  } else if (layerId === 'ne-wells') {
    props.id = text(attrs.RegistrationNumber) || text(attrs.WellID)
    props.cty = text(attrs.CountyName)
    props.gpm = text(attrs.PumpRate)
    props.dep = text(attrs.TotalDepth)
    props.swl = text(attrs.StaticWaterLevel)
  } else if (layerId === 'ks-wells') {
    props.id = text(attrs.WELL_KID)
    props.o = text(attrs.OWNER_NAME)
    props.cty = text(attrs.COUNTY)
    props.dep = text(attrs.DEPTH_OF_COMPLETED_WELL)
    props.swl = text(attrs.STATIC_WATER_LEVEL)
    props.gpm = text(attrs.ESTIMETED_YIELD)
    props.use = text(attrs.USE_DESC)
  } else if (layerId === 'sd-wells') {
    props.id = text(attrs.PERMIT_NO) || text(attrs.GUID).replace(/[{}]/g, '')
    props.o = text(attrs.BUSINESS) || [text(attrs.FIRST_NAME), text(attrs.LAST_NAME)].filter(Boolean).join(' ')
    props.cty = text(attrs.COUNTY_SN)
    props.dep = text(attrs.DEPTH)
    props.use = text(attrs.WELL_TYPE)
  } else if (layerId === 'ks-pods') {
    props.wr = text(attrs.WR_ID)
    props.id = text(attrs.PDIV_ID) || text(attrs.DWR_ID)
    props.src = text(attrs.UMW_CODE)
  } else if (layerId === 'ne-pods') {
    props.wr = text(attrs.ApplicationNumber) || text(attrs.RightId)
    props.id = text(attrs.RightId)
    props.st = text(attrs.RightStatus)
    props.src = text(attrs.SourceName)
    props.cty = text(attrs.CountyName)
  } else if (layerId === 'sd-pods') {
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
  } else if (layerId === 'ia-wells') {
    props.id = text(attrs.WELLID)
    props.o = text(attrs.OWNER_NAME)
    props.cty = text(attrs.COUNTY)
    props.dep = text(attrs.DEPTH)
    props.use = text(attrs.WELL_TYPE)
  } else if (layerId === 'mn-wells') {
    props.id = text(attrs.unique_no)
    props.o = text(attrs.wellname)
    props.cty = text(attrs.county_c)
    props.dep = text(attrs.depth_comp) || text(attrs.depth_drll)
    props.use = text(attrs.use_c)
    props.src = text(attrs.aquifer)
  } else if (layerId === 'ia-afo') {
    props.id = text(attrs.progid) || text(attrs.stfacid)
    props.name = text(attrs.facName)
    props.cty = text(attrs.countyName)
    props.st = text(attrs.opStatus)
    props.use = text(attrs.OperatType)
    props.au = text(attrs.AnimalUnit)
  } else if (layerId === 'mn-feedlots') {
    props.id = text(attrs.num_reg)
    props.name = text(attrs.name)
    props.cty = text(attrs.county_name)
    props.st = text(attrs.status_fdlt)
    props.use = text(attrs.primary_stock)
    props.au = text(attrs.au_count)
  } else if (layerId === 'oh-oilgas') {
    props.id = text(attrs.API_WELLNO)
    props.name = text(attrs.WELL_NM)
    props.o = text(attrs.CO_NAME)
    props.cty = text(attrs.WL_CNTY)
    props.st = text(attrs.WL_STATUS_DESC)
    props.use = text(attrs.MapSymbol_DESC)
  } else if (layerId === 'mi-oilgas') {
    props.id = text(attrs.api_num)
    props.name = text(attrs.WellName)
    props.o = text(attrs.CompanyName)
    props.cty = text(attrs.CountyName)
    props.st = text(attrs.WellStatus)
    props.use = text(attrs.WellType)
    props.dep = text(attrs.DTD)
  } else if (layerId === 'il-oilgas') {
    props.id = text(attrs.API_NUMBER)
    props.name = text(attrs.FARM_NAME)
    props.o = text(attrs.COMPANY_NAME)
    props.st = text(attrs.STATUS_TEXT)
    props.dep = text(attrs.TOTAL_DEPTH)
    const href = text(attrs.DataSummary)
    if (href.startsWith('https://')) props.doc = href
  } else if (layerId === 'tx-oilgas') {
    props.api = text(attrs.API) || text(attrs.GIS_API5) || text(attrs.UNIQID)
    props.name = text(attrs.GIS_WELL_NUMBER)
    props.use = text(attrs.GIS_SYMBOL_DESCRIPTION)
  } else if (layerId === 'ok-oilgas') {
    props.api = text(attrs.api)
    props.name = text(attrs.well_name)
    props.op = text(attrs.operator)
    props.st = text(attrs.wellstatus)
    props.use = text(attrs.welltype)
    props.cty = text(attrs.county)
    const href = text(attrs.well_records_docs)
    if (href.startsWith('https://')) props.doc = href
  } else if (layerId === 'ks-oilgas') {
    props.api = text(attrs.API_NUMBER) || text(attrs.API_NUM_NODASH)
    props.name = text(attrs.WELL_NAME)
    props.lease = text(attrs.LEASE_NAME)
    props.op = text(attrs.CURR_OPERATOR) || text(attrs.OPERATOR_NAME)
    props.st = text(attrs.STATUS2) || text(attrs.STATUS) || text(attrs.WELL_CLASS)
    props.cty = text(attrs.COUNTY)
    props.dep = text(attrs.ROTARY_TOTAL_DEPTH)
  } else if (layerId === 'nd-oilgas') {
    props.api = text(attrs.api_no) || text(attrs.api)
    props.name = text(attrs.well_name)
    props.op = text(attrs.operator)
    props.st = text(attrs.status)
    props.use = text(attrs.well_type)
    props.cty = text(attrs.County)
    props.dep = text(attrs.td)
    props.src = text(attrs.field_name)
  } else if (layerId === 'sd-oilgas') {
    props.api = text(attrs.API_Number) || text(attrs.Permit)
    props.name = text(attrs.Well_Name)
    props.op = text(attrs.Operator)
    props.st = text(attrs.Well_AdminStatus)
    props.use = text(attrs.Well_Type_Current)
    props.cty = text(attrs.County)
    const href = text(attrs.Scanned_Well_File_URL)
    if (href.startsWith('https://')) props.doc = href
  } else if (layerId === 'wv-oilgas') {
    props.id = text(attrs.api) || text(attrs.permit)
    props.o = text(attrs.respparty)
    props.cty = text(attrs.county)
    props.name = text(attrs.farmname)
    props.use = text(attrs.welltype) || text(attrs.welluse)
    props.dep = text(attrs.welldepth)
    props.st = text(attrs.wellstatus)
  } else if (layerId === 'fl-springs') {
    props.id = text(attrs.SPRING_NAME)
    props.name = text(attrs.SPRING_NAME)
    props.cty = text(attrs.COUNTY)
    props.st = text(attrs.MAGNITUDE)
  } else if (layerId === 'la-ogwells') {
    props.id = text(attrs.API_NUM) || text(attrs.WELL_SERIAL_NUM)
    props.name = text(attrs.WELL_NAME)
    props.cty = text(attrs.PARISH_NAME)
    props.st = text(attrs.WELL_STATUS_CODE)
  } else if (layerId === 'ar-ogwells') {
    props.id = text(attrs.wellid)
    props.o = text(attrs.operatorname)
    props.name = text(attrs.wellname)
    props.cty = text(attrs.countyname)
    props.st = text(attrs.wellstatus)
    props.use = text(attrs.welltype)
  } else if (layerId === 'ky-ogwells') {
    props.id = text(attrs.permit) || text(attrs.record_number)
    props.o = text(attrs.operator)
    props.name = text(attrs.farm_name)
    props.dep = text(attrs.total_depth)
  } else if (layerId === 'al-ogwells') {
    props.id = text(attrs.API)
    props.o = text(attrs.Operator)
    props.name = text(attrs.WellName)
    props.cty = text(attrs.CountyName)
    props.st = text(attrs.WellStatus)
    props.use = text(attrs.WellType)
  } else if (layerId === 'ms-ogwells') {
    props.id = text(attrs.API)
    props.name = text(attrs.DispName)
    props.st = text(attrs.status)
    props.use = text(attrs.type)
  } else {
    Object.assign(props, attrs)
  }
  const cleaned: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === '') continue
    cleaned[key] = value
  }
  return cleaned
}

export async function queryLiveLayer(
  layer: RegistryLayer,
  lon: number,
  lat: number,
  radiusM: number,
  fetchImpl: typeof fetch = fetch,
): Promise<LayerQueryResult> {
  if (!layer.sourceUrl) return { layerId: layer.id, features: [], tiles: [], error: 'missing_live_source' }
  const params = new URLSearchParams({
    geometry: envelope(lon, lat, radiusM),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: '*',
    returnGeometry: 'true',
    outSR: '4326',
    f: 'json',
  })
  if (layer.id !== 'fl-parcels' && layer.id !== 'ms-ogwells') params.set('resultRecordCount', '40')
  try {
    const response = await fetchImpl(`${layer.sourceUrl.replace(/\/$/, '')}/query?${params.toString()}`, {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error(`Live service HTTP ${response.status}`)
    const payload = await response.json() as {
      error?: { message?: string }
      features?: Array<{ attributes?: Record<string, unknown>; geometry?: { rings?: number[][][]; x?: number; y?: number } }>
    }
    if (payload.error) throw new Error(payload.error.message || 'live_query_failed')
    const features: MatchedFeature[] = []
    for (const feature of payload.features || []) {
      const geometry = geometryOf(feature)
      const hit = featureMatchesPoint(lon, lat, geometry, radiusM)
      if (!hit.match) continue
      const properties = normalizeLiveProperties(layer.id, feature.attributes || {})
      if (!Object.keys(properties).length) continue
      features.push({
        layerId: layer.id,
        title: layer.title,
        group: layer.group,
        geometryType: geometry?.type || 'Unknown',
        distanceM: hit.distanceM == null ? null : Math.round(hit.distanceM * 10) / 10,
        properties,
        attribution: layer.attribution,
        officialRecord: typeof properties.doc === 'string' ? properties.doc : layer.officialRecord,
      })
    }
    return { layerId: layer.id, features, tiles: [] }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'live_query_failed'
    return { layerId: layer.id, features: [], tiles: [], error: message }
  }
}
