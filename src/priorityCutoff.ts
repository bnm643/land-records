/** Highlight water rights junior to an active curtailment cutoff. */

export interface CutoffRecord {
  state: string
  basin: string
  status: string
  priorityCutoff: string | null
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

export function cutoffYear(cutoff: string | null | undefined): number | null {
  if (!cutoff || !DAY.test(cutoff)) return null
  const year = Number(cutoff.slice(0, 4))
  return Number.isFinite(year) ? year : null
}

function basinKey(value: string): string {
  const digits = value.replace(/[^\d]/g, '')
  return digits || value.trim().toLowerCase()
}

/** Active curtailments in this state, optionally limited to a basin. */
export function activeCutoffs(
  records: readonly CutoffRecord[],
  state: string,
  basin = '',
): CutoffRecord[] {
  const wantState = state.trim().toUpperCase()
  const wantBasin = basinKey(basin)
  return records.filter(record => {
    if (record.status !== 'active' || !record.priorityCutoff) return false
    if (wantState && record.state !== wantState) return false
    if (wantBasin && record.basin && basinKey(record.basin) !== wantBasin) return false
    return true
  })
}

/**
 * The earliest active cutoff. A right junior to that date is junior to at least
 * one active call in the selected area.
 */
export function earliestCutoff(records: readonly CutoffRecord[]): string | null {
  let best: string | null = null
  for (const record of records) {
    const cutoff = record.priorityCutoff
    if (!cutoff || !DAY.test(cutoff)) continue
    if (!best || cutoff < best) best = cutoff
  }
  return best
}

export function juniorToCutoffYear(
  priorityYear: number | null | undefined,
  cutoff: string | null | undefined,
  priorityDate?: string | null,
): boolean {
  if (!cutoff) return false
  if (priorityDate && DAY.test(priorityDate) && DAY.test(cutoff)) return priorityDate > cutoff
  if (priorityYear == null || !Number.isFinite(priorityYear)) return false
  const year = cutoffYear(cutoff)
  return year != null && priorityYear > year
}

/** MapLibre filter: feature year is present and later than the cutoff year. */
export function juniorYearFilter(year: number): unknown[] {
  return ['all', ['has', 'y'], ['>', ['to-number', ['get', 'y']], year]]
}

/** Wrap an existing color paint so junior rights draw in the highlight color. */
export function highlightJuniorPaint(base: unknown, year: number, color: string): unknown {
  return ['case', juniorYearFilter(year), color, base]
}
