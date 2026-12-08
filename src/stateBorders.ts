/** Outlines for every state this map already publishes.
 *
 * Geometry lives in public/data/state-borders.geojson and is the U.S. Census
 * Bureau 2025 cartographic state boundary (cb_2025_us_state_500k). A feature
 * is drawn when its `id` (postal code) is in the state catalog. Adding a
 * state later means adding it to the catalog and a polygon with that same
 * id. A polygon whose id is not in the catalog stays off.
 */

export const STATE_BORDER_SOURCE = 'state-borders'
export const STATE_BORDER_URL = '/data/state-borders.geojson'
export const STATE_BORDER_ATTRIBUTION = 'State lines: U.S. Census Bureau'

export const STATE_BORDER_CASING = 'state-borders-casing'
export const STATE_BORDER_LINE = 'state-borders-line'
export const STATE_BORDER_CASING_SELECTED = 'state-borders-casing-selected'
export const STATE_BORDER_LINE_SELECTED = 'state-borders-line-selected'

/** Bottom to top. Selected layers paint last so the active state reads stronger. */
export const STATE_BORDER_LAYER_IDS = [
  STATE_BORDER_CASING,
  STATE_BORDER_LINE,
  STATE_BORDER_CASING_SELECTED,
  STATE_BORDER_LINE_SELECTED,
] as const

export const STATE_BORDER_HALO = '#ffffff'
export const STATE_BORDER_INK = '#111827'

const POSTAL = /^[A-Z]{2}$/

/** Postal codes, in catalog order, with blanks and duplicates dropped. */
export function coveredBorderIds(ids: Iterable<string>): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const id of ids) {
    const code = id.trim().toUpperCase()
    if (!POSTAL.test(code) || seen.has(code)) continue
    seen.add(code)
    out.push(code)
  }
  return out
}

/** Every covered state. An empty catalog draws nothing. */
export function stateBorderFilter(ids: Iterable<string>): unknown[] {
  const list = coveredBorderIds(ids)
  if (!list.length) return ['==', ['literal', 1], 0]
  return ['in', ['get', 'id'], ['literal', list]]
}

/** The state the picker has selected, when that state is one the map covers. */
export function selectedBorderFilter(selectedId: string, ids: Iterable<string>): unknown[] {
  const selected = selectedId.trim().toUpperCase()
  if (!coveredBorderIds(ids).includes(selected)) return ['==', ['literal', 1], 0]
  return ['==', ['get', 'id'], selected]
}

/** Pixel width. Wider at state-and-wider zooms, where the edge is easiest to lose. */
export function borderWidth(part: 'halo' | 'ink', emphasis: 'other' | 'selected'): unknown[] {
  if (part === 'halo' && emphasis === 'selected') {
    return ['interpolate', ['linear'], ['zoom'], 4, 8.5, 8, 7.4, 13, 5.5]
  }
  if (part === 'halo') {
    return ['interpolate', ['linear'], ['zoom'], 4, 6, 8, 5.2, 13, 4]
  }
  if (emphasis === 'selected') {
    return ['interpolate', ['linear'], ['zoom'], 4, 3.6, 8, 3.2, 13, 2.4]
  }
  return ['interpolate', ['linear'], ['zoom'], 4, 2.4, 8, 2.1, 13, 1.6]
}

export interface StateBorderLayerSpec {
  id: string
  type: 'line'
  source: string
  filter: unknown[]
  layout: {
    'line-join': 'round'
    'line-cap': 'round'
  }
  paint: {
    'line-color': string
    'line-opacity': number
    'line-width': unknown[]
  }
}

export function stateBorderLayers(selectedId: string, ids: Iterable<string>): StateBorderLayerSpec[] {
  const covered = stateBorderFilter(ids)
  const selected = selectedBorderFilter(selectedId, ids)
  const line = (id: string, filter: unknown[], part: 'halo' | 'ink', emphasis: 'other' | 'selected'): StateBorderLayerSpec => ({
    id,
    type: 'line',
    source: STATE_BORDER_SOURCE,
    filter,
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: {
      'line-color': part === 'halo' ? STATE_BORDER_HALO : STATE_BORDER_INK,
      'line-opacity': part === 'halo' ? 0.95 : 1,
      'line-width': borderWidth(part, emphasis),
    },
  })
  return [
    line(STATE_BORDER_CASING, covered, 'halo', 'other'),
    line(STATE_BORDER_LINE, covered, 'ink', 'other'),
    line(STATE_BORDER_CASING_SELECTED, selected, 'halo', 'selected'),
    line(STATE_BORDER_LINE_SELECTED, selected, 'ink', 'selected'),
  ]
}
