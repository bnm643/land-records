/**
 * Browser waypoints. The older single pin (`land-records-pin`) is read once
 * and copied into this list. The old key is left in place for older builds.
 */

import { loadPin } from './pinPlace'

export const WAYPOINTS_KEY = 'land-records-waypoints'
export const MAX_WAYPOINTS = 2000
const MAX_TITLE = 120
const MAX_NOTES = 4000
const MAX_IMPORT_CHARS = 5_000_000
const LEGACY_COLOR = '#b45309'
const CAP_MESSAGE = `Stopped at ${MAX_WAYPOINTS.toLocaleString('en-US')} waypoints.`

export const WAYPOINT_CATEGORIES = [
  { id: 'gate', label: 'Gate', color: '#4b5563', sym: 'Gate' },
  { id: 'headgate', label: 'Headgate / Water', color: '#0284c7', sym: 'Drinking Water' },
  { id: 'camp', label: 'Camp', color: '#c2410c', sym: 'Campground' },
  { id: 'glassing', label: 'Glassing / Stand', color: '#7c3aed', sym: 'Scenic Area' },
  { id: 'trailhead', label: 'Trailhead', color: '#15803d', sym: 'Trail Head' },
  { id: 'hazard', label: 'Fence / Hazard', color: '#dc2626', sym: 'Danger' },
  { id: 'wildlife', label: 'Wildlife / Sign', color: '#0f766e', sym: 'Information' },
  { id: 'parking', label: 'Parking', color: '#1d4ed8', sym: 'Parking Area' },
  { id: 'custom', label: 'Custom', color: '#b45309', sym: 'Waypoint' },
] as const

export type WaypointCategory = (typeof WAYPOINT_CATEGORIES)[number]['id']

export interface WaypointCategoryDef {
  id: WaypointCategory
  label: string
  color: string
  sym: string
}

export interface Waypoint {
  id: string
  title: string
  notes: string
  category: WaypointCategory
  color: string
  lat: number
  lng: number
  createdAt: string
  updatedAt: string
}

export interface WaypointState {
  version: 1
  waypoints: Waypoint[]
  showPins: boolean
  categoryFilter: WaypointCategory | 'all'
}

export interface WaypointDraft {
  lat: number | string
  lng: number | string
  title?: unknown
  notes?: unknown
  category?: unknown
  color?: unknown
  id?: unknown
  createdAt?: unknown
  updatedAt?: unknown
}

export interface WaypointPatch {
  title?: unknown
  notes?: unknown
  category?: unknown
  color?: unknown
}

export interface ImportResult {
  added: Waypoint[]
  skippedDuplicate: number
  invalid: number
  errors: string[]
}

const SYM_RULES: Array<[RegExp, WaypointCategory]> = [
  [/\bgate\b/i, 'gate'],
  [/\bhead\s*gate\b|\bdrinking water\b|\bwater source\b|\bwater\b/i, 'headgate'],
  [/\bcamp/i, 'camp'],
  [/\bglass|\bstand\b|\bscenic\b|\boverlook\b|\bbinocular/i, 'glassing'],
  [/\btrail/i, 'trailhead'],
  [/\bhazard\b|\bdanger\b|\bfence\b|\bwarning\b/i, 'hazard'],
  [/\bwildlife\b|\banimal\b|\bsign\b|\binformation\b/i, 'wildlife'],
  [/\bparking\b/i, 'parking'],
]

export function emptyWaypointState(): WaypointState {
  return { version: 1, waypoints: [], showPins: true, categoryFilter: 'all' }
}

export function isCategory(value: unknown): value is WaypointCategory {
  return typeof value === 'string' && WAYPOINT_CATEGORIES.some(item => item.id === value)
}

export function categoryDef(id: WaypointCategory): WaypointCategoryDef {
  return WAYPOINT_CATEGORIES.find(item => item.id === id) || WAYPOINT_CATEGORIES[WAYPOINT_CATEGORIES.length - 1]
}

export function normalizeColor(value: unknown, fallback: string): string {
  const raw = typeof value === 'string' ? value.trim() : ''
  const match = raw.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)
  if (!match) return fallback.toLowerCase()
  const hex = match[1]
  const full = hex.length === 3 ? hex.split('').map(ch => ch + ch).join('') : hex
  return `#${full.toLowerCase()}`
}

export function validId(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const id = value.trim()
  if (!/^[A-Za-z0-9._:-]{1,80}$/.test(id)) return null
  return id
}

export function newWaypointId(): string {
  const uuid = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `wp-${uuid}`
}

export function validLatLng(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  const la = typeof lat === 'number' ? lat : typeof lat === 'string' && lat.trim() ? Number(lat) : Number.NaN
  const ln = typeof lng === 'number' ? lng : typeof lng === 'string' && lng.trim() ? Number(lng) : Number.NaN
  if (!Number.isFinite(la) || !Number.isFinite(ln)) return null
  if (la < -90 || la > 90 || ln < -180 || ln > 180) return null
  return { lat: Number(la.toFixed(6)), lng: Number(ln.toFixed(6)) }
}

function clampTitle(value: unknown): string {
  if (typeof value !== 'string') return 'Waypoint'
  const title = value.trim().slice(0, MAX_TITLE)
  return title || 'Waypoint'
}

function clampNotes(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, MAX_NOTES)
}

function validTime(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

export function createWaypoint(draft: WaypointDraft, now = new Date()): Waypoint | null {
  const coords = validLatLng(draft.lat, draft.lng)
  if (!coords) return null
  const category = isCategory(draft.category) ? draft.category : 'custom'
  const createdAt = validTime(draft.createdAt) || now.toISOString()
  const updatedAt = validTime(draft.updatedAt) || createdAt
  return {
    id: validId(draft.id) || newWaypointId(),
    title: clampTitle(draft.title),
    notes: clampNotes(draft.notes),
    category,
    color: normalizeColor(draft.color, categoryDef(category).color),
    lat: coords.lat,
    lng: coords.lng,
    createdAt,
    updatedAt,
  }
}

export function nextWaypointTitle(waypoints: readonly { title: string }[]): string {
  const titles = new Set(waypoints.map(item => item.title.trim().toLowerCase()))
  if (!titles.has('waypoint')) return 'Waypoint'
  let n = 2
  while (titles.has(`waypoint ${n}`)) n += 1
  return `Waypoint ${n}`
}

export function dedupeKey(waypoint: { lat: number; lng: number; title: string }): string {
  return `${waypoint.lat.toFixed(5)}|${waypoint.lng.toFixed(5)}|${waypoint.title.trim().toLowerCase()}`
}

export function insertWaypoint(state: WaypointState, waypoint: Waypoint): WaypointState {
  return { ...state, waypoints: [...state.waypoints, waypoint] }
}

export function updateWaypoint(state: WaypointState, id: string, patch: WaypointPatch, now = new Date()): WaypointState {
  let changed = false
  const waypoints = state.waypoints.map(wp => {
    if (wp.id !== id) return wp
    const category = isCategory(patch.category) ? patch.category : wp.category
    const color = patch.color !== undefined ? normalizeColor(patch.color, categoryDef(category).color) : wp.color
    const title = patch.title !== undefined ? clampTitle(patch.title) : wp.title
    const notes = patch.notes !== undefined ? clampNotes(patch.notes) : wp.notes
    if (title === wp.title && notes === wp.notes && category === wp.category && color === wp.color.toLowerCase()) {
      return wp
    }
    changed = true
    return { ...wp, title, notes, category, color, updatedAt: now.toISOString() }
  })
  if (!changed) return state
  return { ...state, waypoints }
}

export function deleteWaypoint(state: WaypointState, id: string): WaypointState {
  if (!state.waypoints.some(wp => wp.id === id)) return state
  return { ...state, waypoints: state.waypoints.filter(wp => wp.id !== id) }
}

export function withShowPins(state: WaypointState, showPins: boolean): WaypointState {
  if (state.showPins === showPins) return state
  return { ...state, showPins }
}

export function withCategoryFilter(state: WaypointState, filter: string): WaypointState {
  const categoryFilter: WaypointState['categoryFilter'] = filter === 'all'
    ? 'all'
    : isCategory(filter)
      ? filter
      : 'all'
  if (categoryFilter === state.categoryFilter) return state
  return { ...state, categoryFilter }
}

export function filteredWaypoints(state: WaypointState): Waypoint[] {
  if (state.categoryFilter === 'all') return state.waypoints
  return state.waypoints.filter(wp => wp.category === state.categoryFilter)
}

export function visibleWaypoints(state: WaypointState): Waypoint[] {
  if (!state.showPins) return []
  return filteredWaypoints(state)
}

function sanitizeStored(item: unknown, seen: Set<string>): Waypoint | null {
  if (!item || typeof item !== 'object') return null
  const record = item as Record<string, unknown>
  const base = createWaypoint({
    lat: record.lat as number | string,
    lng: record.lng as number | string,
    title: record.title,
    notes: record.notes,
    category: record.category,
    color: record.color,
    id: record.id,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  })
  if (!base) return null
  let id = base.id
  let n = 2
  while (seen.has(id)) {
    id = `${base.id}-${n}`
    n += 1
  }
  seen.add(id)
  return id === base.id ? base : { ...base, id }
}

function parseStoredState(raw: string | null): WaypointState | null {
  if (!raw) return null
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const record = data as Record<string, unknown>
  if (record.version !== 1 && !Array.isArray(record.waypoints)) return null
  const seen = new Set<string>()
  const waypoints = Array.isArray(record.waypoints)
    ? record.waypoints.flatMap(item => {
      const wp = sanitizeStored(item, seen)
      return wp ? [wp] : []
    })
    : []
  return {
    version: 1,
    showPins: record.showPins !== false,
    categoryFilter: isCategory(record.categoryFilter) ? record.categoryFilter : 'all',
    waypoints,
  }
}

export function loadWaypointState(
  raw: string | null,
  legacyPinRaw: string | null = null,
  now = new Date(),
): { state: WaypointState; migrated: boolean } {
  const stored = parseStoredState(raw)
  if (stored) return { state: stored, migrated: false }
  const legacy = loadPin(legacyPinRaw)
  if (!legacy) return { state: emptyWaypointState(), migrated: false }
  const waypoint = createWaypoint({
    lat: legacy.lat,
    lng: legacy.lng,
    title: 'Pinned place',
    notes: '',
    category: 'custom',
    color: LEGACY_COLOR,
    id: `wp-legacy-${legacy.lat.toFixed(5)}-${legacy.lng.toFixed(5)}`,
  }, now)
  if (!waypoint) return { state: emptyWaypointState(), migrated: false }
  return { state: { ...emptyWaypointState(), waypoints: [waypoint] }, migrated: true }
}

export function saveWaypointState(state: WaypointState): string {
  return JSON.stringify({
    version: 1,
    showPins: state.showPins,
    categoryFilter: state.categoryFilter,
    waypoints: state.waypoints.map(wp => ({
      id: wp.id,
      title: wp.title,
      notes: wp.notes,
      category: wp.category,
      color: normalizeColor(wp.color, categoryDef(wp.category).color),
      lat: wp.lat,
      lng: wp.lng,
      createdAt: wp.createdAt,
      updatedAt: wp.updatedAt,
    })),
  })
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export function googleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
}

export function appleMapsUrl(lat: number, lng: number, label: string): string {
  const params = new URLSearchParams({ ll: `${lat},${lng}`, q: label })
  return `https://maps.apple.com/?${params.toString()}`
}

export function categoryFromGpx(type: string, sym: string): WaypointCategory {
  const typed = type.trim().toLowerCase()
  if (isCategory(typed)) return typed
  const hay = `${type} ${sym}`
  for (const [rule, category] of SYM_RULES) {
    if (rule.test(hay)) return category
  }
  return 'custom'
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function xmlDecode(value: string): string {
  const cdata = value.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/)
  const text = cdata ? cdata[1] : value
  if (cdata) return text
  return text
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
}

function elementText(block: string, name: string): string {
  const match = block.match(new RegExp(
    `<(?:[A-Za-z0-9_.-]+:)?${name}\\b[^>]*>([\\s\\S]*?)</(?:[A-Za-z0-9_.-]+:)?${name}>`,
    'i',
  ))
  return match ? xmlDecode(match[1].trim()) : ''
}

function attr(open: string, name: string): string {
  const match = open.match(new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, 'i'))
  return match?.[2] ?? ''
}

export function waypointsToGpx(waypoints: readonly Waypoint[]): string {
  const points = waypoints.map(wp => {
    const def = categoryDef(wp.category)
    return (
      `  <wpt lat="${wp.lat.toFixed(6)}" lon="${wp.lng.toFixed(6)}">\n` +
      `    <name>${xmlEscape(wp.title)}</name>\n` +
      `    <desc>${xmlEscape(wp.notes)}</desc>\n` +
      `    <cmt>${xmlEscape(wp.notes)}</cmt>\n` +
      `    <sym>${xmlEscape(def.sym)}</sym>\n` +
      `    <type>${xmlEscape(wp.category)}</type>\n` +
      `    <time>${xmlEscape(wp.createdAt)}</time>\n` +
      `    <extensions>\n` +
      `      <lr:id>${xmlEscape(wp.id)}</lr:id>\n` +
      `      <lr:color>${xmlEscape(wp.color)}</lr:color>\n` +
      `      <lr:updated>${xmlEscape(wp.updatedAt)}</lr:updated>\n` +
      `    </extensions>\n` +
      `  </wpt>`
    )
  }).join('\n')
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<gpx version="1.1" creator="open-land-records" xmlns="http://www.topografix.com/GPX/1/1" xmlns:lr="https://openlandrecords.org/gpx/1">\n` +
    `  <metadata><name>Open Land Records waypoints</name></metadata>\n` +
    (points ? `${points}\n` : '') +
    `</gpx>\n`
  )
}

export interface WaypointFeatureCollection {
  type: 'FeatureCollection'
  features: Array<{
    type: 'Feature'
    geometry: { type: 'Point'; coordinates: [number, number] }
    properties: Record<string, string>
  }>
}

export function waypointsToGeoJSON(waypoints: readonly Waypoint[]): WaypointFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: waypoints.map(wp => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [wp.lng, wp.lat] },
      properties: {
        id: wp.id,
        title: wp.title,
        name: wp.title,
        notes: wp.notes,
        desc: wp.notes,
        category: wp.category,
        type: wp.category,
        sym: categoryDef(wp.category).sym,
        color: wp.color,
        'marker-color': wp.color,
        createdAt: wp.createdAt,
        updatedAt: wp.updatedAt,
      },
    })),
  }
}

interface ImportBucket {
  keys: Set<string>
  ids: Set<string>
  added: Waypoint[]
  skippedDuplicate: number
  invalid: number
  errors: string[]
  room: number
  take: (wp: Waypoint | null) => void
  result: () => ImportResult
}

function beginImport(existing: readonly Waypoint[]): ImportBucket {
  const bucket: ImportBucket = {
    keys: new Set(existing.map(dedupeKey)),
    ids: new Set(existing.map(wp => wp.id)),
    added: [],
    skippedDuplicate: 0,
    invalid: 0,
    errors: [],
    room: Math.max(0, MAX_WAYPOINTS - existing.length),
    take(wp) {
      if (!wp) {
        this.invalid += 1
        return
      }
      if (this.added.length >= this.room) {
        if (!this.errors.includes(CAP_MESSAGE)) this.errors.push(CAP_MESSAGE)
        return
      }
      if (this.ids.has(wp.id) || this.keys.has(dedupeKey(wp))) {
        this.skippedDuplicate += 1
        return
      }
      this.ids.add(wp.id)
      this.keys.add(dedupeKey(wp))
      this.added.push(wp)
    },
    result() {
      return {
        added: this.added,
        skippedDuplicate: this.skippedDuplicate,
        invalid: this.invalid,
        errors: this.errors,
      }
    },
  }
  return bucket
}

function emptyImport(error: string): ImportResult {
  return { added: [], skippedDuplicate: 0, invalid: 0, errors: [error] }
}

export function importGpx(text: string, existing: readonly Waypoint[] = [], now = new Date()): ImportResult {
  const bucket = beginImport(existing)
  const pattern = /<(?:[A-Za-z0-9_.-]+:)?wpt\b([^>]*)>([\s\S]*?)<\/(?:[A-Za-z0-9_.-]+:)?wpt>|<(?:[A-Za-z0-9_.-]+:)?wpt\b([^>]*)\/>/gi
  let found = false
  for (const match of text.matchAll(pattern)) {
    found = true
    const open = match[1] ?? match[3] ?? ''
    const body = match[2] ?? ''
    const coords = validLatLng(attr(open, 'lat'), attr(open, 'lon') || attr(open, 'lng') || attr(open, 'long'))
    if (!coords) {
      bucket.take(null)
      continue
    }
    const type = elementText(body, 'type')
    const sym = elementText(body, 'sym')
    const category = categoryFromGpx(type, sym)
    const color = elementText(body, 'color')
    bucket.take(createWaypoint({
      lat: coords.lat,
      lng: coords.lng,
      title: elementText(body, 'name'),
      notes: elementText(body, 'desc') || elementText(body, 'cmt'),
      category,
      color: color || undefined,
      id: elementText(body, 'id'),
      createdAt: elementText(body, 'time'),
      updatedAt: elementText(body, 'updated'),
    }, now))
  }
  if (!found) return emptyImport('No waypoints found in the GPX file.')
  const result = bucket.result()
  if (!result.added.length && !result.skippedDuplicate && result.invalid && !result.errors.length) {
    result.errors.push('No point features could be imported.')
  }
  return result
}

function firstString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  }
  return ''
}

function featuresOf(data: unknown): { features: unknown[]; error?: string } {
  if (Array.isArray(data)) return { features: data }
  if (!data || typeof data !== 'object') return { features: [], error: 'This file is not GPX or GeoJSON.' }
  const record = data as { type?: unknown; features?: unknown; geometry?: unknown; coordinates?: unknown }
  if (record.type === 'FeatureCollection' && Array.isArray(record.features)) return { features: record.features }
  if (record.type === 'Feature') return { features: [data] }
  if (record.type === 'Point') return { features: [{ type: 'Feature', geometry: data, properties: {} }] }
  return { features: [], error: 'This file is not GPX or GeoJSON.' }
}

function categoryFromProperties(props: Record<string, unknown>): WaypointCategory {
  const explicit = firstString(props, ['category'])
  if (isCategory(explicit.toLowerCase())) return explicit.toLowerCase() as WaypointCategory
  return categoryFromGpx(firstString(props, ['type']), firstString(props, ['sym', 'symbol']) || explicit)
}

function waypointFromFeature(feature: unknown, now: Date): Waypoint | null {
  if (!feature || typeof feature !== 'object') return null
  const record = feature as {
    geometry?: { type?: unknown; coordinates?: unknown }
    properties?: unknown
  }
  const geometry = record.geometry
  if (!geometry || geometry.type !== 'Point' || !Array.isArray(geometry.coordinates)) return null
  const [lng, lat] = geometry.coordinates
  const props = record.properties && typeof record.properties === 'object'
    ? record.properties as Record<string, unknown>
    : {}
  const category = categoryFromProperties(props)
  return createWaypoint({
    lat: lat as number | string,
    lng: lng as number | string,
    title: firstString(props, ['title', 'name', 'label']),
    notes: firstString(props, ['notes', 'desc', 'description', 'cmt', 'comment']),
    category,
    color: firstString(props, ['color', 'marker-color', 'markerColor']) || undefined,
    id: props.id,
    createdAt: firstString(props, ['createdAt', 'time']) || undefined,
    updatedAt: firstString(props, ['updatedAt']) || undefined,
  }, now)
}

export function importGeoJSON(text: string, existing: readonly Waypoint[] = [], now = new Date()): ImportResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return emptyImport('This GeoJSON file could not be read.')
  }
  const collected = featuresOf(data)
  if (collected.error) return emptyImport(collected.error)
  if (!collected.features.length) return emptyImport('No point features found in the GeoJSON file.')
  const bucket = beginImport(existing)
  for (const feature of collected.features) bucket.take(waypointFromFeature(feature, now))
  const result = bucket.result()
  if (!result.added.length && !result.skippedDuplicate && result.invalid && !result.errors.length) {
    result.errors.push('No point features could be imported.')
  }
  return result
}

export function importWaypoints(
  text: string,
  filename = '',
  existing: readonly Waypoint[] = [],
  now = new Date(),
): ImportResult {
  const trimmed = text.replace(/^\uFEFF/, '').trim()
  if (!trimmed) return emptyImport('The file is empty.')
  if (trimmed.length > MAX_IMPORT_CHARS) return emptyImport('That file is too large to import.')
  if (trimmed.startsWith('<')) return importGpx(trimmed, existing, now)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return importGeoJSON(trimmed, existing, now)
  const lower = filename.toLowerCase()
  if (lower.endsWith('.gpx')) return importGpx(trimmed, existing, now)
  if (lower.endsWith('.json') || lower.endsWith('.geojson')) return importGeoJSON(trimmed, existing, now)
  return emptyImport('This file is not GPX or GeoJSON.')
}

export function mergeImported(state: WaypointState, result: ImportResult): WaypointState {
  if (!result.added.length) return state
  return { ...state, waypoints: [...state.waypoints, ...result.added] }
}

export function importSummary(result: ImportResult): string {
  if (!result.added.length && !result.skippedDuplicate && !result.invalid && result.errors.length) {
    return result.errors[0]
  }
  const parts = [`Imported ${result.added.length} waypoint${result.added.length === 1 ? '' : 's'}.`]
  if (result.skippedDuplicate) {
    parts.push(`Skipped ${result.skippedDuplicate} duplicate${result.skippedDuplicate === 1 ? '' : 's'}.`)
  }
  if (result.invalid) {
    parts.push(`Skipped ${result.invalid} invalid point${result.invalid === 1 ? '' : 's'}.`)
  }
  if (result.errors.length) parts.push(result.errors[0])
  return parts.join(' ')
}
