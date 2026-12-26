/** Click and hover picking for the land-records map.
 * Point layers (diversions, wells, gauges, dispute marks, EPA sites, and other pins) win over polygons under the same pixel.
 */

export interface PointPickLayer {
  id: string
  state?: string | null
  ready?: boolean
}

/** Layers whose point paint must stay in the click query even when they are not `isPointLayer`. */
export const POINT_PICK_ALWAYS_VIEWPORT_IDS = [
  'water-disputes',
  'water-curtailment',
  'infra-substations',
  'infra-fire-stations',
  'infra-hospitals',
  'infra-airports',
  'infra-cell-towers',
  'infra-asr-towers',
] as const

export const POINT_HIT_PX = 12
/** Canal lines are thin. This buffer is used only after grid, land, and water miss. */
export const CANAL_HIT_PX = 10
/** Thin infrastructure lines (rail, transmission, pipelines) need a wider click box. */
export const LINE_HIT_PX = 10

export function isPointLayer(layerId: string | null | undefined): boolean {
  if (!layerId) return false
  const base = layerId.split('--')[0]
  return base.endsWith('-pods') || base.endsWith('-wells') || base.endsWith('-afo') || base.endsWith('-feedlots') || base.endsWith('-oilgas') || base.endsWith('-ogwells') || base.endsWith('-springs')
    || base === 'usgs-gauges' || base === 'snotel-stations' || base === 'id-fish' || base === 'water-disputes'
    || base === 'infra-substations' || base === 'infra-cell-towers' || base === 'infra-asr-towers' || base === 'infra-airports' || base === 'infra-fire-stations' || base === 'infra-hospitals'
    || base === 'nid-dams'
    || base === 'epa-superfund' || base === 'epa-brownfields' || base === 'epa-echo'
    || base === 'pa-oil-gas' || base === 'ny-oil-gas'
    || base === 'usgs-earthquakes' || base === 'usfs-rec-sites'
}

export function isCanalLayer(layerId: string | null | undefined, sourceLayer?: string | null): boolean {
  if (sourceLayer === 'canals') return true
  if (!layerId) return false
  return layerId.split('--')[0] === 'nhd-canals'
}

/** Grid, land, and water keep the hit they already won. A canal is used only when that hit is absent. */
export function hitBeforeCanal<T>(mapped: T | null, canal: T | null): T | null {
  return mapped ?? canal ?? null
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

/** 0 polygons, 1 link overlays, 2 diversion, well, and stream-gage points, 3 activity notices. */
export function stackRank(id: string): number {
  if (id === 'events-points') return 3
  if (id === 'transfer-highlight-pod') return 2
  if (isPointLayer(id)) return 2
  if (id.startsWith('link-') || id.includes('-linked')) return 1
  return 0
}

/** Bottom-to-top order. Point layers stay above polygons and link overlays. */
export function paintStack(ids: string[]): string[] {
  return [...ids].sort((a, b) => stackRank(a) - stackRank(b) || ids.indexOf(a) - ids.indexOf(b))
}

/**
 * Registry ids whose rendered paint is queried as a point click.
 * Every published `isPointLayer` in the current view is included, plus the
 * always-on water/fire pins and the viewport specials that mix points with polygons.
 */
export function collectActivePointLayerIds(opts: {
  layers: readonly PointPickLayer[]
  alwaysIds: ReadonlyArray<string | null | undefined>
  viewportSpecialIds?: readonly string[]
  inViewport: (state?: string | null) => boolean
  published: (layer: PointPickLayer) => boolean
}): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  const add = (id?: string | null) => {
    if (!id || seen.has(id)) return
    seen.add(id)
    ids.push(id)
  }
  for (const id of opts.alwaysIds) add(id)
  for (const layer of opts.layers) {
    if (isPointLayer(layer.id) && opts.inViewport(layer.state) && opts.published(layer)) add(layer.id)
  }
  const specials = opts.viewportSpecialIds ?? POINT_PICK_ALWAYS_VIEWPORT_IDS
  for (const id of specials) {
    const layer = opts.layers.find(item => item.id === id)
    if (layer && opts.inViewport(layer.state)) add(layer.id)
  }
  return ids
}
