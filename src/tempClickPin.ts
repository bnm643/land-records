/**
 * Temporary map pin for a What's here click. Saved pins live in the Field tools
 * waypoint list (`land-records-waypoints`); this module never writes that store.
 */

import { formatCoords, validLatLng } from './waypoints'

export const TEMP_CLICK_PIN_SAVED = 'Saved pin'

export interface TempClickPin {
  lat: number
  lng: number
  savedId: string | null
}

export interface TempPinNameHints {
  lat: number
  lng: number
  owner?: string | null
  road?: string | null
  place?: string | null
}

const COORD_PLACE = /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/

function usableName(value: string | null | undefined): string | null {
  const text = value?.trim() || ''
  if (!text) return null
  if (COORD_PLACE.test(text)) return null
  if (/^what's here$/i.test(text)) return null
  return text.slice(0, 120)
}

/** Drop or move the temporary pin. A new click always starts unsaved. */
export function placeTempClickPin(lat: number, lng: number): TempClickPin | null {
  const coords = validLatLng(lat, lng)
  if (!coords) return null
  return { lat: coords.lat, lng: coords.lng, savedId: null }
}

export function markTempClickPinSaved(pin: TempClickPin, waypointId: string): TempClickPin {
  return { ...pin, savedId: waypointId }
}

/**
 * Closing What's here removes the temporary pin. A saved waypoint stays on the
 * map through Field tools; the temporary marker itself is always cleared.
 */
export function clearTempClickPin(_pin: TempClickPin | null): null {
  return null
}

export function defaultTempPinTitle(hints: TempPinNameHints): string {
  return usableName(hints.owner)
    || usableName(hints.road)
    || usableName(hints.place)
    || formatCoords(hints.lat, hints.lng)
}

export function tempClickPinSvg(): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 48" width="36" height="48" aria-hidden="true">` +
    `<path d="M18 46.2C18 46.2 4.4 30.4 4.4 18.2 4.4 10.4 10.5 4.2 18 4.2s13.6 6.2 13.6 14c0 12.2-13.6 28-13.6 28z" fill="#0f172a"/>` +
    `<path d="M18 43.4C18 43.4 6.6 29.2 6.6 18.2 6.6 11.7 11.7 6.4 18 6.4s11.4 5.3 11.4 11.8c0 11-11.4 25.2-11.4 25.2z" fill="#f59e0b" stroke="#fff7ed" stroke-width="1.6"/>` +
    `<circle cx="18" cy="18" r="6.4" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.5"/>` +
    `<circle cx="18" cy="18" r="2.3" fill="#ffffff"/>` +
    `</svg>`
  )
}

export function tempClickPinElement(): HTMLDivElement {
  const root = document.createElement('div')
  root.className = 'temp-click-pin'
  root.dataset.field = 'temp-click-pin'
  root.setAttribute('aria-hidden', 'true')
  const pulse = document.createElement('span')
  pulse.className = 'temp-click-pin-pulse'
  root.append(pulse)
  root.insertAdjacentHTML('beforeend', tempClickPinSvg())
  return root
}
