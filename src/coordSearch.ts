/** Parse a pasted latitude and longitude from the unified search box. */

export interface CoordHit {
  lat: number
  lon: number
}

const PAIR = /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/

/** Accept `43.735, -113.367` or the same pair with a space. Reject out-of-range values. */
export function parseLatLon(raw: string): CoordHit | null {
  const match = PAIR.exec(raw)
  if (!match) return null
  const lat = Number(match[1])
  const lon = Number(match[2])
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { lat, lon }
}

export function formatLatLon(lat: number, lon: number): string {
  return `${lat.toFixed(5)}, ${lon.toFixed(5)}`
}
