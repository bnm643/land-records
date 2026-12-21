/** Floating Map & 3D control on the map canvas.
 *
 * One cluster under My location holds a Map button, the quick 3D button, and a
 * popover with the map style, the imagery year, the imagery overlays, and 3D
 * terrain. The left sidebar keeps data layers only. The popover elements keep
 * the ids the rest of the app already reads (basemap radios, imagery slider,
 * the terrain overlay host), so share links and persistence are unchanged.
 */

import { labelsButtonHtml } from './referenceLabels'
import {
  EXAGGERATION_DEFAULT,
  EXAGGERATION_MAX,
  EXAGGERATION_MIN,
  EXAGGERATION_STEP,
  formatExaggeration,
  terrainControlsHtml,
} from './terrain3d'

export const MAP_STYLE_TOGGLE_ID = 'map-style-toggle'
export const MAP_STYLE_POPOVER_ID = 'map-style-popover'
export const MAP_STYLE_BADGE_ID = 'map-style-badge'

export function mapControlHtml(): string {
  return `<div class="map-style-control" id="map-style-control">
    <div class="map-style-row">
      <button type="button" id="${MAP_STYLE_TOGGLE_ID}" class="map-fab map-style-toggle" aria-haspopup="dialog" aria-expanded="false" aria-controls="${MAP_STYLE_POPOVER_ID}" title="Map style, imagery, and 3D terrain">Map<span id="${MAP_STYLE_BADGE_ID}" class="fab-badge" data-group-count="imagery" hidden></span></button>
      ${labelsButtonHtml()}
      ${terrainControlsHtml()}
    </div>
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
        <label class="basemap-choice"><input type="radio" name="basemap" value="managers" /> Land managers</label>
      </fieldset>
      <div id="imagery-controls">
        <label for="imagery-year">Imagery year <span id="imagery-year-value">Current</span></label>
        <input id="imagery-year" type="range" min="2014" max="2026" value="2026" aria-valuetext="Current imagery" />
        <span id="imagery-year-ends" class="fine">2014–now</span>
      </div>
      <fieldset id="imagery-overlays" class="overlay-control" hidden>
        <legend>Imagery overlays</legend>
        <div id="group-terrain"></div>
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
}

/** Open and close the popover: the Map button toggles it, Escape and a click outside close it. */
export function bindMapStylePopover(doc: Document): MapStylePopover | null {
  const control = doc.getElementById('map-style-control')
  const trigger = doc.getElementById(MAP_STYLE_TOGGLE_ID)
  const popover = doc.getElementById(MAP_STYLE_POPOVER_ID)
  if (!control || !trigger || !popover) return null
  const closeButton = doc.getElementById('map-style-close')
  const setOpen = (open: boolean) => {
    popover.hidden = !open
    trigger.setAttribute('aria-expanded', open ? 'true' : 'false')
    trigger.classList.toggle('is-active', open)
    control.classList.toggle('is-open', open)
  }
  const handle: MapStylePopover = {
    isOpen: () => !popover.hidden,
    open: () => setOpen(true),
    close: (restoreFocus = false) => {
      const wasOpen = !popover.hidden
      setOpen(false)
      if (wasOpen && restoreFocus) (trigger as HTMLElement).focus()
    },
    toggle: () => setOpen(!handle.isOpen()),
  }
  trigger.addEventListener('click', () => handle.toggle())
  closeButton?.addEventListener('click', () => handle.close(true))
  doc.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !handle.isOpen()) return
    event.preventDefault()
    event.stopImmediatePropagation()
    handle.close(true)
  })
  doc.addEventListener('pointerdown', event => {
    if (handle.isOpen() && isOutsideControl(event.target, control)) handle.close()
  })
  return handle
}
