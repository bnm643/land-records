/** Always-visible north compass for the public map.
 *
 * The needle follows map bearing. A click resets bearing and pitch to north-up.
 */

export const COMPASS_CONTROL_ID = 'map-compass'

export interface CompassMap {
  getBearing(): number
  resetNorthPitch?(options?: { duration?: number }): unknown
  easeTo(options: { bearing: number; pitch: number; duration?: number }): unknown
  on(type: 'rotate' | 'pitch', listener: () => void): unknown
  off(type: 'rotate' | 'pitch', listener: () => void): unknown
}

/** CSS transform that keeps the red north needle pointing at true north. */
export function compassNeedleTransform(bearing: number): string {
  const deg = Number.isFinite(bearing) ? -bearing : 0
  return `rotate(${deg}deg)`
}

export function resetMapNorth(map: CompassMap): void {
  if (typeof map.resetNorthPitch === 'function') {
    map.resetNorthPitch()
    return
  }
  map.easeTo({ bearing: 0, pitch: 0 })
}

export function compassButtonHtml(): string {
  return `<button type="button" id="${COMPASS_CONTROL_ID}" class="map-compass-btn" title="Reset north" aria-label="Reset map to north">
    <span class="map-compass-dial" aria-hidden="true">
      <svg class="map-compass-needle" viewBox="0 0 29 29" width="29" height="29" focusable="false">
        <polygon class="map-compass-north" points="14.5,3.2 18.1,15.4 14.5,13.4 10.9,15.4"></polygon>
        <polygon class="map-compass-south" points="14.5,25.8 10.9,13.6 14.5,15.6 18.1,13.6"></polygon>
      </svg>
      <span class="map-compass-n">N</span>
    </span>
  </button>`
}

export class CompassControl {
  private map: CompassMap | null = null
  private container: HTMLElement | null = null
  private dial: HTMLElement | null = null
  private readonly onRotate = () => this.sync()

  onAdd(map: CompassMap): HTMLElement {
    this.map = map
    const container = document.createElement('div')
    container.className = 'maplibregl-ctrl maplibregl-ctrl-group map-compass'
    container.innerHTML = compassButtonHtml()
    this.container = container
    this.dial = container.querySelector('.map-compass-dial')
    container.querySelector('button')?.addEventListener('click', event => {
      event.preventDefault()
      event.stopPropagation()
      if (this.map) resetMapNorth(this.map)
    })
    map.on('rotate', this.onRotate)
    map.on('pitch', this.onRotate)
    this.sync()
    return container
  }

  onRemove(): void {
    this.map?.off('rotate', this.onRotate)
    this.map?.off('pitch', this.onRotate)
    this.container?.remove()
    this.container = null
    this.dial = null
    this.map = null
  }

  sync(): void {
    if (!this.dial || !this.map) return
    this.dial.style.transform = compassNeedleTransform(this.map.getBearing())
  }
}
