/** My location and Labels, stacked under zoom in the top-right map controls. */

import { labelsButtonHtml } from './referenceLabels'

export const LOCATE_BUTTON_ID = 'locate-me'

export function locateButtonHtml(): string {
  return `<button type="button" id="${LOCATE_BUTTON_ID}" class="map-ctrl-icon" title="My location" aria-label="My location" aria-describedby="locate-status">
    <svg viewBox="0 0 29 29" width="18" height="18" aria-hidden="true" focusable="false">
      <circle cx="14.5" cy="14.5" r="5.2" fill="none" stroke="currentColor" stroke-width="1.8"/>
      <circle cx="14.5" cy="14.5" r="1.7" fill="currentColor"/>
      <path d="M14.5 4.2v3.2M14.5 21.6v3.2M4.2 14.5h3.2M21.6 14.5h3.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    </svg>
  </button>`
}

export class PlaceControls {
  private container: HTMLElement | null = null

  onAdd(): HTMLElement {
    const container = document.createElement('div')
    container.className = 'maplibregl-ctrl maplibregl-ctrl-group map-place-controls'
    container.innerHTML = `${locateButtonHtml()}${labelsButtonHtml()}`
    this.container = container
    return container
  }

  onRemove(): void {
    this.container?.remove()
    this.container = null
  }
}
