/** Viewport regions for sidebar layers and view presets.
 * Nationwide layers stay available everywhere. Region-only layers appear when
 * the current view intersects a state that actually has that coverage.
 */

export type MapRegion =
  | 'mountain-west'
  | 'arid-southwest'
  | 'pacific'
  | 'midwest-plains'
  | 'coastal-southeast'
  | 'northeast'

const REGION_BY_STATE: Record<string, MapRegion> = {
  MT: 'mountain-west', WY: 'mountain-west', CO: 'mountain-west', UT: 'mountain-west', ID: 'mountain-west',
  AZ: 'arid-southwest', NM: 'arid-southwest', NV: 'arid-southwest',
  WA: 'pacific', OR: 'pacific', CA: 'pacific', AK: 'pacific', HI: 'pacific',
  ND: 'midwest-plains', SD: 'midwest-plains', NE: 'midwest-plains', KS: 'midwest-plains',
  OK: 'midwest-plains', TX: 'midwest-plains', IA: 'midwest-plains', MN: 'midwest-plains',
  MO: 'midwest-plains', WI: 'midwest-plains', IL: 'midwest-plains', IN: 'midwest-plains',
  MI: 'midwest-plains', OH: 'midwest-plains',
  FL: 'coastal-southeast', GA: 'coastal-southeast', SC: 'coastal-southeast', NC: 'coastal-southeast',
  VA: 'coastal-southeast', AL: 'coastal-southeast', MS: 'coastal-southeast', LA: 'coastal-southeast',
  AR: 'coastal-southeast', TN: 'coastal-southeast', KY: 'coastal-southeast', WV: 'coastal-southeast',
  ME: 'northeast', NH: 'northeast', VT: 'northeast', MA: 'northeast', RI: 'northeast',
  CT: 'northeast', NY: 'northeast', NJ: 'northeast', PA: 'northeast', MD: 'northeast', DE: 'northeast',
}

const WEST_STATES = new Set(['AZ', 'CA', 'CO', 'ID', 'MT', 'NV', 'NM', 'OR', 'UT', 'WA', 'WY'])
const PLSS_ABSENT = new Set(['CT', 'DE', 'GA', 'HI', 'KY', 'ME', 'MD', 'MA', 'NH', 'NJ', 'NY', 'NC', 'PA', 'RI', 'SC', 'TN', 'TX', 'VT', 'VA', 'WV'])

const WEST_SOURCES = new Set(['sagegrouse', 'winter', 'migration', 'grazing', 'mining-claims'])
const WEST_IDS = new Set(['blm-access', 'blm-gtlf', 'usfs-range', 'snotel-stations'])

export interface RegionLayer {
  id: string
  sourceLayer?: string | null
  state?: string | null
  group?: string | null
}

export function regionForState(stateId: string | null | undefined): MapRegion | null {
  const id = (stateId || '').trim().toUpperCase()
  return REGION_BY_STATE[id] || null
}

export function regionsForStates(stateIds: readonly string[]): MapRegion[] {
  const seen = new Set<MapRegion>()
  const out: MapRegion[] = []
  for (const id of stateIds) {
    const region = regionForState(id)
    if (!region || seen.has(region)) continue
    seen.add(region)
    out.push(region)
  }
  return out
}

export function viewportHasWest(stateIds: readonly string[]): boolean {
  return stateIds.some(id => WEST_STATES.has(id.trim().toUpperCase()))
}

export function viewportHasPlss(stateIds: readonly string[]): boolean {
  if (!stateIds.length) return true
  return stateIds.some(id => !PLSS_ABSENT.has(id.trim().toUpperCase()))
}

/** True when a published layer has coverage in the current viewport states. */
export function layerFitsViewportRegion(layer: RegionLayer, stateIds: readonly string[]): boolean {
  if (!stateIds.length) return true
  const source = layer.sourceLayer || ''
  if (WEST_SOURCES.has(source) || WEST_IDS.has(layer.id)) return viewportHasWest(stateIds)
  if (layer.id === 'plss-grid' || source === 'plss') return viewportHasPlss(stateIds)
  return true
}

export function filterLayersForViewport<T extends RegionLayer>(
  layers: readonly T[],
  stateIds: readonly string[],
  inViewport: (layerState: string | null | undefined) => boolean,
): T[] {
  return layers.filter(layer => inViewport(layer.state) && layerFitsViewportRegion(layer, stateIds))
}
