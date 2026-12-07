/** Canals, ditches, and pipelines from USGS NHDPlus HR flowlines.
 * The national geodatabase is not downloaded. The map asks the MapServer
 * for the current view. Names are the GNIS name on the flowline.
 */

export const NHD_FLOWLINE_LAYER = 3
export const CANAL_MIN_ZOOM = 11
/** Wider than this, a flowline query for the whole view is too large. */
export const CANAL_MAX_SPAN = 1.2
/** A canal vertex farther than this is not "nearby" on a spot report. */
export const CANAL_NEAR_DEGREES = 0.006
export const CANAL_SOURCE = 'U.S. Geological Survey'
export const CANAL_STRUCTURE_SOURCE = 'Colorado Division of Water Resources'

const CONVEYANCE = /\b(canals?|ditch(?:es)?|laterals?|pipelines?|siphons?|penstocks?|aqueducts?)\b/i

export type CanalKind = 'canal' | 'ditch' | 'pipeline'

export interface CanalProps {
  name: string
  gnis_name: string
  fcode: number
  ftype: number
  kind: CanalKind
  type: string
  source: string
}

export interface CanalNearby extends CanalProps {
  distance: number
}

interface EsriFeature {
  attributes?: Record<string, unknown>
  geometry?: { paths?: number[][][] }
}

export function canalName(value: unknown): string {
  if (value == null) return ''
  const text = String(value).trim()
  if (!text || text.toLowerCase() === 'null' || text.toLowerCase() === 'undefined') return ''
  return text
}

/** Official structure names already published on Colorado diversion points. */
export function conveyanceName(value: unknown): string {
  const name = canalName(value)
  if (!name || !CONVEYANCE.test(name)) return ''
  return name
}

export function canalsInView(zoom: number, spanDeg: number): boolean {
  if (!Number.isFinite(zoom) || !Number.isFinite(spanDeg) || spanDeg <= 0) return false
  return zoom >= CANAL_MIN_ZOOM && spanDeg <= CANAL_MAX_SPAN
}

/** Generalize flowlines in degrees. Full-resolution NHD geometry is too heavy for a view query. */
export function canalOffsetDegrees(zoom: number): number {
  if (!Number.isFinite(zoom)) return 0.0004
  if (zoom >= 13) return 0.0001
  if (zoom >= 12) return 0.00015
  return 0.0004
}

function finite(value: unknown): number {
  const number = Number(value)
  return Number.isFinite(number) ? number : Number.NaN
}

/** Canal/ditch FCodes 33600–33603, plus pipeline flowlines (FType 428). */
export function isCanalFeature(fcode: number, ftype: number): boolean {
  if (ftype === 428 || (Number.isFinite(fcode) && fcode >= 42800 && fcode < 42900)) return true
  if (Number.isFinite(fcode) && fcode >= 33600 && fcode <= 33603) return true
  return ftype === 336 && !Number.isFinite(fcode)
}

export function canalKindOf(fcode: number, ftype: number, name: string): CanalKind | null {
  if (!isCanalFeature(fcode, ftype)) return null
  const pipeline = ftype === 428 || (Number.isFinite(fcode) && fcode >= 42800 && fcode < 42900 && !(fcode >= 33600 && fcode <= 33603))
  if (pipeline) return 'pipeline'
  if (/\bditch(?:es)?\b/i.test(name) && !/\bcanals?\b/i.test(name)) return 'ditch'
  return 'canal'
}

export function canalTypeLabel(kind: CanalKind, name: string): string {
  if (kind === 'pipeline') return 'Pipeline'
  if (kind === 'ditch') return 'Ditch'
  if (/\bcanals?\b/i.test(name)) return 'Canal'
  return 'Canal/ditch'
}

export function canalFacts(props: Record<string, unknown>): { name: string; type: string; source: string; named: boolean } {
  const published = canalName(props.name ?? props.gnis_name)
  const fcode = finite(props.fcode)
  const ftype = finite(props.ftype)
  const kind = props.kind === 'canal' || props.kind === 'ditch' || props.kind === 'pipeline'
    ? props.kind
    : canalKindOf(fcode, ftype, published)
  const type = canalName(props.type) || (kind ? canalTypeLabel(kind, published) : 'Canal/ditch')
  const source = canalName(props.source) || CANAL_SOURCE
  return { name: published, type, source, named: Boolean(published) }
}

export function canalDetailRows(props: Record<string, unknown>): Array<{ label: string; value: string }> {
  const facts = canalFacts(props)
  return [
    { label: 'Name', value: facts.named ? facts.name : 'Unnamed' },
    { label: 'Type', value: facts.type },
    { label: 'Source', value: facts.source },
  ]
}

export function canalQueryUrl(
  west: number,
  south: number,
  east: number,
  north: number,
  offsetDegrees: number,
  recordOffset = 0,
): string {
  const params = new URLSearchParams({
    where: '(ftype=336 OR ftype=428)',
    geometry: `${west},${south},${east},${north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'permanent_identifier,gnis_name,fcode,ftype',
    returnGeometry: 'true',
    outSR: '4326',
    returnM: 'false',
    returnZ: 'false',
    maxAllowableOffset: String(offsetDegrees),
    resultRecordCount: '2000',
    f: 'json',
  })
  if (recordOffset > 0) params.set('resultOffset', String(recordOffset))
  return `https://hydro.nationalmap.gov/arcgis/rest/services/NHDPlus_HR/MapServer/${NHD_FLOWLINE_LAYER}/query?${params.toString()}`
}

function asFeatures(payload: unknown): EsriFeature[] {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as EsriFeature[] : []
}

function round5(value: number): number {
  return Math.round(value * 1e5) / 1e5
}

function cleanPath(path: number[][]): [number, number][] {
  const line: [number, number][] = []
  for (const pair of path) {
    if (!pair || pair.length < 2 || !Number.isFinite(pair[0]) || !Number.isFinite(pair[1])) continue
    const next: [number, number] = [round5(pair[0]), round5(pair[1])]
    const prev = line.at(-1)
    if (prev && prev[0] === next[0] && prev[1] === next[1]) continue
    line.push(next)
  }
  return line.length >= 2 ? line : []
}

function propsFrom(attributes: Record<string, unknown> | undefined): CanalProps | null {
  const fcode = finite(attributes?.fcode)
  const ftype = finite(attributes?.ftype)
  const name = canalName(attributes?.gnis_name)
  const kind = canalKindOf(fcode, ftype, name)
  if (!kind) return null
  return {
    name,
    gnis_name: name,
    fcode: Number.isFinite(fcode) ? fcode : 0,
    ftype: Number.isFinite(ftype) ? ftype : 0,
    kind,
    type: canalTypeLabel(kind, name),
    source: CANAL_SOURCE,
  }
}

export function canalsFromEsri(payload: unknown): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  for (const feature of asFeatures(payload)) {
    const props = propsFrom(feature.attributes)
    if (!props) continue
    const lines = (feature.geometry?.paths || []).map(cleanPath).filter(line => line.length >= 2)
    if (!lines.length) continue
    const identifier = canalName(feature.attributes?.permanent_identifier)
    features.push({
      type: 'Feature',
      ...(identifier ? { id: identifier } : {}),
      properties: { ...props },
      geometry: { type: 'MultiLineString', coordinates: lines },
    })
  }
  return { type: 'FeatureCollection', features }
}

function vertexDistance(lng: number, lat: number, geometry: GeoJSON.Geometry | null | undefined): number {
  if (!geometry || (geometry.type !== 'LineString' && geometry.type !== 'MultiLineString')) return Infinity
  let best = Infinity
  const walk = (value: unknown) => {
    if (!Array.isArray(value)) return
    if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
      const distance = Math.hypot(value[0] - lng, value[1] - lat)
      if (distance < best) best = distance
      return
    }
    for (const item of value) walk(item)
  }
  walk(geometry.coordinates)
  return best
}

export function nearestCanal(
  payload: unknown,
  lng: number,
  lat: number,
  maxDegrees = CANAL_NEAR_DEGREES,
): CanalNearby | null {
  let best: CanalNearby | null = null
  for (const feature of canalsFromEsri(payload).features) {
    const distance = vertexDistance(lng, lat, feature.geometry)
    if (!Number.isFinite(distance) || distance > maxDegrees) continue
    const props = feature.properties as unknown as CanalProps
    const candidate: CanalNearby = { ...props, distance }
    const closer = !best || distance < best.distance - 1e-9
    const namedTie = !!best && Math.abs(distance - best.distance) <= 1e-9 && candidate.name && !best.name
    if (closer || namedTie) best = candidate
  }
  return best
}

function coordinatePair(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length < 2) return null
  const lon = Number(value[0])
  const lat = Number(value[1])
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return [lon, lat]
}

/** Point labels for Colorado structure names that are already canals, ditches, or pipelines. */
export function canalStructureFeatures(
  rows: Array<{ name?: unknown; coordinates?: unknown }>,
  center: { lon: number; lat: number } | null,
  limit = 40,
): GeoJSON.FeatureCollection {
  const best = new Map<string, { name: string; lon: number; lat: number; distance: number }>()
  for (const row of rows) {
    const name = conveyanceName(row.name)
    const coords = coordinatePair(row.coordinates)
    if (!name || !coords) continue
    const distance = center
      ? (coords[0] - center.lon) ** 2 + (coords[1] - center.lat) ** 2
      : 0
    const key = name.toLowerCase()
    const prev = best.get(key)
    if (!prev || distance < prev.distance) best.set(key, { name, lon: coords[0], lat: coords[1], distance })
  }
  const chosen = [...best.values()]
    .toSorted((a, b) => a.distance - b.distance || a.name.localeCompare(b.name))
    .slice(0, limit)
  return {
    type: 'FeatureCollection',
    features: chosen.map(item => ({
      type: 'Feature',
      properties: { name: item.name, source: CANAL_STRUCTURE_SOURCE },
      geometry: { type: 'Point', coordinates: [item.lon, item.lat] },
    })),
  }
}
