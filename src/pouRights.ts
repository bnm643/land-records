/** Pair each water right on a shared place of use with its own facts.
 * A merged polygon must never show one right's priority date beside another
 * right's diversion rate, volume, or status.
 */

import { rightsOnPlace } from './pouPodLinks'
import { formatQuantity, type RightQuantity } from './rightQuantities'
import { formatPriorityDate, priorityFromProps, type PriorityStamp } from './priorityDisplay'

export interface PlaceRightFacts {
  wr: string
  pd: string | null
  y: number | null
  cfs: number | null
  af: number | null
  st: string | null
}

export interface PlaceRightSources {
  hits?: ReadonlyArray<{ wr?: string; sid?: string; pd?: string | null; y?: number | null; st?: string | null }>
  quantities?: Record<string, RightQuantity>
  pods?: ReadonlyArray<Record<string, unknown>>
}

function textOrNull(value: unknown): string | null {
  if (value == null || value === '') return null
  const text = String(value).trim()
  return text ? text : null
}

function numberOrNull(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function rightsOf(props: Record<string, unknown> | null | undefined): string[] {
  return rightsOnPlace(props)
}

function hitMatches(hit: { wr?: string; sid?: string }, wr: string): boolean {
  const listed = (hit.wr || '').split(',').map(part => part.trim()).filter(Boolean)
  const sid = (hit.sid || '').trim()
  return listed.includes(wr) || sid === wr
}

function stampForRight(
  wr: string,
  sources: PlaceRightSources,
  tile: Record<string, unknown> | null | undefined,
  soleRight: boolean,
): PriorityStamp {
  const stamps: PriorityStamp[] = []
  if (soleRight) stamps.push(priorityFromProps(tile))
  for (const pod of sources.pods || []) {
    if (!rightsOf(pod).includes(wr) && textOrNull(pod.wr) !== wr) continue
    stamps.push(priorityFromProps(pod))
  }
  for (const hit of sources.hits || []) {
    if (!hitMatches(hit, wr)) continue
    stamps.push({
      date: hit.pd && /^\d{4}-\d{2}-\d{2}$/.test(hit.pd) ? hit.pd : null,
      year: hit.y == null || !Number.isFinite(Number(hit.y)) ? null : Number(hit.y),
    })
  }
  let date: string | null = null
  let year: number | null = null
  for (const stamp of stamps) {
    if (stamp.date && !date) date = stamp.date
    if (stamp.year != null && year == null) year = stamp.year
    if (date && year != null) break
  }
  if (date && year == null) year = Number(date.slice(0, 4))
  return { date, year }
}

function quantityForRight(wr: string, sources: PlaceRightSources, tile: Record<string, unknown> | null | undefined, soleRight: boolean): RightQuantity {
  const indexed = sources.quantities?.[wr]
  if (indexed && (indexed.cfs != null || indexed.af != null)) return indexed
  for (const pod of sources.pods || []) {
    if (!rightsOf(pod).includes(wr) && textOrNull(pod.wr) !== wr) continue
    const cfs = numberOrNull(pod.cfs)
    const af = numberOrNull(pod.af)
    if (cfs != null || af != null) return { ...(cfs != null ? { cfs } : {}), ...(af != null ? { af } : {}) }
  }
  if (soleRight) {
    const cfs = numberOrNull(tile?.cfs)
    const af = numberOrNull(tile?.af)
    if (cfs != null || af != null) return { ...(cfs != null ? { cfs } : {}), ...(af != null ? { af } : {}) }
  }
  return {}
}

function statusForRight(wr: string, sources: PlaceRightSources, tile: Record<string, unknown> | null | undefined, soleRight: boolean): string | null {
  for (const pod of sources.pods || []) {
    if (!rightsOf(pod).includes(wr) && textOrNull(pod.wr) !== wr) continue
    const status = textOrNull(pod.st)
    if (status) return status
  }
  for (const hit of sources.hits || []) {
    if (!hitMatches(hit, wr)) continue
    const status = textOrNull(hit.st)
    if (status) return status
  }
  if (soleRight) return textOrNull(tile?.st)
  return null
}

/** One row per right. Tile values apply only to the matching right, never across the list. */
export function pairPlaceRights(
  props: Record<string, unknown> | null | undefined,
  sources: PlaceRightSources = {},
): PlaceRightFacts[] {
  const rights = rightsOnPlace(props)
  const soleRight = rights.length === 1
  return rights.map(wr => {
    const stamp = stampForRight(wr, sources, props, soleRight)
    const quantity = quantityForRight(wr, sources, props, soleRight)
    return {
      wr,
      pd: stamp.date,
      y: stamp.year,
      cfs: quantity.cfs ?? null,
      af: quantity.af ?? null,
      st: statusForRight(wr, sources, props, soleRight),
    }
  })
}

export function placeRightSummary(row: PlaceRightFacts): string {
  const bits = [row.wr]
  const priority = formatPriorityDate({ date: row.pd, year: row.y })
  if (priority) bits.push(`priority ${priority}`)
  if (row.cfs != null) bits.push(`${formatQuantity(row.cfs)} cfs`)
  if (row.af != null) bits.push(`${formatQuantity(row.af)} AF`)
  if (row.st) bits.push(row.st)
  return bits.join(' · ')
}

export function placeRightsArePaired(rows: readonly PlaceRightFacts[]): boolean {
  const seen = new Map<string, PlaceRightFacts>()
  for (const row of rows) {
    const prior = seen.get(row.wr)
    if (prior) return false
    seen.set(row.wr, row)
  }
  return true
}
