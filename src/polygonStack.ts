/** User-controlled polygon draw order, Key Front promotion, hover spotlight, and overlap readout.
 * Points stay above lines, and lines stay above polygons.
 */

import { isPointLayer, stackRank } from './map/hitPriority'
import { paintLayerBaseId } from './polygonHover'

export interface StackLayer {
  id: string
  styles?: ReadonlyArray<{ type?: string | null }>
  sourceLayer?: string | null
}

export type StackKind = 'point' | 'line' | 'polygon' | 'other'

export interface SpotlightPaint {
  fillOpacity?: unknown
  lineOpacity?: unknown
  lineWidth?: unknown
}

export interface SpotlightSnapshot {
  paintId: string
  fillOpacity?: unknown
  lineOpacity?: unknown
  lineWidth?: unknown
}

const FILL_DIM = 0.42
const LINE_OPACITY_MIN = 0.95
const LINE_WIDTH_BOOST = 0.7

export function layerStackKind(layer: StackLayer | null | undefined): StackKind {
  if (!layer) return 'other'
  if (isPointLayer(layer.id)) return 'point'
  const types = new Set((layer.styles || []).map(style => style.type || ''))
  if (types.has('fill')) return 'polygon'
  if (types.has('line')) return 'line'
  if (types.has('circle') || types.has('symbol')) return 'point'
  return 'other'
}

export function isPolygonStackLayer(layer: StackLayer | null | undefined): boolean {
  return layerStackKind(layer) === 'polygon'
}

/** Top-first polygon ids. Later registry polygons start on top, matching default draw order. */
export function defaultPolygonStack(layers: readonly StackLayer[]): string[] {
  return layers.filter(isPolygonStackLayer).map(layer => layer.id).reverse()
}

export function activePolygonStack(stack: readonly string[], activeIds: ReadonlySet<string> | readonly string[]): string[] {
  const active = activeIds instanceof Set ? activeIds : new Set(activeIds)
  return stack.filter(id => active.has(id))
}

/** Move one polygon layer to the top of the polygon stack. */
export function promotePolygonLayer(stack: readonly string[], layerId: string): string[] {
  if (!stack.includes(layerId)) return [...stack, layerId]
  return [layerId, ...stack.filter(id => id !== layerId)]
}

export function polygonStackRank(stack: readonly string[], layerId: string | null | undefined): number {
  if (!layerId) return -1
  const base = paintLayerBaseId(layerId)
  const index = stack.indexOf(base)
  if (index < 0) return -1
  return stack.length - index
}

export function showsFrontButton(
  layerId: string,
  activeTopFirst: readonly string[],
): boolean {
  if (activeTopFirst.length < 2) return false
  const index = activeTopFirst.indexOf(layerId)
  return index > 0
}

export function showsFrontForSection(
  layerIds: readonly string[],
  activeTopFirst: readonly string[],
): boolean {
  if (activeTopFirst.length < 2) return false
  const ranks = layerIds
    .map(id => activeTopFirst.indexOf(id))
    .filter(index => index >= 0)
  if (!ranks.length) return false
  return Math.min(...ranks) > 0
}

export function sectionPolygonRank(layerIds: readonly string[], stackTopFirst: readonly string[]): number {
  let best = -1
  for (const id of layerIds) {
    const rank = polygonStackRank(stackTopFirst, id)
    if (rank > best) best = rank
  }
  return best
}

/** Bottom-to-top paint ids so the last `moveLayer` leaves the top polygon just under lines. */
export function polygonPaintMoveOrder(
  paintIds: readonly string[],
  stackTopFirst: readonly string[],
  ownerOf: (paintId: string) => string | undefined,
): string[] {
  return [...paintIds].sort((a, b) => {
    const rankA = polygonStackRank(stackTopFirst, ownerOf(a) || a)
    const rankB = polygonStackRank(stackTopFirst, ownerOf(b) || b)
    if (rankA !== rankB) return rankA - rankB
    return paintIds.indexOf(a) - paintIds.indexOf(b)
  })
}

/** After a polygon restack, line paint stays above every polygon and below points. */
export function linePaintIdsAbovePolygons(
  paintIds: readonly string[],
  kindOf: (paintId: string) => StackKind,
): string[] {
  return paintIds.filter(id => kindOf(id) === 'line' && stackRank(id) === 0)
}

export function formatPolygonHoverReadout(layerTitle: string, overlapCount: number): string {
  const title = layerTitle.trim()
  if (!title) return ''
  const extra = Math.max(0, Math.floor(overlapCount) - 1)
  if (extra <= 0) return title
  return `${title} · +${extra} layer${extra === 1 ? '' : 's'}`
}

export function uniquePolygonLayerIds(
  paintLayerIds: readonly string[],
  ownerOf: (paintId: string) => string | undefined,
  isPolygonOwner: (layerId: string) => boolean,
): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  for (const paintId of paintLayerIds) {
    const owner = ownerOf(paintId) || paintLayerBaseId(paintId)
    if (!owner || seen.has(owner) || !isPolygonOwner(owner)) continue
    seen.add(owner)
    ids.push(owner)
  }
  return ids
}

export function topPolygonLayerId(
  layerIds: readonly string[],
  stackTopFirst: readonly string[],
): string | null {
  let best: string | null = null
  let bestRank = -1
  for (const id of layerIds) {
    const rank = polygonStackRank(stackTopFirst, id)
    if (rank > bestRank) {
      best = id
      bestRank = rank
    }
  }
  return best
}

function scaleOpacity(value: unknown, factor: number): unknown {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(1, Math.max(0, value * factor))
  }
  return value
}

function boostLineOpacity(value: unknown): unknown {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(1, Math.max(value, LINE_OPACITY_MIN))
  }
  return value
}

function boostLineWidth(value: unknown): unknown {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value + LINE_WIDTH_BOOST
  }
  return value
}

export function spotlightPaintFor(
  original: SpotlightPaint,
  role: 'focus' | 'dim',
): SpotlightPaint {
  if (role === 'dim') {
    return {
      fillOpacity: original.fillOpacity === undefined ? undefined : scaleOpacity(original.fillOpacity, FILL_DIM),
      lineOpacity: original.lineOpacity,
      lineWidth: original.lineWidth,
    }
  }
  return {
    fillOpacity: original.fillOpacity,
    lineOpacity: original.lineOpacity === undefined ? undefined : boostLineOpacity(original.lineOpacity),
    lineWidth: original.lineWidth === undefined ? undefined : boostLineWidth(original.lineWidth),
  }
}

export function snapshotSpotlightPaint(
  paintId: string,
  paint: SpotlightPaint,
): SpotlightSnapshot {
  return {
    paintId,
    fillOpacity: paint.fillOpacity,
    lineOpacity: paint.lineOpacity,
    lineWidth: paint.lineWidth,
  }
}

export function restoreSpotlightPaint(snapshot: SpotlightSnapshot): SpotlightPaint {
  return {
    fillOpacity: snapshot.fillOpacity,
    lineOpacity: snapshot.lineOpacity,
    lineWidth: snapshot.lineWidth,
  }
}

export function orderKeyLayerIds(
  layerIds: readonly string[],
  kindOf: (layerId: string) => StackKind,
  polygonStackTopFirst: readonly string[],
): string[] {
  const points: string[] = []
  const lines: string[] = []
  const polygons: string[] = []
  const other: string[] = []
  for (const id of layerIds) {
    const kind = kindOf(id)
    if (kind === 'point') points.push(id)
    else if (kind === 'line') lines.push(id)
    else if (kind === 'polygon') polygons.push(id)
    else other.push(id)
  }
  polygons.sort((a, b) => polygonStackRank(polygonStackTopFirst, b) - polygonStackRank(polygonStackTopFirst, a))
  return [...points, ...lines, ...polygons, ...other]
}
