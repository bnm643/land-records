/** Universal polygon hover. A GeoJSON fill and line overlay traces the hovered
 * polygon, including vector-tile layers that have no promoteId.
 */

export const POLYGON_HOVER_SOURCE = 'polygon-hover'
export const POLYGON_HOVER_FILL = 'polygon-hover-fill'
export const POLYGON_HOVER_LINE = 'polygon-hover-line'

export const POLYGON_HOVER_FILL_OPACITY = 0.42
export const POLYGON_HOVER_LINE_WIDTH = 2.75
export const POLYGON_HOVER_LINE_COLOR = '#f8fafc'
export const POLYGON_HOVER_FILL_FALLBACK = '#f59e0b'

export interface HoverPolygon {
  key: string
  layerId: string
  geometry: GeoJSON.Geometry
  fillColor: string
}

export interface HoverHit {
  layer?: { id?: string; type?: string }
  geometry?: GeoJSON.Geometry | null
  properties?: Record<string, unknown> | null
  id?: string | number
}

const SKIP_FILL_IDS = new Set([
  POLYGON_HOVER_FILL,
  POLYGON_HOVER_LINE,
  'county-coverage',
  'stage-huc-fill',
])

export function emptyHoverCollection(): GeoJSON.FeatureCollection {
  return { type: 'FeatureCollection', features: [] }
}

export function isPolygonGeometry(geometry: GeoJSON.Geometry | null | undefined): boolean {
  return geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon'
}

export function isHoverableFillLayer(layerId: string | null | undefined, type?: string | null): boolean {
  if (!layerId || type !== 'fill') return false
  if (SKIP_FILL_IDS.has(layerId) || layerId.startsWith('basemap-')) return false
  return true
}

function ringArea(ring: number[][] | undefined): number {
  if (!ring || ring.length < 3) return 0
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of ring) {
    const x = Number(point?.[0])
    const y = Number(point?.[1])
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return 0
  return Math.max(0, maxX - minX) * Math.max(0, maxY - minY)
}

export function geometryArea(geometry: GeoJSON.Geometry | null | undefined): number {
  if (!geometry) return Number.POSITIVE_INFINITY
  if (geometry.type === 'Polygon') return ringArea(geometry.coordinates[0] as number[][])
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.reduce((sum, poly) => sum + ringArea(poly?.[0] as number[][]), 0)
  }
  return Number.POSITIVE_INFINITY
}

export function hoverFillColor(paintColor: unknown): string {
  return typeof paintColor === 'string' && paintColor ? paintColor : POLYGON_HOVER_FILL_FALLBACK
}

export function hoverKey(hit: HoverHit): string {
  const layerId = hit.layer?.id || ''
  const props = hit.properties || {}
  const raw = hit.id ?? props.gid ?? props.fid ?? props.id ?? props.unit ?? props.name
  if (raw != null && raw !== '') return `${layerId}:${String(raw)}`
  return `${layerId}:${JSON.stringify(hit.geometry?.type)}:${geometryArea(hit.geometry).toFixed(6)}`
}

export function hoverPolygonFromHit(hit: HoverHit, paintColor?: unknown): HoverPolygon | null {
  const layerId = hit.layer?.id || ''
  if (!isHoverableFillLayer(layerId, hit.layer?.type || 'fill')) return null
  if (!isPolygonGeometry(hit.geometry)) return null
  return {
    key: hoverKey(hit),
    layerId,
    geometry: hit.geometry as GeoJSON.Geometry,
    fillColor: hoverFillColor(paintColor),
  }
}

/** Smallest polygon under the pointer. Ties keep the later (top) hit. */
export function pickHoverPolygon(
  hits: readonly HoverHit[],
  paintColorFor?: (layerId: string) => unknown,
): HoverPolygon | null {
  let best: HoverPolygon | null = null
  let bestArea = Number.POSITIVE_INFINITY
  for (const hit of hits) {
    const polygon = hoverPolygonFromHit(hit, paintColorFor?.(hit.layer?.id || ''))
    if (!polygon) continue
    const area = geometryArea(polygon.geometry)
    if (area < bestArea - 1e-12 || (Math.abs(area - bestArea) <= 1e-12)) {
      best = polygon
      bestArea = area
    }
  }
  return best
}

export function hoverCollection(polygon: HoverPolygon | null): GeoJSON.FeatureCollection {
  if (!polygon) return emptyHoverCollection()
  return {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      properties: { fill: polygon.fillColor, key: polygon.key },
      geometry: polygon.geometry,
    }],
  }
}

export interface HoverState {
  key: string | null
  polygon: HoverPolygon | null
}

export function hoverStateAfterMove(current: HoverState, next: HoverPolygon | null): HoverState {
  if (!next) return { key: null, polygon: null }
  if (current.key === next.key) return current
  return { key: next.key, polygon: next }
}

export function clearHoverState(): HoverState {
  return { key: null, polygon: null }
}
