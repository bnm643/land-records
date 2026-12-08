/** Area activity: water-right filings plus other dated public notices. */

import { protestDate, withinDays } from './events.ts'
import type { ActivityEvent } from './events.ts'

export const ACTIVITY_TYPES = [
  'new_application',
  'transfer_application',
  'legal_notice',
  'permit_issued',
  'license_issued',
  'change_of_ownership',
  'land_sale',
  'land_lease',
  'mineral_lease',
  'land_order',
] as const

export type ActivityType = (typeof ACTIVITY_TYPES)[number]

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  new_application: 'New application',
  transfer_application: 'Transfer application',
  legal_notice: 'Legal notice',
  permit_issued: 'Permit issued',
  license_issued: 'License issued',
  change_of_ownership: 'Change of ownership',
  land_sale: 'Land sale',
  land_lease: 'Land lease',
  mineral_lease: 'Mineral lease',
  land_order: 'Public land order',
}

/** Water-right rows. A fresh IDWR log replaces these. Other types stay. */
export const WATER_NOTICE_TYPES = new Set<string>([
  'new_application',
  'transfer_application',
  'legal_notice',
  'permit_issued',
  'license_issued',
  'change_of_ownership',
])

/** Notices added beyond the water-right log. The subscription feed includes these. */
export const BROAD_NOTICE_TYPES = new Set<string>([
  'land_sale',
  'land_lease',
  'mineral_lease',
  'land_order',
])

export interface AreaNotice {
  id: string
  state: string
  /** Water district, basin, or area code. Empty when the notice is statewide. */
  area: string
  div?: number
  date: string
  type: string
  title: string
  place: string
  summary: string
  url: string
  source?: string
  lat?: number
  lon?: number
  recordId?: string
  recordKind?: 'right' | 'application'
  protest?: string
  /** Earlier application date when `date` is the legal-notice date. */
  applicationDate?: string
  example?: boolean
}

export interface NoticeQuery {
  state: string
  /** Basin, district, or area code. Empty with no division means the whole state. */
  area: string
  division: number | null
  days: number
  type?: string
  today: string
}

const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const PHONE = /\b(?:\+?1[-.\s]*)?(?:\(?\d{3}\)?[-.\s]*)\d{3}[-.\s]*\d{4}\b/g
const MONEY = /\$\s?\d[\d,]*(?:\.\d+)?/g

export function noticeLabel(type: string): string {
  return ACTIVITY_LABELS[type as ActivityType] || type
}

/** Drop contact lines and prices. Owner names on a water filing are left as published. */
export function scrubPublicText(value: string): string {
  const clean = String(value || '').replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  const parts = clean.split(/(?<=[.!?])\s+/)
  const kept: string[] = []
  for (const part of parts) {
    EMAIL.lastIndex = 0
    PHONE.lastIndex = 0
    MONEY.lastIndex = 0
    if (EMAIL.test(part) || PHONE.test(part) || MONEY.test(part)) continue
    if (/\b(e-?mail|telephone|phone|mailing address|p\.?\s*o\.?\s*box|street|avenue|boulevard)\b/i.test(part)) continue
    kept.push(part)
  }
  return kept.join(' ').replace(/\s+/g, ' ').trim()
}

export function hasContact(value: string): boolean {
  EMAIL.lastIndex = 0
  PHONE.lastIndex = 0
  return EMAIL.test(value) || PHONE.test(value)
}

export function waterState(event: Pick<ActivityEvent, 'id' | 'source_url' | 'example'> & { state?: string }): string {
  const given = String(event.state || '').trim().toUpperCase()
  if (/^[A-Z]{2}$/.test(given)) return given
  if (event.example) return 'ID'
  const id = event.id || ''
  const url = event.source_url || ''
  if (id.startsWith('idwr-') || url.includes('idwr.idaho.gov')) return 'ID'
  return ''
}

function waterTitle(type: string, recordId: string): string {
  if (type === 'transfer_application') return `Transfer ${recordId}`
  if (type === 'new_application') return `Application ${recordId}`
  if (type === 'legal_notice') return `Notice ${recordId}`
  if (type === 'change_of_ownership') return `Ownership change ${recordId}`
  return `${noticeLabel(type)} ${recordId}`.trim()
}

function asNotice(event: ActivityEvent, over: Partial<AreaNotice> = {}): AreaNotice | null {
  const state = waterState(event)
  if (!state) return null
  const recordId = event.record_id
  const notice: AreaNotice = {
    id: event.id,
    state,
    area: String(event.basin || ''),
    date: event.filed,
    type: event.type,
    title: waterTitle(event.type, recordId),
    place: event.basin ? `Basin ${event.basin}` : state,
    summary: scrubPublicText(event.summary),
    url: event.source_url,
    source: 'Idaho Department of Water Resources',
    recordId,
    recordKind: event.record_kind,
    ...over,
  }
  const protest = protestDate(event)
  if (protest) notice.protest = protest
  if (typeof event.lat === 'number' && typeof event.lon === 'number') {
    notice.lat = event.lat
    notice.lon = event.lon
  }
  if (event.example) notice.example = true
  return notice
}

/**
 * One row when a legal notice and a new application share a record id.
 * The date is the later of the two, so a new notice of an older application
 * stays in the recent window. Colorado and Utah numbers are not treated as Idaho.
 */
export function mergeWaterNotices(events: ActivityEvent[]): AreaNotice[] {
  const apps = new Map<string, ActivityEvent>()
  const notices = new Map<string, ActivityEvent>()
  const rest: ActivityEvent[] = []
  for (const event of events) {
    if (event.type === 'new_application' && event.record_kind === 'application') {
      const current = apps.get(event.record_id)
      if (!current || event.first_seen >= current.first_seen) apps.set(event.record_id, event)
    } else if (event.type === 'legal_notice' && event.record_kind === 'application') {
      const current = notices.get(event.record_id)
      if (!current || event.first_seen >= current.first_seen) notices.set(event.record_id, event)
    } else {
      rest.push(event)
    }
  }
  const out: AreaNotice[] = []
  const used = new Set<string>()
  for (const [recordId, app] of apps) {
    const note = notices.get(recordId)
    const row = asNotice(app)
    if (!row) continue
    if (note) {
      used.add(recordId)
      const deadline = protestDate(note)
      if (deadline) row.protest = deadline
      if (note.filed > app.filed) {
        row.applicationDate = app.filed
        row.date = note.filed
      } else if (note.filed < app.filed) {
        row.applicationDate = note.filed
      }
      if (note.example) row.example = true
    }
    out.push(row)
  }
  for (const [recordId, note] of notices) {
    if (used.has(recordId)) continue
    const row = asNotice(note)
    if (row) out.push(row)
  }
  for (const event of rest) {
    const row = asNotice(event)
    if (row) out.push(row)
  }
  return out
}

export function withFreshWater(base: AreaNotice[], water: AreaNotice[]): AreaNotice[] {
  return base.filter(notice => !WATER_NOTICE_TYPES.has(notice.type)).concat(water)
}

export function noticeMatches(notice: AreaNotice, query: NoticeQuery): boolean {
  if (!withinDays(notice.date, query.days, query.today)) return false
  if (query.type && notice.type !== query.type) return false
  const state = query.state.toUpperCase()
  if (state && notice.state.toUpperCase() !== state) return false
  if (query.division != null) return notice.div === query.division
  if (query.area) return notice.area === query.area
  return true
}

export function filterNotices(notices: AreaNotice[], query: NoticeQuery): AreaNotice[] {
  return notices
    .filter(notice => noticeMatches(notice, query))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
}

function finite(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return value
}

function readNotice(raw: unknown): AreaNotice | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Partial<AreaNotice>
  const date = String(row.date || '')
  const state = String(row.state || '').toUpperCase()
  const url = String(row.url || '')
  const title = scrubPublicText(String(row.title || ''))
  const place = scrubPublicText(String(row.place || ''))
  const summary = scrubPublicText(String(row.summary || ''))
  if (!row.id || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  if (!/^[A-Z]{2}$/.test(state)) return null
  if (!title || !place) return null
  if (!(url.startsWith('https://') || url.startsWith('http://'))) return null
  if (hasContact(title) || hasContact(place) || hasContact(summary)) return null
  const notice: AreaNotice = {
    id: String(row.id),
    state,
    area: String(row.area || ''),
    date,
    type: String(row.type || 'other'),
    title,
    place,
    summary,
    url,
  }
  if (typeof row.div === 'number' && Number.isFinite(row.div)) notice.div = row.div
  if (typeof row.source === 'string' && row.source && !hasContact(row.source)) notice.source = scrubPublicText(row.source)
  const lat = finite(row.lat)
  const lon = finite(row.lon)
  if (lat != null && lon != null && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
    notice.lat = lat
    notice.lon = lon
  }
  if (typeof row.recordId === 'string' && row.recordId) notice.recordId = row.recordId
  if (row.recordKind === 'right' || row.recordKind === 'application') notice.recordKind = row.recordKind
  if (typeof row.protest === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.protest)) notice.protest = row.protest
  if (typeof row.applicationDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.applicationDate)) {
    notice.applicationDate = row.applicationDate
  }
  if (row.example) notice.example = true
  return notice
}

export function parseNoticeCatalog(payload: unknown): AreaNotice[] {
  const rows = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { items?: unknown }).items)
      ? (payload as { items: unknown[] }).items
      : []
  const out: AreaNotice[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    const notice = readNotice(row)
    if (!notice || seen.has(notice.id)) continue
    seen.add(notice.id)
    out.push(notice)
  }
  return out
}

export function escapeXml(value: string): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function noticeText(notice: AreaNotice): string {
  const bits = [
    notice.place ? `${notice.place}.` : '',
    notice.summary,
    notice.protest ? `Protest deadline: ${notice.protest}.` : '',
    notice.applicationDate ? `Application date: ${notice.applicationDate}.` : '',
    notice.source ? `Source: ${notice.source}.` : '',
  ]
  return bits.filter(Boolean).join(' ')
}

export function renderNoticeFeed(
  notices: AreaNotice[],
  options: { title: string; selfUrl: string; format: 'atom' | 'rss' },
): string {
  const shown = notices.slice().sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
  if (options.format === 'rss') {
    const rows = shown.map(notice => `
    <item>
      <title>${escapeXml(`${notice.date} ${noticeLabel(notice.type)} ${notice.title}`)}</title>
      <link>${escapeXml(notice.url)}</link>
      <guid isPermaLink="false">urn:land-records:notice:${escapeXml(notice.id)}</guid>
      <pubDate>${escapeXml(new Date(`${notice.date}T00:00:00Z`).toUTCString())}</pubDate>
      <description>${escapeXml(noticeText(notice))}</description>
    </item>`).join('')
    return `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(options.title)}</title>
    <link>${escapeXml(options.selfUrl)}</link>
    <description>Area activity. Dated public notices and filings. Not a legal source of record. No email.</description>${rows}
  </channel>
</rss>
`
  }
  const newest = shown[0]?.date || '1970-01-01'
  const entries = shown.map(notice => `
  <entry>
    <title>${escapeXml(`${notice.date} ${noticeLabel(notice.type)} ${notice.title}`)}</title>
    <id>urn:land-records:notice:${escapeXml(notice.id)}</id>
    <updated>${escapeXml(notice.date)}T00:00:00Z</updated>
    <link rel="alternate" href="${escapeXml(notice.url)}"/>
    <category term="${escapeXml(notice.type)}"/>
    <summary>${escapeXml(noticeText(notice))}</summary>
  </entry>`).join('')
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escapeXml(options.title)}</title>
  <id>${escapeXml(options.selfUrl)}</id>
  <updated>${escapeXml(newest)}T00:00:00Z</updated>
  <link rel="self" href="${escapeXml(options.selfUrl)}"/>
  <subtitle>Area activity. Dated public notices and filings. Not a legal source of record. No email.</subtitle>${entries}
</feed>
`
}
