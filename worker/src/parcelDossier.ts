import { layerCatalog, selectLayersForPoint, statesAtPoint, type RegistryLayer } from './catalog'
import { lookupEnvironmentalRisk, type EnvironmentalRiskSection } from './environmentalRisk'
import { isLiveQueryable, queryLiveLayer } from './live'
import {
  lookupDams,
  lookupFlood,
  lookupIncentives,
  lookupInfrastructure,
  lookupSoils,
  lookupWetlands,
  type DamRecord,
  type DossierSection,
  type FloodRecord,
  type IncentiveRecord,
  type InfraRecord,
  type SoilRecord,
  type WetlandRecord,
} from './national'
import { queryGeojsonLayer, queryPmtilesLayer, type LayerQueryResult, type MatchedFeature, type TileEnv } from './pmtiles'
import { energyConnectivityPartial, lookupEnergyAndConnectivity, type EnergyAndConnectivity } from './energyConnectivity'
import type { LayerQuerier } from './whatsHere'

export interface ParcelDossierEnv extends TileEnv {
  SITE_BASE_URL?: string
}

export interface ParcelDossierQuery {
  lat: number
  lon: number
}

export interface ParcelRecord {
  layerId: string
  parcelId: string
  owner: string
  acres: string
  county: string
  properties: Record<string, unknown>
}

export interface PublicLandRecord {
  layerId: string
  name: string
  manager: string
  properties: Record<string, unknown>
}

export interface WaterRecord {
  layerId: string
  kind: 'place-of-use' | 'diversion' | 'well' | 'other'
  id: string
  owner: string
  properties: Record<string, unknown>
}

export interface ParcelDossierDeps {
  queryLayer?: LayerQuerier
  fetchImpl?: typeof fetch
}

const DEFAULT_SITE = 'https://openlandrecords.org'

export function parseParcelDossierParams(url: URL): { ok: true; query: ParcelDossierQuery } | { ok: false; error: string } {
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
  return { ok: true, query: { lat, lon } }
}

function defaultQuerier(env: ParcelDossierEnv, fetchImpl: typeof fetch): LayerQuerier {
  const site = (env.SITE_BASE_URL || DEFAULT_SITE).replace(/\/$/, '')
  return async (layer, lon, lat, radiusM) => {
    if (layer.kind === 'geojson') return queryGeojsonLayer(site, layer, lon, lat, radiusM)
    if (isLiveQueryable(layer)) return queryLiveLayer(layer, lon, lat, radiusM, fetchImpl)
    return queryPmtilesLayer(env, layer, lon, lat, radiusM)
  }
}

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).replace(/\s+/g, ' ').trim()
}

function parcelFromFeature(feature: MatchedFeature): ParcelRecord {
  const props = feature.properties
  return {
    layerId: feature.layerId,
    parcelId: text(props.pid || props.parcel_id || props.PARCELID),
    owner: text(props.o || props.owner || props.OWNER),
    acres: text(props.ac || props.acres),
    county: text(props.cty || props.county),
    properties: props,
  }
}

function publicLandFromFeature(feature: MatchedFeature): PublicLandRecord {
  const props = feature.properties
  return {
    layerId: feature.layerId,
    name: text(props.unit || props.mname || props.oname || props.name),
    manager: text(props.mtype || props.manager || props.mang_name),
    properties: props,
  }
}

function waterKind(layer: RegistryLayer): WaterRecord['kind'] {
  const source = layer.sourceLayer || ''
  if (source === 'pou' || layer.id.endsWith('-pou')) return 'place-of-use'
  if (source === 'pods' || layer.id.endsWith('-pods')) return 'diversion'
  if (source === 'wells' || layer.id.endsWith('-wells')) return 'well'
  return 'other'
}

function waterFromFeature(layer: RegistryLayer, feature: MatchedFeature): WaterRecord {
  const props = feature.properties
  return {
    layerId: feature.layerId,
    kind: waterKind(layer),
    id: text(props.wr || props.id || props.wdid),
    owner: text(props.o || props.owner),
    properties: props,
  }
}

function tileSection<T>(
  source: string,
  officialRecord: string,
  records: T[],
  errors: string[],
): DossierSection<T> {
  if (records.length) {
    return { status: 'ok', source, officialRecord, records, ...(errors.length ? { error: errors.join('; ') } : {}) }
  }
  if (errors.length) {
    const timeout = errors.some(item => /timeout|aborted/i.test(item))
    return { status: timeout ? 'timeout' : 'error', source, officialRecord, records, error: errors.join('; ') }
  }
  return { status: 'empty', source, officialRecord, records }
}

async function querySelected(
  layers: RegistryLayer[],
  lon: number,
  lat: number,
  radiusM: number,
  querier: LayerQuerier,
): Promise<LayerQueryResult[]> {
  const settled = await Promise.allSettled(layers.map(layer => querier(layer, lon, lat, radiusM)))
  return settled.map((result, index) => {
    if (result.status === 'fulfilled') return result.value
    const message = result.reason instanceof Error ? result.reason.message : 'layer_query_failed'
    return { layerId: layers[index].id, features: [], tiles: [], error: message }
  })
}

export async function runParcelDossier(
  env: ParcelDossierEnv,
  query: ParcelDossierQuery,
  deps: ParcelDossierDeps = {},
): Promise<Record<string, unknown>> {
  const fetchImpl = deps.fetchImpl ?? fetch
  const querier = deps.queryLayer ?? defaultQuerier(env, fetchImpl)
  const states = statesAtPoint(query.lon, query.lat)
  const prefixes = states.map(state => state.toLowerCase())

  const parcelIds = prefixes.flatMap(prefix => [`${prefix}-parcels`])
  const publicIds = prefixes.flatMap(prefix => [`${prefix}-public-land`])
  const waterIds = prefixes.flatMap(prefix => [`${prefix}-pou`, `${prefix}-pods`, `${prefix}-wells`])

  const parcelSelection = selectLayersForPoint({ lon: query.lon, lat: query.lat, layers: parcelIds, cap: 8 })
  const publicSelection = selectLayersForPoint({ lon: query.lon, lat: query.lat, layers: publicIds, cap: 8 })
  const waterSelection = selectLayersForPoint({ lon: query.lon, lat: query.lat, layers: waterIds, cap: 12 })

  const [parcelResults, publicResults, waterResults, flood, soils, wetlands, dams, incentives, infrastructure, energyAndConnectivity, environmentalRisk] = await Promise.all([
    querySelected(parcelSelection.queried, query.lon, query.lat, 40, querier),
    querySelected(publicSelection.queried, query.lon, query.lat, 40, querier),
    querySelected(waterSelection.queried, query.lon, query.lat, 250, querier),
    lookupFlood(fetchImpl, query.lon, query.lat),
    lookupSoils(fetchImpl, query.lon, query.lat),
    lookupWetlands(fetchImpl, query.lon, query.lat),
    lookupDams(fetchImpl, query.lon, query.lat),
    lookupIncentives(fetchImpl, query.lon, query.lat),
    lookupInfrastructure(fetchImpl, query.lon, query.lat),
    lookupEnergyAndConnectivity(fetchImpl, query.lon, query.lat),
    lookupEnvironmentalRisk(fetchImpl, query.lon, query.lat),
  ])

  const parcelFeatures = parcelResults.flatMap(result => result.features)
  const publicFeatures = publicResults.flatMap(result => result.features)
  const waterByLayer = new Map(waterSelection.queried.map(layer => [layer.id, layer]))
  const waterFeatures = waterResults.flatMap(result => result.features.map(feature => ({ layer: waterByLayer.get(result.layerId), feature })))

  const parcelErrors = parcelResults.filter(result => result.error).map(result => `${result.layerId}: ${result.error}`)
  const publicErrors = publicResults.filter(result => result.error).map(result => `${result.layerId}: ${result.error}`)
  const waterErrors = waterResults.filter(result => result.error).map(result => `${result.layerId}: ${result.error}`)

  const parcelSource = parcelSelection.queried[0]?.attribution || 'Published county or statewide parcel service / PMTiles archive'
  const publicSource = publicSelection.queried[0]?.attribution || 'PAD-US public land'
  const waterSource = waterSelection.queried[0]?.attribution || 'Published state water-right and well records'

  const parcel = tileSection(parcelSource, parcelSelection.queried[0]?.officialRecord || 'https://openlandrecords.org/', parcelFeatures.map(parcelFromFeature), parcelErrors)
  const publicLand = tileSection(publicSource, publicSelection.queried[0]?.officialRecord || 'https://www.usgs.gov/programs/gap-analysis-project/science/pad-us-data-overview', publicFeatures.map(publicLandFromFeature), publicErrors)
  const water = tileSection(
    waterSource,
    waterSelection.queried[0]?.officialRecord || 'https://openlandrecords.org/',
    waterFeatures
      .filter((row): row is { layer: RegistryLayer; feature: MatchedFeature } => !!row.layer)
      .map(row => waterFromFeature(row.layer, row.feature)),
    waterErrors,
  )

  if (!parcelSelection.queried.length) {
    parcel.status = 'unsupported'
    parcel.error = 'No published parcel layer covers this point'
  }
  if (!waterSelection.queried.length) {
    water.status = water.status === 'empty' ? 'unsupported' : water.status
    if (water.status === 'unsupported') water.error = 'No published water-right or well layer covers this point'
  }

  const sections = { parcel, publicLand, water, flood, soils, wetlands, dams, incentives, infrastructure, environmentalRisk }
  const partial = Object.values(sections).some(section => section.status === 'timeout' || section.status === 'unavailable' || section.status === 'error')
    || energyConnectivityPartial(energyAndConnectivity)
    || Boolean(environmentalRisk.error)
  const catalog = layerCatalog()

  return {
    coordinates: { lat: query.lat, lon: query.lon },
    states,
    queriedLayers: {
      parcels: parcelSelection.queried.map(layer => layer.id),
      publicLand: publicSelection.queried.map(layer => layer.id),
      water: waterSelection.queried.map(layer => layer.id),
    },
    parcel,
    publicLand,
    water,
    flood,
    soils,
    wetlands,
    dams,
    incentives,
    infrastructure,
    energyAndConnectivity,
    environmentalRisk,
    partial,
    disclaimer: catalog.disclaimer,
  }
}

export type {
  DamRecord,
  EnvironmentalRiskSection,
  FloodRecord,
  IncentiveRecord,
  InfraRecord,
  SoilRecord,
  WetlandRecord,
  EnergyAndConnectivity,
}
