/** Floating Map & 3D control on the map canvas.
 *
 * One cluster holds a vertical 3D / Map stack and two left-opening popovers:
 * exaggeration for 3D, and map style, imagery year, imagery overlays, and 3D
 * terrain for Map. The left sidebar keeps data layers only. The popover
 * elements keep the ids the rest of the app already reads (basemap radios,
 * imagery slider, the terrain overlay host), so share links and persistence
 * are unchanged.
 */

import {
  EXAGGERATION_DEFAULT,
  EXAGGERATION_MAX,
  EXAGGERATION_MIN,
  EXAGGERATION_STEP,
  formatExaggeration,
  terrainControlsHtml,
  terrainPanelHtml,
} from './terrain3d'
import {
  LIDAR_HILLSHADE_LABEL,
  LIDAR_OVERLAY_DEFAULT_OPACITY,
  LIDAR_OVERLAY_LABEL,
  LIDAR_SLOPE_LABEL,
} from './lidar'
import { MANAGER_LAYER_ID, MANAGER_OVERLAY_DEFAULT_PERCENT } from './basemapSync'

export const MAP_STYLE_TOGGLE_ID = 'map-style-toggle'
export const MAP_STYLE_POPOVER_ID = 'map-style-popover'
export const MAP_STYLE_BADGE_ID = 'map-style-badge'
export const TERRAIN_3D_TOGGLE_ID = 'terrain-3d-toggle'
export const TERRAIN_3D_PANEL_ID = 'terrain-3d-panel'

export function mapControlHtml(): string {
  return `<div class="map-style-control" id="map-style-control">
    <div class="map-style-row">
      ${terrainControlsHtml()}
      <button type="button" id="${MAP_STYLE_TOGGLE_ID}" class="map-fab map-style-toggle" aria-haspopup="dialog" aria-expanded="false" aria-controls="${MAP_STYLE_POPOVER_ID}" title="Map style, imagery, and 3D terrain">Map<span id="${MAP_STYLE_BADGE_ID}" class="fab-badge" data-group-count="imagery" hidden></span></button>
    </div>
    ${terrainPanelHtml()}
    <div id="${MAP_STYLE_POPOVER_ID}" class="map-style-popover" role="dialog" aria-label="Map style, imagery, and 3D terrain" hidden>
      <div class="map-style-popover-head">
        <h2 class="map-style-popover-title">Map &amp; imagery</h2>
        <button type="button" id="map-style-close" class="map-style-close" aria-label="Close map and imagery">Close</button>
      </div>
      <fieldset id="basemap-control" class="basemap-control">
        <legend>Map style</legend>
        <label class="basemap-choice"><input type="radio" name="basemap" value="streets" /> Streets</label>
        <label class="basemap-choice"><input type="radio" name="basemap" value="satellite" checked /> Satellite</label>
        <label class="basemap-choice"><input type="radio" name="basemap" value="terrain" title="Roads, contours, and place names." aria-description="Roads, contours, and place names." /> Topo map</label>
      </fieldset>
      <div id="imagery-controls">
        <label for="imagery-year">Imagery year <span id="imagery-year-value">Current</span></label>
        <input id="imagery-year" type="range" min="2014" max="2026" value="2026" aria-valuetext="Current imagery" />
        <span id="imagery-year-ends" class="fine">2014–now</span>
      </div>
      <fieldset id="imagery-overlays" class="overlay-control">
        <legend>Imagery overlays</legend>
        <div id="group-terrain"></div>
        <div id="land-managers-overlay" class="land-managers-overlay">
          <label class="basemap-choice">
            <input type="checkbox" id="land-managers-check" data-layer="${MANAGER_LAYER_ID}" /> Land managers
          </label>
          <div id="land-managers-opacity-row" class="opacity-control" hidden>
            <label for="land-managers-opacity">Opacity <span id="land-managers-opacity-readout" class="opacity-readout">${MANAGER_OVERLAY_DEFAULT_PERCENT}%</span></label>
            <input id="land-managers-opacity" type="range" min="0" max="100" step="1" value="${MANAGER_OVERLAY_DEFAULT_PERCENT}" data-opacity="${MANAGER_LAYER_ID}" data-opacity-default="${MANAGER_OVERLAY_DEFAULT_PERCENT}" aria-valuemin="0" aria-valuemax="100" aria-valuetext="${MANAGER_OVERLAY_DEFAULT_PERCENT}%" />
          </div>
        </div>
        <div id="lidar-overlay-menu" class="lidar-overlay-menu">
          <label class="basemap-choice lidar-menu-toggle">
            <input type="checkbox" id="lidar-overlay-check" /> ${LIDAR_OVERLAY_LABEL}
          </label>
          <div id="lidar-overlay-controls" class="lidar-overlay" hidden>
            <div class="lidar-style" role="group" aria-label="LiDAR overlay style">
              <button type="button" class="header-btn" data-lidar-style="hillshade" aria-pressed="true">${LIDAR_HILLSHADE_LABEL}</button>
              <button type="button" class="header-btn" data-lidar-style="slope" aria-pressed="false">${LIDAR_SLOPE_LABEL}</button>
            </div>
            <div class="opacity-control">
              <label for="lidar-overlay-opacity">Opacity <span id="lidar-overlay-opacity-readout" class="opacity-readout">${LIDAR_OVERLAY_DEFAULT_OPACITY}%</span></label>
              <input id="lidar-overlay-opacity" type="range" min="0" max="100" step="1" value="${LIDAR_OVERLAY_DEFAULT_OPACITY}" aria-valuemin="0" aria-valuemax="100" aria-valuetext="${LIDAR_OVERLAY_DEFAULT_OPACITY}%" />
            </div>
          </div>
        </div>
      </fieldset>
      <fieldset class="terrain-popover-control">
        <legend>3D terrain</legend>
        <label class="basemap-choice"><input type="checkbox" id="terrain-3d-check" /> Show in 3D</label>
        <div class="terrain-popover-slider">
          <label for="terrain-3d-exaggeration-popover">Exaggeration <output id="terrain-3d-value-popover" for="terrain-3d-exaggeration-popover">${formatExaggeration(EXAGGERATION_DEFAULT)}</output></label>
          <input id="terrain-3d-exaggeration-popover" type="range" min="${EXAGGERATION_MIN}" max="${EXAGGERATION_MAX}" step="${EXAGGERATION_STEP}" value="${EXAGGERATION_DEFAULT}" aria-label="Terrain exaggeration" aria-valuetext="${formatExaggeration(EXAGGERATION_DEFAULT)}" disabled />
        </div>
      </fieldset>
    </div>
  </div>`
}

/** Text for the trigger badge: the number of imagery overlays that are on, empty when none. */
export function imageryBadgeText(on: number): string {
  return Number.isFinite(on) && on > 0 ? String(Math.floor(on)) : ''
}

export function imageryBadgeLabel(on: number): string {
  const count = Math.max(0, Math.floor(on))
  return count === 1 ? '1 imagery overlay on' : `${count} imagery overlays on`
}

/** A click that lands outside the control closes the popover. */
export function isOutsideControl(target: unknown, control: { contains(node: never): boolean }): boolean {
  return !control.contains(target as never)
}

export interface MapStylePopover {
  isOpen(): boolean
  open(): void
  close(restoreFocus?: boolean): void
  toggle(): void
  isTerrainOpen(): boolean
  openTerrain(): void
  closeTerrain(restoreFocus?: boolean): void
  toggleTerrain(): void
}

/** Open and close the Map and 3D popovers. Opening one closes the other. Escape and a click outside close whichever is open. */
export function bindMapStylePopover(doc: Document): MapStylePopover | null {
  const control = doc.getElementById('map-style-control')
  const trigger = doc.getElementById(MAP_STYLE_TOGGLE_ID)
  const popover = doc.getElementById(MAP_STYLE_POPOVER_ID)
  const terrainTrigger = doc.getElementById(TERRAIN_3D_TOGGLE_ID)
  const terrainPanel = doc.getElementById(TERRAIN_3D_PANEL_ID)
  if (!control || !trigger || !popover) return null
  const closeButton = doc.getElementById('map-style-close')
  const setMapOpen = (open: boolean) => {
    popover.hidden = !open
    trigger.setAttribute('aria-expanded', open ? 'true' : 'false')
    trigger.classList.toggle('is-active', open)
    control.classList.toggle('is-open', open)
  }
  const setTerrainOpen = (open: boolean) => {
    if (terrainPanel) terrainPanel.hidden = !open
    terrainTrigger?.setAttribute('aria-expanded', open ? 'true' : 'false')
    control.classList.toggle('is-terrain-open', open)
  }
  const handle: MapStylePopover = {
    isOpen: () => !popover.hidden,
    open: () => {
      setTerrainOpen(false)
      setMapOpen(true)
    },
    close: (restoreFocus = false) => {
      const wasOpen = !popover.hidden
      setMapOpen(false)
      if (wasOpen && restoreFocus) (trigger as HTMLElement).focus()
    },
    toggle: () => {
      if (handle.isOpen()) handle.close()
      else handle.open()
    },
    isTerrainOpen: () => Boolean(terrainPanel && !terrainPanel.hidden),
    openTerrain: () => {
      setMapOpen(false)
      setTerrainOpen(true)
    },
    closeTerrain: (restoreFocus = false) => {
      const wasOpen = handle.isTerrainOpen()
      setTerrainOpen(false)
      if (wasOpen && restoreFocus) (terrainTrigger as HTMLElement | null)?.focus()
    },
    toggleTerrain: () => {
      if (handle.isTerrainOpen()) handle.closeTerrain()
      else handle.openTerrain()
    },
  }
  trigger.addEventListener('click', () => handle.toggle())
  terrainTrigger?.addEventListener('click', () => handle.toggleTerrain())
  closeButton?.addEventListener('click', () => handle.close(true))
  doc.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    if (handle.isOpen()) {
      event.preventDefault()
      event.stopImmediatePropagation()
      handle.close(true)
      return
    }
    if (handle.isTerrainOpen()) {
      event.preventDefault()
      event.stopImmediatePropagation()
      handle.closeTerrain(true)
    }
  })
  doc.addEventListener('pointerdown', event => {
    if (!handle.isOpen() && !handle.isTerrainOpen()) return
    if (!isOutsideControl(event.target, control)) return
    if (handle.isOpen()) handle.close()
    if (handle.isTerrainOpen()) handle.closeTerrain()
  })
  return handle
}
