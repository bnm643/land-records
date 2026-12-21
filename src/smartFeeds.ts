/** Smart Feeds: named watch areas kept in this browser.
 * Evaluation uses real loaded records. Topics without a live local feed stay
 * labeled as coming soon. Nothing here invents an alert.
 */

import { milesApart, circleRing } from './viewportStates'
import { polygonContains } from './wd34Click'

export const SMART_FEEDS_KEY = 'land-records-smart-feeds'
export const SMART_FEED_RADII = [5, 15, 25, 50] as const
export type SmartFeedRadius = (typeof SMART_FEED_RADII)[number]

export const SMART_FEED_TOPICS = [
  { id: 'disputes', label: 'Disputes & protests', live: true },
  { id: 'curtailments', label: 'Curtailments & calls', live: true },
  { id: 'transfers', label: 'Water transfers & filings', live: true },
  { id: 'zoning', label: 'Zoning & land-use changes', live: false },
  { id: 'permits', label: 'Development permits & public notices', live: true },
  { id: 'wildfire', label: 'Wildfire & access closures', live: true },
] as const

export type SmartFeedTopicId = (typeof SMART_FEED_TOPICS)[number]['id']

export type BoundaryUnit = 'basin' | 'district' | 'area' | 'county'

export type WatchShape = {
  type: 'Polygon' | 'MultiPolygon'
  coordinates: unknown
}

export type WatchGeometry =
  | { kind: 'radius'; lat: number; lng: number; miles: SmartFeedRadius }
  | { kind: 'polygon'; ring: Array<[number, number]> }
  | {
    kind: 'boundary'
    state: string
    unit: BoundaryUnit
    id: string
    name: string
    geometry: WatchShape
  }

export interface SmartFeedArea {
  id: string
  name: string
  geometry: WatchGeometry
  topics: SmartFeedTopicId[]
  createdAt: string
  lastCheckAt: string
  lastItemIds: string[]
}

export interface SmartFeedStore {
  areas: SmartFeedArea[]
}

export interface FeedHit {
  id: string
  topic: SmartFeedTopicId
  title: string
  date: string
  url: string
  source: string
  lat?: number
  lng?: number
}

export interface TopicStatus {
  id: SmartFeedTopicId
  label: string
  status: 'live' | 'coming-soon' | 'unavailable'
  note: string
}

export interface FeedEvaluation {
  hits: FeedHit[]
  topics: TopicStatus[]
}

const TOPIC_IDS = new Set<string>(SMART_FEED_TOPICS.map(topic => topic.id))

export function emptySmartFeeds(): SmartFeedStore {
  return { areas: [] }
}

export function isRadius(value: number): value is SmartFeedRadius {
  return (SMART_FEED_RADII as readonly number[]).includes(value)
}

export function parseSmartFeeds(raw: string | null): SmartFeedStore {
  if (!raw) return emptySmartFeeds()
  try {
    const data = JSON.parse(raw) as Partial<SmartFeedStore>
    const areas: SmartFeedArea[] = []
    for (const row of data.areas || []) {
      const area = parseArea(row)
      if (area) areas.push(area)
    }
    return { areas }
  } catch {
    return emptySmartFeeds()
  }
}

function parseArea(row: unknown): SmartFeedArea | null {
  if (!row || typeof row !== 'object') return null
  const item = row as Partial<SmartFeedArea>
  if (!item.id || !item.name || !item.geometry) return null
  const geometry = parseGeometry(item.geometry)
  if (!geometry) return null
  const topics = (item.topics || []).filter((topic): topic is SmartFeedTopicId => TOPIC_IDS.has(topic))
  return {
    id: String(item.id),
    name: String(item.name).slice(0, 80),
    geometry,
    topics: topics.length ? topics : ['disputes', 'curtailments', 'transfers'],
    createdAt: String(item.createdAt || ''),
    lastCheckAt: String(item.lastCheckAt || ''),
    lastItemIds: Array.isArray(item.lastItemIds) ? item.lastItemIds.map(String) : [],
  }
}

function parseGeometry(raw: unknown): WatchGeometry | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Partial<WatchGeometry> & { kind?: string }
  if (item.kind === 'radius') {
    const lat = Number((item as { lat?: unknown }).lat)
    const lng = Number((item as { lng?: unknown }).lng)
    const miles = Number((item as { miles?: unknown }).miles)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isRadius(miles)) return null
    return { kind: 'radius', lat, lng, miles }
  }
  if (item.kind === 'polygon') {
    const ring = parseRing((item as { ring?: unknown }).ring)
    if (!ring) return null
    return { kind: 'polygon', ring }
  }
  if (item.kind === 'boundary') {
    return parseBoundaryGeometry(item)
  }
  return null
}

const BOUNDARY_UNITS = new Set<BoundaryUnit>(['basin', 'district', 'area', 'county'])

function parseBoundaryGeometry(raw: Partial<WatchGeometry> & { kind?: string }): WatchGeometry | null {
  const item = raw as {
    state?: unknown
    unit?: unknown
    id?: unknown
    name?: unknown
    geometry?: { type?: unknown; coordinates?: unknown }
  }
  const state = String(item.state || '').trim().toUpperCase()
  const unit = String(item.unit || '') as BoundaryUnit
  const id = String(item.id || '').trim()
  const name = String(item.name || '').trim()
  const geometry = item.geometry
  if (!/^[A-Z]{2}$/.test(state) || !BOUNDARY_UNITS.has(unit) || !id || !name) return null
  if (!geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') || !geometry.coordinates) return null
  return {
    kind: 'boundary',
    state,
    unit,
    id,
    name: name.slice(0, 120),
    geometry: { type: geometry.type, coordinates: geometry.coordinates },
  }
}

function parseRing(raw: unknown): Array<[number, number]> | null {
  if (!Array.isArray(raw) || raw.length < 3) return null
  const ring: Array<[number, number]> = []
  for (const pair of raw) {
    if (!Array.isArray(pair) || pair.length < 2) return null
    const lng = Number(pair[0])
    const lat = Number(pair[1])
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
    ring.push([lng, lat])
  }
  const first = ring[0]
  const last = ring[ring.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]])
  return ring.length >= 4 ? ring : null
}

export function saveSmartFeeds(store: SmartFeedStore): string {
  return JSON.stringify(store)
}

export function upsertArea(store: SmartFeedStore, area: SmartFeedArea): SmartFeedStore {
  const index = store.areas.findIndex(item => item.id === area.id)
  const areas = store.areas.slice()
  if (index >= 0) areas[index] = area
  else areas.push(area)
  return { areas }
}

export function removeArea(store: SmartFeedStore, id: string): SmartFeedStore {
  return { areas: store.areas.filter(area => area.id !== id) }
}

export function pointInWatch(lng: number, lat: number, geometry: WatchGeometry): boolean {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false
  if (geometry.kind === 'radius') {
    return milesApart(geometry.lat, geometry.lng, lat, lng) <= geometry.miles + 1e-6
  }
  if (geometry.kind === 'boundary') return polygonContains(lng, lat, geometry.geometry)
  return polygonContains(lng, lat, { type: 'Polygon', coordinates: [geometry.ring] })
}

export function watchBounds(geometry: WatchGeometry): { west: number; south: number; east: number; north: number } {
  if (geometry.kind === 'radius') {
    const ring = circleRing(geometry.lng, geometry.lat, geometry.miles, 32)
    return ringBounds(ring)
  }
  if (geometry.kind === 'boundary') return shapeBounds(geometry.geometry)
  return ringBounds(geometry.ring)
}

function ringBounds(ring: Array<[number, number]>): { west: number; south: number; east: number; north: number } {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const [lng, lat] of ring) {
    west = Math.min(west, lng)
    east = Math.max(east, lng)
    south = Math.min(south, lat)
    north = Math.max(north, lat)
  }
  return { west, south, east, north }
}

function shapeBounds(geometry: WatchShape): { west: number; south: number; east: number; north: number } {
  const rings: Array<Array<[number, number]>> = []
  if (geometry.type === 'Polygon') {
    const coords = geometry.coordinates as Array<Array<[number, number]>>
    if (coords?.[0]) rings.push(coords[0])
  } else {
    const polys = geometry.coordinates as Array<Array<Array<[number, number]>>>
    for (const poly of polys || []) {
      if (poly?.[0]) rings.push(poly[0])
    }
  }
  const bounds = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity }
  for (const ring of rings) {
    const next = ringBounds(ring)
    bounds.west = Math.min(bounds.west, next.west)
    bounds.south = Math.min(bounds.south, next.south)
    bounds.east = Math.max(bounds.east, next.east)
    bounds.north = Math.max(bounds.north, next.north)
  }
  return bounds
}

export function watchCenter(geometry: WatchGeometry): { lat: number; lng: number } {
  if (geometry.kind === 'radius') return { lat: geometry.lat, lng: geometry.lng }
  const bounds = watchBounds(geometry)
  return { lat: (bounds.south + bounds.north) / 2, lng: (bounds.west + bounds.east) / 2 }
}

export function geometryToFeature(area: SmartFeedArea): GeoJSON.Feature {
  return {
    type: 'Feature',
    properties: {
      id: area.id,
      name: area.name,
      kind: area.geometry.kind,
      miles: area.geometry.kind === 'radius' ? area.geometry.miles : null,
      topics: area.topics.join(','),
    },
    geometry: watchGeometryGeoJson(area.geometry),
  }
}

export function watchGeometryGeoJson(geometry: WatchGeometry): GeoJSON.Geometry {
  if (geometry.kind === 'radius') {
    return { type: 'Polygon', coordinates: [circleRing(geometry.lng, geometry.lat, geometry.miles)] }
  }
  if (geometry.kind === 'boundary') {
    return { type: geometry.geometry.type, coordinates: geometry.geometry.coordinates } as GeoJSON.Geometry
  }
  return { type: 'Polygon', coordinates: [geometry.ring] }
}

export function watchGeometryLabel(geometry: WatchGeometry): string {
  if (geometry.kind === 'radius') return `${geometry.miles} mi radius`
  if (geometry.kind === 'boundary') return geometry.name
  return 'Drawn area'
}

export function topicCatalog(): TopicStatus[] {
  return SMART_FEED_TOPICS.map(topic => {
    if (topic.id === 'zoning') {
      return {
        id: topic.id,
        label: topic.label,
        status: 'coming-soon' as const,
        note: 'Feed source coming soon. Local county zoning agendas are not wired yet.',
      }
    }
    if (topic.id === 'permits') {
      return {
        id: topic.id,
        label: topic.label,
        status: 'live' as const,
        note: 'Federal Register notices that name a county overlapping this area. Statewide notices that name no county here are left out. County hearing calendars are a feed source coming soon.',
      }
    }
    if (topic.id === 'wildfire') {
      return {
        id: topic.id,
        label: topic.label,
        status: 'live' as const,
        note: 'Current NIFC / WFIGS incident locations inside the area.',
      }
    }
    return {
      id: topic.id,
      label: topic.label,
      status: 'live' as const,
      note: 'Matched from the published records already on this map.',
    }
  })
}

export function evaluateLocalHits(
  area: SmartFeedArea,
  input: {
    disputes?: Array<{ id: string; title: string; date?: string; url?: string; source?: string; lat: number; lng: number }>
    curtailments?: Array<{ id: string; title: string; date?: string; url?: string; source?: string; lat: number; lng: number }>
    transfers?: Array<{ id: string; title: string; date?: string; url?: string; source?: string; lat: number; lng: number }>
    permits?: Array<{ id: string; title: string; date?: string; url?: string; source?: string; lat?: number; lng?: number }>
    /** True when the counties overlapping the area could not be determined, so no permit notice can be placed here. */
    permitCountyUnknown?: boolean
    /** County names overlapping the area. When given, permit notices must name one of them. */
    permitCounties?: readonly string[]
    wildfire?: Array<{ id: string; title: string; date?: string; url?: string; source?: string; lat: number; lng: number }>
  },
): FeedEvaluation {
  const wanted = new Set(area.topics)
  const hits: FeedHit[] = []
  const take = (
    topic: SmartFeedTopicId,
    rows: Array<{ id: string; title: string; date?: string; url?: string; source?: string; lat?: number; lng?: number }> | undefined,
    spatial: boolean,
  ) => {
    if (!wanted.has(topic) || !rows) return
    for (const row of rows) {
      if (spatial) {
        if (row.lat == null || row.lng == null || !pointInWatch(row.lng, row.lat, area.geometry)) continue
      }
      hits.push({
        id: `${topic}:${row.id}`,
        topic,
        title: row.title,
        date: row.date || '',
        url: row.url || '',
        source: row.source || '',
        ...(row.lat != null ? { lat: row.lat } : {}),
        ...(row.lng != null ? { lng: row.lng } : {}),
      })
    }
  }
  take('disputes', input.disputes, true)
  take('curtailments', input.curtailments, true)
  take('transfers', input.transfers, true)
  take('permits', input.permitCounties ? filterPermitsByCounties(input.permits || [], input.permitCounties) : input.permits, false)
  take('wildfire', input.wildfire, true)
  hits.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
  const topics = topicCatalog().filter(topic => wanted.has(topic.id)).map(topic => {
    if (topic.id === 'permits' && input.permits == null) {
      return { ...topic, status: 'unavailable' as const, note: 'Federal Register did not answer. County hearing calendars are a feed source coming soon.' }
    }
    if (topic.id === 'permits' && input.permitCountyUnknown) {
      return { ...topic, note: PERMIT_COUNTY_UNKNOWN_NOTE }
    }
    if (topic.id === 'wildfire' && input.wildfire == null) {
      return { ...topic, status: 'unavailable' as const, note: 'The wildfire incident service did not answer.' }
    }
    return topic
  })
  return { hits, topics }
}

export function diffCheck(previousIds: readonly string[], currentIds: readonly string[]): { added: string[]; gone: string[] } {
  const prev = new Set(previousIds)
  const curr = new Set(currentIds)
  return {
    added: currentIds.filter(id => !prev.has(id)),
    gone: previousIds.filter(id => !curr.has(id)),
  }
}

export const PERMIT_COUNTY_UNKNOWN_NOTE =
  'No county-matched Federal Register notices in this area: the county for this area could not be determined, so statewide notices are not shown.'

export interface PermitNotice {
  id: string
  title: string
  abstract: string
  date: string
  url: string
  source: string
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function countyBaseName(name: string): string {
  return name.trim().replace(/\s+(County|Parish|Borough|Census Area|City and Borough|Municipality)$/i, '').trim()
}

const COUNTY_WORD = '(?:Count(?:y|ies)|Parish(?:es)?|Boroughs?)'

/**
 * True when the notice names this county as a county ("Gallatin County",
 * "Gallatin and Park Counties", "County of Gallatin"). A bare mention such as a
 * forest or river name ("Custer Gallatin National Forest") does not count.
 */
export function noticeNamesCounty(text: string, county: string): boolean {
  const base = countyBaseName(county)
  if (!base) return false
  const name = escapeRegExp(base).replace(/\s+/g, '\\s+')
  const other = "[A-Z][\\w.'-]*(?:\\s+[A-Z][\\w.'-]*){0,2}"
  const patterns = [
    new RegExp(`\\b${name}\\s+${COUNTY_WORD}\\b`, 'i'),
    new RegExp(`\\b${name}(?:\\s*,\\s*${other})*\\s*,?\\s+(?:and|or|&)\\s+${other}\\s+Counties\\b`, 'i'),
    new RegExp(`\\b(?:Count(?:y|ies)|Parish(?:es)?)\\s+of\\s+(?:${other}\\s*,\\s*)*(?:(?:and|or)\\s+)?${name}\\b`, 'i'),
  ]
  return patterns.some(pattern => pattern.test(text))
}

/** Keep only notices that name at least one county overlapping the watch area. */
export function filterPermitsByCounties<T extends { title: string; abstract?: string }>(
  rows: readonly T[],
  counties: readonly string[],
): T[] {
  const names = counties.map(countyBaseName).filter(Boolean)
  if (!names.length) return []
  return rows.filter(row => {
    const text = `${row.title} ${row.abstract || ''}`
    return names.some(name => noticeNamesCounty(text, name))
  })
}

/**
 * Federal Register search for a watch area. The API treats quoted phrases loosely,
 * so the county match is done locally by filterPermitsByCounties; this asks for a
 * larger page of the state's notices so county notices are not crowded out.
 */
export function federalRegisterCountyUrl(stateName: string, _counties: readonly string[] = []): string {
  const params = new URLSearchParams({
    per_page: '100',
    order: 'newest',
    'conditions[term]': stateName + ' (NEPA OR "environmental impact" OR "notice of intent" OR hearing)',
  })
  return 'https://www.federalregister.gov/api/v1/documents.json?' + params.toString()
}

export function federalRegisterUrl(stateName: string): string {
  const params = new URLSearchParams({
    per_page: '20',
    order: 'newest',
    'conditions[term]': `${stateName} (NEPA OR "environmental impact" OR "notice of intent" OR hearing)`,
  })
  return `https://www.federalregister.gov/api/v1/documents.json?${params.toString()}`
}

export function parseFederalRegister(payload: unknown, stateName: string): PermitNotice[] {
  const results = payload && typeof payload === 'object' && Array.isArray((payload as { results?: unknown }).results)
    ? (payload as { results: unknown[] }).results
    : []
  const needle = stateName.trim().toLowerCase()
  const out: PermitNotice[] = []
  for (const row of results) {
    if (!row || typeof row !== 'object') continue
    const item = row as { document_number?: string; title?: string; abstract?: string; publication_date?: string; html_url?: string }
    const title = String(item.title || '')
    const abstract = String(item.abstract || '')
    const hay = `${title} ${abstract}`.toLowerCase()
    if (needle && !hay.includes(needle)) continue
    const id = String(item.document_number || '')
    if (!id || !title) continue
    out.push({
      id,
      title,
      abstract,
      date: String(item.publication_date || ''),
      url: String(item.html_url || ''),
      source: 'Federal Register',
    })
  }
  return out
}

export function smartFeedSpec(area: SmartFeedArea, hits: FeedHit[]): Record<string, unknown> {
  return {
    spec: 'open-land-records-smart-feed/1',
    name: area.name,
    id: area.id,
    geometry: area.geometry,
    topics: area.topics,
    generated: new Date().toISOString(),
    items: hits.map(hit => ({
      id: hit.id,
      topic: hit.topic,
      title: hit.title,
      date: hit.date,
      url: hit.url,
      source: hit.source,
    })),
    delivery: {
      local: 'Evaluate in this browser against published map records.',
      hosted: ['email digest', 'SMS', 'webhook / x402'],
      hostedStatus: 'coming soon',
    },
  }
}

export function smartFeedRss(area: SmartFeedArea, hits: FeedHit[]): string {
  const items = hits.map(hit => {
    const link = hit.url ? `<link>${escapeXml(hit.url)}</link>` : ''
    return `<item><title>${escapeXml(hit.title)}</title>${link}<guid>${escapeXml(hit.id)}</guid><pubDate>${escapeXml(hit.date)}</pubDate><description>${escapeXml(`${hit.topic} · ${hit.source}`)}</description></item>`
  }).join('')
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${escapeXml(`Smart Feed: ${area.name}`)}</title><description>${escapeXml('Open Land Records watch area. Items come from published sources.')}</description>${items}</channel></rss>`
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export function newAreaId(): string {
  return `sf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function defaultTopics(): SmartFeedTopicId[] {
  return ['disputes', 'curtailments', 'transfers', 'permits', 'wildfire']
}

/** A new Smart Feed starts with no topics checked. */
export function emptyTopics(): SmartFeedTopicId[] {
  return []
}

export const SMART_FEED_EMPTY_HINT =
  'Pick how to define the area, then name and save it.'

export const SMART_FEED_NEED_TOPICS = 'Select one or more topics to see matching items.'

export const SMART_FEED_NEED_PIN = 'Click the map to place a pin.'

export const SMART_FEED_NEED_POLYGON = 'Draw an area on the map.'

export const SMART_FEED_NEED_BOUNDARY = 'Click a published boundary on the map, or pick one from the list.'

export function smartFeedReady(geometry: WatchGeometry | null, topics: readonly SmartFeedTopicId[]): boolean {
  return geometry != null && topics.length > 0
}

export function smartFeedStatusCopy(input: {
  mode: 'radius' | 'polygon' | 'boundary'
  hasGeometry: boolean
  topicCount: number
}): string {
  if (!input.hasGeometry && input.topicCount === 0) return SMART_FEED_EMPTY_HINT
  if (input.hasGeometry && input.topicCount === 0) return SMART_FEED_NEED_TOPICS
  if (!input.hasGeometry && input.topicCount > 0) {
    if (input.mode === 'polygon') return SMART_FEED_NEED_POLYGON
    if (input.mode === 'boundary') return SMART_FEED_NEED_BOUNDARY
    return SMART_FEED_NEED_PIN
  }
  return ''
}
