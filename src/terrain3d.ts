/** 3D terrain state for the public map.
 *
 * The elevation source is only attached while 3D is on, so the flat map makes
 * no elevation tile requests. Basemap changes only toggle raster visibility,
 * but if a style reload ever drops the source, the terrain is re-applied.
 */

export const TERRAIN_SOURCE_ID = 'terrain-dem'
export const TERRAIN_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
export const TERRAIN_ATTRIBUTION =
  'Elevation: <a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a> on AWS Open Data (Mapzen; USGS 3DEP and others)'

export const EXAGGERATION_MIN = 1
export const EXAGGERATION_MAX = 2.5
export const EXAGGERATION_STEP = 0.1
export const EXAGGERATION_DEFAULT = 1.5

/** Tilt used when 3D turns on from a mostly flat view. */
export const TERRAIN_ON_PITCH = 52
/** Only auto-tilt when the camera is below this, so a manual tilt is kept. */
export const TERRAIN_AUTO_TILT_BELOW = 35
/** Upper pitch limit so tilted views stay light. */
export const MAP_MAX_PITCH = 75

export interface TerrainState {
  enabled: boolean
  exaggeration: number
}

/** Clamp a slider value to 1.0–2.5 and snap it to the 0.1 step. */
export function clampExaggeration(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
  if (!Number.isFinite(n)) return EXAGGERATION_DEFAULT
  const snapped = Math.round(n / EXAGGERATION_STEP) * EXAGGERATION_STEP
  const bounded = Math.min(EXAGGERATION_MAX, Math.max(EXAGGERATION_MIN, snapped))
  return Math.round(bounded * 10) / 10
}

export function defaultTerrainState(): TerrainState {
  return { enabled: false, exaggeration: EXAGGERATION_DEFAULT }
}

export function setTerrainEnabled(state: TerrainState, enabled: boolean): TerrainState {
  return { enabled, exaggeration: clampExaggeration(state.exaggeration) }
}

export function setTerrainExaggeration(state: TerrainState, value: unknown): TerrainState {
  return { enabled: state.enabled, exaggeration: clampExaggeration(value) }
}

export function formatExaggeration(value: number): string {
  return `${clampExaggeration(value).toFixed(1)}×`
}

/** Pitch to ease to when 3D turns on, or null to leave the camera alone. */
export function pitchOnEnable(currentPitch: number): number | null {
  return currentPitch < TERRAIN_AUTO_TILT_BELOW ? TERRAIN_ON_PITCH : null
}

export function terrainSourceSpec() {
  return {
    type: 'raster-dem' as const,
    tiles: [TERRAIN_TILES],
    encoding: 'terrarium' as const,
    tileSize: 256,
    maxzoom: 14,
    attribution: TERRAIN_ATTRIBUTION,
  }
}

export function terrainSpec(state: TerrainState) {
  return { source: TERRAIN_SOURCE_ID, exaggeration: clampExaggeration(state.exaggeration) }
}

/** The slice of the MapLibre map the terrain controller touches. */
export interface TerrainMap {
  isStyleLoaded(): boolean | undefined
  getSource(id: string): unknown
  addSource(id: string, spec: ReturnType<typeof terrainSourceSpec>): unknown
  removeSource(id: string): unknown
  setTerrain(options: { source: string; exaggeration?: number } | null): unknown
  getTerrain(): unknown
  getPitch(): number
  easeTo(options: { pitch: number; duration?: number }): unknown
}

/** Make the map match the state. Safe to call again after a style change. */
export function applyTerrain(map: TerrainMap, state: TerrainState): void {
  if (!map.isStyleLoaded() && !map.getSource('basemap-satellite') && !state.enabled) return
  if (state.enabled) {
    if (!map.getSource(TERRAIN_SOURCE_ID)) map.addSource(TERRAIN_SOURCE_ID, terrainSourceSpec())
    map.setTerrain(terrainSpec(state))
    return
  }
  if (map.getTerrain()) map.setTerrain(null)
  if (map.getSource(TERRAIN_SOURCE_ID)) map.removeSource(TERRAIN_SOURCE_ID)
}

/** Toggle 3D and move the camera: tilt in when flat, flatten when leaving. */
export function toggleTerrain(map: TerrainMap, state: TerrainState, enabled = !state.enabled): TerrainState {
  if (enabled === state.enabled) return state
  const next = setTerrainEnabled(state, enabled)
  applyTerrain(map, next)
  if (next.enabled) {
    const pitch = pitchOnEnable(map.getPitch())
    if (pitch !== null) map.easeTo({ pitch, duration: 700 })
  } else if (state.enabled) {
    map.easeTo({ pitch: 0, duration: 700 })
  }
  return next
}

/** After a style change, put the elevation source and terrain back if 3D is on. */
export function restoreTerrainAfterStyleChange(map: TerrainMap, state: TerrainState): void {
  if (!state.enabled) return
  if (map.getSource(TERRAIN_SOURCE_ID) && map.getTerrain()) return
  applyTerrain(map, state)
}

export function terrainControlsHtml(): string {
  return `<button type="button" id="terrain-3d-toggle" class="map-fab" aria-pressed="false" aria-haspopup="dialog" aria-expanded="false" aria-controls="terrain-3d-panel" title="3D terrain">3D</button>`
}

export function terrainPanelHtml(): string {
  return `<div id="terrain-3d-panel" class="terrain-3d-panel" role="dialog" aria-label="3D terrain exaggeration" hidden>
      <label for="terrain-3d-exaggeration">Exaggeration <output id="terrain-3d-value" for="terrain-3d-exaggeration">${formatExaggeration(EXAGGERATION_DEFAULT)}</output></label>
      <input id="terrain-3d-exaggeration" type="range" min="${EXAGGERATION_MIN}" max="${EXAGGERATION_MAX}" step="${EXAGGERATION_STEP}" value="${EXAGGERATION_DEFAULT}" aria-label="Terrain exaggeration" aria-valuetext="${formatExaggeration(EXAGGERATION_DEFAULT)}" />
    </div>`
}

/** Push the state into the map button, slider, and label. Popover visibility is owned by the rail binder. */
export function syncTerrainControls(root: Pick<Document, 'getElementById'>, state: TerrainState): void {
  const button = root.getElementById('terrain-3d-toggle')
  if (button) {
    button.setAttribute('aria-pressed', state.enabled ? 'true' : 'false')
    button.classList.toggle('is-active', state.enabled)
  }
  const label = formatExaggeration(state.exaggeration)
  const slider = root.getElementById('terrain-3d-exaggeration') as HTMLInputElement | null
  if (slider) {
    if (slider.value !== String(state.exaggeration)) slider.value = String(state.exaggeration)
    slider.setAttribute('aria-valuetext', label)
  }
  const output = root.getElementById('terrain-3d-value')
  if (output) output.textContent = label
  // The Map popover repeats the 3D switch and slider.
  const check = root.getElementById('terrain-3d-check') as HTMLInputElement | null
  if (check) check.checked = state.enabled
  const popSlider = root.getElementById('terrain-3d-exaggeration-popover') as HTMLInputElement | null
  if (popSlider) {
    if (popSlider.value !== String(state.exaggeration)) popSlider.value = String(state.exaggeration)
    popSlider.disabled = !state.enabled
    popSlider.setAttribute('aria-valuetext', label)
  }
  const popOutput = root.getElementById('terrain-3d-value-popover')
  if (popOutput) popOutput.textContent = label
}
