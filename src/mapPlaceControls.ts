/** My location, Labels, Weather, and Fetch LiDAR, stacked under zoom in the top-right map controls. */

import { labelsButtonHtml } from './referenceLabels'
import { LIDAR_BUTTON } from './lidar'

export const LOCATE_BUTTON_ID = 'locate-me'
export const WEATHER_BUTTON_ID = 'weather-toggle'
export const LIDAR_BUTTON_ID = 'lidar-toggle'

export function locateButtonHtml(): string {
  return `<button type="button" id="${LOCATE_BUTTON_ID}" class="map-ctrl-icon" title="My location" aria-label="My location" aria-describedby="locate-status">
    <svg viewBox="0 0 29 29" width="18" height="18" aria-hidden="true" focusable="false">
      <circle cx="14.5" cy="14.5" r="5.2" fill="none" stroke="currentColor" stroke-width="1.8"/>
      <circle cx="14.5" cy="14.5" r="1.7" fill="currentColor"/>
      <path d="M14.5 4.2v3.2M14.5 21.6v3.2M4.2 14.5h3.2M21.6 14.5h3.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    </svg>
  </button>`
}

export function weatherButtonHtml(): string {
  return `<button type="button" id="${WEATHER_BUTTON_ID}" class="map-ctrl-icon weather-toggle" aria-pressed="false" title="Weather / Live Radar" aria-label="Weather / Live Radar">
    <svg viewBox="0 0 29 29" width="18" height="18" aria-hidden="true" focusable="false">
      <path d="M8.2 18.8c-2.2 0-4-1.7-4-3.8 0-1.9 1.4-3.5 3.3-3.8.5-2.5 2.7-4.4 5.4-4.4 2.2 0 4.1 1.3 5 3.2.4-.1.8-.2 1.3-.2 2.3 0 4.1 1.8 4.1 4 0 2.2-1.8 4-4.1 4H8.2z" fill="currentColor"/>
      <path d="M11.2 21.4v2.2M14.5 21.2v3M17.8 21.4v2.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    </svg>
  </button>`
}

export function lidarButtonHtml(): string {
  return `<button type="button" id="${LIDAR_BUTTON_ID}" class="map-ctrl-icon lidar-toggle" aria-pressed="false" title="${LIDAR_BUTTON}" aria-label="${LIDAR_BUTTON}">
    <svg viewBox="0 0 29 29" width="18" height="18" aria-hidden="true" focusable="false">
      <path d="M5.2 20.8 11 9.6l3.4 5.2 2.3-3.4 7.1 9.4H5.2z" fill="currentColor"/>
      <path d="M8.4 20.8h12.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    </svg>
  </button>`
}

export class PlaceControls {
  private container: HTMLElement | null = null

  onAdd(): HTMLElement {
    const container = document.createElement('div')
    container.className = 'maplibregl-ctrl maplibregl-ctrl-group map-place-controls'
    container.innerHTML = `${locateButtonHtml()}${labelsButtonHtml()}${weatherButtonHtml()}${lidarButtonHtml()}`
    this.container = container
    return container
  }

  onRemove(): void {
    this.container?.remove()
    this.container = null
  }
}
