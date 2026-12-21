/**
 * Basemap and Land managers state.
 *
 * Land managers (the BLM surface management raster, `blm-sma`) has no layer
 * checkbox. It is either the map style itself ("managers") or, for older share
 * links, a half-transparent overlay on Satellite, Streets, or Topo map.
 * Picking any map style always shows exactly that style, so one click on
 * Satellite always brings plain Satellite back.
 */
import type { BasemapId } from './share'

export const MANAGER_LAYER_ID = 'blm-sma'

export interface BasemapState {
  base: BasemapId
  managerOverlay: boolean
}

export function normalizeBasemap(which: string | null | undefined): BasemapId {
  return which === 'streets' || which === 'terrain' || which === 'managers' ? which : 'satellite'
}

/** The user picked a map style. The style is shown as picked, with no manager overlay left on top. */
export function chooseBasemap(which: string | null | undefined): BasemapState {
  return { base: normalizeBasemap(which), managerOverlay: false }
}

/** Turn the Land managers raster on or off (presets and share links). */
export function setManagerLayer(state: BasemapState, on: boolean): BasemapState {
  if (on) {
    if (state.base === 'managers') return { base: 'managers', managerOverlay: false }
    return { base: state.base, managerOverlay: true }
  }
  if (state.base === 'managers') return { base: 'satellite', managerOverlay: false }
  return { base: state.base, managerOverlay: false }
}

/**
 * Basemap after a view preset. A preset that includes Land managers shows it as
 * the Land managers map style, so the Map style choice and the drawn map agree.
 * A preset without it leaves Satellite, Streets, or Topo map alone and drops any
 * manager overlay; from the Land managers style it returns to Satellite.
 */
export function basemapAfterPreset(state: BasemapState, presetLayerIds: readonly string[]): BasemapState {
  if (presetLayerIds.includes(MANAGER_LAYER_ID)) return { base: 'managers', managerOverlay: false }
  if (state.base === 'managers') return { base: 'satellite', managerOverlay: false }
  return { base: state.base, managerOverlay: false }
}

/** True when the Land managers raster is drawn, as the style or as an overlay. */
export function managersDrawn(state: BasemapState): boolean {
  return state.base === 'managers' || state.managerOverlay
}

/** What the map draws underneath the data layers. */
export function renderedBasemap(state: BasemapState): { satellite: boolean; streets: boolean; terrain: boolean; managers: boolean; managerOpacity: number } {
  return {
    satellite: state.base === 'satellite',
    streets: state.base === 'streets',
    terrain: state.base === 'terrain',
    managers: managersDrawn(state),
    managerOpacity: state.base === 'managers' ? 1 : 0.55,
  }
}

/** Which Map style radio is checked. */
export function checkedBasemapChoice(state: BasemapState): BasemapId {
  return state.base
}

