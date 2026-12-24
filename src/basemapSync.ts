/**
 * Basemap and Land managers state.
 *
 * Streets, Satellite, and Topo map are the map styles. Land managers (the BLM
 * surface management raster, `blm-sma`) is a translucent overlay with its own
 * opacity, drawn on top of the current style. Older share links that stored
 * `base=managers` open Satellite with that overlay on.
 */
import type { BasemapId } from './share'

export const MANAGER_LAYER_ID = 'blm-sma'
export const MANAGER_OVERLAY_DEFAULT_PERCENT = 40

export interface BasemapState {
  base: BasemapId
  managerOverlay: boolean
}

export function normalizeBasemap(which: string | null | undefined): BasemapId {
  if (which === 'streets' || which === 'terrain') return which
  return 'satellite'
}

/** The user picked a map style. The overlay stays as the user left it. */
export function chooseBasemap(which: string | null | undefined, managerOverlay = false): BasemapState {
  return { base: normalizeBasemap(which), managerOverlay }
}

/** Turn the Land managers overlay on or off (presets, the overlay checkbox, and share links). */
export function setManagerLayer(state: BasemapState, on: boolean): BasemapState {
  return { base: normalizeBasemap(state.base), managerOverlay: on }
}

/**
 * Basemap after a view preset. The current style stays put. A preset that
 * includes Land managers turns the translucent overlay on. A preset without it
 * turns the overlay off.
 */
export function basemapAfterPreset(state: BasemapState, presetLayerIds: readonly string[]): BasemapState {
  return {
    base: normalizeBasemap(state.base),
    managerOverlay: presetLayerIds.includes(MANAGER_LAYER_ID),
  }
}

/** True when the Land managers raster is drawn as the overlay. */
export function managersDrawn(state: BasemapState): boolean {
  return state.managerOverlay || state.base === 'managers'
}

/** What the map draws underneath the data layers. */
export function renderedBasemap(state: BasemapState): { satellite: boolean; streets: boolean; terrain: boolean; managers: boolean; managerOpacity: number } {
  const base = normalizeBasemap(state.base)
  const overlay = managersDrawn(state)
  return {
    satellite: base === 'satellite',
    streets: base === 'streets',
    terrain: base === 'terrain',
    managers: overlay,
    managerOpacity: overlay ? MANAGER_OVERLAY_DEFAULT_PERCENT / 100 : 0,
  }
}

/** Which Map style radio is checked. */
export function checkedBasemapChoice(state: BasemapState): BasemapId {
  return normalizeBasemap(state.base)
}

/** Older hashes stored Land managers as the map style. */
export function overlayFromShare(base: string | null | undefined, layers: readonly string[] | undefined): boolean {
  if (base === 'managers') return true
  return Boolean(layers?.includes(MANAGER_LAYER_ID))
}
