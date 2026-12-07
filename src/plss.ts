/** Bureau of Land Management CadNSDI Public Land Survey System.
 * Township and section polygons are queried for the current view.
 * The national dataset is not downloaded.
 */

export const PLSS_MAP =
  'https://gis.blm.gov/arcgis/rest/services/Cadastral/BLM_Natl_PLSS_CadNSDI/MapServer'

/** Latin labels. Noto Sans Regular covers the section numbers and meridian names. */
export const PLSS_GLYPHS =
  'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf'
export const PLSS_FONT = 'Noto Sans Regular'

export const PLSS_TOWNSHIP_MIN_ZOOM = 9
export const PLSS_SECTION_MIN_ZOOM = 12
/** Wider than this, a township query would pass the service record cap. */
export const PLSS_TOWNSHIP_MAX_SPAN = 3.2
export const PLSS_SECTION_MAX_SPAN = 0.65

export type PlssLevel = 'township' | 'section'

const FRACTION: Record<string, string> = {
  '0': '',
  '1': '¼',
  '2': '½',
  '3': '¾',
}

/** Meridian names published on the township layer for Idaho, Colorado, Utah, and Montana. */
export const PLSS_MERIDIANS: Record<string, string> = {
  '06': '6th Meridian',
  '08': 'Boise Meridian',
  '20': 'Montana Meridian',
  '23': 'New Mexico Meridian',
  '26': 'Salt Lake Meridian',
  '30': 'Uintah Meridian',
  '31': 'Ute Meridian',
}

export function plssLevel(zoom: number, spanDeg: number): PlssLevel | null {
  if (!Number.isFinite(zoom) || !Number.isFinite(spanDeg) || spanDeg <= 0) return null
  if (zoom >= PLSS_SECTION_MIN_ZOOM && spanDeg <= PLSS_SECTION_MAX_SPAN) return 'section'
  if (zoom >= PLSS_TOWNSHIP_MIN_ZOOM && spanDeg <= PLSS_TOWNSHIP_MAX_SPAN) return 'township'
  return null
}

/** Township and section can both be on. Each loads only when the view can show it. */
export function plssLevelsToLoad(
  zoom: number,
  spanDeg: number,
  parts: { township: boolean; section: boolean },
): PlssLevel[] {
  if (!Number.isFinite(zoom) || !Number.isFinite(spanDeg) || spanDeg < 0) return []
  const levels: PlssLevel[] = []
  if (parts.township && zoom >= PLSS_TOWNSHIP_MIN_ZOOM && spanDeg <= PLSS_TOWNSHIP_MAX_SPAN) levels.push('township')
  if (parts.section && zoom >= PLSS_SECTION_MIN_ZOOM && spanDeg <= PLSS_SECTION_MAX_SPAN) levels.push('section')
  return levels
}

/** Checked parts stay toggleable. This hint replaces a disabled checkbox. */
export function plssPartHint(
  part: PlssLevel,
  zoom: number,
  spanDeg: number,
  checked: boolean,
  parentOn: boolean,
): string {
  if (!parentOn || !checked) return ''
  const loaded = plssLevelsToLoad(zoom, spanDeg, {
    township: part === 'township',
    section: part === 'section',
  })
  return loaded.includes(part) ? '' : 'Zoom in to see these lines.'
}

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).trim()
}

function surveyNumber(value: string): string {
  if (/^\d+$/.test(value)) return String(Number(value))
  return value
}

function fraction(value: string): string {
  if (!value || value === '0') return ''
  return FRACTION[value] ?? value
}

export interface PlssParts {
  township: string
  range: string
  section: string
  sectionKind: string
  meridian: string
}

/** PLSSID is state + meridian + township number, fraction, direction + range + duplicate. */
export function parsePlssId(plssid: string): PlssParts | null {
  const match = /^[A-Z]{2}(\d{2})(\d{3})(\d)([NSEW])(\d{3})(\d)([NSEW])\d$/.exec(plssid.trim())
  if (!match) return null
  const [, meridianCode, townshipNo, townshipFrac, townshipDir, rangeNo, rangeFrac, rangeDir] = match
  return {
    township: `T${surveyNumber(townshipNo)}${fraction(townshipFrac)}${townshipDir}`,
    range: `R${surveyNumber(rangeNo)}${fraction(rangeFrac)}${rangeDir}`,
    section: '',
    sectionKind: '',
    meridian: PLSS_MERIDIANS[meridianCode] || '',
  }
}

export function plssParts(attrs: Record<string, unknown> | null | undefined): PlssParts | null {
  const parsed = parsePlssId(text(attrs?.PLSSID))
  const townshipNo = text(attrs?.TWNSHPNO)
  const townshipDir = text(attrs?.TWNSHPDIR)
  const rangeNo = text(attrs?.RANGENO)
  const rangeDir = text(attrs?.RANGEDIR)
  const fromFields = townshipNo && townshipDir && rangeNo && rangeDir
    ? {
        township: `T${surveyNumber(townshipNo)}${fraction(text(attrs?.TWNSHPFRAC))}${townshipDir}`,
        range: `R${surveyNumber(rangeNo)}${fraction(text(attrs?.RANGEFRAC))}${rangeDir}`,
      }
    : null
  const sectionNo = text(attrs?.FRSTDIVNO)
  const sectionKind = text(attrs?.FRSTDIVTXT)
  const meridian = text(attrs?.PRINMER) || parsed?.meridian || ''
  if (!fromFields && !parsed && !sectionNo) return null
  return {
    township: fromFields?.township || parsed?.township || '',
    range: fromFields?.range || parsed?.range || '',
    section: sectionNo ? surveyNumber(sectionNo) : '',
    sectionKind,
    meridian,
  }
}

/** Map label: township/range, or the section number once the view is close enough. */
export function plssMapLabel(attrs: Record<string, unknown> | null | undefined, level: PlssLevel): string {
  const parts = plssParts(attrs)
  if (!parts) return ''
  if (level === 'section') {
    if (!parts.section) return ''
    if (parts.sectionKind && parts.sectionKind !== 'Section') return `${parts.sectionKind} ${parts.section}`
    return parts.section
  }
  if (!parts.township || !parts.range) return ''
  return `${parts.township} ${parts.range}`
}

/** Click and spot-report line, e.g. "T3N R37E Sec 14, Boise Meridian". */
export function plssClickLabel(attrs: Record<string, unknown> | null | undefined): string {
  const parts = plssParts(attrs)
  if (!parts) return ''
  const grid = [parts.township, parts.range].filter(Boolean).join(' ')
  let division = ''
  if (parts.section) {
    division = !parts.sectionKind || parts.sectionKind === 'Section'
      ? `Sec ${parts.section}`
      : `${parts.sectionKind} ${parts.section}`
  }
  const where = [grid, division].filter(Boolean).join(' ')
  if (!where) return ''
  return parts.meridian ? `${where}, ${parts.meridian}` : where
}

export function plssQueryUrl(
  level: PlssLevel,
  west: number,
  south: number,
  east: number,
  north: number,
): string {
  const layer = level === 'township' ? 1 : 2
  const fields = level === 'township'
    ? 'PLSSID,TWNSHPLAB,TWNSHPNO,TWNSHPDIR,TWNSHPFRAC,RANGENO,RANGEDIR,RANGEFRAC,PRINMER,PRINMERCD'
    : 'PLSSID,FRSTDIVNO,FRSTDIVLAB,FRSTDIVTXT,FRSTDIVTYP'
  const params = new URLSearchParams({
    geometry: `${west},${south},${east},${north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: fields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'json',
    resultRecordCount: '2000',
    maxAllowableOffset: level === 'township' ? '0.004' : '0.0002',
  })
  return `${PLSS_MAP}/${layer}/query?${params.toString()}`
}

export function plssPointUrl(lng: number, lat: number): string {
  const params = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'PLSSID,FRSTDIVNO,FRSTDIVLAB,FRSTDIVTXT,FRSTDIVTYP',
    returnGeometry: 'false',
    f: 'json',
  })
  return `${PLSS_MAP}/2/query?${params.toString()}`
}

interface EsriFeature {
  attributes?: Record<string, unknown>
  geometry?: { rings?: number[][][] }
}

function asFeatures(payload: unknown): EsriFeature[] {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as EsriFeature[] : []
}

function closeRing(ring: number[][]): number[][] | null {
  const points = ring.filter(pair => pair && pair.length >= 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1]))
    .map(pair => [pair[0], pair[1]])
  if (points.length < 3) return null
  const first = points[0]
  const last = points[points.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) points.push([first[0], first[1]])
  return points
}

export function plssToGeoJSON(
  payload: unknown,
  level: PlssLevel,
): { type: 'FeatureCollection'; features: Array<Record<string, unknown>> } {
  const exceeded = Boolean(payload && typeof payload === 'object'
    && (payload as { exceededTransferLimit?: boolean }).exceededTransferLimit)
  if (exceeded) return { type: 'FeatureCollection', features: [] }
  const features = []
  for (const feature of asFeatures(payload)) {
    const rings = (feature.geometry?.rings || [])
      .map(closeRing)
      .filter((ring): ring is number[][] => !!ring)
    if (!rings.length) continue
    const attrs = feature.attributes || {}
    const click = plssClickLabel(attrs)
    const label = plssMapLabel(attrs, level)
    if (!click && !label) continue
    features.push({
      type: 'Feature',
      properties: {
        kind: level,
        label,
        plss: click,
        sec: plssParts(attrs)?.section || '',
      },
      geometry: { type: 'Polygon', coordinates: rings },
    })
  }
  return { type: 'FeatureCollection', features }
}

export function plssPointLabel(payload: unknown): string {
  const features = asFeatures(payload)
  const section = features.find(feature => text(feature.attributes?.FRSTDIVTYP) === 'SN') || features[0]
  if (!section) return ''
  return plssClickLabel(section.attributes)
}
