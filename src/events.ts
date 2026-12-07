/** Recent-activity records written by scripts/etl/build_events.py. */

export const EVENT_TYPES = [
  'transfer_application',
  'new_application',
  'permit_issued',
  'license_issued',
  'change_of_ownership',
  'legal_notice',
  'other',
] as const

export type EventType = (typeof EVENT_TYPES)[number]

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  transfer_application: 'Transfer application',
  new_application: 'New application',
  permit_issued: 'Permit issued',
  license_issued: 'License issued',
  change_of_ownership: 'Change of ownership',
  legal_notice: 'Legal notice',
  other: 'Other',
}

export interface ActivityEvent {
  id: string
  type: EventType
  record_id: string
  record_kind: 'right' | 'application'
  basin: string
  filed: string
  status: string
  summary: string
  source_url: string
  lat?: number | null
  lon?: number | null
  first_seen: string
  protest?: string
  example?: boolean
  applicant?: string
  current_rights?: string[]
  proposed_rights?: string[]
  cfs?: number
  acre_feet?: number
  acres?: number
  docs_url?: string
  places?: Array<{ lon: number; lat: number; kind: 'pod' | 'pou' }>
}

export interface ActivityFilter {
  days: number
  type?: string
  basin?: string
  today: string
}

const DAY_MS = 86400000

export function eventTypeLabel(type: string): string {
  return EVENT_TYPE_LABELS[type as EventType] || type
}

export function protestDate(event: Pick<ActivityEvent, 'protest' | 'status'>): string {
  if (event.protest && /^\d{4}-\d{2}-\d{2}$/.test(event.protest)) return event.protest
  const match = event.status.match(/Protest deadline (\d{4}-\d{2}-\d{2})/)
  return match?.[1] || ''
}

export function withinDays(filed: string, days: number, today: string): boolean {
  const start = Date.parse(`${filed}T00:00:00Z`)
  const end = Date.parse(`${today}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false
  const age = (end - start) / DAY_MS
  return age >= 0 && age <= days
}

export function filterEvents(events: ActivityEvent[], filter: ActivityFilter): ActivityEvent[] {
  return events
    .filter(event => withinDays(event.filed, filter.days, filter.today))
    .filter(event => !filter.type || event.type === filter.type)
    .filter(event => !filter.basin || event.basin === filter.basin)
    .slice()
    .sort((a, b) => b.filed.localeCompare(a.filed) || a.id.localeCompare(b.id))
}

export function parseEventLog(text: string): ActivityEvent[] {
  const out: ActivityEvent[] = []
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    try {
      const row = JSON.parse(trimmed) as ActivityEvent
      if (row && row.id && row.filed) out.push(row)
    } catch {
      /* a bad line does not hide the rest of the log */
    }
  }
  return out
}

export function basinFeedPath(basin: string): string {
  return basin ? `/feeds/basin/${encodeURIComponent(basin)}.xml` : '/feeds/idaho.xml'
}

export function rightFeedPath(recordId: string): string {
  return `/feeds/right/${encodeURIComponent(recordId)}.xml`
}
