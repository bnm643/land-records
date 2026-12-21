/**
 * Streams, waterbodies, canals, and gauges are live bbox queries. Replacing the
 * GeoJSON source on every move, or clearing it when the view is wide, makes
 * those lines vanish and pop back. BLM land manager is a cached tile layer, so
 * MapLibre keeps it on screen. This cache does the same job for the water
 * queries: remember each tile, draw the tiles already loaded, and ask only for
 * the ones still missing.
 */

export const PERSISTED_WATER_IDS = ['nhd-streams', 'nhd-waterbodies', 'nhd-canals', 'nhd-springs', 'usgs-gauges'] as const

export const WATER_TILE_DEGREES = 0.08
export const WATER_TILE_BUFFER = 1
export const WATER_TILE_BUDGET = 48
export const TILE_SPLIT_DEPTH = 3

export function isPersistedWaterLayer(id: string): boolean {
  return (PERSISTED_WATER_IDS as readonly string[]).includes(id)
}

/** Service min zoom when the registry has one, otherwise the closest style min zoom. */
export function fetchMinZoom(
  styleMinZooms: Array<number | undefined>,
  serviceMinZoom: number | undefined,
): number {
  if (serviceMinZoom != null && Number.isFinite(serviceMinZoom)) return serviceMinZoom
  const zooms = styleMinZooms.filter((zoom): zoom is number => zoom != null && Number.isFinite(zoom))
  if (zooms.length) return Math.min(...zooms)
  return 0
}

export function shouldLoadTiles(zoom: number, minZoom: number, enabled: boolean): boolean {
  return enabled && Number.isFinite(zoom) && zoom >= minZoom
}

export interface ViewBounds {
  west: number
  south: number
  east: number
  north: number
}

export interface GridTile extends ViewBounds {
  key: string
}

export interface CachedFeature {
  type: 'Feature'
  id?: string | number
  properties?: Record<string, unknown> | null
  geometry?: unknown
}

export function featureIdentity(feature: CachedFeature): string {
  if (feature.id != null && String(feature.id) !== '') return `id:${feature.id}`
  const site = feature.properties?.site ?? feature.properties?.id
  if (site != null && String(site) !== '') return `site:${site}`
  return `geom:${JSON.stringify(feature.geometry)}`
}

export function mergeFeatures<T extends CachedFeature>(features: T[]): T[] {
  const merged = new Map<string, T>()
  for (const feature of features) merged.set(featureIdentity(feature), feature)
  return [...merged.values()]
}

export function featureSignature(features: CachedFeature[]): string {
  return features.map(featureIdentity).sort().join('|')
}

/** An empty replacement would blank lines that are still on screen. Keep them. */
export function shouldPaint(previousSignature: string, features: CachedFeature[]): boolean {
  if (!features.length && previousSignature) return false
  return featureSignature(features) !== previousSignature
}

export function expandBounds(bounds: ViewBounds, pad: number): ViewBounds {
  return {
    west: bounds.west - pad,
    south: bounds.south - pad,
    east: bounds.east + pad,
    north: bounds.north + pad,
  }
}

export function boundsIntersect(a: ViewBounds, b: ViewBounds): boolean {
  return a.west < b.east && b.west < a.east && a.south < b.north && b.south < a.north
}

export function boundsCenter(bounds: ViewBounds): { lon: number; lat: number } {
  return { lon: (bounds.west + bounds.east) / 2, lat: (bounds.south + bounds.north) / 2 }
}

export function gridTiles(bounds: ViewBounds, tileDegrees: number): GridTile[] {
  if (!(tileDegrees > 0) || !(bounds.west < bounds.east) || !(bounds.south < bounds.north)) return []
  const x0 = Math.floor(bounds.west / tileDegrees)
  const x1 = Math.floor((bounds.east - 1e-9) / tileDegrees)
  const y0 = Math.floor(bounds.south / tileDegrees)
  const y1 = Math.floor((bounds.north - 1e-9) / tileDegrees)
  const tiles: GridTile[] = []
  for (let x = x0; x <= x1; x += 1) {
    for (let y = y0; y <= y1; y += 1) {
      tiles.push({
        key: `${x}:${y}`,
        west: x * tileDegrees,
        south: y * tileDegrees,
        east: (x + 1) * tileDegrees,
        north: (y + 1) * tileDegrees,
      })
    }
  }
  return tiles
}

export function quadrants(tile: GridTile): GridTile[] {
  const midLon = (tile.west + tile.east) / 2
  const midLat = (tile.south + tile.north) / 2
  const parts = [
    [tile.west, tile.south, midLon, midLat],
    [midLon, tile.south, tile.east, midLat],
    [tile.west, midLat, midLon, tile.north],
    [midLon, midLat, tile.east, tile.north],
  ] as const
  return parts.map((box, index) => ({
    key: `${tile.key}/${index}`,
    west: box[0],
    south: box[1],
    east: box[2],
    north: box[3],
  }))
}

export function tileDepth(key: string): number {
  return key.split('/').length - 1
}

interface StoredTile {
  bounds: ViewBounds
  status: 'ready' | 'split'
  features: CachedFeature[]
  children?: GridTile[]
}

export class TileMemory {
  private records = new Map<string, StoredTile>()
  private inflight = new Set<string>()

  begin(tile: GridTile): boolean {
    if (this.records.has(tile.key) || this.inflight.has(tile.key)) return false
    this.inflight.add(tile.key)
    return true
  }

  finish(key: string): void {
    this.inflight.delete(key)
  }

  storeReady(tile: GridTile, features: CachedFeature[]): void {
    this.records.set(tile.key, { bounds: tile, status: 'ready', features })
  }

  storeSplit(tile: GridTile, children: GridTile[]): void {
    this.records.set(tile.key, { bounds: tile, status: 'split', features: [], children })
  }

  featuresInView(bounds: ViewBounds, tileDegrees: number, bufferTiles: number): CachedFeature[] {
    const view = expandBounds(bounds, bufferTiles * tileDegrees)
    const features: CachedFeature[] = []
    for (const record of this.records.values()) {
      if (record.status !== 'ready' || !boundsIntersect(record.bounds, view)) continue
      features.push(...record.features)
    }
    return mergeFeatures(features)
  }

  missingTiles(bounds: ViewBounds, tileDegrees: number, bufferTiles: number): GridTile[] {
    const view = expandBounds(bounds, bufferTiles * tileDegrees)
    const missing: GridTile[] = []
    for (const tile of gridTiles(view, tileDegrees)) this.collectMissing(tile, view, missing)
    const center = boundsCenter(bounds)
    missing.sort((a, b) => {
      const da = (boundsCenter(a).lon - center.lon) ** 2 + (boundsCenter(a).lat - center.lat) ** 2
      const db = (boundsCenter(b).lon - center.lon) ** 2 + (boundsCenter(b).lat - center.lat) ** 2
      return da - db || a.key.localeCompare(b.key)
    })
    return missing
  }

  private collectMissing(tile: GridTile, view: ViewBounds, missing: GridTile[]): void {
    if (!boundsIntersect(tile, view)) return
    if (this.inflight.has(tile.key)) return
    const record = this.records.get(tile.key)
    if (!record) {
      missing.push(tile)
      return
    }
    if (record.status === 'split' && record.children) {
      for (const child of record.children) this.collectMissing(child, view, missing)
    }
  }
}

export function waterRefreshPlan(args: {
  zoom: number
  minZoom: number
  enabled: boolean
  bounds: ViewBounds
  tileDegrees: number
  bufferTiles: number
  memory: TileMemory
}): { fetch: GridTile[]; show: CachedFeature[] } {
  const show = args.memory.featuresInView(args.bounds, args.tileDegrees, args.bufferTiles)
  if (!shouldLoadTiles(args.zoom, args.minZoom, args.enabled)) return { fetch: [], show }
  return {
    fetch: args.memory.missingTiles(args.bounds, args.tileDegrees, args.bufferTiles),
    show,
  }
}
