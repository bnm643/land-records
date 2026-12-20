import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap, Marker } from 'maplibre-gl'
import { waypointPinSvg } from './waypointIcons'
import { categoryDef, type Waypoint } from './waypoints'

/** Keep one HTML marker per visible waypoint. Pins the caller omits are removed. */
export function syncWaypointMarkers(
  map: MlMap,
  waypoints: readonly Waypoint[],
  selectedId: string | null,
  markers: Map<string, Marker>,
  onSelect: (id: string) => void,
): void {
  const visible = new Set(waypoints.map(wp => wp.id))
  for (const [id, marker] of markers) {
    if (visible.has(id)) continue
    marker.remove()
    markers.delete(id)
  }
  for (const wp of waypoints) {
    let marker = markers.get(wp.id)
    if (!marker) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'waypoint-marker'
      const choose = (event: Event) => {
        event.preventDefault()
        event.stopPropagation()
        const id = button.dataset.waypointId
        if (id) onSelect(id)
      }
      button.addEventListener('click', choose)
      button.addEventListener('contextmenu', choose)
      marker = new maplibregl.Marker({ element: button, anchor: 'bottom' })
      marker.setLngLat([wp.lng, wp.lat]).addTo(map)
      markers.set(wp.id, marker)
    }
    const button = marker.getElement()
    const label = `${categoryDef(wp.category).label}: ${wp.title}`
    button.dataset.waypointId = wp.id
    button.dataset.category = wp.category
    button.dataset.color = wp.color
    button.classList.toggle('is-selected', wp.id === selectedId)
    button.setAttribute('aria-label', label)
    button.title = wp.title
    button.innerHTML = waypointPinSvg(wp.category, wp.color, wp.id === selectedId)
    button.style.zIndex = wp.id === selectedId ? '4' : '1'
    marker.setLngLat([wp.lng, wp.lat])
  }
}
