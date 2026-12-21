/** Geometry helpers for point-in-polygon and distance matching. */

export type Position = [number, number] | number[]

export interface GeoJsonGeometry {
  type: string
  coordinates?: unknown
  geometries?: GeoJsonGeometry[]
}

const EARTH_M = 6371008.8

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180
}

export function haversineMeters(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(a)))
}

function asPair(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length < 2) return null
  const lon = Number(value[0])
  const lat = Number(value[1])
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null
  return [lon, lat]
}

export function ringContains(lon: number, lat: number, ring: unknown): boolean {
  if (!Array.isArray(ring) || ring.length < 3) return false
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = asPair(ring[i])
    const b = asPair(ring[j])
    if (!a || !b) continue
    const intersect =
      (a[1] > lat) !== (b[1] > lat) &&
      lon < ((b[0] - a[0]) * (lat - a[1])) / ((b[1] - a[1]) || 1e-12) + a[0]
    if (intersect) inside = !inside
  }
  return inside
}

export function polygonContains(lon: number, lat: number, rings: unknown): boolean {
  if (!Array.isArray(rings) || !rings.length) return false
  if (!ringContains(lon, lat, rings[0])) return false
  for (let i = 1; i < rings.length; i++) {
    if (ringContains(lon, lat, rings[i])) return false
  }
  return true
}

export function geometryContains(lon: number, lat: number, geometry: GeoJsonGeometry | null | undefined): boolean {
  if (!geometry) return false
  if (geometry.type === 'Polygon') return polygonContains(lon, lat, geometry.coordinates)
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    return geometry.coordinates.some(poly => polygonContains(lon, lat, poly))
  }
  if (geometry.type === 'GeometryCollection' && Array.isArray(geometry.geometries)) {
    return geometry.geometries.some(part => geometryContains(lon, lat, part))
  }
  return false
}

function distToSegmentMeters(
  lon: number,
  lat: number,
  a: [number, number],
  b: [number, number],
): number {
  const ax = a[0]
  const ay = a[1]
  const bx = b[0]
  const by = b[1]
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  let t = 0
  if (len2 > 0) t = Math.max(0, Math.min(1, ((lon - ax) * dx + (lat - ay) * dy) / len2))
  return haversineMeters(lon, lat, ax + t * dx, ay + t * dy)
}

function minDistanceToLine(lon: number, lat: number, line: unknown): number {
  if (!Array.isArray(line) || line.length === 0) return Infinity
  if (line.length === 1) {
    const p = asPair(line[0])
    return p ? haversineMeters(lon, lat, p[0], p[1]) : Infinity
  }
  let min = Infinity
  for (let i = 1; i < line.length; i++) {
    const a = asPair(line[i - 1])
    const b = asPair(line[i])
    if (!a || !b) continue
    min = Math.min(min, distToSegmentMeters(lon, lat, a, b))
  }
  return min
}

export function distanceToGeometryMeters(
  lon: number,
  lat: number,
  geometry: GeoJsonGeometry | null | undefined,
): number {
  if (!geometry) return Infinity
  if (geometry.type === 'Point') {
    const p = asPair(geometry.coordinates)
    return p ? haversineMeters(lon, lat, p[0], p[1]) : Infinity
  }
  if (geometry.type === 'MultiPoint' && Array.isArray(geometry.coordinates)) {
    let min = Infinity
    for (const c of geometry.coordinates) {
      const p = asPair(c)
      if (p) min = Math.min(min, haversineMeters(lon, lat, p[0], p[1]))
    }
    return min
  }
  if (geometry.type === 'LineString') return minDistanceToLine(lon, lat, geometry.coordinates)
  if (geometry.type === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
    let min = Infinity
    for (const line of geometry.coordinates) min = Math.min(min, minDistanceToLine(lon, lat, line))
    return min
  }
  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    if (polygonContains(lon, lat, geometry.coordinates)) return 0
    return minDistanceToLine(lon, lat, geometry.coordinates[0])
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    let min = Infinity
    for (const poly of geometry.coordinates) {
      if (polygonContains(lon, lat, poly)) return 0
      if (Array.isArray(poly)) min = Math.min(min, minDistanceToLine(lon, lat, poly[0]))
    }
    return min
  }
  if (geometry.type === 'GeometryCollection' && Array.isArray(geometry.geometries)) {
    let min = Infinity
    for (const part of geometry.geometries) min = Math.min(min, distanceToGeometryMeters(lon, lat, part))
    return min
  }
  return Infinity
}

export function isPolygonal(geometry: GeoJsonGeometry | null | undefined): boolean {
  if (!geometry) return false
  if (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon') return true
  if (geometry.type === 'GeometryCollection' && Array.isArray(geometry.geometries)) {
    return geometry.geometries.some(isPolygonal)
  }
  return false
}

/** Polygons match by containment. Points and lines match by distance. */
export function featureMatchesPoint(
  lon: number,
  lat: number,
  geometry: GeoJsonGeometry | null | undefined,
  radiusM: number,
): { match: boolean; distanceM: number | null } {
  if (!geometry) return { match: false, distanceM: null }
  if (isPolygonal(geometry)) {
    const inside = geometryContains(lon, lat, geometry)
    return { match: inside, distanceM: inside ? 0 : distanceToGeometryMeters(lon, lat, geometry) }
  }
  const distanceM = distanceToGeometryMeters(lon, lat, geometry)
  return { match: distanceM <= radiusM, distanceM: Number.isFinite(distanceM) ? distanceM : null }
}

export function lonLatToTile(lon: number, lat: number, zoom: number): { z: number; x: number; y: number } {
  const z = Math.max(0, Math.min(22, Math.floor(zoom)))
  const n = 2 ** z
  const x = Math.min(n - 1, Math.max(0, Math.floor(((lon + 180) / 360) * n)))
  const latRad = toRad(Math.max(-85.05112878, Math.min(85.05112878, lat)))
  const y = Math.min(
    n - 1,
    Math.max(0, Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n)),
  )
  return { z, x, y }
}

export function tilesCoveringRadius(
  lon: number,
  lat: number,
  zoom: number,
  radiusM: number,
  maxTiles = 4,
): Array<{ z: number; x: number; y: number }> {
  const dLat = radiusM / 111_320
  const dLon = radiusM / (111_320 * Math.max(0.2, Math.cos(toRad(lat))))
  const corners = [
    lonLatToTile(lon - dLon, lat - dLat, zoom),
    lonLatToTile(lon - dLon, lat + dLat, zoom),
    lonLatToTile(lon + dLon, lat - dLat, zoom),
    lonLatToTile(lon + dLon, lat + dLat, zoom),
    lonLatToTile(lon, lat, zoom),
  ]
  const z = corners[0].z
  const xs = corners.map(c => c.x)
  const ys = corners.map(c => c.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const tiles: Array<{ z: number; x: number; y: number }> = []
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= maxY; y++) tiles.push({ z, x, y })
  }
  return tiles.slice(0, maxTiles)
}

export function bboxOfGeometry(geometry: GeoJsonGeometry | null | undefined): [number, number, number, number] | null {
  if (!geometry) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const walk = (value: unknown) => {
    if (!Array.isArray(value) || value.length === 0) return
    if (typeof value[0] === 'number') {
      const p = asPair(value)
      if (!p) return
      minX = Math.min(minX, p[0])
      minY = Math.min(minY, p[1])
      maxX = Math.max(maxX, p[0])
      maxY = Math.max(maxY, p[1])
      return
    }
    for (const child of value) walk(child)
  }
  if (geometry.coordinates) walk(geometry.coordinates)
  if (geometry.geometries) {
    for (const part of geometry.geometries) {
      const box = bboxOfGeometry(part)
      if (!box) continue
      minX = Math.min(minX, box[0])
      minY = Math.min(minY, box[1])
      maxX = Math.max(maxX, box[2])
      maxY = Math.max(maxY, box[3])
    }
  }
  if (!Number.isFinite(minX)) return null
  return [minX, minY, maxX, maxY]
}

export function pointInBbox(lon: number, lat: number, bbox: [number, number, number, number], pad = 0): boolean {
  return lon >= bbox[0] - pad && lon <= bbox[2] + pad && lat >= bbox[1] - pad && lat <= bbox[3] + pad
}

export function bboxesIntersect(
  a: [number, number, number, number],
  b: [number, number, number, number],
): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]
}
