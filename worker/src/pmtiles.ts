import { PMTiles, type RangeResponse, type Source } from 'pmtiles'
import { VectorTile } from '@mapbox/vector-tile'
import Pbf from 'pbf'
import { featureMatchesPoint, lonLatToTile, tilesCoveringRadius, type GeoJsonGeometry } from './geo'
import type { RegistryLayer } from './catalog'

export interface TileEnv {
  TILE_BASE_URL?: string
  TILES?: R2Bucket
}

export interface MatchedFeature {
  layerId: string
  title: string
  group: string
  geometryType: string
  distanceM: number | null
  properties: Record<string, unknown>
  attribution: string | null
  officialRecord: string | null
}

export interface LayerQueryResult {
  layerId: string
  features: MatchedFeature[]
  tiles: Array<{ z: number; x: number; y: number }>
  error?: string
}

const DEFAULT_TILE_BASE = 'https://pub-3b137df492f0441da681070e77bf4091.r2.dev'
const archiveCache = new Map<string, PMTiles>()

export function tileBaseUrl(env: TileEnv): string {
  return (env.TILE_BASE_URL || DEFAULT_TILE_BASE).replace(/\/$/, '')
}

class R2Source implements Source {
  constructor(
    private bucket: R2Bucket,
    private key: string,
  ) {}

  getKey(): string {
    return `r2://${this.key}`
  }

  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    const object = await this.bucket.get(this.key, { range: { offset, length } })
    if (!object) throw new Error(`R2 object not found: ${this.key}`)
    return { data: await object.arrayBuffer(), etag: object.etag }
  }
}

class HttpRangeSource implements Source {
  constructor(private url: string) {}

  getKey(): string {
    return this.url
  }

  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    const response = await fetch(this.url, {
      headers: { Range: `bytes=${offset}-${offset + length - 1}` },
    })
    if (!(response.ok || response.status === 206)) {
      throw new Error(`PMTiles HTTP ${response.status} for ${this.url}`)
    }
    return {
      data: await response.arrayBuffer(),
      etag: response.headers.get('ETag') || undefined,
      cacheControl: response.headers.get('Cache-Control') || undefined,
      expires: response.headers.get('Expires') || undefined,
    }
  }
}

function archiveKey(tilePath: string): string {
  return tilePath.replace(/^\//, '')
}

export function openArchive(env: TileEnv, tilePath: string): PMTiles {
  const key = archiveKey(tilePath)
  const cacheKey = env.TILES ? `r2:${key}` : `${tileBaseUrl(env)}/${key}`
  const cached = archiveCache.get(cacheKey)
  if (cached) return cached
  const source = env.TILES
    ? new R2Source(env.TILES, key)
    : new HttpRangeSource(`${tileBaseUrl(env)}/${key}`)
  const archive = new PMTiles(source)
  archiveCache.set(cacheKey, archive)
  return archive
}

function preferredZoom(layer: RegistryLayer, headerMin: number, headerMax: number): number {
  const id = layer.id
  let want = 11
  if (id.includes('parcel') || id.includes('tax')) want = 14
  else if (id.includes('pou') || id.includes('pods') || id.includes('wells')) want = 13
  else if (layer.group === 'ownership' || layer.group === 'grazing') want = 10
  return Math.max(headerMin, Math.min(headerMax, want))
}

export function decodeVectorTileFeatures(
  data: ArrayBuffer | Uint8Array,
  z: number,
  x: number,
  y: number,
  sourceLayer?: string | null,
): Array<{ geometry: GeoJsonGeometry; properties: Record<string, unknown>; geometryType: string }> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  const tile = new VectorTile(new Pbf(bytes))
  const names = sourceLayer && tile.layers[sourceLayer] ? [sourceLayer] : Object.keys(tile.layers)
  const out: Array<{ geometry: GeoJsonGeometry; properties: Record<string, unknown>; geometryType: string }> = []
  for (const name of names) {
    const layer = tile.layers[name]
    if (!layer) continue
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i)
      const geojson = feature.toGeoJSON(x, y, z)
      out.push({
        geometry: geojson.geometry as GeoJsonGeometry,
        properties: (geojson.properties || {}) as Record<string, unknown>,
        geometryType: geojson.geometry?.type || 'Unknown',
      })
    }
  }
  return out
}

function sanitizeProperties(properties: Record<string, unknown>): Record<string, unknown> {
  const blocked = new Set(['phone', 'email', 'mail', 'mailing', 'address', 'addr', 'situs'])
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(properties)) {
    if (blocked.has(key.toLowerCase())) continue
    if (value == null || value === '') continue
    out[key] = value
  }
  return out
}

export async function queryPmtilesLayer(
  env: TileEnv,
  layer: RegistryLayer,
  lon: number,
  lat: number,
  radiusM: number,
): Promise<LayerQueryResult> {
  if (!layer.tilePath) return { layerId: layer.id, features: [], tiles: [], error: 'missing_tile_archive' }
  try {
    const archive = openArchive(env, layer.tilePath)
    const header = await archive.getHeader()
    const zoom = preferredZoom(layer, header.minZoom, header.maxZoom)
    const tiles = radiusM > 0 ? tilesCoveringRadius(lon, lat, zoom, radiusM, radiusM > 1000 ? 9 : 4) : [lonLatToTile(lon, lat, zoom)]
    const features: MatchedFeature[] = []
    const seen = new Set<string>()
    for (const tile of tiles) {
      const payload = await archive.getZxy(tile.z, tile.x, tile.y)
      if (!payload?.data) continue
      const decoded = decodeVectorTileFeatures(payload.data, tile.z, tile.x, tile.y, layer.sourceLayer)
      for (const feature of decoded) {
        const hit = featureMatchesPoint(lon, lat, feature.geometry, radiusM)
        if (!hit.match) continue
        const properties = sanitizeProperties(feature.properties)
        const key = `${feature.geometryType}:${JSON.stringify(properties)}`
        if (seen.has(key)) continue
        seen.add(key)
        features.push({
          layerId: layer.id,
          title: layer.title,
          group: layer.group,
          geometryType: feature.geometryType,
          distanceM: hit.distanceM == null ? null : Math.round(hit.distanceM * 10) / 10,
          properties,
          attribution: layer.attribution,
          officialRecord: layer.officialRecord,
        })
      }
    }
    return { layerId: layer.id, features, tiles }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'tile_query_failed'
    return { layerId: layer.id, features: [], tiles: [], error: message }
  }
}

export async function queryGeojsonLayer(
  siteBase: string,
  layer: RegistryLayer,
  lon: number,
  lat: number,
  radiusM: number,
): Promise<LayerQueryResult> {
  if (!layer.dataPath) return { layerId: layer.id, features: [], tiles: [], error: 'missing_geojson' }
  try {
    const url = `${siteBase.replace(/\/$/, '')}${layer.dataPath}`
    const response = await fetch(url)
    if (!response.ok) throw new Error(`GeoJSON HTTP ${response.status}`)
    const collection = (await response.json()) as { features?: Array<{ geometry?: GeoJsonGeometry; properties?: Record<string, unknown> }> }
    const features: MatchedFeature[] = []
    for (const feature of collection.features || []) {
      const hit = featureMatchesPoint(lon, lat, feature.geometry, radiusM)
      if (!hit.match) continue
      features.push({
        layerId: layer.id,
        title: layer.title,
        group: layer.group,
        geometryType: feature.geometry?.type || 'Unknown',
        distanceM: hit.distanceM == null ? null : Math.round(hit.distanceM * 10) / 10,
        properties: sanitizeProperties(feature.properties || {}),
        attribution: layer.attribution,
        officialRecord: layer.officialRecord,
      })
    }
    return { layerId: layer.id, features, tiles: [] }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'geojson_query_failed'
    return { layerId: layer.id, features: [], tiles: [], error: message }
  }
}

export function waterRightIdsFromProperties(properties: Record<string, unknown>): string[] {
  const ids: string[] = []
  for (const key of ['wr', 'wdid', 'sid', 'id', 'WaterRightNumber', 'waterRight']) {
    const value = properties[key]
    if (value == null || value === '') continue
    ids.push(String(value).trim())
  }
  if (typeof properties.wrs === 'string') {
    for (const part of properties.wrs.split(',')) {
      const token = part.trim()
      if (token) ids.push(token)
    }
  }
  return [...new Set(ids)]
}

export function normalizeRightId(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase()
}

export function rightIdsMatch(candidate: string, query: string): boolean {
  const a = normalizeRightId(candidate)
  const b = normalizeRightId(query)
  if (!a || !b) return false
  if (a === b) return true
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return a.padStart(7, '0') === b.padStart(7, '0')
  return false
}
