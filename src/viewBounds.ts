/** Bounds used to size viewport data queries.
 *
 * map.getBounds() follows the pitched camera out to the horizon. At a steep
 * pitch that rectangle can span hundreds of miles, and every viewport layer
 * (parcels, PLSS, public land, wildlife, infrastructure) would then request and
 * parse that whole area. A flat footprint around the map center, sized from the
 * canvas and zoom, bounds the request no matter how the camera is tilted.
 */
export interface LngLatBoundsBox {
  west: number
  south: number
  east: number
  north: number
}

const EARTH_CIRCUMFERENCE_M = 40075016.686
const METERS_PER_DEGREE_LAT = 111320
const MAX_LAT = 85

export interface FlatBoundsInput {
  center: { lng: number; lat: number }
  zoom: number
  width: number
  height: number
  pitch: number
  /** The bounds the map reports for its camera. */
  reported: LngLatBoundsBox
}

/** Flat footprint: a square that holds the canvas at any bearing. */
export function flatFootprint(input: Omit<FlatBoundsInput, 'pitch' | 'reported'>): LngLatBoundsBox | null {
  const { center, zoom, width, height } = input
  if (![center.lng, center.lat, zoom, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null
  const lat = Math.max(-MAX_LAT, Math.min(MAX_LAT, center.lat))
  const metersPerPixel = (EARTH_CIRCUMFERENCE_M * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom)
  const halfMeters = (Math.hypot(width, height) / 2) * metersPerPixel
  const dLat = halfMeters / METERS_PER_DEGREE_LAT
  const dLng = halfMeters / (METERS_PER_DEGREE_LAT * Math.max(Math.cos((lat * Math.PI) / 180), 0.01))
  return {
    west: center.lng - dLng,
    east: center.lng + dLng,
    south: Math.max(-90, center.lat - dLat),
    north: Math.min(90, center.lat + dLat),
  }
}

/** Reported bounds when the map is flat; the flat footprint once it is tilted. */
export function queryBounds(input: FlatBoundsInput): LngLatBoundsBox {
  if (!(input.pitch > 0.5)) return input.reported
  const flat = flatFootprint(input)
  if (!flat) return input.reported
  return {
    west: Math.max(flat.west, input.reported.west),
    east: Math.min(flat.east, input.reported.east),
    south: Math.max(flat.south, input.reported.south),
    north: Math.min(flat.north, input.reported.north),
  }
}
