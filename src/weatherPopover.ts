/** Compact Weather popover on the right-side map controls. */

import {
  ALERTS_LAYER_ID,
  GOES_CLOUDS_LAYER_ID,
  RADAR_LAYER_ID,
  SNOW_DEPTH_LAYER_ID,
  SNOW_SWE_LAYER_ID,
  WIND_LAYER_ID,
} from './weather'

export const WEATHER_POPOVER_ID = 'weather-popover'
export const WEATHER_POPOVER_CLOSE_ID = 'weather-popover-close'
export const WEATHER_RADAR_TOGGLE_ID = 'weather-radar-toggle'
export const WEATHER_CLOUDS_TOGGLE_ID = 'weather-clouds-toggle'
export const WEATHER_ALERTS_TOGGLE_ID = 'weather-alerts-toggle'
export const WEATHER_WIND_TOGGLE_ID = 'weather-wind-toggle'
export const WEATHER_SNOW_TOGGLE_ID = 'weather-snow-toggle'
export const WEATHER_SWE_TOGGLE_ID = 'weather-swe-toggle'

export const WEATHER_POPOVER_TOGGLES: Array<{ id: string; layerId: string; label: string }> = [
  { id: WEATHER_RADAR_TOGGLE_ID, layerId: RADAR_LAYER_ID, label: 'Radar' },
  { id: WEATHER_CLOUDS_TOGGLE_ID, layerId: GOES_CLOUDS_LAYER_ID, label: 'Clouds' },
  { id: WEATHER_ALERTS_TOGGLE_ID, layerId: ALERTS_LAYER_ID, label: 'Warnings' },
  { id: WEATHER_WIND_TOGGLE_ID, layerId: WIND_LAYER_ID, label: 'Wind' },
  { id: WEATHER_SNOW_TOGGLE_ID, layerId: SNOW_DEPTH_LAYER_ID, label: 'Snow depth (live)' },
  { id: WEATHER_SWE_TOGGLE_ID, layerId: SNOW_SWE_LAYER_ID, label: 'Snow water equivalent (SWE)' },
]

export function weatherPopoverHtml(): string {
  const rows = WEATHER_POPOVER_TOGGLES.map(row =>
    `<label class="weather-choice"><input type="checkbox" id="${row.id}" data-weather-layer="${row.layerId}" /> ${row.label}</label>`,
  ).join('')
  return `<div id="${WEATHER_POPOVER_ID}" class="weather-popover" role="dialog" aria-label="Weather" hidden>
    <div class="weather-popover-head">
      <h2 class="weather-popover-title">Weather</h2>
      <button type="button" id="${WEATHER_POPOVER_CLOSE_ID}" class="weather-popover-close" aria-label="Close weather">Close</button>
    </div>
    <div class="weather-popover-body">${rows}</div>
    <div id="weather-snow-opacity" class="opacity-control" hidden>
      <label for="opacity-${SNOW_DEPTH_LAYER_ID}">Snow depth opacity <span class="opacity-readout">62%</span></label>
      <input id="opacity-${SNOW_DEPTH_LAYER_ID}" type="range" min="0" max="100" step="1" value="62" data-opacity="${SNOW_DEPTH_LAYER_ID}" data-opacity-default="62" aria-valuemin="0" aria-valuemax="100" aria-valuetext="62%" />
    </div>
    <div id="weather-swe-opacity" class="opacity-control" hidden>
      <label for="opacity-${SNOW_SWE_LAYER_ID}">SWE opacity <span class="opacity-readout">62%</span></label>
      <input id="opacity-${SNOW_SWE_LAYER_ID}" type="range" min="0" max="100" step="1" value="62" data-opacity="${SNOW_SWE_LAYER_ID}" data-opacity-default="62" aria-valuemin="0" aria-valuemax="100" aria-valuetext="62%" />
    </div>
  </div>`
}

export interface WeatherPopover {
  isOpen(): boolean
  open(): void
  close(restoreFocus?: boolean): void
  toggle(): void
}

export function bindWeatherPopover(doc: Document, triggerId: string): WeatherPopover | null {
  const trigger = doc.getElementById(triggerId)
  const popover = doc.getElementById(WEATHER_POPOVER_ID)
  if (!trigger || !popover) return null
  const closeButton = doc.getElementById(WEATHER_POPOVER_CLOSE_ID)
  const setOpen = (open: boolean) => {
    popover.hidden = !open
    trigger.setAttribute('aria-expanded', open ? 'true' : 'false')
    trigger.classList.toggle('is-open', open)
  }
  const handle: WeatherPopover = {
    isOpen: () => !popover.hidden,
    open: () => setOpen(true),
    close: (restoreFocus = false) => {
      const wasOpen = !popover.hidden
      setOpen(false)
      if (wasOpen && restoreFocus) (trigger as HTMLElement).focus()
    },
    toggle: () => {
      if (handle.isOpen()) handle.close()
      else handle.open()
    },
  }
  trigger.setAttribute('aria-haspopup', 'dialog')
  trigger.setAttribute('aria-expanded', 'false')
  trigger.setAttribute('aria-controls', WEATHER_POPOVER_ID)
  trigger.addEventListener('click', () => handle.toggle())
  closeButton?.addEventListener('click', () => handle.close(true))
  doc.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !handle.isOpen()) return
    event.preventDefault()
    handle.close(true)
  })
  doc.addEventListener('pointerdown', event => {
    if (!handle.isOpen()) return
    const target = event.target as Node | null
    if (!target) return
    if (popover.contains(target) || trigger.contains(target)) return
    handle.close()
  })
  return handle
}
