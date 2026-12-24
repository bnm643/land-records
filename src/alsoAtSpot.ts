/** Hidden-layer readout at a clicked point. Fast attribute queries only — never loads map tiles. */

import { parsePadus } from './liveLayers'
import { spotGroup, spotRows, type SpotFeature } from './spotReport'
import { taxLotFromPayload, taxLotPointUrl } from './taxLots'
import { pointQueryUrl as habitatPointQueryUrl } from './wildlifeHabitat'

export type AlsoGroup =
  | 'parcel'
  | 'manager'
  | 'water'
  | 'fire'
  | 'habitat'
  | 'conservation'
  | 'flood'

export interface AlsoHit {
  layerId: string
  group: AlsoGroup
  heading: string
  label: string
  detail: string
  shown: boolean
}

export const ALSO_HEADING: Record<AlsoGroup, string> = {
  parcel: 'Parcel or ownership',
  manager: 'Public land manager',
  water: 'Streams, water bodies, and water rights',
  fire: 'Wildfire, hazard, or flood',
  habitat: 'Habitat or winter range',
  conservation: 'Easement, grazing, or hunting unit',
  flood: 'Wildfire, hazard, or flood',
}

export const ALSO_GROUP_ORDER: AlsoGroup[] = ['parcel', 'manager', 'water', 'fire', 'habitat', 'conservation']

const GRAZING_QUERY = 'https://gis.blm.gov/natl/rest/services/range/BLM_Natl_Grazing_Allotment/FeatureServer/12/query'
const EASEMENT_QUERY = 'https://server5.tplgis.org/arcgis5/rest/services/National/NCED_CompleteDB/MapServer/0/query'
const FIRE_QUERY = 'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/InterAgencyFirePerimeterHistory_All_Years_View/FeatureServer/0/query'
const PADUS_QUERY = 'https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/Fee_Managers_PADUS/FeatureServer/0/query'

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).trim()
}

export function alsoGroup(feature: SpotFeature): AlsoGroup | null {
  const group = spotGroup(feature)
  if (group === 'parcel') return 'parcel'
  if (group === 'public' || group === 'manager') return 'manager'
  if (group === 'water' || group === 'stream' || group === 'canal') return 'water'
  if (group === 'fire' || group === 'flood' || group === 'drought') return 'fire'
  if (group === 'sage' || group === 'winter' || group === 'habitat' || group === 'migration') return 'habitat'
  if (group === 'easement' || group === 'grazing' || group === 'hunt' || group === 'access') return 'conservation'
  return null
}

export function alsoHeading(group: AlsoGroup): string {
  if (group === 'flood') return ALSO_HEADING.fire
  return ALSO_HEADING[group]
}

/** Hits whose layer is currently off, grouped for the Also at this spot list. */
export function hiddenAlsoHits(
  features: readonly SpotFeature[],
  visibleLayerIds: ReadonlySet<string>,
): AlsoHit[] {
  const hidden = features.filter(feature => feature.layerId && !visibleLayerIds.has(feature.layerId))
  const out: AlsoHit[] = []
  const seen = new Set<string>()
  for (const feature of hidden) {
    const group = alsoGroup(feature)
    if (!group) continue
    const labeled = spotRows([feature])[0]
    const label = labeled?.label || feature.title
    const detail = labeled?.detail || ''
    const key = `${feature.layerId}|${label}|${detail}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      layerId: feature.layerId,
      group: group === 'flood' ? 'fire' : group,
      heading: alsoHeading(group),
      label,
      detail,
      shown: false,
    })
  }
  return out.toSorted((a, b) => ALSO_GROUP_ORDER.indexOf(a.group) - ALSO_GROUP_ORDER.indexOf(b.group) || a.label.localeCompare(b.label))
}

export function markAlsoShown(hits: readonly AlsoHit[], visibleLayerIds: ReadonlySet<string>): AlsoHit[] {
  return hits.map(hit => ({ ...hit, shown: visibleLayerIds.has(hit.layerId) }))
}

export function arcgisPointUrl(query: string, lng: number, lat: number, fields: string, where = '1=1'): string {
  return habitatPointQueryUrl(query, lng, lat, fields, where)
}

export function padusPointUrl(lng: number, lat: number): string {
  return arcgisPointUrl(PADUS_QUERY, lng, lat, 'Unit_Nm,Mang_Name,Loc_Mang,Mang_Type,Own_Name,Loc_Own,GIS_Acres,State_Nm')
}

export function grazingPointUrl(lng: number, lat: number): string {
  return arcgisPointUrl(GRAZING_QUERY, lng, lat, 'allotment_name,allotment_no,ALLOT_NAME,ALLOT_NO,GIS_ACRES,ADMIN_ST')
}

export function easementPointUrl(lng: number, lat: number): string {
  return arcgisPointUrl(EASEMENT_QUERY, lng, lat, 'sitename,esh_name,purpose,gisacres,year_est,state')
}

export function firePointUrl(lng: number, lat: number): string {
  return arcgisPointUrl(FIRE_QUERY, lng, lat, 'OBJECTID,INCIDENT,GIS_ACRES,FIRE_YEAR,FIRE_YEAR_INT')
}

export function pouPointUrl(sourceUrl: string, lng: number, lat: number): string | null {
  if (!sourceUrl || !Number.isFinite(lng) || !Number.isFinite(lat)) return null
  const base = sourceUrl.replace(/\/+$/, '')
  const query = /\/query$/i.test(base) ? base : `${base}/query`
  return arcgisPointUrl(query, lng, lat, '*')
}

export function parcelPointUrl(state: string, lng: number, lat: number): string | null {
  return taxLotPointUrl(state, lng, lat)
}

function featuresOf(payload: unknown): Array<Record<string, unknown>> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  if (!Array.isArray(features)) return []
  const rows: Array<Record<string, unknown>> = []
  for (const feature of features) {
    if (!feature || typeof feature !== 'object') continue
    const attrs = (feature as { attributes?: unknown; properties?: unknown }).attributes
      || (feature as { properties?: unknown }).properties
    if (attrs && typeof attrs === 'object') rows.push(attrs as Record<string, unknown>)
  }
  return rows
}

export function padusFeaturesAt(state: string, payload: unknown): SpotFeature[] {
  const layerId = `${state.toLowerCase()}-public-land`
  const out: SpotFeature[] = []
  for (const raw of featuresOf(payload)) {
    const parsed = parsePadus(raw)
    if (!parsed) continue
    out.push({
      layerId,
      title: 'Public land',
      sourceLayer: 'publicland',
      properties: parsed,
    })
  }
  return out
}

export function parcelFeatureAt(state: string, payload: unknown): SpotFeature | null {
  const record = taxLotFromPayload(state, payload)
  if (!record) return null
  return {
    layerId: `${state.toLowerCase()}-parcels`,
    title: 'Parcels',
    sourceLayer: 'parcels',
    properties: {
      pid: record.pid,
      o: record.owner,
      ac: record.acres,
      cty: record.county,
    },
  }
}

export function grazingFeaturesAt(state: string, payload: unknown): SpotFeature[] {
  return featuresOf(payload).map(attrs => ({
    layerId: `${state.toLowerCase()}-grazing`,
    title: 'Grazing allotments',
    sourceLayer: 'grazing',
    properties: {
      name: text(attrs.allotment_name || attrs.ALLOT_NAME || attrs.name),
      num: text(attrs.allotment_no || attrs.ALLOT_NO || attrs.num),
      ac: attrs.GIS_ACRES ?? attrs.gis_acres,
    },
  })).filter(feature => feature.properties.name || feature.properties.num)
}

export function easementFeaturesAt(state: string, payload: unknown): SpotFeature[] {
  return featuresOf(payload).map(attrs => ({
    layerId: `${state.toLowerCase()}-easements`,
    title: 'Conservation easements',
    sourceLayer: 'easements',
    properties: {
      name: text(attrs.sitename || attrs.SITE_NAME || attrs.name),
      holder: text(attrs.esh_name || attrs.holder),
      purpose: text(attrs.purpose),
      ac: attrs.gisacres ?? attrs.GISACRES,
    },
  })).filter(feature => feature.properties.name || feature.properties.holder)
}

export function fireFeaturesAt(payload: unknown): SpotFeature[] {
  return featuresOf(payload).map(attrs => ({
    layerId: 'nifc-fires',
    title: 'Wildfire burn scars',
    sourceLayer: 'fires',
    properties: {
      name: text(attrs.INCIDENT || attrs.incident || attrs.name),
      year: attrs.FIRE_YEAR_INT ?? attrs.FIRE_YEAR,
      FIRE_YEAR_INT: attrs.FIRE_YEAR_INT ?? attrs.FIRE_YEAR,
      ac: attrs.GIS_ACRES,
    },
  })).filter(feature => feature.properties.name || feature.properties.year)
}

export function pouFeaturesAt(layerId: string, payload: unknown): SpotFeature[] {
  return featuresOf(payload).slice(0, 5).map(attrs => ({
    layerId,
    title: 'Places of use',
    sourceLayer: 'pou',
    properties: {
      wr: text(attrs.wr || attrs.WR || attrs.WRKEY || attrs.WATER_RIGHT_NUMBER || attrs.WTR_RIGHT || attrs.id),
      o: text(attrs.o || attrs.OWNER || attrs.OWNERS || attrs.owner),
      src: text(attrs.src || attrs.SOURCE || attrs.SOURCE_NAME),
      pd: text(attrs.pd || attrs.PRIORITY || attrs.PRIORITY_DATE),
    },
  })).filter(feature => feature.properties.wr || feature.properties.o)
}
