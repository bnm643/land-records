/** Live USGS NWIS stream gages for the current view.
 * Marker size follows the diversion points. The layer stays off until a closer zoom.
 */

import type { ActiveStreamSite } from './usgs'

export const GAUGE_LAYER_ID = 'usgs-gauges'
export const GAUGE_MIN_ZOOM = 7
export const GAUGE_COLOR = '#dc2626'

export function gaugesInView(zoom: number): boolean {
  return Number.isFinite(zoom) && zoom >= GAUGE_MIN_ZOOM
}

export interface ViewBox {
  west: number
  south: number
  east: number
  north: number
}

/** Viewport clipped to the selected state. No overlap means nothing to request. */
export function intersectView(
  view: ViewBox,
  bounds: [[number, number], [number, number]] | null | undefined,
): ViewBox | null {
  let { west, south, east, north } = view
  if (bounds) {
    west = Math.max(west, bounds[0][0])
    south = Math.max(south, bounds[0][1])
    east = Math.min(east, bounds[1][0])
    north = Math.min(north, bounds[1][1])
  }
  if (![west, south, east, north].every(Number.isFinite)) return null
  if (!(west < east) || !(south < north)) return null
  return { west, south, east, north }
}

export function gaugeCollection(sites: ActiveStreamSite[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: sites.map(site => ({
      type: 'Feature',
      id: site.site,
      geometry: { type: 'Point', coordinates: [site.lon, site.lat] },
      properties: { site: site.site, name: site.name, id: site.site },
    })),
  }
}
