/** Idaho transfer applications near a map point.

Places come from the current water right's existing POD and POU indexes.
Nothing here is a distance between a diversion and a place of use.
*/

import type { ChangeCatalog, ChangeItem } from './areaFeed'
import { milesApart } from './areaFeed'
import type { ActivityEvent } from './events'

export const TRANSFER_NEAR_MILES = 5

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export interface TransferPlace {
  lon: number
  lat: number
  kind: 'pod' | 'pou'
}

export interface NearbyTransfer {
  id: string
  record: string
  date: string
  applicant: string
  status: string
  protest: string
  cfs: number | null
  acreFeet: number | null
  acres: number | null
  docs: string
  current: string[]
  proposed: string[]
  places: TransferPlace[]
}

type PlainDateLike = { toString(): string; toLocaleString(locales: string, options: Intl.DateTimeFormatOptions): string }
type TemporalLike = {
  Now: { plainDateISO(): PlainDateLike }
  PlainDate: { from(iso: string): PlainDateLike }
}

function temporalApi(): TemporalLike | null {
  const host = globalThis as { Temporal?: TemporalLike }
  return host.Temporal ?? null
}

export function localToday(now = new Date()): string {
  const temporal = temporalApi()
  if (temporal) return temporal.Now.plainDateISO().toString()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Calendar date from an ISO day. The day is not passed through Date, so it does not shift. */
export function formatCalendarDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return iso
  const temporal = temporalApi()
  if (temporal) {
    try {
      return temporal.PlainDate.from(iso).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    } catch {
      /* fall through to the split-field label */
    }
  }
  const month = MONTHS[Number(match[2]) - 1]
  if (!month) return iso
  return `${month} ${Number(match[3])}, ${match[1]}`
}

export function protestOpen(deadline: string, today: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(deadline) && /^\d{4}-\d{2}-\d{2}$/.test(today) && deadline >= today
}

function formatQuantity(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
}

export function amountLine(item: Pick<NearbyTransfer, 'cfs' | 'acreFeet' | 'acres'>): string {
  const bits: string[] = []
  if (item.cfs != null) bits.push(`${formatQuantity(item.cfs)} cfs`)
  if (item.acreFeet != null) bits.push(`${formatQuantity(item.acreFeet)} acre-feet`)
  if (item.acres != null) bits.push(`${formatQuantity(item.acres)} acres`)
  return bits.join(' · ')
}

function placesOf(places: TransferPlace[] | undefined, pts: Array<[number, number]> | undefined, lat?: number | null, lon?: number | null): TransferPlace[] {
  if (places?.length) return places
  const out: TransferPlace[] = []
  const push = (lonValue: number, latValue: number) => {
    if (!Number.isFinite(lonValue) || !Number.isFinite(latValue)) return
    if (out.some(place => place.lon === lonValue && place.lat === latValue)) return
    out.push({ lon: lonValue, lat: latValue, kind: 'pod' })
  }
  for (const pair of pts || []) {
    if (pair && pair.length >= 2) push(pair[0], pair[1])
  }
  if (typeof lon === 'number' && typeof lat === 'number') push(lon, lat)
  return out
}

function fromChange(item: ChangeItem): NearbyTransfer | null {
  if (item.kind !== 'transfer' || item.state.toUpperCase() !== 'ID') return null
  return {
    id: item.id,
    record: item.record,
    date: item.date,
    applicant: item.applicant || '',
    status: item.status || '',
    protest: item.protest || '',
    cfs: typeof item.cfs === 'number' ? item.cfs : null,
    acreFeet: typeof item.acreFeet === 'number' ? item.acreFeet : null,
    acres: typeof item.acres === 'number' ? item.acres : null,
    docs: item.docs || item.url || '',
    current: item.current || [],
    proposed: item.proposed || [],
    places: placesOf(item.places, item.pts, item.lat, item.lon),
  }
}

function fromEvent(event: ActivityEvent): NearbyTransfer | null {
  if (event.type !== 'transfer_application') return null
  return {
    id: event.id,
    record: event.record_id,
    date: event.filed,
    applicant: event.applicant || '',
    status: event.status || '',
    protest: event.protest || '',
    cfs: typeof event.cfs === 'number' ? event.cfs : null,
    acreFeet: typeof event.acre_feet === 'number' ? event.acre_feet : null,
    acres: typeof event.acres === 'number' ? event.acres : null,
    docs: event.docs_url || event.source_url || '',
    current: event.current_rights || [],
    proposed: event.proposed_rights || [],
    places: placesOf(event.places, undefined, event.lat, event.lon),
  }
}

function prefer(current: NearbyTransfer, next: NearbyTransfer): NearbyTransfer {
  const currentScore = (current.places.length ? 2 : 0) + (current.applicant ? 1 : 0)
  const nextScore = (next.places.length ? 2 : 0) + (next.applicant ? 1 : 0)
  return nextScore > currentScore ? next : current
}

export function collectTransfers(catalog: ChangeCatalog | null, events: ActivityEvent[] = []): NearbyTransfer[] {
  const byRecord = new Map<string, NearbyTransfer>()
  const add = (item: NearbyTransfer | null) => {
    if (!item) return
    const key = item.record
    const current = byRecord.get(key)
    byRecord.set(key, current ? prefer(current, item) : item)
  }
  for (const item of catalog?.items || []) add(fromChange(item))
  for (const event of events) add(fromEvent(event))
  return [...byRecord.values()]
}

export function transfersNear(items: NearbyTransfer[], lat: number, lon: number, miles = TRANSFER_NEAR_MILES): NearbyTransfer[] {
  return items
    .filter(item => item.places.some(place => milesApart(lat, lon, place.lat, place.lon) <= miles + 1e-6))
    .sort((a, b) => b.date.localeCompare(a.date) || a.record.localeCompare(b.record))
}

export const TRANSFER_EMPTY = 'No transfer applications within 5 miles.'
export const TRANSFER_UNAVAILABLE = 'This state does not publish transfer filings in usable form.'
