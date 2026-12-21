import { findLayer, layerCatalog, statesAtPoint } from './catalog'
import { officialRecordFromFeature, officialWaterRightUrl } from './official'
import { curtailmentsForRight } from './curtailment'
import { isLiveQueryable, queryLiveLayer } from './live'
import {
  queryPmtilesLayer,
  rightIdsMatch,
  waterRightIdsFromProperties,
  type LayerQueryResult,
  type MatchedFeature,
  type TileEnv,
} from './pmtiles'

export interface WaterRightQuery {
  state: string
  id: string
  lat?: number
  lon?: number
}

export function parseWaterRightParams(url: URL): { ok: true; query: WaterRightQuery } | { ok: false; error: string } {
  const state = (url.searchParams.get('state') || '').trim().toUpperCase()
  const id = (url.searchParams.get('id') || '').trim()
  if (!state) return { ok: false, error: 'state is required' }
  if (!id) return { ok: false, error: 'id is required' }
  const latRaw = url.searchParams.get('lat')
  const lonRaw = url.searchParams.get('lon')
  const query: WaterRightQuery = { state, id }
  if (latRaw != null || lonRaw != null) {
    const lat = Number(latRaw)
    const lon = Number(lonRaw)
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return { ok: false, error: 'lat/lon must be valid coordinates when provided' }
    }
    query.lat = lat
    query.lon = lon
  }
  return { ok: true, query }
}

function featureMatchesRight(feature: MatchedFeature, id: string): boolean {
  return waterRightIdsFromProperties(feature.properties).some(candidate => rightIdsMatch(candidate, id))
}

export async function runWaterRightLookup(
  env: TileEnv & { SITE_BASE_URL?: string },
  query: WaterRightQuery,
  querier?: (env: TileEnv, layer: Parameters<typeof queryPmtilesLayer>[1], lon: number, lat: number, radiusM: number) => Promise<LayerQueryResult>,
): Promise<Record<string, unknown>> {
  const prefix = query.state.toLowerCase()
  const pou = findLayer(`${prefix}-pou`)
  const pods = findLayer(`${prefix}-pods`)
  const wells = findLayer(`${prefix}-wells`)
  const matches: { pou: MatchedFeature[]; pods: MatchedFeature[]; wells: MatchedFeature[] } = {
    pou: [],
    pods: [],
    wells: [],
  }
  const queriedLayers: string[] = []
  const notes: string[] = []

  if (query.lat != null && query.lon != null) {
    const run = querier ?? (async (tileEnv, layer, lon, lat, radiusM) => {
      if (isLiveQueryable(layer)) return queryLiveLayer(layer, lon, lat, radiusM)
      return queryPmtilesLayer(tileEnv, layer, lon, lat, radiusM)
    })
    for (const layer of [pou, pods, wells]) {
      if (!layer?.tilePath && !(layer && isLiveQueryable(layer))) continue
      queriedLayers.push(layer.id)
      const result = await run(env, layer, query.lon, query.lat, 4000)
      const hits = result.features.filter(feature => featureMatchesRight(feature, query.id))
      if (layer.id.endsWith('-pou')) matches.pou.push(...hits)
      else if (layer.id.endsWith('-pods')) matches.pods.push(...hits)
      else matches.wells.push(...hits)
    }
  } else {
    notes.push('Provide lat and lon to search published place-of-use, point-of-diversion, and well layers for this right.')
  }

  const featureDoc =
    [...matches.pou, ...matches.pods, ...matches.wells]
      .map(feature => feature.properties.doc)
      .find(value => typeof value === 'string' && /^https?:\/\//.test(value)) || null

  const catalog = layerCatalog()
  return {
    state: query.state,
    id: query.id,
    coordinates: query.lat != null && query.lon != null ? { lat: query.lat, lon: query.lon } : null,
    statesAtPoint: query.lat != null && query.lon != null ? statesAtPoint(query.lon, query.lat) : [],
    officialRecord: featureDoc || officialWaterRightUrl(query.state, query.id),
    officialRecordFromPou: pou
      ? officialRecordFromFeature(pou.officialRecord, matches.pou[0]?.properties || {}, query.state, query.id)
      : officialWaterRightUrl(query.state, query.id),
    curtailments: curtailmentsForRight(query.state, query.id),
    queriedLayers,
    matches,
    notes,
    disclaimer: catalog.disclaimer,
  }
}
