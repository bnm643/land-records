/** Universal polygon hover. A GeoJSON fill and line overlay traces the hovered
 * polygon, including vector-tile layers that have no promoteId.
 */

export const POLYGON_HOVER_SOURCE = 'polygon-hover'
export const POLYGON_HOVER_FILL = 'polygon-hover-fill'
export const POLYGON_HOVER_LINE = 'polygon-hover-line'

export const POLYGON_HOVER_FILL_OPACITY = 0.2
export const POLYGON_HOVER_LINE_WIDTH = 2.75
export const POLYGON_HOVER_LINE_COLOR = '#f8fafc'
/** Neutral white sheen for layers whose real color cannot be resolved. Never a hue like amber. */
export const POLYGON_HOVER_FILL_FALLBACK = '#ffffff'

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

/** Administrative basin paint layers, e.g. `id-basins--0` or `mt-basins--0`. */
export function isAdministrativeBasinLayer(layerId: string | null | undefined): boolean {
  return !!layerId && /(^|-)basins(--|$)/.test(layerId)
}

export function isHoverableFillLayer(layerId: string | null | undefined, type?: string | null): boolean {
  if (!layerId || type !== 'fill') return false
  if (SKIP_FILL_IDS.has(layerId) || layerId.startsWith('basemap-')) return false
  // Administrative basins span many vector tiles; their clipped geometry is a straight-edged
  // tile rectangle, so hovering one would paint a giant box across the map.
  if (isAdministrativeBasinLayer(layerId)) return false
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

type Props = Record<string, unknown> | null | undefined

const UNRESOLVED = Symbol('unresolved')

function evalInput(expr: unknown, props: Props): unknown {
  if (!Array.isArray(expr)) return expr
  const [op, ...args] = expr as unknown[]
  if (op === 'get' && typeof args[0] === 'string') return props ? props[args[0]] : UNRESOLVED
  if (op === 'literal') return args[0]
  if (op === 'to-number') {
    const value = evalInput(args[0], props)
    if (value === UNRESOLVED || value == null || value === '') return UNRESOLVED
    const n = Number(value)
    return Number.isFinite(n) ? n : UNRESOLVED
  }
  if (op === 'to-string') {
    const value = evalInput(args[0], props)
    return value === UNRESOLVED || value == null ? UNRESOLVED : String(value)
  }
  return UNRESOLVED
}

function sameLabel(value: unknown, label: unknown): boolean {
  if (value === label) return true
  if (value == null || label == null) return false
  return String(value) === String(label)
}

function evalCondition(expr: unknown, props: Props): boolean | null {
  if (!Array.isArray(expr)) return typeof expr === 'boolean' ? expr : null
  const [op, ...args] = expr as unknown[]
  if (op === '==' || op === '!=') {
    const a = evalInput(args[0], props)
    const b = evalInput(args[1], props)
    if (a === UNRESOLVED || b === UNRESOLVED) return null
    const eq = sameLabel(a, b)
    return op === '==' ? eq : !eq
  }
  if (op === 'any' || op === 'all') {
    const results = args.map(arg => evalCondition(arg, props))
    if (op === 'any') {
      if (results.some(r => r === true)) return true
      return results.every(r => r === false) ? false : null
    }
    if (results.some(r => r === false)) return false
    return results.every(r => r === true) ? true : null
  }
  if (op === '!') {
    const r = evalCondition(args[0], props)
    return r == null ? null : !r
  }
  if (op === 'boolean') {
    const value = evalInput(args[0], props)
    if (typeof value === 'boolean') return value
    if (typeof args[1] === 'boolean') return args[1]
    return null
  }
  return null
}

/** Evaluate the small subset of MapLibre color expressions used by the layer registry
 * (match / case / get / literal). Returns null when it cannot be resolved. */
export function evaluateColorExpression(expr: unknown, props: Props): string | null {
  if (typeof expr === 'string') return expr || null
  if (!Array.isArray(expr) || expr.length === 0) return null
  const [op, ...args] = expr as unknown[]
  if (op === 'match') {
    if (args.length < 3) return null
    const input = evalInput(args[0], props)
    if (input === UNRESOLVED) return null
    for (let i = 1; i + 1 < args.length; i += 2) {
      const label = args[i]
      const labels = Array.isArray(label) ? label : [label]
      if (labels.some(l => sameLabel(input, l))) return evaluateColorExpression(args[i + 1], props)
    }
    return evaluateColorExpression(args[args.length - 1], props)
  }
  if (op === 'case') {
    if (args.length < 1) return null
    for (let i = 0; i + 1 < args.length; i += 2) {
      const ok = evalCondition(args[i], props)
      if (ok == null) return null
      if (ok) return evaluateColorExpression(args[i + 1], props)
    }
    return args.length % 2 === 1 ? evaluateColorExpression(args[args.length - 1], props) : null
  }
  if (op === 'coalesce') {
    for (const arg of args) {
      const value = evaluateColorExpression(arg, props)
      if (value) return value
    }
    return null
  }
  const value = evalInput(expr, props)
  return typeof value === 'string' && value ? value : null
}

/** The hovered polygon's own color, so hover never shifts its hue. */
export function hoverFillColor(paintColor: unknown, properties?: Props): string {
  if (typeof paintColor === 'string' && paintColor) return paintColor
  return evaluateColorExpression(paintColor, properties) ?? POLYGON_HOVER_FILL_FALLBACK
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
    fillColor: hoverFillColor(paintColor, hit.properties),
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
