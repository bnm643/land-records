/** Point lookup for sage-grouse habitat and big-game winter range.
 * The map draws PMTiles. What's here asks the same public services, so a
 * click still names the zone when the layer is off or the tiles are not
 * on this machine.
 */

import type { SpotFeature } from './spotReport'

export const GRSG_QUERY = 'https://services1.arcgis.com/KbxwQRRfWyEYLgp4/arcgis/rest/services/BLM_Natl_WesternUS_GRSG_ROD_HabitatMgmtAreas_Feb_2026/FeatureServer/0/query'

const CLASS_LABEL: Record<string, string> = {
  PHMA: 'Priority habitat',
  GHMA: 'General habitat',
  IHMA: 'Important habitat',
}

const STATE_PREFIX: Record<string, string[]> = {
  ID: ['Idaho_'],
  CO: ['NWCO_', 'CO_'],
  MT: ['MTDK_', 'SWMT_', 'MT_'],
  UT: ['Utah_'],
}

export interface WinterService {
  id: string
  state: string
  species: string
  agency: string
  query: string
  where: string
  fields: string
  /** Attribute copied when the service publishes a habitat value. */
  valueField?: string
}

export const WINTER_SERVICES: WinterService[] = [
  {
    id: 'co-winter-mule-deer',
    state: 'CO',
    species: 'Mule deer',
    agency: 'Colorado Parks and Wildlife',
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWSpeciesData/FeatureServer/105/query',
    where: '1=1',
    fields: 'ACTIVITYCO',
  },
  {
    id: 'co-winter-elk',
    state: 'CO',
    species: 'Elk',
    agency: 'Colorado Parks and Wildlife',
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWSpeciesData/FeatureServer/43/query',
    where: '1=1',
    fields: 'ACTIVITYCO',
  },
  {
    id: 'co-winter-pronghorn',
    state: 'CO',
    species: 'Pronghorn',
    agency: 'Colorado Parks and Wildlife',
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWSpeciesData/FeatureServer/122/query',
    where: '1=1',
    fields: 'ACTIVITYCO',
  },
  {
    id: 'co-winter-moose',
    state: 'CO',
    species: 'Moose',
    agency: 'Colorado Parks and Wildlife',
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWSpeciesData/FeatureServer/84/query',
    where: '1=1',
    fields: 'ACTIVITYCO',
  },
  {
    id: 'mt-winter-mule-deer',
    state: 'MT',
    species: 'Mule deer',
    agency: 'Montana Fish, Wildlife & Parks',
    query: 'https://fwp-gis.mt.gov/arcgis/rest/services/wild/bigGameDistribution/MapServer/21/query',
    where: '1=1',
    fields: 'OBJECTID',
  },
  {
    id: 'mt-winter-elk',
    state: 'MT',
    species: 'Elk',
    agency: 'Montana Fish, Wildlife & Parks',
    query: 'https://fwp-gis.mt.gov/arcgis/rest/services/wild/bigGameDistribution/MapServer/11/query',
    where: '1=1',
    fields: 'OBJECTID',
  },
  {
    id: 'mt-winter-pronghorn',
    state: 'MT',
    species: 'Pronghorn',
    agency: 'Montana Fish, Wildlife & Parks',
    query: 'https://fwp-gis.mt.gov/arcgis/rest/services/wild/bigGameDistribution/MapServer/1/query',
    where: '1=1',
    fields: 'OBJECTID',
  },
  {
    id: 'mt-winter-moose',
    state: 'MT',
    species: 'Moose',
    agency: 'Montana Fish, Wildlife & Parks',
    query: 'https://fwp-gis.mt.gov/arcgis/rest/services/wild/bigGameDistribution/MapServer/14/query',
    where: '1=1',
    fields: 'OBJECTID',
  },
  {
    id: 'ut-winter-mule-deer',
    state: 'UT',
    species: 'Mule deer',
    agency: 'Utah Division of Wildlife Resources',
    query: 'https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Mule_Deer_Habitat/FeatureServer/0/query',
    where: "SEASON IN ('winter','winter/spring')",
    fields: 'SEASON,VALUE',
    valueField: 'VALUE',
  },
  {
    id: 'ut-winter-elk',
    state: 'UT',
    species: 'Elk',
    agency: 'Utah Division of Wildlife Resources',
    query: 'https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Elk_Habitat/FeatureServer/0/query',
    where: "SEASON IN ('winter','winter/spring')",
    fields: 'SEASON,VALUE',
    valueField: 'VALUE',
  },
  {
    id: 'ut-winter-pronghorn',
    state: 'UT',
    species: 'Pronghorn',
    agency: 'Utah Division of Wildlife Resources',
    query: 'https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Pronghorn_Habitat/FeatureServer/0/query',
    where: "SEASON IN ('winter','winter/spring')",
    fields: 'SEASON,VALUE',
    valueField: 'VALUE',
  },
  {
    id: 'ut-winter-moose',
    state: 'UT',
    species: 'Moose',
    agency: 'Utah Division of Wildlife Resources',
    query: 'https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Moose_Habitat/FeatureServer/0/query',
    where: "SEASON IN ('winter','winter/spring')",
    fields: 'SEASON,VALUE',
    valueField: 'VALUE',
  },
]

export function sageClassLabel(code: unknown): string {
  const key = String(code ?? '').trim().toUpperCase()
  return CLASS_LABEL[key] || ''
}

export function sageMatchesState(eisHab: unknown, state: string): boolean {
  const text = String(eisHab ?? '')
  return (STATE_PREFIX[state] || []).some(prefix => text.startsWith(prefix))
}

export function habitatValue(raw: unknown): string {
  const text = String(raw ?? '').trim().toLowerCase()
  if (text === 'crucial') return 'Crucial'
  if (text === 'substantial') return 'Substantial'
  return ''
}

export function pointQueryUrl(query: string, lng: number, lat: number, fields: string, where = '1=1'): string {
  const params = new URLSearchParams({
    where,
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: fields,
    returnGeometry: 'false',
    f: 'json',
  })
  return `${query}?${params.toString()}`
}

function attributesOf(payload: unknown): Array<Record<string, unknown>> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  if (!Array.isArray(features)) return []
  const rows: Array<Record<string, unknown>> = []
  for (const feature of features) {
    if (!feature || typeof feature !== 'object') continue
    const attrs = (feature as { attributes?: unknown }).attributes
    if (attrs && typeof attrs === 'object') rows.push(attrs as Record<string, unknown>)
  }
  return rows
}

export function sageRecords(state: string, payload: unknown): Array<{ label: string; agency: string; cls: string }> {
  const seen = new Set<string>()
  const rows: Array<{ label: string; agency: string; cls: string }> = []
  for (const attrs of attributesOf(payload)) {
    if (!sageMatchesState(attrs.EIS_HAB, state)) continue
    const label = sageClassLabel(attrs.Habitat_Type)
    if (!label || seen.has(label)) continue
    seen.add(label)
    rows.push({
      label,
      agency: 'Bureau of Land Management',
      cls: String(attrs.Habitat_Type).trim().toLowerCase(),
    })
  }
  return rows
}

export function winterRecord(service: WinterService, payload: unknown): { species: string; agency: string; value: string } | null {
  const rows = attributesOf(payload)
  if (!rows.length) return null
  let value = ''
  if (service.valueField) {
    const ranked = rows.map(row => habitatValue(row[service.valueField || '']))
    value = ranked.find(item => item === 'Crucial') || ranked.find(Boolean) || ''
  }
  return { species: service.species, agency: service.agency, value }
}

type FetchLike = (url: string, init?: RequestInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>

async function readJson(fetchImpl: FetchLike, url: string): Promise<unknown | null> {
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

/** Habitat and winter-range zones under one point, for the selected state. */
export async function wildlifeAtPoint(
  state: string,
  lng: number,
  lat: number,
  fetchImpl: FetchLike = fetch,
): Promise<SpotFeature[]> {
  const features: SpotFeature[] = []
  const sagePayload = await readJson(
    fetchImpl,
    pointQueryUrl(GRSG_QUERY, lng, lat, 'Habitat_Type,EIS_HAB'),
  )
  for (const row of sageRecords(state, sagePayload)) {
    features.push({
      layerId: `${state.toLowerCase()}-sage-grouse`,
      title: 'Sage-grouse habitat',
      sourceLayer: 'sagegrouse',
      properties: { ...row },
    })
  }
  const winters = WINTER_SERVICES.filter(service => service.state === state)
  const hits = await Promise.all(winters.map(async service => {
    const payload = await readJson(
      fetchImpl,
      pointQueryUrl(service.query, lng, lat, service.fields, service.where),
    )
    const record = winterRecord(service, payload)
    if (!record) return null
    const feature: SpotFeature = {
      layerId: service.id,
      title: `${service.species} winter range`,
      sourceLayer: 'winter',
      properties: { ...record },
    }
    return feature
  }))
  for (const hit of hits) {
    if (hit) features.push(hit)
  }
  return features
}
