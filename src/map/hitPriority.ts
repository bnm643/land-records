/** Click and hover picking for the land-records map.
 * Point layers (diversions and wells) win over polygons under the same pixel.
 */

export const POINT_HIT_PX = 6

const POINT_LAYER_IDS = new Set(['id-pods', 'id-wells'])

export function isPointLayer(layerId: string | null | undefined): boolean {
  return !!layerId && POINT_LAYER_IDS.has(layerId)
}

/** Screen-pixel box around a click. MapLibre takes the two corners in either order. */
export function pointHitBox(
  x: number,
  y: number,
  buffer = POINT_HIT_PX,
): [[number, number], [number, number]] {
  return [
    [x - buffer, y - buffer],
    [x + buffer, y + buffer],
  ]
}

export interface Located<T> {
  item: T
  x: number
  y: number
  /** Higher rank wins when two hits share a center. Real points outrank halos. */
  rank?: number
}

/** Nearest hit to the click. Ties keep the earlier item unless a later one has a higher rank. */
export function closestLocated<T>(x: number, y: number, hits: Located<T>[]): T | null {
  let best: T | null = null
  let bestD = Infinity
  let bestRank = -Infinity
  for (const hit of hits) {
    const d = (hit.x - x) ** 2 + (hit.y - y) ** 2
    const rank = hit.rank ?? 0
    if (d < bestD - 1e-6 || (Math.abs(d - bestD) <= 1e-6 && rank > bestRank)) {
      best = hit.item
      bestD = d
      bestRank = rank
    }
  }
  return best
}

export interface AreaHit<T> {
  item: T
  area: number
}

/**
 * Points first, then the smallest polygon, then anything else that is not a basin.
 * `points` is already the chosen point hit, or null when the buffer missed.
 */
export function chooseHit<T>(point: T | null, polygons: AreaHit<T>[], others: T[]): T | null {
  if (point) return point
  let best: T | null = null
  let bestArea = Infinity
  for (const poly of polygons) {
    const area = Number.isFinite(poly.area) ? poly.area : Number.POSITIVE_INFINITY
    if (area < bestArea) {
      best = poly.item
      bestArea = area
    }
  }
  if (best) return best
  return others[0] ?? null
}

/** 0 polygons, 1 link overlays, 2 diversion and well points, 3 activity notices. */
export function stackRank(id: string): number {
  if (id === 'events-points') return 3
  if (id === 'id-pods' || id === 'id-wells' || id.startsWith('id-pods--') || id.startsWith('id-wells--')) return 2
  if (id.startsWith('link-') || id.startsWith('pou-linked')) return 1
  return 0
}

/** Bottom-to-top order. Point layers stay above polygons and link overlays. */
export function paintStack(ids: string[]): string[] {
  return [...ids].sort((a, b) => stackRank(a) - stackRank(b) || ids.indexOf(a) - ids.indexOf(b))
}
