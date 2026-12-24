/** Full stack of overlapping visible polygons at one click, top-to-bottom. */

import { clickedFeatureKey, clickedFeatureTitle } from './clickedFeatures'
import type { SpotFeature } from './spotReport'

export interface StackHit extends SpotFeature {
  paintId?: string
  geometryType?: string | null
  /** MapLibre paint order. Higher numbers sit on top. */
  paintIndex?: number
}

const POLYGON_TYPES = new Set(['Polygon', 'MultiPolygon'])

export function isPolygonHit(hit: { geometryType?: string | null; geometry?: { type?: string } | null }): boolean {
  const type = hit.geometryType || hit.geometry?.type || ''
  return POLYGON_TYPES.has(type)
}

export function stackIdentity(hit: SpotFeature): string {
  const props = hit.properties || {}
  const raw = props.gid ?? props.fid ?? props.id ?? props.wr ?? props.wrs ?? props.pid ?? props.unit ?? props.OBJECTID ?? props.name
  if (raw != null && String(raw).trim()) return `${hit.layerId}|${String(raw).trim()}`
  return clickedFeatureKey(hit)
}

/** Keep the first copy of each layer + feature. Incoming order is preserved. */
export function dedupeStack<T extends SpotFeature>(hits: readonly T[]): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const hit of hits) {
    const key = stackIdentity(hit)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(hit)
  }
  return out
}

/**
 * Top-to-bottom paint order.
 * MapLibre returns queryRenderedFeatures top-first, so an already top-first list stays put
 * unless paintIndex is present, in which case higher paintIndex wins.
 */
export function orderStackTopToBottom<T extends StackHit>(hits: readonly T[]): T[] {
  const indexed = hits.some(hit => hit.paintIndex != null)
  if (!indexed) return [...hits]
  return [...hits].sort((a, b) => (b.paintIndex ?? 0) - (a.paintIndex ?? 0))
}

export function visiblePolygonStack(hits: readonly StackHit[]): StackHit[] {
  const polygons = hits.filter(hit => !hit.geometryType || isPolygonHit(hit))
  return orderStackTopToBottom(dedupeStack(polygons))
}

export function stackCardTitle(hit: SpotFeature): string {
  return clickedFeatureTitle(hit)
}
