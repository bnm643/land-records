/** Tile math and download estimates for saving a map area offline. */

export interface OfflineBBox {
  west: number
  south: number
  east: number
  north: number
}

export type OfflineBasemap = 'satellite' | 'terrain' | 'streets'

export const OFFLINE_BASEMAPS: Record<OfflineBasemap, { label: string; template: string; bytes: number }> = {
  satellite: {
    label: 'Satellite',
    template: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    bytes: 28_000,
  },
  terrain: {
    label: 'Topo map',
    template: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    bytes: 24_000,
  },
  streets: {
    label: 'Streets',
    template: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    bytes: 18_000,
  },
}

export const TILE_CACHE = 'lr-pwa-v2-tiles'
export const DATA_CACHE = 'lr-pwa-v2-data'
export const MIN_OFFLINE_ZOOM = 8
export const MAX_OFFLINE_ZOOM = 16

const MAX_LAT = 85.05112878

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return MIN_OFFLINE_ZOOM
  return Math.min(MAX_OFFLINE_ZOOM, Math.max(MIN_OFFLINE_ZOOM, Math.round(zoom)))
}

export function normalizeBBox(box: OfflineBBox): OfflineBBox | null {
  const west = Number(box.west)
  const south = Number(box.south)
  const east = Number(box.east)
  const north = Number(box.north)
  if (![west, south, east, north].every(Number.isFinite)) return null
  if (west < -180 || east > 180 || south < -90 || north > 90) return null
  if (east <= west || north <= south) return null
  return { west, south, east, north }
}

export function lngToTileX(lng: number, zoom: number): number {
  const n = 2 ** zoom
  const x = Math.floor(((lng + 180) / 360) * n)
  return Math.min(n - 1, Math.max(0, x))
}

export function latToTileY(lat: number, zoom: number): number {
  const n = 2 ** zoom
  const clamped = Math.min(MAX_LAT, Math.max(-MAX_LAT, lat))
  const rad = clamped * Math.PI / 180
  const y = Math.floor((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * n)
  return Math.min(n - 1, Math.max(0, y))
}

export function tilesForBounds(box: OfflineBBox, minZoom: number, maxZoom: number): Array<{ z: number; x: number; y: number }> {
  const clean = normalizeBBox(box)
  if (!clean) return []
  const z0 = clampZoom(Math.min(minZoom, maxZoom))
  const z1 = clampZoom(Math.max(minZoom, maxZoom))
  const tiles: Array<{ z: number; x: number; y: number }> = []
  for (let z = z0; z <= z1; z += 1) {
    const x0 = lngToTileX(clean.west, z)
    const x1 = lngToTileX(clean.east, z)
    const y0 = latToTileY(clean.north, z)
    const y1 = latToTileY(clean.south, z)
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) {
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) {
        tiles.push({ z, x, y })
      }
    }
  }
  return tiles
}

export function tileUrl(template: string, z: number, x: number, y: number): string {
  return template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
}

export function tileUrlsForArea(
  box: OfflineBBox,
  minZoom: number,
  maxZoom: number,
  basemaps: readonly OfflineBasemap[],
): string[] {
  const tiles = tilesForBounds(box, minZoom, maxZoom)
  const urls: string[] = []
  for (const id of basemaps) {
    const spec = OFFLINE_BASEMAPS[id]
    if (!spec) continue
    for (const tile of tiles) urls.push(tileUrl(spec.template, tile.z, tile.x, tile.y))
  }
  return urls
}

export function estimateTileBytes(tileCount: number, basemaps: readonly OfflineBasemap[]): number {
  const per = basemaps.reduce((sum, id) => sum + (OFFLINE_BASEMAPS[id]?.bytes || 0), 0)
  return Math.max(0, tileCount) * per
}

export function formatMegabytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB'
  const mb = bytes / (1024 * 1024)
  if (mb < 0.1) return '<0.1 MB'
  if (mb < 10) return `${mb.toFixed(1)} MB`
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`
  return `${Math.round(mb)} MB`
}

export function defaultZoomRange(currentZoom: number): { minZoom: number; maxZoom: number } {
  const z = clampZoom(currentZoom)
  return {
    minZoom: clampZoom(z - 1),
    maxZoom: clampZoom(Math.min(MAX_OFFLINE_ZOOM, z + 1)),
  }
}

export function bboxLabel(box: OfflineBBox): string {
  return `${box.south.toFixed(3)}, ${box.west.toFixed(3)} → ${box.north.toFixed(3)}, ${box.east.toFixed(3)}`
}
