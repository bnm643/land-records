/** Western state-trust lease layer (Montana, Nebraska, Utah; Arizona is held back until its full table is in hand).
 * One owner-free row per lease tract. Lease and agreement numbers are public state ids; the data carries no
 * lessee or permittee names, and none are shown. Every row links to its state land office posting.
 */

export const TRUST_LEASE_LAYER_ID = 'trust-leases'
export const TRUST_LEASE_DATA_PATH = '/data/trust-leases/trust_land_leases.geojson'
export const TRUST_LEASE_CSV_PATH = '/data/trust-leases/trust_land_leases.csv'

export interface TrustLeaseRow {
  label: string
  value: string
}

const STATE_NAME: Record<string, string> = { MT: 'Montana', NE: 'Nebraska', UT: 'Utah' }
const ID_LABEL: Record<string, string> = { MT: 'Agreement', NE: 'Lease', UT: 'Permit' }
const AGENCY: Record<string, string> = {
  MT: 'Montana DNRC Trust Land Management',
  NE: 'Nebraska Board of Educational Lands and Funds',
  UT: 'Utah SITLA',
}
const STATUS_LABEL: Record<string, string> = {
  open_for_bid: 'Open for bid',
  upcoming_auction: 'Upcoming auction',
  auctioned: 'Auctioned (lease term not ended)',
  expiring: 'Expiring',
  past: 'Past',
}
/** Agency hosts a source link may point at. Anything else falls back to no link. */
const OFFICIAL_HOST = /(^|\.)(mt\.gov|nebraska\.gov|trustlands\.utah\.gov|utah\.gov)$/i

export function isTrustLeaseLayer(id: string | null | undefined): boolean {
  return id === TRUST_LEASE_LAYER_ID
}

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).trim()
}

function number(value: unknown): number | null {
  const raw = text(value)
  if (!raw) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

function acres(value: unknown): string {
  const n = number(value)
  if (n == null || n <= 0) return ''
  return n.toLocaleString('en-US', { maximumFractionDigits: 1 })
}

function money(value: unknown): string {
  const n = number(value)
  if (n == null || n <= 0) return ''
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 ? 2 : 0 })
}

function day(value: unknown): string {
  const raw = text(value)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (!m) return ''
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

export function trustLeaseStatusLabel(status: unknown): string {
  const key = text(status)
  return STATUS_LABEL[key] || key.replace(/_/g, ' ')
}

function push(rows: TrustLeaseRow[], label: string, value: string) {
  if (value) rows.push({ label, value })
}

/** Rows for the details panel. Empty values are left out; there is no name field to show. */
export function trustLeaseDetailRows(props: Record<string, unknown>): TrustLeaseRow[] {
  const state = text(props.state).toUpperCase()
  const rows: TrustLeaseRow[] = []
  push(rows, 'State', STATE_NAME[state] || state)
  push(rows, `${ID_LABEL[state] || 'Lease'} number`, text(props.lease_id))
  push(rows, 'Status', trustLeaseStatusLabel(props.status))
  push(rows, 'County', text(props.county))
  push(rows, 'Acres', acres(props.acres_total))
  const grazing = acres(props.acres_grazing)
  if (grazing && grazing !== acres(props.acres_total)) push(rows, 'Grazing acres', grazing)
  const ag = acres(props.acres_ag)
  if (ag) push(rows, 'Agricultural acres', ag)
  const aums = number(props.aums)
  if (aums != null && aums > 0) push(rows, 'AUMs', aums.toLocaleString('en-US', { maximumFractionDigits: 1 }))
  push(rows, 'Bid deadline', day(props.bid_deadline))
  push(rows, 'Auction date', day(props.auction_date))
  push(rows, 'Lease expires', day(props.expiration_date) || text(props.expiration_year))
  push(rows, state === 'NE' ? 'Annual rental (sale ad)' : 'Minimum bid or rental', money(props.min_bid_or_rental))
  push(rows, 'Improvement buyout', money(props.improvement_buyout))
  push(rows, 'Legal', text(props.plss_legal))
  push(rows, 'Land use', text(props.land_use).replace(/\//g, ' / '))
  const precision = text(props.geometry_precision)
  if (precision === 'whole_section') push(rows, 'Outline', 'Whole section, not the leased part')
  else if (precision === 'state_trust_parcels_in_section') push(rows, 'Outline', 'State trust parcels in the section')
  else if (text(props.geometry_source).startsWith('sitla')) push(rows, 'Outline', 'Permit polygon from the agency')
  push(rows, 'Posted by', AGENCY[state] || '')
  const fetched = text(props.fetched_at_utc).slice(0, 10)
  push(rows, 'Checked', day(fetched))
  return rows
}

/** Link to the state land office posting, only when it points at a known agency host over https. */
export function trustLeaseOfficialHref(props: Record<string, unknown>): string {
  try {
    const url = new URL(text(props.source_url))
    if (url.protocol !== 'https:') return ''
    return OFFICIAL_HOST.test(url.hostname) ? url.toString() : ''
  } catch {
    return ''
  }
}

export function trustLeaseSpotLabel(props: Record<string, unknown>, title: string): { label: string; detail: string } {
  const state = text(props.state).toUpperCase()
  const id = text(props.lease_id)
  return {
    label: id ? `${ID_LABEL[state] || 'Lease'} ${id}` : title,
    detail: [STATE_NAME[state] || state, trustLeaseStatusLabel(props.status)].filter(Boolean).join(' · '),
  }
}
