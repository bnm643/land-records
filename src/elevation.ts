/** USGS 3D Elevation Program, requested from the agency. Nothing is hosted here. */

export const ELEVATION_TIMEOUT_MS = 20_000

export const ELEVATION_IMAGE_SERVER =
  'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer'

/** Cached National Map shaded relief. 3DEP hillshade at large and medium scales. */
export const HILLSHADE_TILES =
  'https://basemap.nationalmap.gov/arcgis/rest/services/USGSShadedReliefOnly/MapServer/tile/{z}/{y}/{x}'

/** Percent-encode a raster function so MapLibre does not treat the braces as a tile token. */
export function imageServerTiles(rasterFunction: string, format: 'png' | 'png32' = 'png'): string {
  const rule = encodeURIComponent(JSON.stringify({ rasterFunction }))
  return (
    `${ELEVATION_IMAGE_SERVER}/exportImage?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857`
    + `&size=256,256&format=${format}&transparent=true&f=image&renderingRule=${rule}`
  )
}

/**
 * Slope for the current view, computed in the browser from the AWS Open Data
 * Terrarium DEM tiles (see terrariumDerivatives.ts). MapLibre custom protocol.
 */
export const SLOPE_TILES = 'terrarium-slope://{z}/{x}/{y}'

/** Slope aspect (downhill compass direction), computed the same way. */
export const ASPECT_TILES = 'terrarium-aspect://{z}/{x}/{y}'

/** Highest Terrarium zoom the derived layers request. MapLibre overzooms z15-16. */
export const DERIVED_TERRAIN_MAXZOOM = 14

export const DERIVED_TERRAIN_ATTRIBUTION =
  'U.S. Geological Survey 3D Elevation Program; AWS Open Data Terrain Tiles'

export const CONTOUR_INTERVALS = [
  { id: 'auto', label: 'Auto', rasterFunction: 'Contour 25' },
  { id: '10ft', label: '10 ft', rasterFunction: 'Preset 10ft Contour Interval' },
  { id: '5ft', label: '5 ft', rasterFunction: 'Preset 5ft Contour Interval' },
  { id: '2ft', label: '2 ft', rasterFunction: 'Preset 2ft Contour Interval' },
] as const

export type ContourIntervalId = (typeof CONTOUR_INTERVALS)[number]['id']

export const DEFAULT_CONTOUR_INTERVAL: ContourIntervalId = 'auto'

export function contourRasterFunction(interval: string | null | undefined): string {
  return CONTOUR_INTERVALS.find(item => item.id === interval)?.rasterFunction || 'Contour 25'
}

export function contourTiles(interval: string | null | undefined = DEFAULT_CONTOUR_INTERVAL): string {
  return imageServerTiles(contourRasterFunction(interval), 'png32')
}

export const CONTOUR_TILES = contourTiles(DEFAULT_CONTOUR_INTERVAL)

/** Aspect colors, the USGS 3DEP Aspect Map palette. Also paints the in-browser aspect tiles. */
export const ASPECT_LEGEND = [
  { label: 'N', color: '#84d800', shape: 'square' as const },
  { label: 'NE', color: '#00aa41', shape: 'square' as const },
  { label: 'E', color: '#0068be', shape: 'square' as const },
  { label: 'SE', color: '#6900a0', shape: 'square' as const },
  { label: 'S', color: '#c8009c', shape: 'square' as const },
  { label: 'SW', color: '#ff5064', shape: 'square' as const },
  { label: 'W', color: '#ffaa46', shape: 'square' as const },
  { label: 'NW', color: '#fafa00', shape: 'square' as const },
]

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const

const EPQS = 'https://epqs.nationalmap.gov/v1/json'

export function elevationQueryUrl(lng: number, lat: number): string {
  const params = new URLSearchParams({
    x: String(lng),
    y: String(lat),
    units: 'Feet',
    wkid: '4326',
  })
  return `${EPQS}?${params.toString()}`
}

export function aspectIdentifyUrl(lng: number, lat: number): string {
  const params = new URLSearchParams({
    geometry: JSON.stringify({ x: lng, y: lat, spatialReference: { wkid: 4326 } }),
    geometryType: 'esriGeometryPoint',
    sr: '4326',
    returnGeometry: 'false',
    returnCatalogItems: 'false',
    renderingRule: JSON.stringify({ rasterFunction: 'Aspect Degrees' }),
    f: 'json',
  })
  return `${ELEVATION_IMAGE_SERVER}/identify?${params.toString()}`
}

/** Nearest foot, or null when the service has no usable elevation. */
export function parseElevationFeet(payload: unknown): number | null {
  if (!payload || typeof payload !== 'object') return null
  const value = (payload as { value?: unknown }).value
  const feet = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim()
      ? Number(value)
      : Number.NaN
  if (!Number.isFinite(feet) || feet < -1500 || feet > 22000) return null
  return Math.round(feet)
}

/** Aspect degrees from an ImageServer identify payload. Flat and NoData stay null. */
export function parseAspectDegrees(payload: unknown): number | null {
  if (!payload || typeof payload !== 'object') return null
  const value = (payload as { value?: unknown }).value
  const degrees = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() && !/^no\s*data$/i.test(value.trim())
      ? Number(value)
      : Number.NaN
  if (!Number.isFinite(degrees) || degrees < 0 || degrees > 360) return null
  return Math.round(degrees) % 360
}

export function compassFromDegrees(degrees: number): (typeof COMPASS)[number] {
  const wrapped = ((degrees % 360) + 360) % 360
  return COMPASS[Math.round(wrapped / 45) % 8]
}

export function elevationLine(feet: number): string {
  return `Elevation: ${feet} ft (U.S. Geological Survey)`
}

export function aspectLine(degrees: number): string {
  return `Aspect: ${degrees}° ${compassFromDegrees(degrees)} (U.S. Geological Survey)`
}

export const SLOPE_SOURCE_ID = 'src-usgs-slope'
export const ASPECT_SOURCE_ID = 'src-usgs-aspect'
export const CONTOUR_SOURCE_ID = 'src-usgs-contours'

export interface TileErrorLike {
  sourceId?: string
  error?: { message?: string }
  source?: { tiles?: string[] }
}

/** The slope ramp is drawn only while the Slope layer is on. An open group does not show it. */
export function slopeLegendVisible(slopeOn: boolean): boolean {
  return slopeOn
}

const TERRAIN_SOURCE_IDS = new Set([SLOPE_SOURCE_ID, ASPECT_SOURCE_ID, CONTOUR_SOURCE_ID])
const DERIVED_PROTOCOLS = ['terrarium-slope://', 'terrarium-aspect://']
const TERRAIN_RULES = [
  'Slope%20Map',
  'Slope Map',
  'Aspect%20Map',
  'Aspect Map',
  'Contour%2025',
  'Contour 25',
  'Preset%2010ft',
  'Preset 10ft',
  'Preset%205ft',
  'Preset 5ft',
  'Preset%202ft',
  'Preset 2ft',
]

/** True when a raster tile failure belongs to a slope, aspect, or contour overlay. */
export function isSlopeTileError(event: TileErrorLike): boolean {
  if (event.sourceId && TERRAIN_SOURCE_IDS.has(event.sourceId)) return true
  const tiles = (event.source?.tiles || []).join(' ')
  const message = event.error?.message || ''
  if (DERIVED_PROTOCOLS.some(scheme => tiles.includes(scheme) || message.includes(scheme))) return true
  return TERRAIN_RULES.some(rule => tiles.includes(rule) || message.includes(rule))
}

/**
 * MapLibre prints an error event that nobody handled. Listening swallows that
 * default log, so slope failures are skipped and every other error is reported.
 */
export function handleMapError(event: TileErrorLike, report: (error: unknown) => void = error => console.error(error)): void {
  if (isSlopeTileError(event)) return
  if (event.error) report(event.error)
}

async function requestElevationFeet(lng: number, lat: number, signal?: AbortSignal): Promise<number | null> {
  const deadline = AbortSignal.timeout(ELEVATION_TIMEOUT_MS)
  const combined = signal ? AbortSignal.any([signal, deadline]) : deadline
  const res = await fetch(elevationQueryUrl(lng, lat), { signal: combined, priority: 'high' })
  if (!res.ok) return null
  return parseElevationFeet(await res.json())
}

/** Feet at one point. Resolves null on any failure, including timeout. One retry if the first attempt times out. */
export async function fetchElevationFeet(lng: number, lat: number, signal?: AbortSignal): Promise<number | null> {
  try {
    return await requestElevationFeet(lng, lat, signal)
  } catch (err) {
    if (signal?.aborted) return null
    const timedOut = err instanceof DOMException && err.name === 'TimeoutError'
    if (!timedOut) return null
    try {
      return await requestElevationFeet(lng, lat, signal)
    } catch {
      return null
    }
  }
}

async function requestAspectDegrees(lng: number, lat: number, signal?: AbortSignal): Promise<number | null> {
  const deadline = AbortSignal.timeout(ELEVATION_TIMEOUT_MS)
  const combined = signal ? AbortSignal.any([signal, deadline]) : deadline
  const res = await fetch(aspectIdentifyUrl(lng, lat), { signal: combined, priority: 'high' })
  if (!res.ok) return null
  return parseAspectDegrees(await res.json())
}

/** Aspect degrees at one point. Resolves null on any failure, including timeout. */
export async function fetchAspectDegrees(lng: number, lat: number, signal?: AbortSignal): Promise<number | null> {
  try {
    return await requestAspectDegrees(lng, lat, signal)
  } catch (err) {
    if (signal?.aborted) return null
    const timedOut = err instanceof DOMException && err.name === 'TimeoutError'
    if (!timedOut) return null
    try {
      return await requestAspectDegrees(lng, lat, signal)
    } catch {
      return null
    }
  }
}
