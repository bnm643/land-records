/** Live ArcGIS point queries for viewport state services.
 * Mailing addresses, phones, and emails stay out of the response.
 */

import { featureMatchesPoint, type GeoJsonGeometry } from './geo'
import type { RegistryLayer } from './catalog'
import type { LayerQueryResult, MatchedFeature } from './pmtiles'

const PII_KEY = /(mail|phone|email|owner_?add|ownadd|mailaddres|mailcity|mailstate|mailzip|owner_city|owner_address|pstladress|own_add|situs|address)/i

const LIVE_DATASETS = new Set(['parcels', 'wells', 'pods'])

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
  } else if (layerId.endsWith('-parcels')) {
    props.pid = text(attrs.GISID || attrs.PARCELID || attrs.state_pin || attrs.parcel_id || attrs.StateParcelID || attrs.parno || attrs.PARCELID || attrs.PRINT_KEY || attrs.PIN || attrs.pid)
    props.o = text(attrs.Ownership || attrs.OWNERNME1 || attrs.owner_name || attrs.ownname || attrs.PRIMARY_OWNER || attrs.o)
    props.ac = text(attrs.CalculatedAcres || attrs.GISACRES || attrs.acres_poly || attrs.LandArea || attrs.gisacres || attrs.ACRES || attrs.ac)
    props.cty = text(attrs.CountyName || attrs.CONAME || attrs.co_name || attrs.tax_county || attrs.County || attrs.cntyname || attrs.LOCALITY || attrs.COUNTY_NAME || attrs.Source || attrs.cty)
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
    resultRecordCount: '40',
    f: 'json',
  })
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
