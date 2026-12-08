/** USGS 3D Elevation Program, requested from the agency. Nothing is hosted here. */

export const ELEVATION_TIMEOUT_MS = 20_000

/** Cached National Map shaded relief. 3DEP hillshade at large and medium scales. */
export const HILLSHADE_TILES =
  'https://basemap.nationalmap.gov/arcgis/rest/services/USGSShadedReliefOnly/MapServer/tile/{z}/{y}/{x}'

/**
 * 3DEP slope for the current view. The rendering rule is percent-encoded so
 * its braces are not read as a tile-URL token.
 */
export const SLOPE_TILES =
  'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png&transparent=true&f=image&renderingRule=%7B%22rasterFunction%22%3A%22Slope%20Map%22%7D'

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

export function elevationLine(feet: number): string {
  return `Elevation: ${feet} ft (U.S. Geological Survey)`
}

export const SLOPE_SOURCE_ID = 'src-usgs-slope'

export interface TileErrorLike {
  sourceId?: string
  error?: { message?: string }
  source?: { tiles?: string[] }
}

/** The slope ramp is drawn only while the Slope layer is on. An open group does not show it. */
export function slopeLegendVisible(slopeOn: boolean): boolean {
  return slopeOn
}

/** True when a raster tile failure belongs to the 3DEP slope layer. */
export function isSlopeTileError(event: TileErrorLike): boolean {
  if (event.sourceId === SLOPE_SOURCE_ID) return true
  const tiles = (event.source?.tiles || []).join(' ')
  if (tiles.includes('Slope%20Map') || tiles.includes('Slope Map')) return true
  const message = event.error?.message || ''
  return message.includes('Slope%20Map') || message.includes('Slope Map')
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
