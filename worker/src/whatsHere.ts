import { curtailmentsAtPoint } from './curtailment'
import { layerCatalog, selectLayersForPoint, statesAtPoint, type RegistryLayer } from './catalog'
import { isLiveQueryable, queryLiveLayer } from './live'
import { queryGeojsonLayer, queryPmtilesLayer, type LayerQueryResult, type MatchedFeature, type TileEnv } from './pmtiles'

export interface WhatsHereEnv extends TileEnv {
  SITE_BASE_URL?: string
}

export interface WhatsHereQuery {
  lat: number
  lon: number
  groups?: string[]
  layers?: string[]
  radiusM: number
}

export type LayerQuerier = (
  layer: RegistryLayer,
  lon: number,
  lat: number,
  radiusM: number,
) => Promise<LayerQueryResult>

const DEFAULT_SITE = 'https://openlandrecords.org'

export function parseWhatsHereParams(url: URL): { ok: true; query: WhatsHereQuery } | { ok: false; error: string } {
  const latRaw = url.searchParams.get('lat')
  const lonRaw = url.searchParams.get('lon')
  if (latRaw == null || lonRaw == null || latRaw === '' || lonRaw === '') {
    return { ok: false, error: 'lat and lon are required numbers' }
  }
  const lat = Number(latRaw)
  const lon = Number(lonRaw)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { ok: false, error: 'lat and lon are required numbers' }
  }
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return { ok: false, error: 'lat must be between -90 and 90 and lon between -180 and 180' }
  }
  const radiusRaw = url.searchParams.get('radius_m')
  const radiusM = radiusRaw == null || radiusRaw === '' ? 250 : Number(radiusRaw)
  if (!Number.isFinite(radiusM) || radiusM < 0 || radiusM > 5000) {
    return { ok: false, error: 'radius_m must be a number between 0 and 5000' }
  }
  const groups = (url.searchParams.get('groups') || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
  const layers = (url.searchParams.get('layers') || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
  return { ok: true, query: { lat, lon, groups, layers, radiusM } }
}

function defaultQuerier(env: WhatsHereEnv): LayerQuerier {
  const site = (env.SITE_BASE_URL || DEFAULT_SITE).replace(/\/$/, '')
  return async (layer, lon, lat, radiusM) => {
    if (layer.kind === 'geojson') return queryGeojsonLayer(site, layer, lon, lat, radiusM)
    if (isLiveQueryable(layer)) return queryLiveLayer(layer, lon, lat, radiusM)
    return queryPmtilesLayer(env, layer, lon, lat, radiusM)
  }
}

export async function runWhatsHere(
  env: WhatsHereEnv,
  query: WhatsHereQuery,
  querier?: LayerQuerier,
): Promise<Record<string, unknown>> {
  const selection = selectLayersForPoint({
    lon: query.lon,
    lat: query.lat,
    groups: query.groups,
    layers: query.layers,
    cap: 12,
  })
  const run = querier ?? defaultQuerier(env)
  const results: LayerQueryResult[] = []
  for (const layer of selection.queried) {
    results.push(await run(layer, query.lon, query.lat, query.radiusM))
  }

  const matches: Record<string, MatchedFeature[]> = {}
  const byCategory: Record<string, MatchedFeature[]> = {}
  const attributions = new Map<string, { layerId: string; attribution: string | null; officialRecord: string | null }>()
  const errors: Array<{ layerId: string; error: string }> = []

  for (const result of results) {
    if (result.error) errors.push({ layerId: result.layerId, error: result.error })
    if (!result.features.length) continue
    matches[result.layerId] = result.features
    for (const feature of result.features) {
      const category = feature.group || 'other'
      byCategory[category] ??= []
      byCategory[category].push(feature)
      attributions.set(feature.layerId, {
        layerId: feature.layerId,
        attribution: feature.attribution,
        officialRecord: feature.officialRecord,
      })
    }
  }

  const catalog = layerCatalog()
  return {
    coordinates: { lat: query.lat, lon: query.lon },
    radiusM: query.radiusM,
    states: statesAtPoint(query.lon, query.lat),
    queriedLayers: selection.queried.map(layer => layer.id),
    skippedLayers: selection.skipped,
    matches,
    matchesByCategory: byCategory,
    curtailments: curtailmentsAtPoint(query.lon, query.lat),
    attributions: [...attributions.values()],
    errors,
    disclaimer: catalog.disclaimer,
  }
}
