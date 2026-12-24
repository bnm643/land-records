/** On-demand USGS 3DEP LiDAR product search and live elevation overlay. Files stay on USGS servers. */

import { HILLSHADE_TILES } from './elevation'
import { safeHttpsUrl } from './huntAccess'

export const LIDAR_TIMEOUT_MS = 20_000
export const TNM_PRODUCTS = 'https://tnmaccess.nationalmap.gov/api/v1/products'
export const DEM_1M_DATASET = 'Digital Elevation Model (DEM) 1 meter'
export const LPC_DATASET = 'Lidar Point Cloud (LPC)'
export const LIDAR_EMPTY = 'No 1m LiDAR published here yet'
export const LIDAR_LOOKUP_STATUS = 'Asking USGS for published LiDAR products…'
export const LIDAR_LOOKUP_FAILED = 'USGS product search did not answer.'
export const LIDAR_BUTTON = 'Fetch LiDAR files'
export const LIDAR_DOWNLOADS_HEADING = 'Raw 1m LiDAR files (USGS)'
export const LIDAR_OVERLAY_LABEL = '1m LiDAR (USGS 3DEP)'
export const LIDAR_MAX_PRODUCTS = 6
/** About 150 m around the click, enough to catch the covering 1 m tile. */
export const LIDAR_BBOX_PAD = 0.0015
export const LIDAR_OVERLAY_SOURCE = 'src-lidar-3dep'
export const LIDAR_OVERLAY_LAYER = 'lidar-3dep--raster'
export const LIDAR_OVERLAY_DEFAULT_OPACITY = 70
/** Slope stays lighter so creek and road labels keep contrast. */
export const LIDAR_OVERLAY_SLOPE_OPACITY = 48
export const LIDAR_HILLSHADE_FUNCTION = 'Hillshade Multidirectional'
export const LIDAR_SLOPE_FUNCTION = 'Slope Degrees'
export const LIDAR_HILLSHADE_LABEL = 'Hillshade'
export const LIDAR_SLOPE_LABEL = 'Slope'
export const LIDAR_HIDE_OVERLAY = 'Hide overlay'
export const LIDAR_SHOW_OVERLAY = 'Show overlay'
export const LIDAR_OVERLAY_ATTRIBUTION = 'U.S. Geological Survey 3D Elevation Program'
export const LIDAR_OVERLAY_NOTE = 'Live USGS 3DEP overlay. Official downloads stay on USGS servers.'
export const LIDAR_OVERLAY_FALLBACK = 'The live overlay still draws from USGS 3DEP. Official files stay on USGS servers.'

export type LidarOverlayStyle = 'hillshade' | 'slope'

export interface LidarOverlayState {
  active: boolean
  visible: boolean
  style: LidarOverlayStyle
  opacity: number
}

const USGS_DOWNLOAD_HOSTS = [
  'prd-tnm.s3.amazonaws.com',
  'rockyweb.usgs.gov',
  'www.sciencebase.gov',
  'sciencebase.gov',
  'tnmaccess.nationalmap.gov',
  'www.usgs.gov',
]

export interface LidarProduct {
  kind: 'dem' | 'lpc'
  title: string
  year: string
  resolution: string
  format: string
  size: string
  href: string
}

export interface LidarLookup {
  dem: LidarProduct[]
  lpc: LidarProduct[]
}

export function lidarBbox(lng: number, lat: number, pad = LIDAR_BBOX_PAD): string {
  return [lng - pad, lat - pad, lng + pad, lat + pad].map(value => value.toFixed(5)).join(',')
}

export function lidarQueryUrl(dataset: string, lng: number, lat: number, format?: string): string {
  const params = new URLSearchParams({
    bbox: lidarBbox(lng, lat),
    datasets: dataset,
    max: String(LIDAR_MAX_PRODUCTS),
    outputFormat: 'JSON',
  })
  if (format) params.set('prodFormats', format)
  return `${TNM_PRODUCTS}?${params.toString()}`
}

export function demQueryUrl(lng: number, lat: number): string {
  return lidarQueryUrl(DEM_1M_DATASET, lng, lat, 'GeoTIFF')
}

export function lpcQueryUrl(lng: number, lat: number): string {
  return lidarQueryUrl(LPC_DATASET, lng, lat, 'LAZ,LAS')
}

export function formatBytes(bytes: unknown): string {
  const size = typeof bytes === 'number' ? bytes : typeof bytes === 'string' ? Number(bytes) : Number.NaN
  if (!Number.isFinite(size) || size <= 0) return ''
  if (size < 1024) return `${Math.round(size)} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(size < 10 * 1024 ? 1 : 0)} KB`
  if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(size < 10 * 1024 * 1024 ? 1 : 0)} MB`
  return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

export function productYear(item: Record<string, unknown>): string {
  for (const key of ['publicationDate', 'dateCreated', 'lastUpdated']) {
    const raw = item[key]
    if (typeof raw !== 'string' || !raw.trim()) continue
    const year = raw.trim().slice(0, 4)
    if (/^(19|20)\d{2}$/.test(year)) return year
  }
  const title = typeof item.title === 'string' ? item.title : ''
  const match = /\b((?:19|20)\d{2})\b/.exec(title)
  return match ? match[1] : ''
}

export function officialDownloadUrl(item: Record<string, unknown>): string {
  const candidates = [item.downloadLazURL, item.downloadURL, item.urls && typeof item.urls === 'object'
    ? (item.urls as Record<string, unknown>).LAZ || (item.urls as Record<string, unknown>).LAS
    : '']
  for (const candidate of candidates) {
    const href = safeHttpsUrl(candidate)
    if (!href) continue
    try {
      const host = new URL(href).hostname.toLowerCase()
      if (USGS_DOWNLOAD_HOSTS.some(allowed => host === allowed || host.endsWith(`.${allowed}`))) return href
    } catch {
      continue
    }
  }
  return ''
}

function resolutionFor(kind: 'dem' | 'lpc', item: Record<string, unknown>): string {
  if (kind === 'dem') return '1 m'
  const extent = typeof item.extent === 'string' ? item.extent.trim() : ''
  if (extent && !/^varies$/i.test(extent)) return extent
  return 'Point cloud'
}

export function parseLidarProducts(payload: unknown, kind: 'dem' | 'lpc'): LidarProduct[] {
  if (!payload || typeof payload !== 'object') return []
  const items = (payload as { items?: unknown }).items
  if (!Array.isArray(items)) return []
  const products: LidarProduct[] = []
  const seen = new Set<string>()
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as Record<string, unknown>
    const title = typeof item.title === 'string' ? item.title.trim() : ''
    const href = officialDownloadUrl(item)
    if (!title || !href || seen.has(href)) continue
    seen.add(href)
    products.push({
      kind,
      title,
      year: productYear(item),
      resolution: resolutionFor(kind, item),
      format: typeof item.format === 'string' && item.format.trim() ? item.format.trim() : (kind === 'dem' ? 'GeoTIFF' : 'LAZ'),
      size: formatBytes(item.sizeInBytes),
      href,
    })
    if (products.length >= LIDAR_MAX_PRODUCTS) break
  }
  return products
}

export function lidarSummaryLine(product: LidarProduct): string {
  return [product.year, product.resolution, product.format, product.size].filter(Boolean).join(' · ')
}

export function lidarOverlayRasterFunction(style: LidarOverlayStyle): string {
  return style === 'slope' ? LIDAR_SLOPE_FUNCTION : LIDAR_HILLSHADE_FUNCTION
}

/** Pre-cached USGS shaded relief tops out at LOD 16 (maxScale 9028); z17+ is a 404. */
export const LIDAR_HILLSHADE_MAXZOOM = 16

/** Slope has no pre-cached tile service, so it asks the dynamic 3DEP ImageServer for 512 px tiles. */
export const LIDAR_SLOPE_TILE_SIZE = 512

/** Stop requesting dynamic slope renders past z14 and let MapLibre overzoom instead. */
export const LIDAR_SLOPE_MAXZOOM = 14

export const LIDAR_OVERLAY_FADE_MS = 150

export interface LidarOverlaySourceSpec {
  tiles: string
  tileSize: number
  maxzoom: number
}

/**
 * Hillshade reads the pre-cached USGSShadedReliefOnly tiles (fast CDN JPEGs, z0-z16).
 * Slope renders on demand from the 3DEP ImageServer as 512 px jpgpng tiles
 * (4x fewer requests than 256 px; jpgpng keeps transparency where there is no coverage).
 */
export function lidarOverlaySourceSpec(style: LidarOverlayStyle = 'hillshade'): LidarOverlaySourceSpec {
  if (style === 'slope') {
    const rule = encodeURIComponent(JSON.stringify({ rasterFunction: LIDAR_SLOPE_FUNCTION }))
    const tiles =
      'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage'
      + `?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=${LIDAR_SLOPE_TILE_SIZE},${LIDAR_SLOPE_TILE_SIZE}`
      + `&format=jpgpng&compressionQuality=82&transparent=true&f=image&renderingRule=${rule}`
    return { tiles, tileSize: LIDAR_SLOPE_TILE_SIZE, maxzoom: LIDAR_SLOPE_MAXZOOM }
  }
  return { tiles: HILLSHADE_TILES, tileSize: 256, maxzoom: LIDAR_HILLSHADE_MAXZOOM }
}

/** MapLibre raster tile URL for the live LiDAR overlay. */
export function lidarOverlayTiles(style: LidarOverlayStyle = 'hillshade'): string {
  return lidarOverlaySourceSpec(style).tiles
}

export function clampLidarOverlayOpacity(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
  if (!Number.isFinite(n)) return LIDAR_OVERLAY_DEFAULT_OPACITY
  return Math.min(100, Math.max(0, Math.round(n)))
}

export function lidarOverlayDefaultOpacity(style: LidarOverlayStyle): number {
  return style === 'slope' ? LIDAR_OVERLAY_SLOPE_OPACITY : LIDAR_OVERLAY_DEFAULT_OPACITY
}

export function defaultLidarOverlayState(): LidarOverlayState {
  return {
    active: false,
    visible: true,
    style: 'hillshade',
    opacity: LIDAR_OVERLAY_DEFAULT_OPACITY,
  }
}

/** Map & imagery turns the overlay on immediately, hillshade at the default opacity. */
export function lidarOverlayAfterFetch(state: LidarOverlayState = defaultLidarOverlayState()): LidarOverlayState {
  return lidarOverlaySetActive(state, true)
}

export function lidarOverlaySetActive(state: LidarOverlayState, active: boolean): LidarOverlayState {
  if (!active) {
    return {
      active: false,
      visible: true,
      style: state.style === 'slope' ? 'slope' : 'hillshade',
      opacity: clampLidarOverlayOpacity(state.opacity),
    }
  }
  const style = state.style === 'slope' ? 'slope' : 'hillshade'
  return {
    active: true,
    visible: true,
    style,
    opacity: state.active ? clampLidarOverlayOpacity(state.opacity) : lidarOverlayDefaultOpacity(style),
  }
}

export function lidarOverlaySetStyle(state: LidarOverlayState, style: LidarOverlayStyle): LidarOverlayState {
  if (!state.active) return state
  const next = style === 'slope' ? 'slope' : 'hillshade'
  const opacity = state.opacity === lidarOverlayDefaultOpacity(state.style)
    ? lidarOverlayDefaultOpacity(next)
    : clampLidarOverlayOpacity(state.opacity)
  return { ...state, style: next, visible: true, opacity }
}

export function lidarOverlaySetOpacity(state: LidarOverlayState, opacity: unknown): LidarOverlayState {
  if (!state.active) return state
  return { ...state, opacity: clampLidarOverlayOpacity(opacity) }
}

export function lidarOverlayToggleVisible(state: LidarOverlayState): LidarOverlayState {
  if (!state.active) return state
  return { ...state, visible: !state.visible }
}

export function lidarOverlayToggleLabel(visible: boolean): string {
  return visible ? LIDAR_HIDE_OVERLAY : LIDAR_SHOW_OVERLAY
}

export function lidarOverlayPaintOpacity(percent: number): number {
  return clampLidarOverlayOpacity(percent) / 100
}

/** Status under the overlay controls. Empty when 1 m DEM downloads are listed. */
export function lidarProductStatus(result: LidarLookup | null): string {
  if (!result) return LIDAR_LOOKUP_FAILED
  if (!result.dem.length) return LIDAR_EMPTY
  return ''
}

async function requestJson(url: string, signal?: AbortSignal): Promise<unknown | null> {
  const deadline = AbortSignal.timeout(LIDAR_TIMEOUT_MS)
  const combined = signal ? AbortSignal.any([signal, deadline]) : deadline
  const res = await fetch(url, { signal: combined, priority: 'high' })
  if (!res.ok) return null
  return res.json()
}

async function requestWithRetry(url: string, signal?: AbortSignal): Promise<unknown | null> {
  try {
    return await requestJson(url, signal)
  } catch (err) {
    if (signal?.aborted) return null
    const timedOut = err instanceof DOMException && err.name === 'TimeoutError'
    if (!timedOut) return null
    try {
      return await requestJson(url, signal)
    } catch {
      return null
    }
  }
}

/** Query TNM Access for 1 m DEM and LPC products at one point. Nothing is stored. */
export async function fetchLidarProducts(lng: number, lat: number, signal?: AbortSignal): Promise<LidarLookup | null> {
  const [demPayload, lpcPayload] = await Promise.all([
    requestWithRetry(demQueryUrl(lng, lat), signal),
    requestWithRetry(lpcQueryUrl(lng, lat), signal),
  ])
  if (demPayload == null && lpcPayload == null) return null
  return {
    dem: parseLidarProducts(demPayload, 'dem'),
    lpc: parseLidarProducts(lpcPayload, 'lpc'),
  }
}
