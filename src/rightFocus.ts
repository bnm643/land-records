/** Water-right numbers inside transfer, application, and change notices. */

export const LINKED_EVENT_TYPES = new Set([
  'transfer_application',
  'new_application',
  'change_of_ownership',
])

const TOKEN = /\b\d{1,3}-[A-Za-z]?\d+[A-Za-z]?\b|\b\d{2}[A-Za-z]\s*\d{4,}\b/g

export function rightTokens(text: string): string[] {
  const found = text.match(TOKEN) || []
  const seen = new Set<string>()
  const out: string[] = []
  for (const token of found) {
    const key = token.replace(/\s/g, '').toUpperCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(token.replace(/\s+/g, ' ').trim())
  }
  return out
}

export function boundsOf(points: Array<{ lon: number; lat: number }>): [[number, number], [number, number]] | null {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const point of points) {
    if (!Number.isFinite(point.lon) || !Number.isFinite(point.lat)) continue
    west = Math.min(west, point.lon)
    east = Math.max(east, point.lon)
    south = Math.min(south, point.lat)
    north = Math.max(north, point.lat)
  }
  if (!Number.isFinite(west)) return null
  if (west === east && south === north) {
    west -= 0.01
    east += 0.01
    south -= 0.01
    north += 0.01
  }
  return [[west, south], [east, north]]
}

export function diversionStatus(wr: string): string {
  return `Showing diversion for ${wr}`
}
