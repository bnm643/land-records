/** Place-of-use ↔ point-of-diversion links, keyed by water right.
 * Indexes are per basin and loaded only for the rights on the selected feature.
 */

export interface LngLat {
  lon: number
  lat: number
}

export interface PodLink extends LngLat {
  wr: string
  o?: string
}

export interface PouLink extends LngLat {
  wr: string
}

export interface LinkFeatureCollection {
  type: 'FeatureCollection'
  features: Array<{
    type: 'Feature'
    geometry:
      | { type: 'Point'; coordinates: [number, number] }
      | { type: 'LineString'; coordinates: [[number, number], [number, number]] }
    properties: { kind: 'pod' | 'line'; wr: string; o: string }
  }>
}

type LinkRow = [number, number] | [number, number, string] | { lon?: unknown; lat?: unknown; o?: unknown }

export function normalizeWr(wr: string): string {
  return wr.replace(/\s/g, '').toUpperCase()
}

export function basinOfRight(wr: string): string | null {
  const match = /^(\d+)\s*-\s*\d+/.exec(wr.trim())
  return match ? match[1] : null
}

/** Idaho and Utah use `34-1234`. Montana basins are `76L 30144554`. */
export function areaKeyOfRight(wr: string): string | null {
  const basin = basinOfRight(wr)
  if (basin) return String(Number(basin))
  const montana = /^(\d+[A-Za-z])\b/.exec(wr.trim())
  return montana ? montana[1].toUpperCase() : null
}

/** Rights stamped on a place-of-use feature by the dedupe step (`wrs`, else `wr`). */
export function rightsOnPlace(props: Record<string, unknown> | null | undefined): string[] {
  const listed = typeof props?.wrs === 'string' ? props.wrs.split(',') : []
  const rights = listed.map(item => item.trim()).filter(Boolean)
  if (rights.length) return [...new Set(rights)]
  if (props?.wr == null || props.wr === '') return []
  const one = String(props.wr).trim()
  return one ? [one] : []
}

/** Comma-wrapped token so `63-1` does not match `63-10` or `63-1A`. */
export function wrsIncludes(wrs: string, wr: string): boolean {
  const token = wr.trim()
  if (!token) return false
  return `,${wrs},`.includes(`,${token},`)
}

/** MapLibre filter: primary `wr` or an exact token inside `wrs`. */
export function pouMatchFilter(rights: string[]): unknown[] {
  const clauses: unknown[] = []
  for (const wr of rights) {
    const token = wr.trim()
    if (!token) continue
    clauses.push(['==', ['get', 'wr'], token])
    clauses.push([
      '>=',
      ['index-of', `,${token},`, ['concat', ',', ['to-string', ['coalesce', ['get', 'wrs'], '']], ',']],
      0,
    ])
  }
  if (!clauses.length) return ['==', ['literal', 1], 0]
  if (clauses.length === 1) return clauses[0] as unknown[]
  return ['any', ...clauses]
}

function asNumber(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(n) ? n : null
}

function rowToLink(row: LinkRow): { lon: number; lat: number; o?: string } | null {
  if (Array.isArray(row)) {
    const lon = asNumber(row[0])
    const lat = asNumber(row[1])
    if (lon == null || lat == null) return null
    const o = typeof row[2] === 'string' ? row[2].trim() : ''
    return o ? { lon, lat, o } : { lon, lat }
  }
  if (row && typeof row === 'object') {
    const lon = asNumber(row.lon)
    const lat = asNumber(row.lat)
    if (lon == null || lat == null) return null
    const o = typeof row.o === 'string' ? row.o.trim() : ''
    return o ? { lon, lat, o } : { lon, lat }
  }
  return null
}

/** Accepts the ETL file (`{ right: [[lon, lat, owner?], ...] }`) and `{lon,lat,o}` rows. */
export function parseLinkIndex(raw: unknown): Record<string, Array<{ lon: number; lat: number; o?: string }>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, Array<{ lon: number; lat: number; o?: string }>> = {}
  for (const [wr, rows] of Object.entries(raw as Record<string, unknown>)) {
    const key = normalizeWr(wr)
    if (!key || !Array.isArray(rows)) continue
    const list: Array<{ lon: number; lat: number; o?: string }> = []
    for (const row of rows) {
      const link = rowToLink(row as LinkRow)
      if (!link) continue
      if (list.some(item => item.lon === link.lon && item.lat === link.lat)) continue
      list.push(link)
    }
    if (list.length) out[key] = list
  }
  return out
}

export function podIndexFromSearch(rows: Array<{ wr?: string; o?: string; lat: number; lon: number }>): Record<string, PodLink[]> {
  const index: Record<string, PodLink[]> = {}
  for (const row of rows) {
    const wr = (row.wr || '').trim()
    const key = normalizeWr(wr)
    if (!key || !Number.isFinite(row.lon) || !Number.isFinite(row.lat)) continue
    const pod: PodLink = { wr, lon: row.lon, lat: row.lat }
    if (row.o) pod.o = row.o
    const list = index[key] || (index[key] = [])
    if (list.some(item => item.lon === pod.lon && item.lat === pod.lat)) continue
    list.push(pod)
  }
  return index
}

export function podsForRights(
  rights: string[],
  byBasin: ReadonlyMap<string, Record<string, Array<{ lon: number; lat: number; o?: string }>>>,
): PodLink[] {
  const out: PodLink[] = []
  const seen = new Set<string>()
  for (const wr of rights) {
    const basin = areaKeyOfRight(wr)
    const indexes = basin ? [byBasin.get(basin)] : [...byBasin.values()]
    const rows = indexes.flatMap(index => index?.[normalizeWr(wr)] || [])
    for (const row of rows) {
      const key = `${normalizeWr(wr)}|${row.lon}|${row.lat}`
      if (seen.has(key)) continue
      seen.add(key)
      const pod: PodLink = { wr, lon: row.lon, lat: row.lat }
      if (row.o) pod.o = row.o
      out.push(pod)
    }
  }
  return out
}

export function placesForRights(
  rights: string[],
  byBasin: ReadonlyMap<string, Record<string, Array<{ lon: number; lat: number; o?: string }>>>,
): PouLink[] {
  const out: PouLink[] = []
  const seen = new Set<string>()
  for (const wr of rights) {
    const basin = areaKeyOfRight(wr)
    const indexes = basin ? [byBasin.get(basin)] : [...byBasin.values()]
    const rows = indexes.flatMap(index => index?.[normalizeWr(wr)] || [])
    for (const row of rows) {
      const key = `${row.lon}|${row.lat}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ wr, lon: row.lon, lat: row.lat })
    }
  }
  return out
}

export function diversionChoices(pods: PodLink[]): Array<{ label: string; pod: PodLink }> {
  const totals = new Map<string, number>()
  for (const pod of pods) totals.set(pod.wr, (totals.get(pod.wr) || 0) + 1)
  const seen = new Map<string, number>()
  return pods.map(pod => {
    const n = (seen.get(pod.wr) || 0) + 1
    seen.set(pod.wr, n)
    const mark = (totals.get(pod.wr) || 1) > 1 ? ` (${n})` : ''
    const who = pod.o ? ` — ${pod.o}` : ''
    return { label: `${pod.wr}${mark}${who}`, pod }
  })
}

export function placeChoices(places: PouLink[]): Array<{ label: string; place: PouLink }> {
  return places.map((place, index) => ({
    label: places.length > 1 ? `${place.wr} (${index + 1})` : place.wr,
    place,
  }))
}

interface RingAnchor {
  lon: number
  lat: number
  area: number
}

function ringAnchor(ring: number[][]): RingAnchor | null {
  if (!ring || ring.length < 3) return null
  const closed = ring.length > 1
    && ring[0][0] === ring[ring.length - 1][0]
    && ring[0][1] === ring[ring.length - 1][1]
  const pts = closed ? ring.slice(0, -1) : ring
  if (pts.length < 3) return null
  let twice = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < pts.length; i++) {
    const x1 = Number(pts[i][0])
    const y1 = Number(pts[i][1])
    const next = pts[(i + 1) % pts.length]
    const x2 = Number(next[0])
    const y2 = Number(next[1])
    if (![x1, y1, x2, y2].every(Number.isFinite)) return null
    const cross = x1 * y2 - x2 * y1
    twice += cross
    cx += (x1 + x2) * cross
    cy += (y1 + y2) * cross
  }
  if (Math.abs(twice) < 1e-12) {
    const lon = pts.reduce((sum, pair) => sum + Number(pair[0]), 0) / pts.length
    const lat = pts.reduce((sum, pair) => sum + Number(pair[1]), 0) / pts.length
    return { lon, lat, area: 0 }
  }
  return { lon: cx / (3 * twice), lat: cy / (3 * twice), area: Math.abs(twice) / 2 }
}

/** A point on the feature to end a connector. Polygons use the largest outer ring. */
export function geometryAnchor(geometry: { type?: string; coordinates?: unknown } | null | undefined): LngLat | null {
  if (!geometry || !geometry.type) return null
  if (geometry.type === 'Point') {
    const pair = geometry.coordinates as number[]
    if (!pair || pair.length < 2 || !Number.isFinite(pair[0]) || !Number.isFinite(pair[1])) return null
    return { lon: pair[0], lat: pair[1] }
  }
  if (geometry.type === 'Polygon') {
    const rings = geometry.coordinates as number[][][]
    const hit = ringAnchor(rings?.[0] || [])
    return hit ? { lon: hit.lon, lat: hit.lat } : null
  }
  if (geometry.type === 'MultiPolygon') {
    let best: RingAnchor | null = null
    for (const poly of (geometry.coordinates as number[][][][]) || []) {
      const hit = ringAnchor(poly?.[0] || [])
      if (hit && (!best || hit.area > best.area)) best = hit
    }
    return best ? { lon: best.lon, lat: best.lat } : null
  }
  return null
}

function samePoint(a: LngLat, b: LngLat): boolean {
  return Math.abs(a.lon - b.lon) < 1e-6 && Math.abs(a.lat - b.lat) < 1e-6
}

/** Halo each diversion and draw a line from it to every place anchor. */
export function linkCollection(pods: PodLink[], anchors: LngLat[]): LinkFeatureCollection {
  const features: LinkFeatureCollection['features'] = []
  const lines = new Set<string>()
  for (const pod of pods) {
    if (!Number.isFinite(pod.lon) || !Number.isFinite(pod.lat)) continue
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [pod.lon, pod.lat] },
      properties: { kind: 'pod', wr: pod.wr, o: pod.o || '' },
    })
    for (const anchor of anchors) {
      if (!Number.isFinite(anchor.lon) || !Number.isFinite(anchor.lat) || samePoint(pod, anchor)) continue
      const key = `${pod.lon},${pod.lat},${anchor.lon},${anchor.lat}`
      if (lines.has(key)) continue
      lines.add(key)
      features.push({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [[pod.lon, pod.lat], [anchor.lon, anchor.lat]],
        },
        properties: { kind: 'line', wr: pod.wr, o: '' },
      })
    }
  }
  return { type: 'FeatureCollection', features }
}
