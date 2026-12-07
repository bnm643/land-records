/** Area activity: dated public filings the map already knows how to talk about. */

export const CHANGE_KINDS = [
  'new_application',
  'permit',
  'new_diversion',
  'new_well',
  'transfer',
  'ownership_change',
] as const

export type ChangeKind = (typeof CHANGE_KINDS)[number]

export const CHANGE_LABELS: Record<ChangeKind, string> = {
  new_application: 'New application',
  permit: 'Permit',
  new_diversion: 'New diversion',
  new_well: 'New well',
  transfer: 'Transfer',
  ownership_change: 'Ownership change',
}

export interface ChangeItem {
  id: string
  kind: ChangeKind
  state: string
  area: string
  /** Colorado division number, when the row has one. */
  div?: number
  date: string
  record: string
  status: string
  summary: string
  url: string
  /** What the date is. Shown so a priority date is not read as an issue date. */
  basis: string
  lat?: number | null
  lon?: number | null
  /** Extra diversion points, [lon, lat]. The first point is lat/lon. */
  pts?: Array<[number, number]>
}

export interface CoverageNote {
  state: string
  topic: string
  signal: string
  /** True when this topic is missing from the feed. */
  gap?: boolean
}

export interface ChangeCatalog {
  generated: string
  since: string
  through: string
  windowDays: number
  coverage: CoverageNote[]
  items: ChangeItem[]
}

export interface FeedQuery {
  state: string
  basin: string
  district: string
  division: string
  lat: number | null
  lon: number | null
  miles: number | null
  days: number
  format: 'atom' | 'rss'
}

const EARTH_MILES = 3958.7613
const FEED_CAP = 200

export function changeLabel(kind: string): string {
  return CHANGE_LABELS[kind as ChangeKind] || kind
}

export function milesApart(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return EARTH_MILES * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function withinDays(date: string, days: number, today: string): boolean {
  const start = Date.parse(`${date}T00:00:00Z`)
  const end = Date.parse(`${today}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false
  const age = (end - start) / 86400000
  return age >= 0 && age <= days
}

function pointsOf(item: ChangeItem): Array<[number, number]> {
  const out: Array<[number, number]> = []
  if (typeof item.lon === 'number' && typeof item.lat === 'number') out.push([item.lon, item.lat])
  for (const pair of item.pts || []) {
    if (!pair || pair.length < 2) continue
    if (out.some(point => point[0] === pair[0] && point[1] === pair[1])) continue
    out.push(pair)
  }
  return out
}

export function itemInRadius(item: ChangeItem, lat: number, lon: number, miles: number): boolean {
  return pointsOf(item).some(([pointLon, pointLat]) => milesApart(lat, lon, pointLat, pointLon) <= miles + 1e-6)
}

export function itemMatchesArea(item: ChangeItem, query: Pick<FeedQuery, 'state' | 'basin' | 'district' | 'division'>): boolean {
  const state = query.state.toUpperCase()
  if (state && item.state.toUpperCase() !== state) return false
  if (query.division) return item.div === Number(query.division)
  const area = query.district || query.basin
  if (!area) return Boolean(state)
  return String(item.area) === area
}

export function filterChanges(items: ChangeItem[], query: FeedQuery, today: string): ChangeItem[] {
  const spatial = query.lat != null && query.lon != null && query.miles != null
  const named = Boolean(query.basin || query.district || query.division || query.state)
  return items
    .filter(item => withinDays(item.date, query.days, today))
    .filter(item => !named || itemMatchesArea(item, query))
    .filter(item => !spatial || itemInRadius(item, query.lat as number, query.lon as number, query.miles as number))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
}

function cleanToken(value: string, pattern: RegExp, max: number): string {
  const token = value.trim()
  if (!token || token.length > max || !pattern.test(token)) return ''
  return token
}

export function parseFeedQuery(params: URLSearchParams, windowDays: number): { query: FeedQuery } | { error: string } {
  const format = (params.get('format') || 'atom').toLowerCase()
  if (format !== 'atom' && format !== 'rss') return { error: 'format must be atom or rss' }
  const daysRaw = params.get('days')
  const days = daysRaw == null || daysRaw === '' ? Math.min(90, windowDays) : Number(daysRaw)
  if (!Number.isInteger(days) || days < 1 || days > windowDays) {
    return { error: `days must be a whole number from 1 to ${windowDays}` }
  }
  const state = cleanToken(params.get('state') || '', /^[A-Za-z]{2}$/, 2).toUpperCase()
  const basin = cleanToken(params.get('basin') || '', /^[A-Za-z0-9-]{1,12}$/, 12)
  const district = cleanToken(params.get('district') || '', /^[0-9]{1,3}$/, 3)
  const division = cleanToken(params.get('division') || '', /^[1-7]$/, 1)
  const latText = params.get('lat')
  const lonText = params.get('lon')
  const milesText = params.get('r') ?? params.get('miles')
  const radiusBits = [latText, lonText, milesText].filter(value => value != null && value !== '').length
  if (radiusBits !== 0 && radiusBits !== 3) return { error: 'lat, lon, and r are required together' }
  let lat: number | null = null
  let lon: number | null = null
  let miles: number | null = null
  if (radiusBits === 3) {
    lat = Number(latText)
    lon = Number(lonText)
    miles = Number(milesText)
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) return { error: 'lat must be between -90 and 90' }
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) return { error: 'lon must be between -180 and 180' }
    if (!Number.isFinite(miles) || miles <= 0 || miles > 50) return { error: 'r must be miles greater than 0 and at most 50' }
  }
  const impliedState = state || (district || division ? 'CO' : basin ? 'ID' : '')
  if (!impliedState && lat == null) return { error: 'Choose a basin, a district, or a lat, lon, and r' }
  return {
    query: {
      state: impliedState,
      basin,
      district,
      division,
      lat,
      lon,
      miles,
      days,
      format,
    },
  }
}

export function feedPath(query: Pick<FeedQuery, 'state' | 'basin' | 'district' | 'division' | 'lat' | 'lon' | 'miles' | 'days' | 'format'>): string {
  const params = new URLSearchParams()
  if (query.lat != null && query.lon != null && query.miles != null) {
    params.set('lat', String(roundCoord(query.lat)))
    params.set('lon', String(roundCoord(query.lon)))
    params.set('r', String(query.miles))
  } else if (query.division) {
    params.set('state', query.state || 'CO')
    params.set('division', query.division)
  } else if (query.district) {
    params.set('state', query.state || 'CO')
    params.set('district', query.district)
  } else if (query.basin) {
    params.set('state', query.state || 'ID')
    params.set('basin', query.basin)
  } else if (query.state) {
    params.set('state', query.state)
  }
  if (query.days) params.set('days', String(query.days))
  if (query.format === 'rss') params.set('format', 'rss')
  return `/api/feed?${params.toString()}`
}

function roundCoord(value: number): number {
  return Math.round(value * 1e5) / 1e5
}

export function escapeXml(value: string): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function feedTitle(query: FeedQuery): string {
  if (query.lat != null && query.miles != null) {
    return `New water activity within ${query.miles} mi`
  }
  if (query.division) return `New water activity in Colorado division ${query.division}`
  if (query.district) return `New water activity in Colorado district ${query.district}`
  if (query.basin) return `New water activity in ${query.state || 'ID'} basin ${query.basin}`
  if (query.state) return `New water activity in ${query.state}`
  return 'New water activity'
}

function sentence(value: string): string {
  const text = value.trim()
  if (!text) return ''
  return /[.!?]$/.test(text) ? text : `${text}.`
}

function entryText(item: ChangeItem): string {
  const bits = [sentence(item.summary), item.status ? `Status: ${sentence(item.status)}` : '', item.basis ? `Date basis: ${sentence(item.basis)}` : '']
  return bits.filter(Boolean).join(' ')
}

export function renderAtom(items: ChangeItem[], query: FeedQuery, selfUrl: string, today: string): string {
  const shown = items.slice(0, FEED_CAP)
  const newest = shown[0]?.date || today
  const extra = items.length > shown.length
    ? ` Showing the ${shown.length} newest of ${items.length}.`
    : ''
  const entries = shown.map(item => {
    const link = item.url
      ? `\n    <link rel="alternate" href="${escapeXml(item.url)}"/>`
      : ''
    return `
  <entry>
    <title>${escapeXml(`${item.date} ${changeLabel(item.kind)} ${item.record}`)}</title>
    <id>urn:land-records:change:${escapeXml(item.id)}</id>
    <updated>${escapeXml(item.date)}T00:00:00Z</updated>${link}
    <category term="${escapeXml(item.kind)}"/>
    <summary>${escapeXml(entryText(item))}</summary>
  </entry>`
  }).join('')
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escapeXml(feedTitle(query))}</title>
  <id>${escapeXml(selfUrl)}</id>
  <updated>${escapeXml(newest)}T00:00:00Z</updated>
  <link rel="self" href="${escapeXml(selfUrl)}"/>
  <subtitle>Public filings already described on this map. Not a legal source of record. No email.${escapeXml(extra)} Window ${query.days} days.</subtitle>${entries}
</feed>
`
}

function rssDate(day: string): string {
  const parsed = Date.parse(`${day}T00:00:00Z`)
  if (!Number.isFinite(parsed)) return ''
  return new Date(parsed).toUTCString()
}

export function renderRss(items: ChangeItem[], query: FeedQuery, selfUrl: string): string {
  const shown = items.slice(0, FEED_CAP)
  const extra = items.length > shown.length ? ` Showing the ${shown.length} newest of ${items.length}.` : ''
  const rows = shown.map(item => `
    <item>
      <title>${escapeXml(`${item.date} ${changeLabel(item.kind)} ${item.record}`)}</title>
      <link>${escapeXml(item.url || selfUrl)}</link>
      <guid isPermaLink="false">urn:land-records:change:${escapeXml(item.id)}</guid>
      <pubDate>${escapeXml(rssDate(item.date))}</pubDate>
      <description>${escapeXml(entryText(item))}</description>
    </item>`).join('')
  return `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(feedTitle(query))}</title>
    <link>${escapeXml(selfUrl)}</link>
    <description>Public filings already described on this map. Not a legal source of record. No email.${escapeXml(extra)} Window ${query.days} days.</description>${rows}
  </channel>
</rss>
`
}

export function parseCatalog(payload: unknown): ChangeCatalog | null {
  if (!payload || typeof payload !== 'object') return null
  const row = payload as Partial<ChangeCatalog>
  if (!Array.isArray(row.items)) return null
  const items: ChangeItem[] = []
  for (const item of row.items) {
    if (!item || typeof item !== 'object') continue
    const record = item as Partial<ChangeItem>
    if (!record.id || !record.date || !record.kind || !record.record) continue
    if (!CHANGE_KINDS.includes(record.kind as ChangeKind)) continue
    items.push({
      id: String(record.id),
      kind: record.kind as ChangeKind,
      state: String(record.state || ''),
      area: String(record.area || ''),
      ...(typeof record.div === 'number' ? { div: record.div } : {}),
      date: String(record.date),
      record: String(record.record),
      status: String(record.status || ''),
      summary: String(record.summary || ''),
      url: String(record.url || ''),
      basis: String(record.basis || ''),
      ...(typeof record.lat === 'number' ? { lat: record.lat } : {}),
      ...(typeof record.lon === 'number' ? { lon: record.lon } : {}),
      ...(Array.isArray(record.pts) ? { pts: record.pts.filter(pair => Array.isArray(pair) && pair.length >= 2) as Array<[number, number]> } : {}),
    })
  }
  return {
    generated: String(row.generated || ''),
    since: String(row.since || ''),
    through: String(row.through || ''),
    windowDays: Number(row.windowDays) || 90,
    coverage: Array.isArray(row.coverage) ? row.coverage.filter(note => note && note.topic && note.signal) : [],
    items,
  }
}

export interface FeedResult {
  status: number
  contentType: string
  body: string
}

export function handleFeed(url: URL, catalog: ChangeCatalog | null, today?: string): FeedResult {
  const windowDays = catalog?.windowDays || 180
  const parsed = parseFeedQuery(url.searchParams, windowDays)
  if ('error' in parsed) {
    return { status: 400, contentType: 'text/plain; charset=utf-8', body: parsed.error }
  }
  const day = today || catalog?.through || new Date().toISOString().slice(0, 10)
  const matched = filterChanges(catalog?.items || [], parsed.query, day)
  const selfUrl = `${url.origin}${feedPath(parsed.query)}`
  if (parsed.query.format === 'rss') {
    return {
      status: 200,
      contentType: 'application/rss+xml; charset=utf-8',
      body: renderRss(matched, parsed.query, selfUrl),
    }
  }
  return {
    status: 200,
    contentType: 'application/atom+xml; charset=utf-8',
    body: renderAtom(matched, parsed.query, selfUrl, day),
  }
}
