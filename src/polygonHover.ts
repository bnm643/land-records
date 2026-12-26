/** Universal polygon hover. Vector-tile polygons are highlighted by filtering the
 * layer's own vector source (seamless across tile seams). A GeoJSON fill and line
 * overlay traces GeoJSON polygons and vector features with no usable identity.
 */

import { isParcelPaintLayer, parcelOwnership } from './ownershipColor'

export const POLYGON_HOVER_SOURCE = 'polygon-hover'
export const POLYGON_HOVER_FILL = 'polygon-hover-fill'
export const POLYGON_HOVER_LINE = 'polygon-hover-line'
export const POLYGON_HOVER_VT_FILL = 'polygon-hover-vt-fill'
export const POLYGON_HOVER_VT_LINE = 'polygon-hover-vt-line'

export const POLYGON_HOVER_FILL_OPACITY = 0.2
export const POLYGON_HOVER_LINE_WIDTH = 2.75
export const POLYGON_HOVER_LINE_COLOR = '#f8fafc'
/** Neutral white sheen for layers whose real color cannot be resolved. Never a hue like amber. */
export const POLYGON_HOVER_FILL_FALLBACK = '#ffffff'

export type HoverFilter = unknown[]

/** A hover drawn from the layer's own tiled source, so it spans every tile seam.
 * GeoJSON sources omit `sourceLayer`; vector-tile sources require it. */
export interface VectorHoverTarget {
  source: string
  sourceLayer: string
  filter: HoverFilter
}

export interface HoverPolygon {
  key: string
  layerId: string
  geometry: GeoJSON.Geometry
  fillColor: string
  /** Present when the hovered polygon comes from a vector-tile source and has a stable identity. */
  vector?: VectorHoverTarget | null
}

export interface HoverHit {
  layer?: { id?: string; type?: string; source?: string; 'source-layer'?: string }
  source?: string
  sourceLayer?: string
  geometry?: GeoJSON.Geometry | null
  properties?: Record<string, unknown> | null
  id?: string | number
}

const SKIP_FILL_IDS = new Set([
  POLYGON_HOVER_FILL,
  POLYGON_HOVER_LINE,
  POLYGON_HOVER_VT_FILL,
  POLYGON_HOVER_VT_LINE,
  'county-coverage',
  'stage-huc-fill',
])

export function emptyHoverCollection(): GeoJSON.FeatureCollection {
  return { type: 'FeatureCollection', features: [] }
}

export function isPolygonGeometry(geometry: GeoJSON.Geometry | null | undefined): boolean {
  return geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon'
}

/** Strip the MapLibre paint suffix (`id-gmu--0` → `id-gmu`). */
export function paintLayerBaseId(layerId: string | null | undefined): string {
  return (layerId || '').replace(/--\d+$/, '')
}

/** Administrative basin paint layers, e.g. `id-basins--0` or `mt-basins--0`. */
export function isAdministrativeBasinLayer(layerId: string | null | undefined): boolean {
  return !!layerId && /(^|-)basins(--|$)/.test(layerId)
}

const REGIONAL_EXACT_IDS = new Set([
  'tx-edwards',
  'ne-ogallala',
  'az-ama',
  'usda-phzm',
  'usdm-drought',
  'plss-grid',
  'usfws-critical-habitat',
  'wy-elk',
  'ca-deer',
  'or-wildlife',
  'ca-wildlife',
  'nc-gamelands',
  'sc-lands',
  'wv-wma',
])

/** Huge regional / background polygons. Hovering one paints a map-sized highlight
 * and steals the pointer from parcels, places of use, and other real features. */
export function isRegionalBoundaryLayer(layerId: string | null | undefined): boolean {
  if (!layerId) return false
  if (isAdministrativeBasinLayer(layerId)) return true
  const id = paintLayerBaseId(layerId)
  if (REGIONAL_EXACT_IDS.has(id)) return true
  if (/(?:^|-)(districts|aquifers|areas|ama|pinelands|highlands)$/.test(id)) return true
  if (/(?:-gmu|-hunt|-wmu|-wma|-sage-grouse)$/.test(id)) return true
  if (/-winter-/.test(id) || /(?:^|-)migration$/.test(id)) return true
  return false
}

export function isHoverableFillLayer(layerId: string | null | undefined, type?: string | null): boolean {
  if (!layerId || type !== 'fill') return false
  if (SKIP_FILL_IDS.has(layerId) || layerId.startsWith('basemap-')) return false
  // Regional outlines span many tiles; their clipped geometry is a straight-edged
  // tile rectangle, and a hover fill would cover the whole view.
  if (isRegionalBoundaryLayer(layerId)) return false
  return true
}

/** MapLibre tiles every GeoJSON and vector source, so a rendered hit is one clipped chunk. */
export function isTiledSourceHit(hit: HoverHit): boolean {
  return Boolean(hit.source || hit.layer?.source)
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

function usableValue(value: unknown): value is string | number {
  if (typeof value === 'number') return Number.isFinite(value)
  return typeof value === 'string' && value.trim() !== ''
}

function usableId(id: unknown): id is string | number {
  return usableValue(id)
}

/** Property keys that identify one source feature (gid, parcel ids, allotment numbers, water rights). */
const UNIQUE_ID_KEYS = [
  'gid', 'fid', 'id', 'pid', 'parcel_id', 'parcelid', 'num', 'number', 'allot', 'allotment', 'wr',
  'lease_id', 'objectid', 'OBJECTID', 'tract_fips', 'GEOID10', 'geoid_tract_2020', 'cap_id', 'b',
]
/** Descriptive keys that can repeat across features, so they are combined with each other. */
const DESCRIPTIVE_KEYS = ['name', 'unit', 'label', 'code', 'dist', 'district', 'mgr', 'ac', 'acres', 'zone']

function tiledSourceOf(hit: HoverHit): { source: string; sourceLayer: string } | null {
  const source = hit.source ?? hit.layer?.source
  if (!source) return null
  const sourceLayer = hit.sourceLayer ?? hit.layer?.['source-layer'] ?? ''
  return { source, sourceLayer }
}

/**
 * Exact filter matching one vector-tile feature across every tile it spans.
 * Prefers the feature id (land archives store gid as the feature id; POU and parcel
 * sources promote gid), then unique id properties, then a combination of descriptive
 * properties. Returns null for GeoJSON sources or features with no usable identity.
 */
export function hoverFeatureFilter(hit: HoverHit): HoverFilter | null {
  if (!tiledSourceOf(hit)) return null
  if (usableId(hit.id)) return ['==', ['id'], hit.id]
  const props = hit.properties || {}
  if (usableId(props.gid)) return ['==', ['get', 'gid'], props.gid]
  for (const key of UNIQUE_ID_KEYS) {
    if (usableValue(props[key])) return ['==', ['get', key], props[key]]
  }
  const parts: HoverFilter[] = []
  for (const key of DESCRIPTIVE_KEYS) {
    if (usableValue(props[key])) parts.push(['==', ['get', key], props[key]])
  }
  if (!parts.length) return null
  return parts.length === 1 ? parts[0]! : ['all', ...parts]
}

export function vectorHoverTarget(hit: HoverHit): VectorHoverTarget | null {
  const src = tiledSourceOf(hit)
  if (!src) return null
  const filter = hoverFeatureFilter(hit)
  if (!filter) return null
  return { ...src, filter }
}

function walkCoords(coords: unknown, box: number[]): void {
  if (!Array.isArray(coords)) return
  if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
    const x = coords[0] as number
    const y = coords[1] as number
    if (x < box[0]!) box[0] = x
    if (y < box[1]!) box[1] = y
    if (x > box[2]!) box[2] = x
    if (y > box[3]!) box[3] = y
    return
  }
  for (const c of coords) walkCoords(c, box)
}

/** Bounding box fingerprint of a geometry, so tile chunks of one feature never share a fallback key. */
export function geometryBboxKey(geometry: GeoJSON.Geometry | null | undefined): string {
  if (!geometry || !('coordinates' in geometry)) return 'none'
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  walkCoords(geometry.coordinates, box)
  if (!Number.isFinite(box[0]!)) return 'none'
  return box.map(v => v.toFixed(6)).join(',')
}

export function hoverKey(hit: HoverHit): string {
  const layerId = hit.layer?.id || ''
  const vector = vectorHoverTarget(hit)
  if (vector) return `${layerId}:vt:${vector.source}/${vector.sourceLayer}:${JSON.stringify(vector.filter)}`
  const props = hit.properties || {}
  const raw = hit.id ?? props.gid ?? props.fid ?? props.id ?? props.unit ?? props.name
  const base = raw != null && raw !== ''
    ? `${layerId}:${String(raw)}`
    : `${layerId}:${JSON.stringify(hit.geometry?.type)}`
  // GeoJSON fallback (or a vector feature with no identity): include the drawn geometry so
  // moving between tile chunks of one feature still refreshes the highlight.
  return `${base}:${geometryBboxKey(hit.geometry)}:${geometryArea(hit.geometry).toFixed(6)}`
}

export function hoverPolygonFromHit(hit: HoverHit, paintColor?: unknown): HoverPolygon | null {
  const layerId = hit.layer?.id || ''
  if (!isHoverableFillLayer(layerId, hit.layer?.type || 'fill')) return null
  if (!isPolygonGeometry(hit.geometry)) return null
  const vector = vectorHoverTarget(hit)
  // A tiled hit with no identity is only the clipped chunk MapLibre drew for this tile.
  // Painting that geometry would stroke the tile-seam rectangle instead of the real boundary.
  if (isTiledSourceHit(hit) && !vector) return null
  return {
    key: hoverKey(hit),
    layerId,
    geometry: hit.geometry as GeoJSON.Geometry,
    // Parcels and tax lots take the color of their owner (Public land palette), so a
    // Forest Service parcel highlights green at close zoom instead of the light-brown parcel fill.
    fillColor: isParcelPaintLayer(layerId)
      ? parcelOwnership(hit.properties).color
      : hoverFillColor(paintColor, hit.properties),
    vector,
  }
}

/** Smallest polygon under the pointer. Ties keep the later (top) hit.
 * When `layerRank` is set, a higher-ranked layer wins before area, so the
 * top Key polygon is the hover target when fills overlap. */
export function pickHoverPolygon(
  hits: readonly HoverHit[],
  paintColorFor?: (layerId: string) => unknown,
  layerRank?: (layerId: string) => number,
): HoverPolygon | null {
  let best: HoverPolygon | null = null
  let bestArea = Number.POSITIVE_INFINITY
  let bestRank = Number.NEGATIVE_INFINITY
  for (const hit of hits) {
    const polygon = hoverPolygonFromHit(hit, paintColorFor?.(hit.layer?.id || ''))
    if (!polygon) continue
    const area = geometryArea(polygon.geometry)
    const rank = layerRank ? layerRank(polygon.layerId) : 0
    const betterRank = rank > bestRank
    const sameRank = rank === bestRank
    if (betterRank || (sameRank && (area < bestArea - 1e-12 || Math.abs(area - bestArea) <= 1e-12))) {
      best = polygon
      bestArea = area
      bestRank = rank
    }
  }
  return best
}

/** Combine the hovered layer's own filter with the feature identity filter. */
export function vectorHoverLayerFilter(baseFilter: unknown, identity: HoverFilter): HoverFilter {
  if (Array.isArray(baseFilter) && baseFilter.length) return ['all', baseFilter, identity]
  return identity
}

export type VectorHoverAction = 'none' | 'clear' | 'update' | 'recreate' | 'fallback'

export interface VectorHoverCurrent {
  source: string
  sourceLayer: string
}

/** Decide how to change the dynamic vector hover layers when the hovered polygon changes. */
export function vectorHoverAction(
  current: VectorHoverCurrent | null,
  next: HoverPolygon | null,
): VectorHoverAction {
  if (!next) return current ? 'clear' : 'none'
  if (!next.vector) return 'fallback'
  if (!current) return 'recreate'
  if (current.source === next.vector.source && current.sourceLayer === next.vector.sourceLayer) return 'update'
  return 'recreate'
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
