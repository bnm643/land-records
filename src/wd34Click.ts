/** When a click should show Idaho Water District 34 published accounting. */

export function basinIsWd34(value: unknown): boolean {
  if (typeof value === 'number') return value === 34
  if (typeof value === 'string' && value.trim() !== '') return Number(value) === 34
  return false
}

export function rightIsWd34(value: unknown): boolean {
  if (value == null) return false
  return /^34-/.test(String(value).trim().toUpperCase())
}

export function showsWd34Accounting(input: {
  insideWd34: boolean
  basin?: unknown
  wr?: unknown
}): boolean {
  return input.insideWd34 || basinIsWd34(input.basin) || rightIsWd34(input.wr)
}

function ringContains(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = Number(ring[i]?.[0])
    const yi = Number(ring[i]?.[1])
    const xj = Number(ring[j]?.[0])
    const yj = Number(ring[j]?.[1])
    if (![xi, yi, xj, yj].every(Number.isFinite)) continue
    const intersect = ((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi)
    if (intersect) inside = !inside
  }
  return inside
}

export function polygonContains(
  lon: number,
  lat: number,
  geometry: { type?: string; coordinates?: unknown } | null | undefined,
): boolean {
  if (!geometry || !Number.isFinite(lon) || !Number.isFinite(lat)) return false
  if (geometry.type === 'Polygon') {
    const rings = geometry.coordinates as number[][][]
    return ringContains(lon, lat, rings?.[0] || [])
  }
  if (geometry.type === 'MultiPolygon') {
    return ((geometry.coordinates as number[][][][]) || []).some(poly => ringContains(lon, lat, poly?.[0] || []))
  }
  return false
}
