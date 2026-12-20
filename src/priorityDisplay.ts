/** Priority date and year for western water rights.
 * First in time, first in right. Place-of-use polygons sometimes omit the
 * date or store it under another field name, so the popup joins it from the
 * linked point of diversion, the search index, or the agency record.
 */

export interface PriorityStamp {
  date: string | null
  year: number | null
}

const DATE_KEYS = [
  'pd',
  'priorityDate',
  'PriorityDate',
  'PRIORITY',
  'priority_date',
  'prioritydate',
  'Priority',
  'priority',
  'WR_APP_CLAIM_PRIORITYDATE',
  'ENF_PRTY_DT_CHAR',
] as const

const YEAR_KEYS = ['y', 'priorityYear', 'priority_year', 'PriorityYear'] as const

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/
const COMPACT = /^(\d{4})(\d{2})(\d{2})$/
const YEAR_ONLY = /^(1[6-9]\d{2}|20\d{2}|2100)$/

function finiteYear(value: unknown): number | null {
  const year = typeof value === 'number' ? value : Number(String(value ?? '').trim())
  if (!Number.isFinite(year)) return null
  const whole = Math.trunc(year)
  if (whole < 1600 || whole > 2100) return null
  return whole
}

function isoFromEpoch(value: number): string | null {
  const ms = Math.abs(value) >= 10_000_000_000 ? value : value * 1000
  const when = new Date(ms)
  if (Number.isNaN(when.getTime())) return null
  const year = when.getUTCFullYear()
  if (year < 1600 || year > 2100) return null
  const month = String(when.getUTCMonth() + 1).padStart(2, '0')
  const day = String(when.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Parse a published priority value into a calendar date and/or year. */
export function parsePriorityValue(value: unknown): PriorityStamp {
  if (value == null || value === '') return { date: null, year: null }
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value >= 1600 && value <= 2100 && Number.isInteger(value)) return { date: null, year: value }
    const date = isoFromEpoch(value)
    return date ? { date, year: Number(date.slice(0, 4)) } : { date: null, year: null }
  }
  const text = String(value).trim()
  if (!text) return { date: null, year: null }
  const day = DAY.exec(text)
  if (day) return { date: `${day[1]}-${day[2]}-${day[3]}`, year: Number(day[1]) }
  const compact = COMPACT.exec(text)
  if (compact) return { date: `${compact[1]}-${compact[2]}-${compact[3]}`, year: Number(compact[1]) }
  if (YEAR_ONLY.test(text)) return { date: null, year: Number(text) }
  const numeric = Number(text)
  if (Number.isFinite(numeric) && Math.abs(numeric) >= 10_000_000) {
    const date = isoFromEpoch(numeric)
    if (date) return { date, year: Number(date.slice(0, 4)) }
  }
  const year = finiteYear(text.slice(0, 4))
  return { date: null, year }
}

function stampFrom(date: string | null, year: number | null): PriorityStamp {
  if (date && !year) year = finiteYear(date.slice(0, 4))
  if (year && date && Number(date.slice(0, 4)) !== year) year = Number(date.slice(0, 4))
  return { date, year }
}

/** Read priority from a map feature, trying the tile keys and the agency names. */
export function priorityFromProps(props: Record<string, unknown> | null | undefined): PriorityStamp {
  if (!props) return { date: null, year: null }
  let date: string | null = null
  let year: number | null = null
  for (const key of DATE_KEYS) {
    if (!(key in props)) continue
    const parsed = parsePriorityValue(props[key])
    if (parsed.date && !date) date = parsed.date
    if (parsed.year != null && year == null) year = parsed.year
    if (date && year != null) break
  }
  if (year == null) {
    for (const key of YEAR_KEYS) {
      if (!(key in props)) continue
      year = finiteYear(props[key]) ?? parsePriorityValue(props[key]).year
      if (year != null) break
    }
  }
  return stampFrom(date, year)
}

export function hasPriority(stamp: PriorityStamp): boolean {
  return Boolean(stamp.date) || stamp.year != null
}

/** Earlier date, then earlier year, wins. Empty stamps lose. */
export function seniorPriority(stamps: readonly PriorityStamp[]): PriorityStamp {
  let best: PriorityStamp = { date: null, year: null }
  for (const stamp of stamps) {
    if (!hasPriority(stamp)) continue
    if (!hasPriority(best)) {
      best = stamp
      continue
    }
    if (stamp.date && best.date) {
      if (stamp.date < best.date) best = stamp
      continue
    }
    if (stamp.date && !best.date) {
      if (best.year != null && stamp.year != null && stamp.year > best.year) continue
      best = stamp
      continue
    }
    if (!stamp.date && best.date) {
      if (stamp.year != null && best.year != null && stamp.year < best.year) best = stamp
      continue
    }
    if (stamp.year != null && (best.year == null || stamp.year < best.year)) best = stamp
  }
  return stampFrom(best.date, best.year ?? (best.date ? finiteYear(best.date.slice(0, 4)) : null))
}

export function formatPriorityDate(stamp: PriorityStamp): string {
  if (stamp.date) return stamp.date
  if (stamp.year != null) return String(stamp.year)
  return ''
}

export function formatPriorityYear(stamp: PriorityStamp): string {
  if (stamp.year != null) return String(stamp.year)
  if (stamp.date) return stamp.date.slice(0, 4)
  return ''
}

/** Rights listed on a place or point, including Colorado structure ids. */
export function rightsForPriority(props: Record<string, unknown> | null | undefined): string[] {
  if (!props) return []
  const out: string[] = []
  const push = (value: unknown) => {
    const text = value == null ? '' : String(value).trim()
    if (!text) return
    for (const part of text.split(',')) {
      const token = part.trim()
      if (token && !out.includes(token)) out.push(token)
    }
  }
  push(props.wrs)
  push(props.wr)
  push(props.sid)
  return out
}

export interface PriorityHit {
  wr?: string
  sid?: string
  y?: number | null
  pd?: string | null
}

function hitMatches(hit: PriorityHit, rights: readonly string[]): boolean {
  const wr = (hit.wr || '').trim()
  const sid = (hit.sid || '').trim()
  return rights.some(right => right === wr || (sid && right === sid) || (wr && wr.split(',').map(part => part.trim()).includes(right)))
}

/** Year (and date when the index has one) from a basin search file. */
export function lookupPriorityInHits(hits: readonly PriorityHit[], rights: readonly string[]): PriorityStamp {
  const stamps: PriorityStamp[] = []
  for (const hit of hits) {
    if (!hitMatches(hit, rights)) continue
    stamps.push(stampFrom(hit.pd ? String(hit.pd) : null, finiteYear(hit.y)))
  }
  return seniorPriority(stamps)
}

export function mergePriority(primary: PriorityStamp, fallback: PriorityStamp): PriorityStamp {
  return seniorPriority([primary, fallback])
}

/** Agency point-of-diversion queries used when the tile and the search index omit the date. */
export function agencyPriorityQuery(state: string, right: string): string | null {
  const token = right.trim().replace(/'/g, "''")
  const idaho = token.replace(/\s+/g, '')
  if (!token) return null
  const encode = (base: string, where: string, fields: string) => {
    const params = new URLSearchParams({
      where,
      outFields: fields,
      returnGeometry: 'false',
      f: 'json',
      resultRecordCount: '5',
    })
    return `${base}/query?${params.toString()}`
  }
  if (state === 'UT') {
    return encode(
      'https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Points_of_Diversion/FeatureServer/0',
      `WRNUM='${token}'`,
      'WRNUM,PRIORITY',
    )
  }
  if (state === 'ID') {
    return encode(
      'https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/WaterRightPods/FeatureServer/0',
      `WaterRightNumber LIKE '${idaho}%'`,
      'WaterRightNumber,PriorityDate',
    )
  }
  if (state === 'MT') {
    return encode(
      'https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/0',
      `WR_NUMBER='${token}'`,
      'WR_NUMBER,ENF_PRTY_DT_CHAR',
    )
  }
  if (state === 'WA') {
    return encode(
      'https://gis.ecology.wa.gov/serverext/rest/services/WR/WaterResources/MapServer/0',
      `WR_Doc_NR='${token}'`,
      'WR_Doc_NR,PriorityDate',
    )
  }
  return null
}

export function priorityFromAgencyPayload(payload: unknown): PriorityStamp {
  const features = payload && typeof payload === 'object' ? (payload as { features?: unknown }).features : null
  if (!Array.isArray(features)) return { date: null, year: null }
  const stamps: PriorityStamp[] = []
  for (const feature of features) {
    if (!feature || typeof feature !== 'object') continue
    const attrs = (feature as { attributes?: Record<string, unknown> }).attributes || {}
    stamps.push(priorityFromProps(attrs))
  }
  return seniorPriority(stamps)
}
