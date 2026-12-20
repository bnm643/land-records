/** Viewport-driven state scope. The map follows the camera the way a
 *  general-purpose map does: whichever catalog states intersect the view
 *  supply layers, and the state under the center drives basin and citation UI.
 */

import { polygonContains } from './wd34Click'
import { layerMatchesState, type CatalogState } from './states'

export interface ViewBounds {
  west: number
  south: number
  east: number
  north: number
}

export interface StateShape {
  id: string
  geometry: { type?: string; coordinates?: unknown }
}

const POSTAL = /^[A-Z]{2}$/

export function parseStateQuery(search: string): string | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const raw = (params.get('state') || '').trim().toUpperCase()
  return POSTAL.test(raw) ? raw : null
}

export function parseStateShapes(raw: unknown, catalogIds: Iterable<string>): StateShape[] {
  const allowed = new Set([...catalogIds].map(id => id.trim().toUpperCase()).filter(id => POSTAL.test(id)))
  const features = raw && typeof raw === 'object' && Array.isArray((raw as { features?: unknown }).features)
    ? (raw as { features: unknown[] }).features
    : []
  const out: StateShape[] = []
  for (const row of features) {
    if (!row || typeof row !== 'object') continue
    const feature = row as { properties?: { id?: unknown }; geometry?: { type?: string; coordinates?: unknown } }
    const id = String(feature.properties?.id || '').trim().toUpperCase()
    if (!allowed.has(id) || !feature.geometry) continue
    out.push({ id, geometry: feature.geometry })
  }
  return out
}

export function boundsFromCatalog(state: CatalogState): ViewBounds {
  return {
    west: state.bounds[0][0],
    south: state.bounds[0][1],
    east: state.bounds[1][0],
    north: state.bounds[1][1],
  }
}

export function rectanglesOverlap(a: ViewBounds, b: ViewBounds): boolean {
  return a.west <= b.east && a.east >= b.west && a.south <= b.north && a.north >= b.south
}

function ringOf(geometry: { type?: string; coordinates?: unknown }): number[][][] {
  if (geometry.type === 'Polygon') return [(geometry.coordinates as number[][][])?.[0] || []]
  if (geometry.type === 'MultiPolygon') {
    return ((geometry.coordinates as number[][][][]) || []).map(poly => poly?.[0] || [])
  }
  return []
}

function pointInBounds(lng: number, lat: number, bounds: ViewBounds): boolean {
  return lng >= bounds.west && lng <= bounds.east && lat >= bounds.south && lat <= bounds.north
}

function segmentsIntersect(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  const det = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx)
  if (Math.abs(det) < 1e-18) return false
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / det
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / det
  return t >= 0 && t <= 1 && u >= 0 && u <= 1
}

function ringIntersectsBounds(ring: number[][], bounds: ViewBounds): boolean {
  if (ring.length < 2) return false
  for (const point of ring) {
    const lng = Number(point?.[0])
    const lat = Number(point?.[1])
    if (Number.isFinite(lng) && Number.isFinite(lat) && pointInBounds(lng, lat, bounds)) return true
  }
  const corners: Array<[number, number]> = [
    [bounds.west, bounds.south],
    [bounds.east, bounds.south],
    [bounds.east, bounds.north],
    [bounds.west, bounds.north],
  ]
  const edges: Array<[number, number, number, number]> = [
    [bounds.west, bounds.south, bounds.east, bounds.south],
    [bounds.east, bounds.south, bounds.east, bounds.north],
    [bounds.east, bounds.north, bounds.west, bounds.north],
    [bounds.west, bounds.north, bounds.west, bounds.south],
  ]
  for (const [lng, lat] of corners) {
    if (polygonContains(lng, lat, { type: 'Polygon', coordinates: [ring] })) return true
  }
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ax = Number(ring[j]?.[0])
    const ay = Number(ring[j]?.[1])
    const bx = Number(ring[i]?.[0])
    const by = Number(ring[i]?.[1])
    if (![ax, ay, bx, by].every(Number.isFinite)) continue
    for (const [cx, cy, dx, dy] of edges) {
      if (segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) return true
    }
  }
  return false
}

export function geometryIntersectsBounds(
  geometry: { type?: string; coordinates?: unknown } | null | undefined,
  bounds: ViewBounds,
): boolean {
  if (!geometry) return false
  return ringOf(geometry).some(ring => ringIntersectsBounds(ring, bounds))
}

export function stateAtPoint(
  lng: number,
  lat: number,
  catalog: readonly CatalogState[],
  shapes: readonly StateShape[],
): string | null {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
  for (const shape of shapes) {
    if (polygonContains(lng, lat, shape.geometry)) return shape.id
  }
  if (shapes.length) return null
  for (const state of catalog) {
    if (pointInBounds(lng, lat, boundsFromCatalog(state))) return state.id
  }
  return null
}

export function statesIntersectingViewport(
  bounds: ViewBounds,
  catalog: readonly CatalogState[],
  shapes: readonly StateShape[],
): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  if (shapes.length) {
    for (const shape of shapes) {
      if (!geometryIntersectsBounds(shape.geometry, bounds) || seen.has(shape.id)) continue
      seen.add(shape.id)
      ids.push(shape.id)
    }
    return catalog.filter(state => seen.has(state.id)).map(state => state.id)
  }
  for (const state of catalog) {
    if (!rectanglesOverlap(bounds, boundsFromCatalog(state))) continue
    ids.push(state.id)
  }
  return ids
}

export function focusedStateId(
  center: { lng: number; lat: number },
  viewportIds: readonly string[],
  catalog: readonly CatalogState[],
  shapes: readonly StateShape[],
): string | null {
  const atCenter = stateAtPoint(center.lng, center.lat, catalog, shapes)
  if (atCenter) return atCenter
  if (viewportIds.length) return viewportIds[0]
  return catalog.find(state => state.ready)?.id || catalog[0]?.id || null
}

export function layerMatchesViewport(
  layerState: string | null | undefined,
  viewportIds: readonly string[],
): boolean {
  if (!layerState || layerState === 'US') return true
  if (!viewportIds.length) return false
  return viewportIds.some(id => layerMatchesState(layerState, id))
}

export function sameStateSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  const left = [...a].sort()
  const right = [...b].sort()
  return left.every((id, index) => id === right[index])
}

export function layerKindKey(layer: { id: string; sourceLayer?: string | null; state?: string | null }): string {
  if (layer.sourceLayer) return `src:${layer.sourceLayer}`
  const state = (layer.state || '').trim()
  if (state && POSTAL.test(state) && layer.id.toLowerCase().startsWith(`${state.toLowerCase()}-`)) {
    return `id:${layer.id.slice(state.length + 1)}`
  }
  return `id:${layer.id}`
}

export function inheritLayerOn(
  layer: { id: string; sourceLayer?: string | null; state?: string | null; defaultOn?: boolean },
  previous: ReadonlyMap<string, boolean>,
  siblings: ReadonlyArray<{ id: string; sourceLayer?: string | null; state?: string | null }>,
): boolean {
  if (previous.has(layer.id)) return Boolean(previous.get(layer.id))
  const kind = layerKindKey(layer)
  let sawSibling = false
  let siblingOn = false
  for (const sibling of siblings) {
    if (sibling.id === layer.id) continue
    if (layerKindKey(sibling) !== kind) continue
    if (!previous.has(sibling.id)) continue
    sawSibling = true
    if (previous.get(sibling.id)) siblingOn = true
  }
  if (sawSibling) return siblingOn
  return Boolean(layer.defaultOn)
}

function hashKnowsState(shareLayers: readonly string[], state: string | null | undefined): boolean {
  const id = (state || '').trim().toUpperCase()
  if (!POSTAL.test(id)) return false
  const prefix = `${id.toLowerCase()}-`
  return shareLayers.some(layerId => layerId.toLowerCase().startsWith(prefix))
}

/** Share hashes written before every viewport state had a checkbox only list
 *  the first state's ids. A missing sibling of the same kind stays on unless
 *  the hash already names that state and left the layer out.
 */
export function shareLayerOn(
  layer: { id: string; sourceLayer?: string | null; state?: string | null },
  shareLayers: readonly string[] | undefined,
  siblings: ReadonlyArray<{ id: string; sourceLayer?: string | null; state?: string | null }>,
  fallback: boolean,
): boolean {
  if (!shareLayers) return fallback
  if (shareLayers.includes(layer.id)) return true
  if (!shareLayers.length) return false
  if (hashKnowsState(shareLayers, layer.state)) return false
  const kind = layerKindKey(layer)
  return siblings.some(sibling => (
    sibling.id !== layer.id
    && layerKindKey(sibling) === kind
    && shareLayers.includes(sibling.id)
  ))
}

const EARTH_MILES = 3958.7613

export function circleRing(lng: number, lat: number, miles: number, steps = 64): Array<[number, number]> {
  const ring: Array<[number, number]> = []
  const latRad = lat * Math.PI / 180
  const dLat = miles / 69.172
  const dLon = miles / (Math.cos(latRad) * 69.172 || 1e-6)
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2
    ring.push([lng + dLon * Math.cos(angle), lat + dLat * Math.sin(angle)])
  }
  return ring
}

export function milesApart(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return EARTH_MILES * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}
