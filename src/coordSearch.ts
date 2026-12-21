/** Parse a pasted latitude and longitude from the unified search box. Local and instant. */

export interface CoordHit {
  lat: number
  lon: number
}

/**
 * One coordinate component: optional leading hemisphere letter, a signed number, an optional
 * degree sign with decimal degrees, minutes (with \' ) and seconds (with " ), and an optional
 * trailing hemisphere letter.
 */
const COMPONENT = /(?:([NSEW])\s*)?([+-]?)(\d+(?:\.\d+)?)\s*(°)?(?:\s*(\d+(?:\.\d+)?)\s*'(?:\s*(\d+(?:\.\d+)?)\s*(?:"|'')?)?)?\s*([NSEW])?/iy
const SEPARATOR = /\s*[,;/]\s*|\s+/y

interface Component {
  value: number
  axis: 'lat' | 'lon' | null
  /** True when the text ended in a degree sign or hemisphere letter, so no separator is needed after. */
  closed: boolean
}

function normalize(raw: string): string {
  return raw
    .replace(/[′’‘ʹ´]/g, "'")
    .replace(/[″”“ʺ]/g, '"')
    .replace(/[º˚∘]/g, '°')
    .replace(/\u00a0/g, ' ')
    .replace(/(\d)\s*(?:degrees?|deg)\b/gi, '$1°')
    .replace(/\s+/g, ' ')
    .trim()
}

function readComponent(text: string, at: number): { part: Component; end: number } | null {
  COMPONENT.lastIndex = at
  const m = COMPONENT.exec(text)
  if (!m) return null
  const lead = m[1]?.toUpperCase()
  let trail: string | undefined = m[7]?.toUpperCase()
  let end = COMPONENT.lastIndex
  if (lead && trail) {
    // `N 48.07 W 114.38`: the W belongs to the next component, not to this one.
    end -= (/\s*[NSEW]$/i.exec(m[0]) || [''])[0].length
    trail = undefined
  }
  const letter = lead || trail
  while (end > at && text[end - 1] === ' ') end -= 1
  const degrees = Number(m[3])
  const minutes = m[5] == null ? 0 : Number(m[5])
  const seconds = m[6] == null ? 0 : Number(m[6])
  if (!Number.isFinite(degrees) || minutes >= 60 || seconds >= 60) return null
  // Minutes and seconds only make sense after a degree sign.
  if ((m[5] != null || m[6] != null) && !m[4]) return null
  let value = degrees + minutes / 60 + seconds / 3600
  const negative = m[2] === '-'
  if (letter === 'S' || letter === 'W') value = -Math.abs(value)
  else if (letter === 'N' || letter === 'E') value = Math.abs(value)
  else if (negative) value = -value
  const axis = letter === 'N' || letter === 'S' ? 'lat' : letter === 'E' || letter === 'W' ? 'lon' : null
  return { part: { value, axis, closed: Boolean(m[4] || letter) }, end }
}

/**
 * Accepts decimal degrees (`48.0718, -114.3886`, space or slash separated), hemisphere letters before
 * or after (`48.0718° N, 114.3886° W`, `N 48.0718 W 114.3886`), degrees and decimal minutes
 * (`48° 4.308' N 114° 23.316' W`) and degrees, minutes, seconds (`48°04'18.5"N 114°23'19"W`).
 * Letters may come in either order (`114.3886 W, 48.0718 N`). Out-of-range values are rejected.
 */
export function parseLatLon(raw: string): CoordHit | null {
  const text = normalize(raw)
  if (text.length < 3 || text.length > 80) return null
  const first = readComponent(text, 0)
  if (!first) return null
  SEPARATOR.lastIndex = first.end
  const sep = SEPARATOR.exec(text)
  let at = first.end
  if (sep) at = SEPARATOR.lastIndex
  else if (!first.part.closed) return null
  if (sep && at >= text.length) return null
  const second = readComponent(text, at)
  if (!second || second.end !== text.length) return null
  let a = first.part
  let b = second.part
  if (a.axis && b.axis && a.axis === b.axis) return null
  // A hemisphere letter on either part fixes which is latitude.
  if (a.axis === 'lon' || b.axis === 'lat') [a, b] = [b, a]
  const lat = a.value
  const lon = b.value
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { lat, lon }
}

export function formatLatLon(lat: number, lon: number): string {
  return `${lat.toFixed(5)}, ${lon.toFixed(5)}`
}
