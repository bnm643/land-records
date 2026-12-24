/**
 * Import waypoints, tracks, and area shapes from GPX, KML, KMZ, and GeoJSON.
 * Parsing runs entirely in the browser; nothing is uploaded.
 */

export type FieldKind = 'waypoint' | 'track' | 'area'
export type FieldFormat = 'gpx' | 'kml' | 'kmz' | 'geojson'
export type LngLat = [number, number]

export type FieldGeometry =
  | { type: 'Point'; coordinates: LngLat }
  | { type: 'LineString'; coordinates: LngLat[] }
  | { type: 'MultiLineString'; coordinates: LngLat[][] }
  | { type: 'Polygon'; coordinates: LngLat[][] }
  | { type: 'MultiPolygon'; coordinates: LngLat[][][] }

export interface FieldFeature {
  id: string
  importId: string
  kind: FieldKind
  name: string
  notes: string
  folder: string
  /** #rrggbb when the file specified one; null otherwise. */
  color: string | null
  /** Raw icon/type token from the file (sym, icon, styleUrl, href, ...). */
  iconToken: string
  geometry: FieldGeometry
}

export interface FieldImport {
  id: string
  fileName: string
  format: FieldFormat
  importedAt: string
  visible: boolean
  features: FieldFeature[]
}

export interface FieldImportState {
  version: 1
  imports: FieldImport[]
}

export const FIELD_IMPORTS_KEY = 'land-records-field-imports'
export const MAX_FIELD_FEATURES = 20000
const MAX_TEXT_CHARS = 40_000_000
const MAX_NAME = 200
const MAX_NOTES = 4000

export interface ParseResult {
  format: FieldFormat | null
  features: FieldFeature[]
  errors: string[]
}

// ---------------------------------------------------------------------------
// Small XML tree (namespace prefixes dropped, case-insensitive local names)
// ---------------------------------------------------------------------------

export interface XmlNode {
  name: string
  attrs: Record<string, string>
  children: XmlNode[]
  text: string
}

export function decodeXmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (whole, ent: string) => {
    if (ent === 'amp') return '&'
    if (ent === 'lt') return '<'
    if (ent === 'gt') return '>'
    if (ent === 'quot') return '"'
    if (ent === 'apos') return "'"
    const code = ent[1] === 'x' || ent[1] === 'X' ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10)
    if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return whole
    try {
      return String.fromCodePoint(code)
    } catch {
      return whole
    }
  })
}

function localName(name: string): string {
  const colon = name.indexOf(':')
  return (colon >= 0 ? name.slice(colon + 1) : name).toLowerCase()
}

/** Tolerant XML parser: skips declarations, comments, and doctypes. */
export function parseXml(source: string): XmlNode | null {
  const root: XmlNode = { name: '#document', attrs: {}, children: [], text: '' }
  const stack: XmlNode[] = [root]
  let i = 0
  const n = source.length
  const top = () => stack[stack.length - 1]
  while (i < n) {
    const lt = source.indexOf('<', i)
    if (lt < 0) {
      top().text += decodeXmlEntities(source.slice(i))
      break
    }
    if (lt > i) top().text += decodeXmlEntities(source.slice(i, lt))
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4)
      i = end < 0 ? n : end + 3
      continue
    }
    if (source.startsWith('<![CDATA[', lt)) {
      const end = source.indexOf(']]>', lt + 9)
      top().text += source.slice(lt + 9, end < 0 ? n : end)
      i = end < 0 ? n : end + 3
      continue
    }
    if (source.startsWith('<?', lt)) {
      const end = source.indexOf('?>', lt + 2)
      i = end < 0 ? n : end + 2
      continue
    }
    if (source.startsWith('<!', lt)) {
      const end = source.indexOf('>', lt + 2)
      i = end < 0 ? n : end + 1
      continue
    }
    // Find the end of the tag, honoring quoted attribute values.
    let j = lt + 1
    let quote = ''
    while (j < n) {
      const ch = source[j]
      if (quote) {
        if (ch === quote) quote = ''
      } else if (ch === '"' || ch === "'") quote = ch
      else if (ch === '>') break
      j += 1
    }
    if (j >= n) break
    const inner = source.slice(lt + 1, j)
    i = j + 1
    if (inner.startsWith('/')) {
      const name = localName(inner.slice(1).trim())
      for (let k = stack.length - 1; k > 0; k -= 1) {
        if (stack[k].name === name) {
          stack.length = k
          break
        }
      }
      continue
    }
    const selfClosing = inner.endsWith('/')
    const body = selfClosing ? inner.slice(0, -1) : inner
    const nameMatch = body.match(/^\s*([^\s/>]+)/)
    if (!nameMatch) continue
    const node: XmlNode = { name: localName(nameMatch[1]), attrs: {}, children: [], text: '' }
    const attrText = body.slice(nameMatch[0].length)
    for (const m of attrText.matchAll(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
      node.attrs[localName(m[1])] = decodeXmlEntities(m[3] ?? m[4] ?? '')
    }
    top().children.push(node)
    if (!selfClosing) stack.push(node)
  }
  return root.children[0] ?? null
}

function kids(node: XmlNode, name: string): XmlNode[] {
  return node.children.filter(child => child.name === name)
}

function kid(node: XmlNode, name: string): XmlNode | null {
  return node.children.find(child => child.name === name) ?? null
}

function nodeText(node: XmlNode | null): string {
  if (!node) return ''
  let out = node.text
  for (const child of node.children) out += nodeText(child)
  return out.trim()
}

function childText(node: XmlNode, name: string): string {
  return nodeText(kid(node, name))
}

function descendants(node: XmlNode, name: string, out: XmlNode[] = []): XmlNode[] {
  for (const child of node.children) {
    if (child.name === name) out.push(child)
    descendants(child, name, out)
  }
  return out
}

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------

const NAMED_COLORS: Record<string, string> = {
  black: '#000000', darkgray: '#4b5563', gray: '#6b7280', grey: '#6b7280', lightgray: '#d1d5db',
  white: '#ffffff', red: '#ef4444', darkred: '#991b1b', green: '#22c55e', darkgreen: '#166534',
  blue: '#3b82f6', darkblue: '#1e3a8a', yellow: '#eab308', orange: '#f97316', magenta: '#d946ef',
  cyan: '#06b6d4', purple: '#8b5cf6', violet: '#8b5cf6', pink: '#ec4899', brown: '#92400e',
  transparent: '',
}

/** KML stores colors as aabbggrr. Returns #rrggbb (alpha dropped) or null. */
export function kmlColorToHex(value: string | null | undefined): string | null {
  const raw = (value ?? '').trim()
  if (!raw) return null
  const named = NAMED_COLORS[raw.toLowerCase()]
  if (named !== undefined) return named || null
  const hex = raw.replace(/^#/, '')
  if (/^[0-9a-f]{8}$/i.test(hex)) {
    const bb = hex.slice(2, 4)
    const gg = hex.slice(4, 6)
    const rr = hex.slice(6, 8)
    return `#${rr}${gg}${bb}`.toLowerCase()
  }
  if (/^[0-9a-f]{6}$/i.test(hex)) return `#${hex}`.toLowerCase()
  return null
}

/** Plain CSS-style color (#rgb, #rrggbb, #rrggbbaa, rgb(), or a name). */
export function cssColorToHex(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const raw = value.trim()
  if (!raw) return null
  const named = NAMED_COLORS[raw.toLowerCase().replace(/\s+/g, '')]
  if (named !== undefined) return named || null
  const rgb = raw.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i)
  if (rgb) {
    return '#' + rgb.slice(1, 4).map(v => Math.max(0, Math.min(255, Number(v))).toString(16).padStart(2, '0')).join('')
  }
  const hex = raw.replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(hex)) return '#' + hex.split('').map(ch => ch + ch).join('').toLowerCase()
  if (/^[0-9a-f]{6}$/i.test(hex) || /^[0-9a-f]{8}$/i.test(hex)) return '#' + hex.slice(0, 6).toLowerCase()
  return null
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

function validPoint(lng: unknown, lat: unknown): LngLat | null {
  const x = typeof lng === 'number' ? lng : Number(String(lng ?? '').trim())
  const y = typeof lat === 'number' ? lat : Number(String(lat ?? '').trim())
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  if (x < -180 || x > 180 || y < -90 || y > 90) return null
  return [round6(x), round6(y)]
}

function round6(v: number): number {
  return Math.round(v * 1e6) / 1e6
}

function parseKmlCoordinates(text: string): LngLat[] {
  const out: LngLat[] = []
  for (const tuple of text.trim().split(/\s+/)) {
    if (!tuple) continue
    const [lng, lat] = tuple.split(',')
    const point = validPoint(lng, lat)
    if (point) out.push(point)
  }
  return out
}

const EARTH_RADIUS_M = 6371008.8

function haversineMeters(a: LngLat, b: LngLat): number {
  const toRad = Math.PI / 180
  const dLat = (b[1] - a[1]) * toRad
  const dLng = (b[0] - a[0]) * toRad
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toRad) * Math.cos(b[1] * toRad) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(s)))
}

function lineMeters(line: readonly LngLat[]): number {
  let total = 0
  for (let i = 1; i < line.length; i += 1) total += haversineMeters(line[i - 1], line[i])
  return total
}

/** Spherical polygon ring area (Chamberlain & Duquette). */
function ringAreaMeters(ring: readonly LngLat[]): number {
  if (ring.length < 3) return 0
  const toRad = Math.PI / 180
  let total = 0
  for (let i = 0; i < ring.length; i += 1) {
    const p1 = ring[i]
    const p2 = ring[(i + 1) % ring.length]
    total += (p2[0] - p1[0]) * toRad * (2 + Math.sin(p1[1] * toRad) + Math.sin(p2[1] * toRad))
  }
  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2)
}

function polygonAreaMeters(rings: readonly LngLat[][]): number {
  if (!rings.length) return 0
  let area = ringAreaMeters(rings[0])
  for (let i = 1; i < rings.length; i += 1) area -= ringAreaMeters(rings[i])
  return Math.max(0, area)
}

export const METERS_PER_MILE = 1609.344
export const SQ_METERS_PER_ACRE = 4046.8564224

export function trackMiles(geometry: FieldGeometry): number {
  if (geometry.type === 'LineString') return lineMeters(geometry.coordinates) / METERS_PER_MILE
  if (geometry.type === 'MultiLineString') {
    return geometry.coordinates.reduce((sum, line) => sum + lineMeters(line), 0) / METERS_PER_MILE
  }
  return 0
}

export function areaAcres(geometry: FieldGeometry): number {
  if (geometry.type === 'Polygon') return polygonAreaMeters(geometry.coordinates) / SQ_METERS_PER_ACRE
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.reduce((sum, poly) => sum + polygonAreaMeters(poly), 0) / SQ_METERS_PER_ACRE
  }
  return 0
}

export function perimeterMiles(geometry: FieldGeometry): number {
  const ringPerimeter = (rings: LngLat[][]) => rings.reduce((sum, ring) => {
    if (ring.length < 2) return sum
    const closed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
    return sum + lineMeters(closed ? ring : [...ring, ring[0]])
  }, 0)
  if (geometry.type === 'Polygon') return ringPerimeter(geometry.coordinates) / METERS_PER_MILE
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.reduce((sum, poly) => sum + ringPerimeter(poly), 0) / METERS_PER_MILE
  }
  return 0
}

export function geometryBounds(geometries: readonly FieldGeometry[]): [LngLat, LngLat] | null {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const visit = (value: unknown) => {
    if (!Array.isArray(value)) return
    if (typeof value[0] === 'number' && typeof value[1] === 'number') {
      minX = Math.min(minX, value[0])
      maxX = Math.max(maxX, value[0])
      minY = Math.min(minY, value[1])
      maxY = Math.max(maxY, value[1])
      return
    }
    for (const item of value) visit(item)
  }
  for (const g of geometries) visit(g.coordinates)
  if (!Number.isFinite(minX)) return null
  return [[minX, minY], [maxX, maxY]]
}

export function featureAnchor(feature: FieldFeature): LngLat | null {
  const bounds = geometryBounds([feature.geometry])
  if (!bounds) return null
  return [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2]
}

// ---------------------------------------------------------------------------
// Feature building
// ---------------------------------------------------------------------------

interface Draft {
  name: string
  notes: string
  folder: string
  color: string | null
  iconToken: string
}

interface Collector {
  features: FieldFeature[]
  invalid: number
}

function cleanText(value: string, max: number): string {
  return value.replace(/\r/g, '').trim().slice(0, max)
}

/** Descriptions are often HTML; keep readable plain text. */
function plainNotes(value: string): string {
  const stripped = /<[a-z!/]/i.test(value)
    ? decodeXmlEntities(value.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|tr)>/gi, '\n').replace(/<[^>]+>/g, ''))
    : value
  return cleanText(stripped.replace(/\n{3,}/g, '\n\n'), MAX_NOTES)
}

let idCounter = 0
function nextId(prefix: string): string {
  idCounter += 1
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function pushGeometry(out: Collector, draft: Draft, kind: FieldKind, geometry: FieldGeometry) {
  if (out.features.length >= MAX_FIELD_FEATURES) return
  out.features.push({
    id: nextId('ff'),
    importId: '',
    kind,
    name: cleanText(draft.name, MAX_NAME),
    notes: draft.notes,
    folder: cleanText(draft.folder, MAX_NAME),
    color: draft.color,
    iconToken: cleanText(draft.iconToken, MAX_NAME),
    geometry,
  })
}

function closeRing(ring: LngLat[]): LngLat[] {
  if (ring.length < 3) return ring
  const first = ring[0]
  const last = ring[ring.length - 1]
  return first[0] === last[0] && first[1] === last[1] ? ring : [...ring, first]
}

// ---------------------------------------------------------------------------
// GPX
// ---------------------------------------------------------------------------

const GPX_COLOR_NAMES: Record<string, string> = {
  black: '#111827', darkred: '#991b1b', darkgreen: '#166534', darkyellow: '#a16207', darkblue: '#1e3a8a',
  darkmagenta: '#86198f', darkcyan: '#155e75', lightgray: '#d1d5db', darkgray: '#4b5563', red: '#ef4444',
  green: '#22c55e', yellow: '#eab308', blue: '#3b82f6', magenta: '#d946ef', cyan: '#06b6d4', white: '#ffffff',
  transparent: '', orange: '#f97316', purple: '#8b5cf6', brown: '#92400e', pink: '#ec4899',
}

function gpxColor(node: XmlNode): string | null {
  for (const name of ['displaycolor', 'color', 'linecolor']) {
    for (const found of descendants(node, name)) {
      const text = nodeText(found)
      if (!text) continue
      const named = GPX_COLOR_NAMES[text.toLowerCase().replace(/\s+/g, '')]
      if (named !== undefined) {
        if (named) return named
        continue
      }
      const css = cssColorToHex(text)
      if (css) return css
    }
  }
  return null
}

function extensionValue(node: XmlNode, names: string[]): string {
  const ext = kid(node, 'extensions')
  if (!ext) return ''
  for (const name of names) {
    for (const found of descendants(ext, name)) {
      const text = nodeText(found)
      if (text) return text
    }
  }
  return ''
}

function gpxPoint(node: XmlNode): LngLat | null {
  return validPoint(node.attrs.lon ?? node.attrs.lng, node.attrs.lat)
}

function parseGpx(root: XmlNode, out: Collector) {
  for (const wpt of descendants(root, 'wpt')) {
    const point = gpxPoint(wpt)
    if (!point) {
      out.invalid += 1
      continue
    }
    const icon = childText(wpt, 'sym') || extensionValue(wpt, ['icon', 'onx_icon', 'symbol']) || childText(wpt, 'type')
    pushGeometry(out, {
      name: childText(wpt, 'name'),
      notes: plainNotes(childText(wpt, 'desc') || childText(wpt, 'cmt')),
      folder: extensionValue(wpt, ['folder', 'group']),
      color: gpxColor(wpt),
      iconToken: icon,
    }, 'waypoint', { type: 'Point', coordinates: point })
  }
  for (const trk of descendants(root, 'trk')) {
    const segments: LngLat[][] = []
    for (const seg of kids(trk, 'trkseg')) {
      const line = kids(seg, 'trkpt').map(gpxPoint).filter((p): p is LngLat => p !== null)
      if (line.length >= 2) segments.push(line)
    }
    if (!segments.length) {
      out.invalid += 1
      continue
    }
    pushGeometry(out, {
      name: childText(trk, 'name'),
      notes: plainNotes(childText(trk, 'desc') || childText(trk, 'cmt')),
      folder: extensionValue(trk, ['folder', 'group']),
      color: gpxColor(trk),
      iconToken: childText(trk, 'type'),
    }, 'track', segments.length === 1
      ? { type: 'LineString', coordinates: segments[0] }
      : { type: 'MultiLineString', coordinates: segments })
  }
  for (const rte of descendants(root, 'rte')) {
    const line = kids(rte, 'rtept').map(gpxPoint).filter((p): p is LngLat => p !== null)
    if (line.length < 2) {
      out.invalid += 1
      continue
    }
    pushGeometry(out, {
      name: childText(rte, 'name'),
      notes: plainNotes(childText(rte, 'desc') || childText(rte, 'cmt')),
      folder: extensionValue(rte, ['folder', 'group']),
      color: gpxColor(rte),
      iconToken: childText(rte, 'type'),
    }, 'track', { type: 'LineString', coordinates: line })
  }
}

// ---------------------------------------------------------------------------
// KML
// ---------------------------------------------------------------------------

interface KmlStyle {
  iconColor: string | null
  lineColor: string | null
  polyColor: string | null
  iconHref: string
}

function readStyle(node: XmlNode): KmlStyle {
  const icon = kid(node, 'iconstyle')
  const line = kid(node, 'linestyle')
  const poly = kid(node, 'polystyle')
  const iconEl = icon ? kid(icon, 'icon') : null
  return {
    iconColor: icon ? kmlColorToHex(childText(icon, 'color')) : null,
    lineColor: line ? kmlColorToHex(childText(line, 'color')) : null,
    polyColor: poly ? kmlColorToHex(childText(poly, 'color')) : null,
    iconHref: iconEl ? childText(iconEl, 'href') : '',
  }
}

function mergeStyle(base: KmlStyle | null, extra: KmlStyle): KmlStyle {
  if (!base) return extra
  return {
    iconColor: extra.iconColor ?? base.iconColor,
    lineColor: extra.lineColor ?? base.lineColor,
    polyColor: extra.polyColor ?? base.polyColor,
    iconHref: extra.iconHref || base.iconHref,
  }
}

function collectKmlStyles(root: XmlNode): Map<string, KmlStyle> {
  const styles = new Map<string, KmlStyle>()
  for (const style of descendants(root, 'style')) {
    if (style.attrs.id) styles.set(style.attrs.id, readStyle(style))
  }
  for (const map of descendants(root, 'stylemap')) {
    if (!map.attrs.id) continue
    const pairs = kids(map, 'pair')
    const normal = pairs.find(pair => childText(pair, 'key').toLowerCase() === 'normal') ?? pairs[0]
    const url = normal ? childText(normal, 'styleurl').replace(/^#/, '') : ''
    const target = url ? styles.get(url) : normal ? (kid(normal, 'style') ? readStyle(kid(normal, 'style')!) : null) : null
    if (target) styles.set(map.attrs.id, target)
  }
  return styles
}

function extendedData(placemark: XmlNode): Record<string, string> {
  const out: Record<string, string> = {}
  const ext = kid(placemark, 'extendeddata')
  if (!ext) return out
  for (const data of descendants(ext, 'data')) {
    const key = (data.attrs.name ?? '').trim().toLowerCase()
    if (key) out[key] = childText(data, 'value') || nodeText(data)
  }
  for (const data of descendants(ext, 'simpledata')) {
    const key = (data.attrs.name ?? '').trim().toLowerCase()
    if (key) out[key] = nodeText(data)
  }
  return out
}

function pick(record: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function iconTokenFromHref(href: string): string {
  const clean = href.split(/[?#]/)[0]
  const file = clean.slice(clean.lastIndexOf('/') + 1)
  return file.replace(/\.(png|jpe?g|svg|gif|webp)$/i, '')
}

type PolyOrLine = { kind: 'track' | 'area'; geometry: FieldGeometry }

function kmlGeometries(node: XmlNode, points: LngLat[], shapes: PolyOrLine[]) {
  for (const child of node.children) {
    switch (child.name) {
      case 'point': {
        const coords = parseKmlCoordinates(childText(child, 'coordinates'))
        if (coords[0]) points.push(coords[0])
        break
      }
      case 'linestring':
      case 'linearring': {
        const coords = parseKmlCoordinates(childText(child, 'coordinates'))
        if (coords.length >= 2) shapes.push({ kind: 'track', geometry: { type: 'LineString', coordinates: coords } })
        break
      }
      case 'polygon': {
        const outer = kid(child, 'outerboundaryis')
        const outerRing = outer ? kid(outer, 'linearring') : null
        const ring = outerRing ? closeRing(parseKmlCoordinates(childText(outerRing, 'coordinates'))) : []
        if (ring.length < 4) break
        const rings = [ring]
        for (const inner of kids(child, 'innerboundaryis')) {
          const hole = kid(inner, 'linearring')
          const holeRing = hole ? closeRing(parseKmlCoordinates(childText(hole, 'coordinates'))) : []
          if (holeRing.length >= 4) rings.push(holeRing)
        }
        shapes.push({ kind: 'area', geometry: { type: 'Polygon', coordinates: rings } })
        break
      }
      case 'multigeometry':
      case 'multitrack':
      case 'track':
        if (child.name === 'track') {
          const coords: LngLat[] = []
          for (const coord of kids(child, 'coord')) {
            const [lng, lat] = nodeText(coord).split(/\s+/)
            const point = validPoint(lng, lat)
            if (point) coords.push(point)
          }
          if (coords.length >= 2) shapes.push({ kind: 'track', geometry: { type: 'LineString', coordinates: coords } })
        } else {
          kmlGeometries(child, points, shapes)
        }
        break
      default:
        break
    }
  }
}

function parseKml(root: XmlNode, out: Collector) {
  const styles = collectKmlStyles(root)

  const visit = (node: XmlNode, folder: string) => {
    for (const child of node.children) {
      if (child.name === 'folder' || child.name === 'document') {
        const name = childText(child, 'name')
        visit(child, child.name === 'folder' && name ? name : folder)
        continue
      }
      if (child.name !== 'placemark') {
        // Placemarks can also sit inside other containers.
        if (child.children.length && child.name !== 'style' && child.name !== 'stylemap') visit(child, folder)
        continue
      }
      const placemark = child
      const ext = extendedData(placemark)
      let style: KmlStyle | null = null
      const styleUrl = childText(placemark, 'styleurl')
      if (styleUrl) {
        const key = styleUrl.replace(/^#/, '')
        style = styles.get(key) ?? styles.get(styleUrl.slice(styleUrl.lastIndexOf('#') + 1)) ?? null
      }
      const inline = kid(placemark, 'style')
      if (inline) style = mergeStyle(style, readStyle(inline))

      const extColor = pick(ext, ['color', 'onx_color', 'marker-color', 'line_color', 'fill_color'])
      const iconToken =
        pick(ext, ['icon', 'onx_icon', 'icon_name', 'iconname', 'symbol', 'sym', 'type', 'category', 'waypoint_type']) ||
        (style?.iconHref ? iconTokenFromHref(style.iconHref) : '') ||
        (styleUrl && !styles.has(styleUrl.replace(/^#/, '')) ? iconTokenFromHref(styleUrl) : '')
      const base: Draft = {
        name: childText(placemark, 'name'),
        notes: plainNotes(childText(placemark, 'description') || pick(ext, ['notes', 'description', 'note'])),
        folder: pick(ext, ['folder', 'group']) || folder,
        color: null,
        iconToken,
      }
      const points: LngLat[] = []
      const shapes: PolyOrLine[] = []
      kmlGeometries(placemark, points, shapes)
      if (!points.length && !shapes.length) out.invalid += 1
      for (const point of points) {
        pushGeometry(out, {
          ...base,
          color: cssOrKmlExtColor(extColor) ?? style?.iconColor ?? null,
        }, 'waypoint', { type: 'Point', coordinates: point })
      }
      for (const shape of shapes) {
        const color = shape.kind === 'track'
          ? cssOrKmlExtColor(extColor) ?? style?.lineColor ?? null
          : cssOrKmlExtColor(extColor) ?? style?.polyColor ?? style?.lineColor ?? null
        pushGeometry(out, { ...base, color }, shape.kind, shape.geometry)
      }
    }
  }
  visit(root, '')
}

/** ExtendedData colors: onX writes plain #rrggbb / names; 8-digit values are treated as KML aabbggrr. */
function cssOrKmlExtColor(value: string): string | null {
  if (!value) return null
  const hex = value.trim().replace(/^#/, '')
  if (/^[0-9a-f]{8}$/i.test(hex)) return kmlColorToHex(hex)
  return cssColorToHex(value)
}

// ---------------------------------------------------------------------------
// GeoJSON
// ---------------------------------------------------------------------------

function geojsonFeatures(data: unknown): unknown[] | null {
  if (Array.isArray(data)) return data
  if (!data || typeof data !== 'object') return null
  const record = data as { type?: unknown; features?: unknown }
  if (record.type === 'FeatureCollection' && Array.isArray(record.features)) return record.features
  if (record.type === 'Feature') return [data]
  if (typeof record.type === 'string' && ['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon', 'GeometryCollection'].includes(record.type)) {
    return [{ type: 'Feature', geometry: data, properties: {} }]
  }
  return null
}

function propString(props: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = props[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  }
  // Case-insensitive fallback.
  const lower = new Map(Object.keys(props).map(k => [k.toLowerCase(), k]))
  for (const key of keys) {
    const actual = lower.get(key.toLowerCase())
    const value = actual ? props[actual] : undefined
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function lineOf(coords: unknown): LngLat[] {
  if (!Array.isArray(coords)) return []
  return coords
    .map(c => (Array.isArray(c) ? validPoint(c[0], c[1]) : null))
    .filter((p): p is LngLat => p !== null)
}

function polygonOf(coords: unknown): LngLat[][] {
  if (!Array.isArray(coords)) return []
  return coords.map(ring => closeRing(lineOf(ring))).filter(ring => ring.length >= 4)
}

function parseGeoJsonGeometry(geometry: unknown, draft: Draft, out: Collector) {
  if (!geometry || typeof geometry !== 'object') {
    out.invalid += 1
    return
  }
  const g = geometry as { type?: unknown; coordinates?: unknown; geometries?: unknown }
  switch (g.type) {
    case 'Point': {
      const c = Array.isArray(g.coordinates) ? validPoint(g.coordinates[0], g.coordinates[1]) : null
      if (c) pushGeometry(out, draft, 'waypoint', { type: 'Point', coordinates: c })
      else out.invalid += 1
      break
    }
    case 'MultiPoint': {
      const pts = lineOf(g.coordinates)
      if (!pts.length) out.invalid += 1
      for (const p of pts) pushGeometry(out, draft, 'waypoint', { type: 'Point', coordinates: p })
      break
    }
    case 'LineString': {
      const line = lineOf(g.coordinates)
      if (line.length >= 2) pushGeometry(out, draft, 'track', { type: 'LineString', coordinates: line })
      else out.invalid += 1
      break
    }
    case 'MultiLineString': {
      const lines = Array.isArray(g.coordinates) ? g.coordinates.map(lineOf).filter(l => l.length >= 2) : []
      if (!lines.length) out.invalid += 1
      else if (lines.length === 1) pushGeometry(out, draft, 'track', { type: 'LineString', coordinates: lines[0] })
      else pushGeometry(out, draft, 'track', { type: 'MultiLineString', coordinates: lines })
      break
    }
    case 'Polygon': {
      const rings = polygonOf(g.coordinates)
      if (rings.length) pushGeometry(out, draft, 'area', { type: 'Polygon', coordinates: rings })
      else out.invalid += 1
      break
    }
    case 'MultiPolygon': {
      const polys = Array.isArray(g.coordinates) ? g.coordinates.map(polygonOf).filter(p => p.length) : []
      if (!polys.length) out.invalid += 1
      else if (polys.length === 1) pushGeometry(out, draft, 'area', { type: 'Polygon', coordinates: polys[0] })
      else pushGeometry(out, draft, 'area', { type: 'MultiPolygon', coordinates: polys })
      break
    }
    case 'GeometryCollection': {
      if (Array.isArray(g.geometries)) for (const sub of g.geometries) parseGeoJsonGeometry(sub, draft, out)
      break
    }
    default:
      out.invalid += 1
  }
}

function parseGeoJson(text: string, out: Collector): boolean {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return false
  }
  const features = geojsonFeatures(data)
  if (!features) return false
  for (const feature of features) {
    if (!feature || typeof feature !== 'object') continue
    const record = feature as { geometry?: unknown; properties?: unknown }
    const props = record.properties && typeof record.properties === 'object'
      ? record.properties as Record<string, unknown>
      : {}
    const geomType = record.geometry && typeof record.geometry === 'object'
      ? String((record.geometry as { type?: unknown }).type ?? '')
      : ''
    const isPoint = geomType === 'Point' || geomType === 'MultiPoint'
    const colorKeys = isPoint
      ? ['marker-color', 'markerColor', 'color', 'icon-color', 'iconColor', 'stroke', 'fill']
      : geomType.includes('Polygon')
        ? ['fill', 'color', 'stroke', 'marker-color']
        : ['stroke', 'color', 'line_color', 'marker-color']
    const draft: Draft = {
      name: propString(props, ['name', 'title', 'label']),
      notes: plainNotes(propString(props, ['description', 'notes', 'desc', 'cmt', 'comment', 'note'])),
      folder: propString(props, ['folder', 'group', 'collection']),
      color: cssColorToHex(propString(props, colorKeys)),
      iconToken: propString(props, ['icon', 'onx_icon', 'symbol', 'sym', 'marker-symbol', 'icon-name', 'category', 'type']),
    }
    parseGeoJsonGeometry(record.geometry, draft, out)
  }
  return true
}

// ---------------------------------------------------------------------------
// ZIP (KMZ) reader: central directory + stored/deflate entries
// ---------------------------------------------------------------------------

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot open KMZ files.')
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export interface ZipEntry {
  name: string
  method: number
  compressedSize: number
  localOffset: number
}

export function listZipEntries(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let eocd = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('This KMZ file could not be read.')
  const count = view.getUint16(eocd + 10, true)
  let offset = view.getUint32(eocd + 16, true)
  const entries: ZipEntry[] = []
  const decoder = new TextDecoder()
  for (let n = 0; n < count; n += 1) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) break
    const method = view.getUint16(offset + 10, true)
    const compressedSize = view.getUint32(offset + 20, true)
    const nameLen = view.getUint16(offset + 28, true)
    const extraLen = view.getUint16(offset + 30, true)
    const commentLen = view.getUint16(offset + 32, true)
    const localOffset = view.getUint32(offset + 42, true)
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen))
    entries.push({ name, method, compressedSize, localOffset })
    offset += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

export async function readZipEntry(bytes: Uint8Array, entry: ZipEntry): Promise<Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const at = entry.localOffset
  if (at + 30 > bytes.length || view.getUint32(at, true) !== 0x04034b50) throw new Error('This KMZ file could not be read.')
  const nameLen = view.getUint16(at + 26, true)
  const extraLen = view.getUint16(at + 28, true)
  const start = at + 30 + nameLen + extraLen
  const data = bytes.subarray(start, start + entry.compressedSize)
  if (entry.method === 0) return data
  if (entry.method === 8) return inflateRaw(data)
  throw new Error('This KMZ uses an unsupported compression method.')
}

/** Extract the KML text from a KMZ archive (doc.kml preferred). */
export async function kmzToKml(bytes: Uint8Array): Promise<string> {
  const entries = listZipEntries(bytes).filter(entry => /\.kml$/i.test(entry.name))
  if (!entries.length) throw new Error('No KML file found inside the KMZ.')
  entries.sort((a, b) => Number(/(^|\/)doc\.kml$/i.test(b.name)) - Number(/(^|\/)doc\.kml$/i.test(a.name)))
  const decoder = new TextDecoder('utf-8')
  const parts: string[] = []
  for (const entry of entries) parts.push(decoder.decode(await readZipEntry(bytes, entry)))
  if (parts.length === 1) return parts[0]
  // Merge extra KML files into one document.
  return parts[0].replace(/<\/kml>\s*$/i, '') +
    parts.slice(1).map(part => part.replace(/^[\s\S]*?<kml[^>]*>/i, '').replace(/<\/kml>\s*$/i, '')).join('') +
    '</kml>'
}

// ---------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------

export function detectFormat(fileName: string, bytes?: Uint8Array, text?: string): FieldFormat | null {
  const lower = fileName.toLowerCase()
  if (bytes && bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return 'kmz'
  if (lower.endsWith('.kmz')) return 'kmz'
  const trimmed = (text ?? '').replace(/^\uFEFF/, '').trim()
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'geojson'
  if (trimmed.startsWith('<')) {
    if (/<(?:[A-Za-z0-9_.-]+:)?kml\b/i.test(trimmed) || /<placemark\b/i.test(trimmed)) return 'kml'
    if (/<(?:[A-Za-z0-9_.-]+:)?gpx\b/i.test(trimmed)) return 'gpx'
    return lower.endsWith('.kml') ? 'kml' : 'gpx'
  }
  if (lower.endsWith('.kml')) return 'kml'
  if (lower.endsWith('.gpx')) return 'gpx'
  if (lower.endsWith('.geojson') || lower.endsWith('.json')) return 'geojson'
  return null
}

function finish(format: FieldFormat, out: Collector): ParseResult {
  const errors: string[] = []
  if (!out.features.length) errors.push('No waypoints, tracks, or area shapes were found in that file.')
  if (out.features.length >= MAX_FIELD_FEATURES) errors.push(`Stopped at ${MAX_FIELD_FEATURES.toLocaleString('en-US')} features.`)
  if (out.invalid) errors.push(`Skipped ${out.invalid} item${out.invalid === 1 ? '' : 's'} without usable coordinates.`)
  return { format, features: out.features, errors }
}

export function parseFieldText(text: string, fileName = ''): ParseResult {
  const trimmed = text.replace(/^\uFEFF/, '')
  if (trimmed.length > MAX_TEXT_CHARS) return { format: null, features: [], errors: ['That file is too large to import.'] }
  const format = detectFormat(fileName, undefined, trimmed)
  const out: Collector = { features: [], invalid: 0 }
  if (format === 'geojson') {
    if (!parseGeoJson(trimmed.trim(), out)) return { format, features: [], errors: ['This GeoJSON file could not be read.'] }
    return finish(format, out)
  }
  if (format === 'gpx' || format === 'kml') {
    const root = parseXml(trimmed)
    if (!root) return { format, features: [], errors: ['This file could not be read.'] }
    if (format === 'kml') parseKml(root, out)
    else parseGpx(root, out)
    return finish(format, out)
  }
  return { format: null, features: [], errors: ['Choose a GPX, KML, KMZ, or GeoJSON file.'] }
}

export async function parseFieldFile(file: { name: string; arrayBuffer(): Promise<ArrayBuffer>; text(): Promise<string> }): Promise<ParseResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const format = detectFormat(file.name, bytes)
  if (format === 'kmz') {
    try {
      const kml = await kmzToKml(bytes)
      const result = parseFieldText(kml, 'doc.kml')
      return { ...result, format: 'kmz' }
    } catch (error) {
      return { format: 'kmz', features: [], errors: [error instanceof Error ? error.message : 'This KMZ file could not be read.'] }
    }
  }
  return parseFieldText(new TextDecoder('utf-8').decode(bytes), file.name)
}

export function createFieldImport(fileName: string, format: FieldFormat, features: FieldFeature[], now = new Date()): FieldImport {
  const id = nextId('fi')
  return {
    id,
    fileName: cleanText(fileName, MAX_NAME) || 'Imported file',
    format,
    importedAt: now.toISOString(),
    visible: true,
    features: features.map(feature => ({ ...feature, importId: id })),
  }
}

export function countKinds(features: readonly FieldFeature[]): { waypoints: number; tracks: number; areas: number } {
  const counts = { waypoints: 0, tracks: 0, areas: 0 }
  for (const feature of features) {
    if (feature.kind === 'waypoint') counts.waypoints += 1
    else if (feature.kind === 'track') counts.tracks += 1
    else counts.areas += 1
  }
  return counts
}

export function kindSummary(features: readonly FieldFeature[]): string {
  const c = countKinds(features)
  const parts: string[] = []
  if (c.waypoints) parts.push(`${c.waypoints} waypoint${c.waypoints === 1 ? '' : 's'}`)
  if (c.tracks) parts.push(`${c.tracks} track${c.tracks === 1 ? '' : 's'}`)
  if (c.areas) parts.push(`${c.areas} area${c.areas === 1 ? '' : 's'}`)
  return parts.join(' · ') || 'Nothing imported'
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

function isGeometry(value: unknown): value is FieldGeometry {
  if (!value || typeof value !== 'object') return false
  const g = value as { type?: unknown; coordinates?: unknown }
  return typeof g.type === 'string' &&
    ['Point', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'].includes(g.type) &&
    Array.isArray(g.coordinates)
}

export function parseStoredFieldImports(raw: string | null): FieldImportState {
  const empty: FieldImportState = { version: 1, imports: [] }
  if (!raw) return empty
  try {
    const data = JSON.parse(raw) as { imports?: unknown }
    if (!Array.isArray(data.imports)) return empty
    const imports: FieldImport[] = []
    for (const item of data.imports) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Partial<FieldImport>
      if (typeof rec.id !== 'string' || !Array.isArray(rec.features)) continue
      const features: FieldFeature[] = []
      for (const f of rec.features as Partial<FieldFeature>[]) {
        if (!f || typeof f !== 'object' || typeof f.id !== 'string' || !isGeometry(f.geometry)) continue
        const kind: FieldKind = f.kind === 'track' || f.kind === 'area' ? f.kind : 'waypoint'
        features.push({
          id: f.id,
          importId: rec.id,
          kind,
          name: typeof f.name === 'string' ? f.name : '',
          notes: typeof f.notes === 'string' ? f.notes : '',
          folder: typeof f.folder === 'string' ? f.folder : '',
          color: typeof f.color === 'string' && /^#[0-9a-f]{6}$/i.test(f.color) ? f.color.toLowerCase() : null,
          iconToken: typeof f.iconToken === 'string' ? f.iconToken : '',
          geometry: f.geometry,
        })
      }
      const format: FieldFormat = rec.format === 'kml' || rec.format === 'kmz' || rec.format === 'geojson' ? rec.format : 'gpx'
      imports.push({
        id: rec.id,
        fileName: typeof rec.fileName === 'string' ? rec.fileName : 'Imported file',
        format,
        importedAt: typeof rec.importedAt === 'string' ? rec.importedAt : '',
        visible: rec.visible !== false,
        features,
      })
    }
    return { version: 1, imports }
  } catch {
    return empty
  }
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function loadFieldImports(storage: StorageLike | null): FieldImportState {
  try {
    return parseStoredFieldImports(storage?.getItem(FIELD_IMPORTS_KEY) ?? null)
  } catch {
    return { version: 1, imports: [] }
  }
}

/** Save; if the quota is exceeded, drop the oldest imports until it fits. */
export function saveFieldImports(storage: StorageLike | null, state: FieldImportState): { saved: boolean; dropped: number; message?: string } {
  if (!storage) return { saved: false, dropped: 0, message: 'Browser storage is not available, so imports will not survive a reload.' }
  let dropped = 0
  const working = [...state.imports]
  while (true) {
    try {
      storage.setItem(FIELD_IMPORTS_KEY, JSON.stringify({ version: 1, imports: working }))
      if (dropped) {
        state.imports = working
        return { saved: true, dropped, message: `Browser storage was full, so ${dropped} older import${dropped === 1 ? '' : 's'} ${dropped === 1 ? 'was' : 'were'} removed.` }
      }
      return { saved: true, dropped: 0 }
    } catch {
      if (working.length <= 1) {
        return { saved: false, dropped, message: 'Browser storage is full. This import shows now but may not survive a reload.' }
      }
      working.shift()
      dropped += 1
    }
  }
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function fieldFeaturesToGeoJSON(features: readonly FieldFeature[], iconKeyOf: (f: FieldFeature) => string = f => f.iconToken): string {
  return JSON.stringify({
    type: 'FeatureCollection',
    features: features.map(f => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        name: f.name,
        description: f.notes,
        folder: f.folder,
        kind: f.kind,
        icon: f.kind === 'waypoint' ? iconKeyOf(f) : undefined,
        color: f.color ?? undefined,
        'marker-color': f.kind === 'waypoint' ? f.color ?? undefined : undefined,
        stroke: f.kind !== 'waypoint' ? f.color ?? undefined : undefined,
        fill: f.kind === 'area' ? f.color ?? undefined : undefined,
      },
    })),
  }, null, 2)
}

export function fieldFeaturesToGpx(features: readonly FieldFeature[], iconLabelOf: (f: FieldFeature) => string = f => f.iconToken): string {
  const lines: string[] = []
  for (const f of features) {
    const meta =
      (f.name ? `    <name>${escapeXml(f.name)}</name>\n` : '') +
      (f.notes ? `    <desc>${escapeXml(f.notes)}</desc>\n` : '')
    const ext = (f.folder || f.color)
      ? `    <extensions>\n` +
        (f.folder ? `      <olr:folder>${escapeXml(f.folder)}</olr:folder>\n` : '') +
        (f.color ? `      <olr:color>${escapeXml(f.color)}</olr:color>\n` : '') +
        `    </extensions>\n`
      : ''
    if (f.kind === 'waypoint' && f.geometry.type === 'Point') {
      const [lng, lat] = f.geometry.coordinates
      const sym = iconLabelOf(f)
      lines.push(`  <wpt lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}">\n` + meta + (sym ? `    <sym>${escapeXml(sym)}</sym>\n` : '') + ext + '  </wpt>')
    } else if (f.kind === 'track') {
      const segments = f.geometry.type === 'LineString' ? [f.geometry.coordinates]
        : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : []
      const segs = segments.map(seg =>
        '    <trkseg>\n' + seg.map(([lng, lat]) => `      <trkpt lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}"/>`).join('\n') + '\n    </trkseg>\n',
      ).join('')
      lines.push('  <trk>\n' + meta + ext + segs + '  </trk>')
    } else if (f.kind === 'area') {
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates]
        : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : []
      for (const poly of polys) {
        const segs = poly.map(ring =>
          '    <trkseg>\n' + ring.map(([lng, lat]) => `      <trkpt lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}"/>`).join('\n') + '\n    </trkseg>\n',
        ).join('')
        lines.push('  <trk>\n' + meta + (f.name ? '' : '') + ext + segs + '  </trk>')
      }
    }
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<gpx version="1.1" creator="open-land-records" xmlns="http://www.topografix.com/GPX/1/1" xmlns:olr="https://openlandrecords.org/gpx/1">\n' +
    (lines.length ? lines.join('\n') + '\n' : '') +
    '</gpx>\n'
}
