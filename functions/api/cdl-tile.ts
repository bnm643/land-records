/**
 * Browser tile proxy for USDA NASS Cropland Data Layer WMS.
 * CropScape sends no CORS headers, and the service accepts EPSG:4326 only.
 * GET /api/cdl-tile?z=&x=&y= -> image/png
 * The upstream host and layer are fixed. Callers cannot pass a URL.
 */

export const CDL_WMS = 'https://nassgeodata.gmu.edu/CropScapeService/wms_cdlall.cgi'
export const CDL_LAYER = 'cdl_2025'
export const CDL_MIN_ZOOM = 4
export const CDL_MAX_ZOOM = 13

const ALLOWED_PARAMS = new Set(['z', 'x', 'y'])
const PNG_HEADERS = {
  'content-type': 'image/png',
  'cache-control': 'public, max-age=86400',
  'access-control-allow-origin': '*',
}
const ERROR_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'access-control-allow-origin': '*',
}

export interface TileIndex {
  z: number
  x: number
  y: number
}

export interface TileBox {
  west: number
  south: number
  east: number
  north: number
}

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), { status, headers: ERROR_HEADERS })
}

function intParam(value: string | null): number | null {
  if (value == null || value === '' || !/^-?\d+$/.test(value)) return null
  const n = Number(value)
  return Number.isInteger(n) ? n : null
}

export function parseCdlTileParams(url: URL): TileIndex | { error: string } {
  for (const key of url.searchParams.keys()) {
    if (!ALLOWED_PARAMS.has(key)) return { error: 'only z, x, and y are accepted' }
  }
  const z = intParam(url.searchParams.get('z'))
  const x = intParam(url.searchParams.get('x'))
  const y = intParam(url.searchParams.get('y'))
  if (z == null || x == null || y == null) return { error: 'z, x, and y are required integers' }
  if (z < CDL_MIN_ZOOM || z > CDL_MAX_ZOOM) return { error: 'z is out of range' }
  const span = 2 ** z
  if (x < 0 || y < 0 || x >= span || y >= span) return { error: 'x or y is out of range' }
  return { z, x, y }
}

function mercatorLat(y: number, z: number): number {
  const n = Math.PI - (2 * Math.PI * y) / (2 ** z)
  return (180 / Math.PI) * Math.atan(Math.sinh(n))
}

export function tileBox4326(tile: TileIndex): TileBox {
  const span = 2 ** tile.z
  return {
    west: (tile.x / span) * 360 - 180,
    east: ((tile.x + 1) / span) * 360 - 180,
    north: mercatorLat(tile.y, tile.z),
    south: mercatorLat(tile.y + 1, tile.z),
  }
}

export function cdlUpstreamUrl(tile: TileIndex): string {
  const box = tileBox4326(tile)
  const params = new URLSearchParams({
    SERVICE: 'WMS',
    VERSION: '1.1.1',
    REQUEST: 'GetMap',
    LAYERS: CDL_LAYER,
    STYLES: '',
    FORMAT: 'image/png',
    TRANSPARENT: 'TRUE',
    SRS: 'EPSG:4326',
    BBOX: `${box.west},${box.south},${box.east},${box.north}`,
    WIDTH: '256',
    HEIGHT: '256',
  })
  return `${CDL_WMS}?${params.toString()}`
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const parsed = parseCdlTileParams(new URL(context.request.url))
  if ('error' in parsed) return jsonError(400, parsed.error)
  const upstream = cdlUpstreamUrl(parsed)
  if (!upstream.startsWith(`${CDL_WMS}?`)) return jsonError(400, 'upstream rejected')
  try {
    const response = await fetch(upstream, {
      headers: { Accept: 'image/png' },
      signal: AbortSignal.timeout(12000),
    })
    if (!response.ok) return jsonError(502, 'cropland tile unavailable')
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (!isPng(bytes)) return jsonError(502, 'cropland tile unavailable')
    return new Response(bytes, { headers: PNG_HEADERS })
  } catch {
    return jsonError(504, 'cropland tile timed out')
  }
}
