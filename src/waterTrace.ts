/** Public-records water path: Source → Diversion → Conveyance → Place of use.
 * Missing stages stay empty. Nothing is invented.
 */

export const MISSING_STAGE = 'Not in the published record'

export const WATER_TRACE_SOURCE = 'water-trace'
export const WATER_TRACE_CANAL_LAYER = 'water-trace-canal'
export const WATER_TRACE_PATH_LAYER = 'water-trace-path'
export const WATER_TRACE_ARROW_LAYER = 'water-trace-arrows'
export const WATER_TRACE_ARROW_IMAGE = 'water-trace-arrow'

/** Canal vertex this close to a diversion or place is treated as intersecting. */
export const CANAL_MATCH_DEGREES = 0.008

export type WaterTraceKind = 'pou' | 'pod' | 'canal'
export type WaterTraceStageId = 'source' | 'diversion' | 'conveyance' | 'pou'

export interface TraceLngLat {
  lon: number
  lat: number
}

export interface TraceDiversion {
  wr: string
  lon?: number
  lat?: number
  o?: string
  src?: string
  cfs?: number
  af?: number
  pd?: string
}

export interface TracePlace {
  wr?: string
  lon?: number
  lat?: number
  acres?: number
  gid?: string
}

export interface TraceCanal {
  name: string
  kind?: string
  coordinates: Array<[number, number]>
}

export interface WaterTraceInput {
  kind: WaterTraceKind
  props: Record<string, unknown>
  diversions?: TraceDiversion[]
  places?: TracePlace[]
  canals?: TraceCanal[]
  click?: TraceLngLat | null
}

export interface WaterTraceStage {
  id: WaterTraceStageId
  label: 'Source' | 'Diversion' | 'Conveyance' | 'Place of use'
  present: boolean
  lines: string[]
}

export interface WaterTraceChain {
  stages: WaterTraceStage[]
  sourceName: string | null
  tributary: string | null
  basin: string | null
  diversions: TraceDiversion[]
  conveyanceNames: string[]
  matchedCanals: TraceCanal[]
  places: TracePlace[]
}

export interface TraceArrow {
  lon: number
  lat: number
  bearing: number
}

export interface TraceBounds {
  west: number
  south: number
  east: number
  north: number
}

export interface TraceMapCollection {
  type: 'FeatureCollection'
  features: Array<{
    type: 'Feature'
    geometry:
      | { type: 'Point'; coordinates: [number, number] }
      | { type: 'LineString'; coordinates: Array<[number, number]> }
    properties: { kind: 'canal' | 'path' | 'arrow'; bearing?: number; name?: string }
  }>
}

const STAGE_LABELS: Record<WaterTraceStageId, WaterTraceStage['label']> = {
  source: 'Source',
  diversion: 'Diversion',
  conveyance: 'Conveyance',
  pou: 'Place of use',
}

const CONVEYANCE_NAME = /\b(canals?|ditch(?:es)?|laterals?|pipelines?|siphons?|penstocks?|aqueducts?)\b/i
const AGENCY_SOURCE = /\b(geological survey|department|division|dnrc|idwr|usgs|nhd)\b/i

function text(value: unknown): string {
  if (value == null) return ''
  const next = String(value).trim()
  if (!next || next.toLowerCase() === 'null' || next.toLowerCase() === 'undefined') return ''
  return next
}

function finite(value: unknown): number | undefined {
  if (typeof value === 'boolean' || value == null || value === '') return undefined
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : undefined
}

function unique(values: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const value of values) {
    const key = value.toLowerCase()
    if (!value || seen.has(key)) continue
    seen.add(key)
    out.push(value)
  }
  return out
}

function formatQty(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

function publishedWaterSource(props: Record<string, unknown>, kind: WaterTraceKind): string {
  const src = text(props.src ?? props.SOURCE_NAME ?? props.SOURCE ?? props.waterway ?? props.stream)
  if (src) return src
  if (kind === 'canal') return ''
  const source = text(props.source)
  if (!source || AGENCY_SOURCE.test(source)) return ''
  return source
}

function publishedTributary(props: Record<string, unknown>): string {
  return text(props.tributary ?? props.trib ?? props.tributary_name ?? props.TRIBUTARY)
}

function publishedBasinName(props: Record<string, unknown>): string {
  const named = text(props.basin_name ?? props.basinName ?? props.watershed)
  if (named) return named
  const basin = text(props.basin)
  if (basin && !/^\d+[A-Za-z]*$/.test(basin)) return basin
  return ''
}

function publishedRight(props: Record<string, unknown>): string {
  const listed = text(props.wrs)
  if (listed) return listed.split(',')[0]?.trim() || listed
  return text(props.wr ?? props.sid)
}

function publishedPriority(props: Record<string, unknown>): string {
  return text(props.pd) || (props.y != null && props.y !== '' ? String(props.y) : '')
}

function conveyanceFromName(value: unknown): string {
  const name = text(value)
  if (!name || !CONVEYANCE_NAME.test(name)) return ''
  return name
}

function publishedConveyanceNames(props: Record<string, unknown>, kind: WaterTraceKind): string[] {
  const names = [
    text(props.canal),
    text(props.ditch),
    text(props.conveyance),
    text(props.ditch_name),
    conveyanceFromName(props.name),
    conveyanceFromName(props.gnis_name),
    conveyanceFromName(props.o),
    conveyanceFromName(props.src),
  ]
  if (kind === 'canal') {
    const canalName = text(props.name ?? props.gnis_name)
    if (canalName) names.unshift(canalName)
    else names.unshift(text(props.type) || 'Unnamed canal/ditch')
  }
  return unique(names)
}

function diversionFromProps(props: Record<string, unknown>, click?: TraceLngLat | null): TraceDiversion | null {
  const wr = publishedRight(props)
  const lon = finite(props.lon) ?? click?.lon
  const lat = finite(props.lat) ?? click?.lat
  if (!wr && lon == null && lat == null) return null
  const diversion: TraceDiversion = { wr: wr || '' }
  if (lon != null) diversion.lon = lon
  if (lat != null) diversion.lat = lat
  const owner = text(props.o)
  if (owner) diversion.o = owner
  const src = text(props.src)
  if (src) diversion.src = src
  const cfs = finite(props.cfs)
  if (cfs != null) diversion.cfs = cfs
  const af = finite(props.af)
  if (af != null) diversion.af = af
  const pd = publishedPriority(props)
  if (pd) diversion.pd = pd
  return diversion
}

function placeFromProps(props: Record<string, unknown>, click?: TraceLngLat | null): TracePlace | null {
  const wr = publishedRight(props)
  const lon = finite(props.lon) ?? click?.lon
  const lat = finite(props.lat) ?? click?.lat
  const acres = finite(props.ac ?? props.a)
  const gid = text(props.gid)
  if (!wr && lon == null && acres == null && !gid) return null
  const place: TracePlace = {}
  if (wr) place.wr = wr
  if (lon != null) place.lon = lon
  if (lat != null) place.lat = lat
  if (acres != null) place.acres = acres
  if (gid) place.gid = gid
  return place
}

function mergeDiversions(listed: TraceDiversion[], fallback: TraceDiversion | null): TraceDiversion[] {
  if (listed.length) return listed
  return fallback ? [fallback] : []
}

function mergePlaces(listed: TracePlace[], fallback: TracePlace | null): TracePlace[] {
  if (listed.length) return listed
  return fallback ? [fallback] : []
}

function diversionLines(diversion: TraceDiversion, index: number, total: number): string[] {
  const lines: string[] = []
  const which = total > 1 ? ` (${index + 1})` : ''
  if (diversion.wr) lines.push(`Water right ${diversion.wr}${which}`)
  if (diversion.cfs != null) lines.push(`${formatQty(diversion.cfs)} CFS`)
  if (diversion.af != null) lines.push(`${formatQty(diversion.af)} AFY`)
  if (diversion.pd) lines.push(`Priority ${diversion.pd}`)
  if (diversion.o) lines.push(diversion.o)
  return lines
}

function placeLines(place: TracePlace, index: number, total: number): string[] {
  const lines: string[] = []
  const which = total > 1 ? ` (${index + 1})` : ''
  if (place.wr) lines.push(`Water right ${place.wr}${which}`)
  if (place.acres != null) lines.push(`${formatQty(place.acres)} acres`)
  return lines
}

function stage(id: WaterTraceStageId, lines: string[]): WaterTraceStage {
  const present = lines.length > 0
  return {
    id,
    label: STAGE_LABELS[id],
    present,
    lines: present ? lines : [MISSING_STAGE],
  }
}

function pointOf(item: { lon?: number; lat?: number } | null | undefined): TraceLngLat | null {
  if (!item || item.lon == null || item.lat == null) return null
  if (!Number.isFinite(item.lon) || !Number.isFinite(item.lat)) return null
  return { lon: item.lon, lat: item.lat }
}

function hypotDeg(a: TraceLngLat, lon: number, lat: number): number {
  return Math.hypot(a.lon - lon, a.lat - lat)
}

function canalNearPoint(canal: TraceCanal, point: TraceLngLat, maxDegrees: number): boolean {
  return canal.coordinates.some(([lon, lat]) => hypotDeg(point, lon, lat) <= maxDegrees)
}

function namesMatch(canalName: string, published: string[]): boolean {
  const needle = canalName.trim().toLowerCase()
  if (!needle) return false
  return published.some(name => {
    const hay = name.trim().toLowerCase()
    return hay === needle || hay.includes(needle) || needle.includes(hay)
  })
}

function groundwaterRecord(props: Record<string, unknown>, sourceName: string): boolean {
  const src = `${sourceName} ${text(props.src)} ${text(props.source)}`
  const kind = text(props.dv)
  return /ground/i.test(src) || /\bwells?\b/i.test(kind)
}

/** Canals whose published name matches the right, or whose line meets both a diversion and a place. */
export function matchConveyanceCanals(
  canals: TraceCanal[],
  names: string[],
  diversions: TraceDiversion[],
  places: TracePlace[],
  maxDegrees = CANAL_MATCH_DEGREES,
  geometric = true,
): TraceCanal[] {
  const pods = diversions.map(pointOf).filter((item): item is TraceLngLat => !!item)
  const uses = places.map(pointOf).filter((item): item is TraceLngLat => !!item)
  const matched: TraceCanal[] = []
  for (const canal of canals) {
    if (canal.coordinates.length < 2) continue
    const named = namesMatch(canal.name, names)
    const hitsPod = pods.some(pod => canalNearPoint(canal, pod, maxDegrees))
    const hitsPou = uses.some(place => canalNearPoint(canal, place, maxDegrees))
    if (named || (geometric && ((hitsPod && hitsPou) || (hitsPod && !uses.length) || (hitsPou && !pods.length)))) {
      matched.push(canal)
    }
  }
  return matched
}

export function assembleWaterTrace(input: WaterTraceInput): WaterTraceChain {
  const props = input.props || {}
  const sourceName = publishedWaterSource(props, input.kind)
    || (input.diversions || []).map(item => text(item.src)).find(Boolean)
    || ''
  const tributary = publishedTributary(props)
  const basin = publishedBasinName(props)
  const listedDiversions = (input.diversions || []).filter(item => item.wr || item.lon != null)
  const listedPlaces = (input.places || []).filter(item => item.wr || item.acres != null || item.lon != null)
  const diversions = mergeDiversions(
    listedDiversions,
    input.kind === 'pod' ? diversionFromProps(props, input.click) : null,
  )
  const places = mergePlaces(
    listedPlaces,
    input.kind === 'pou' ? placeFromProps(props, input.click) : null,
  )
  const conveyanceNames = unique([
    ...publishedConveyanceNames(props, input.kind),
    ...diversions.map(item => conveyanceFromName(item.o)),
  ])
  const geometric = input.kind === 'canal' || !groundwaterRecord(props, sourceName)
  const matchedCanals = matchConveyanceCanals(input.canals || [], conveyanceNames, diversions, places, CANAL_MATCH_DEGREES, geometric)

  const sourceLines: string[] = []
  if (sourceName) sourceLines.push(sourceName)
  if (tributary) sourceLines.push(`Tributary ${tributary}`)
  if (basin) sourceLines.push(`Basin ${basin}`)

  const diversionStageLines = diversions.flatMap((item, index) => diversionLines(item, index, diversions.length))
  const conveyanceLines = unique([
    ...conveyanceNames,
    ...matchedCanals.map(item => item.name).filter(Boolean),
  ])
  const pouLines: string[] = []
  const placeRights = unique(places.map(item => text(item.wr)))
  if (places.length === 1) pouLines.push(...placeLines(places[0], 0, 1))
  else if (places.length > 1) {
    if (placeRights.length === 1) pouLines.push(`Water right ${placeRights[0]} · ${places.length} places`)
    else pouLines.push(...places.flatMap((item, index) => placeLines(item, index, places.length)))
    const acres = places.map(item => item.acres).filter((value): value is number => value != null)
    if (acres.length === 1) pouLines.push(`${formatQty(acres[0])} acres`)
  }
  if (!pouLines.length && input.kind === 'pou') {
    const acres = finite(props.ac ?? props.a)
    if (acres != null) pouLines.push(`${formatQty(acres)} acres`)
    const wr = publishedRight(props)
    if (wr) pouLines.unshift(`Water right ${wr}`)
  }

  return {
    stages: [
      stage('source', sourceLines),
      stage('diversion', diversionStageLines),
      stage('conveyance', conveyanceLines),
      stage('pou', pouLines),
    ],
    sourceName: sourceName || null,
    tributary: tributary || null,
    basin: basin || null,
    diversions,
    conveyanceNames,
    matchedCanals,
    places,
  }
}

/** Initial bearing in degrees clockwise from north. */
export function bearingDegrees(from: TraceLngLat, to: TraceLngLat): number {
  const φ1 = from.lat * Math.PI / 180
  const φ2 = to.lat * Math.PI / 180
  const Δλ = (to.lon - from.lon) * Math.PI / 180
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360
}

function segmentKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => deg * Math.PI / 180
  const dLat = toRad(b[1] - a[1])
  const dLon = toRad(b[0] - a[0])
  const lat1 = toRad(a[1])
  const lat2 = toRad(b[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}

function interpolate(a: [number, number], b: [number, number], t: number): [number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

/** Directional arrows along a line, Diversion → Place of use. */
export function arrowsAlongLine(
  coordinates: Array<[number, number]>,
  options?: { spacingKm?: number; max?: number },
): TraceArrow[] {
  const line = coordinates.filter(pair => Number.isFinite(pair[0]) && Number.isFinite(pair[1]))
  if (line.length < 2) return []
  const spacingKm = options?.spacingKm ?? 0.35
  const max = options?.max ?? 8
  let total = 0
  const lengths: number[] = []
  for (let i = 1; i < line.length; i++) {
    const km = segmentKm(line[i - 1], line[i])
    lengths.push(km)
    total += km
  }
  if (total <= 0) return []
  const count = Math.max(1, Math.min(max, Math.round(total / spacingKm) || 1))
  const arrows: TraceArrow[] = []
  for (let n = 1; n <= count; n++) {
    const target = (total * n) / (count + 1)
    let walked = 0
    for (let i = 0; i < lengths.length; i++) {
      const next = walked + lengths[i]
      if (target <= next || i === lengths.length - 1) {
        const span = lengths[i] || 1
        const t = Math.min(1, Math.max(0, (target - walked) / span))
        const point = interpolate(line[i], line[i + 1], t)
        arrows.push({
          lon: point[0],
          lat: point[1],
          bearing: bearingDegrees(
            { lon: line[i][0], lat: line[i][1] },
            { lon: line[i + 1][0], lat: line[i + 1][1] },
          ),
        })
        break
      }
      walked = next
    }
  }
  return arrows
}

export function diversionToPouArrows(diversions: TraceDiversion[], places: TracePlace[]): TraceArrow[] {
  const arrows: TraceArrow[] = []
  const uses = places.map(pointOf).filter((item): item is TraceLngLat => !!item)
  for (const diversion of diversions) {
    const from = pointOf(diversion)
    if (!from) continue
    for (const place of uses) {
      arrows.push(...arrowsAlongLine([[from.lon, from.lat], [place.lon, place.lat]], { spacingKm: 0.6, max: 4 }))
    }
  }
  return arrows
}

function closerToStart(line: Array<[number, number]>, point: TraceLngLat): boolean {
  const start = line[0]
  const end = line[line.length - 1]
  const toStart = hypotDeg(point, start[0], start[1])
  const toEnd = hypotDeg(point, end[0], end[1])
  return toStart <= toEnd
}

/** Orient a canal so flow runs from the diversion toward the place of use. */
export function orientCanalLine(
  coordinates: Array<[number, number]>,
  from?: TraceLngLat | null,
  to?: TraceLngLat | null,
): Array<[number, number]> {
  if (coordinates.length < 2) return coordinates
  const line = coordinates.slice()
  if (from && !closerToStart(line, from)) line.reverse()
  else if (!from && to && closerToStart(line, to)) line.reverse()
  return line
}

export function canalFlowArrows(
  canal: TraceCanal,
  from?: TraceLngLat | null,
  to?: TraceLngLat | null,
): TraceArrow[] {
  return arrowsAlongLine(orientCanalLine(canal.coordinates, from, to), { spacingKm: 0.4, max: 10 })
}

function collectPoints(chain: WaterTraceChain, click?: TraceLngLat | null): TraceLngLat[] {
  const points: TraceLngLat[] = []
  for (const diversion of chain.diversions) {
    const point = pointOf(diversion)
    if (point) points.push(point)
  }
  for (const place of chain.places) {
    const point = pointOf(place)
    if (point) points.push(point)
  }
  for (const canal of chain.matchedCanals) {
    for (const [lon, lat] of canal.coordinates) {
      if (Number.isFinite(lon) && Number.isFinite(lat)) points.push({ lon, lat })
    }
  }
  if (click && Number.isFinite(click.lon) && Number.isFinite(click.lat)) points.push(click)
  return points
}

/** Bounding box for Zoom to full water path. Null when no coordinates are published. */
export function traceBounds(chain: WaterTraceChain, click?: TraceLngLat | null, pad = 0.004): TraceBounds | null {
  const points = collectPoints(chain, click)
  if (!points.length) return null
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const point of points) {
    west = Math.min(west, point.lon)
    south = Math.min(south, point.lat)
    east = Math.max(east, point.lon)
    north = Math.max(north, point.lat)
  }
  if (![west, south, east, north].every(Number.isFinite)) return null
  return {
    west: west - pad,
    south: south - pad,
    east: east + pad,
    north: north + pad,
  }
}

export function emptyTraceCollection(): TraceMapCollection {
  return { type: 'FeatureCollection', features: [] }
}

export function canalsFromFeatures(features: Array<{ properties?: Record<string, unknown> | null; geometry?: { type?: string; coordinates?: unknown } | null }>): TraceCanal[] {
  const out: TraceCanal[] = []
  for (const feature of features) {
    const geometry = feature.geometry
    if (!geometry) continue
    const name = text(feature.properties?.name ?? feature.properties?.gnis_name)
    const kind = text(feature.properties?.kind ?? feature.properties?.type)
    const lines: Array<Array<[number, number]>> = []
    if (geometry.type === 'LineString' && Array.isArray(geometry.coordinates)) {
      lines.push(geometry.coordinates as Array<[number, number]>)
    } else if (geometry.type === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
      for (const line of geometry.coordinates as Array<Array<[number, number]>>) lines.push(line)
    }
    for (const coordinates of lines) {
      const clean = coordinates.filter(pair => pair && Number.isFinite(pair[0]) && Number.isFinite(pair[1]))
      if (clean.length >= 2) out.push({ name, ...(kind ? { kind } : {}), coordinates: clean })
    }
  }
  return out
}

/** Highlighted conveyance, optional path overlay, and directional arrows. */
export function traceMapCollection(
  chain: WaterTraceChain,
  options?: { show?: boolean; click?: TraceLngLat | null },
): TraceMapCollection {
  if (options?.show === false) return emptyTraceCollection()
  const features: TraceMapCollection['features'] = []
  const from = pointOf(chain.diversions[0]) || options?.click || null
  const to = pointOf(chain.places[0]) || options?.click || null
  for (const canal of chain.matchedCanals) {
    const line = orientCanalLine(canal.coordinates, from, to)
    features.push({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: line },
      properties: { kind: 'canal', ...(canal.name ? { name: canal.name } : {}) },
    })
    for (const arrow of canalFlowArrows({ ...canal, coordinates: line }, from, to)) {
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [arrow.lon, arrow.lat] },
        properties: { kind: 'arrow', bearing: arrow.bearing },
      })
    }
  }
  for (const diversion of chain.diversions) {
    const start = pointOf(diversion)
    if (!start) continue
    for (const place of chain.places) {
      const end = pointOf(place)
      if (!end) continue
      features.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: [[start.lon, start.lat], [end.lon, end.lat]] },
        properties: { kind: 'path' },
      })
    }
  }
  for (const arrow of diversionToPouArrows(chain.diversions, chain.places)) {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [arrow.lon, arrow.lat] },
      properties: { kind: 'arrow', bearing: arrow.bearing },
    })
  }
  return { type: 'FeatureCollection', features }
}

export function isWaterTraceLayer(id: string | null | undefined): boolean {
  if (!id) return false
  return id.endsWith('-pou') || id.endsWith('-pods') || id === 'nhd-canals' || id === 'canal-names'
}
