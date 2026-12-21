/** Geometry helpers for Smart Feed pin, radius, and drawn watch areas. */

import { circleRing } from './viewportStates'
import type { WatchGeometry } from './smartFeeds'

export type LngLat = [number, number]

/** Indigo fill and amber edge stay distinct from green POUs and cyan selection. */
export const SMART_FEED_FILL = '#4f46e5'
export const SMART_FEED_FILL_ACTIVE = '#4338ca'
export const SMART_FEED_LINE = '#f59e0b'
export const SMART_FEED_LINE_ACTIVE = '#fbbf24'
export const SMART_FEED_CASING = '#1e1b4b'
export const SMART_FEED_PIN = '#d97706'

const EARTH_M = 6371008.8

export function closeRing(points: readonly LngLat[]): LngLat[] {
  if (!points.length) return []
  const ring = points.map(point => [point[0], point[1]] as LngLat)
  const first = ring[0]
  const last = ring[ring.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]])
  return ring
}

export function openRing(ring: readonly LngLat[]): LngLat[] {
  if (ring.length < 2) return ring.map(point => [point[0], point[1]] as LngLat)
  const first = ring[0]
  const last = ring[ring.length - 1]
  const closed = first[0] === last[0] && first[1] === last[1]
  return (closed ? ring.slice(0, -1) : ring).map(point => [point[0], point[1]] as LngLat)
}

function dist2(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return dx * dx + dy * dy
}

function perpendicularDistance(
  point: { x: number; y: number },
  start: { x: number; y: number },
  end: { x: number; y: number },
): number {
  const dx = end.x - start.x
  const dy = end.y - start.y
  if (dx === 0 && dy === 0) return Math.sqrt(dist2(point, start))
  const t = ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy)
  const proj = { x: start.x + t * dx, y: start.y + t * dy }
  return Math.sqrt(dist2(point, proj))
}

/** Ramer–Douglas–Peucker on already projected points. */
export function douglasPeucker<T extends { x: number; y: number }>(points: readonly T[], epsilon: number): T[] {
  if (points.length <= 2) return points.slice()
  let maxDist = 0
  let index = 0
  const last = points.length - 1
  for (let i = 1; i < last; i++) {
    const dist = perpendicularDistance(points[i], points[0], points[last])
    if (dist > maxDist) {
      index = i
      maxDist = dist
    }
  }
  if (maxDist <= epsilon) return [points[0], points[last]]
  const left = douglasPeucker(points.slice(0, index + 1), epsilon)
  const right = douglasPeucker(points.slice(index), epsilon)
  return left.slice(0, -1).concat(right)
}

export function simplifyLngLat(
  points: readonly LngLat[],
  project: (point: LngLat) => { x: number; y: number },
  epsilonPx = 2.4,
): LngLat[] {
  if (points.length <= 2) return points.map(point => [point[0], point[1]] as LngLat)
  const projected = points.map(point => ({ ...project(point), lng: point[0], lat: point[1] }))
  return douglasPeucker(projected, epsilonPx).map(point => [point.lng, point.lat] as LngLat)
}

export function strokePixelLength(
  points: readonly LngLat[],
  project: (point: LngLat) => { x: number; y: number },
): number {
  let length = 0
  for (let i = 1; i < points.length; i++) {
    const a = project(points[i - 1])
    const b = project(points[i])
    length += Math.hypot(b.x - a.x, b.y - a.y)
  }
  return length
}

export function ringAreaSqMeters(ring: readonly LngLat[]): number {
  const open = openRing(ring)
  if (open.length < 3) return 0
  let total = 0
  for (let i = 0; i < open.length; i++) {
    const [lng1, lat1] = open[i]
    const [lng2, lat2] = open[(i + 1) % open.length]
    total += ((lng2 - lng1) * Math.PI / 180)
      * (2 + Math.sin(lat1 * Math.PI / 180) + Math.sin(lat2 * Math.PI / 180))
  }
  return Math.abs(total * EARTH_M * EARTH_M / 2)
}

export function geometryAreaSqMeters(geometry: WatchGeometry): number {
  if (geometry.kind === 'radius') {
    const ring = circleRing(geometry.lng, geometry.lat, geometry.miles, 64)
    return ringAreaSqMeters(ring)
  }
  if (geometry.kind === 'polygon') return ringAreaSqMeters(geometry.ring)
  return shapeAreaSqMeters(geometry.geometry)
}

export function shapeAreaSqMeters(geometry: { type?: string; coordinates?: unknown } | null | undefined): number {
  if (!geometry) return 0
  if (geometry.type === 'Polygon') {
    const rings = geometry.coordinates as LngLat[][]
    return ringAreaSqMeters(rings?.[0] || [])
  }
  if (geometry.type === 'MultiPolygon') {
    const polys = geometry.coordinates as LngLat[][][]
    return (polys || []).reduce((sum, poly) => sum + ringAreaSqMeters(poly?.[0] || []), 0)
  }
  return 0
}

export function formatWatchArea(sqMeters: number): string {
  if (!Number.isFinite(sqMeters) || sqMeters <= 0) return ''
  const acres = sqMeters / 4046.8564224
  const sqMi = sqMeters / 2_589_988.110336
  if (sqMi >= 10) return `${sqMi.toFixed(sqMi >= 100 ? 0 : 1)} sq mi`
  if (acres >= 10) return `${Math.round(acres).toLocaleString('en-US')} acres`
  return `${acres.toFixed(1)} acres`
}

export function watchAreaLabel(geometry: WatchGeometry | null): string {
  if (!geometry) return ''
  return formatWatchArea(geometryAreaSqMeters(geometry))
}

export function radiusFeature(lat: number, lng: number, miles: number, properties: Record<string, unknown> = {}): GeoJSON.Feature {
  return {
    type: 'Feature',
    properties,
    geometry: { type: 'Polygon', coordinates: [circleRing(lng, lat, miles)] },
  }
}

export function smartFeedPinSvg(): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 42" width="32" height="42" aria-hidden="true">` +
    `<path d="M16 40.2C16 40.2 4.15 26.9 4.15 16.15 4.15 9.15 9.45 3.55 16 3.55s11.85 5.6 11.85 12.6C27.85 26.9 16 40.2 16 40.2z" fill="${SMART_FEED_PIN}" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>` +
    `<circle cx="16" cy="15.6" r="5.4" fill="#ffffff"/>` +
    `</svg>`
  )
}
