/** Idaho and Colorado county parcel coverage.
 * Status text and reasons come from county-coverage.json. Nothing here invents a reason.
 */

export const MISSING_COUNTIES_NOTE =
  'Why are some counties missing? We only show parcels that counties or the state publish openly. Where a county publishes boundaries but not owner names, the parcels appear without an owner. Some counties charge for their parcel file, offer a display-only map, or do not publish parcel data online.'

export const OWNERS_SHOWN = 'owners shown'
export const BOUNDARIES_ONLY = 'boundaries only, no owners'
export const NOT_PUBLISHED = 'not published'

export const COVERAGE_SOURCE_ID = 'county-coverage'
export const COVERAGE_HATCH_ID = 'county-coverage-hatch'
export const COVERAGE_TINT_ID = 'county-coverage-tint'
export const COVERAGE_LINE_ID = 'county-coverage-line'
export const COVERAGE_HATCH_IMAGE = 'county-missing-hatch'

export type CoveragePaint = 'none' | 'tint' | 'hatch'

export interface CoverageCounty {
  state: string
  county: string
  status: string
  reason: string
}

export interface CoverageRow {
  label: string
  value: string
}

export type ClickKind = 'parcel' | 'county' | 'other'

// Click priority: a parcel, then any other real layer (public land, grazing, easements, ...), then the county placeholder.
const RANK: Record<ClickKind, number> = { parcel: 0, other: 1, county: 2 }

/** Owners-shown counties draw nothing. Boundary-only counties get a light tint. Unpublished counties are hatched. */
export function coveragePaint(status: string): CoveragePaint {
  if (status === OWNERS_SHOWN) return 'none'
  if (status === BOUNDARIES_ONLY) return 'tint'
  if (status === NOT_PUBLISHED) return 'hatch'
  return 'none'
}

/** Coverage is drawn only while that state's Parcels layer is on. */
export function coverageVisible(state: string, parcelsOn: boolean): boolean {
  return parcelsOn && (state === 'ID' || state === 'CO')
}

export function coverageVisibleForStates(states: readonly string[], parcelsOn: boolean): boolean {
  return parcelsOn && states.some(state => coverageVisible(state, true))
}

export function coverageFilters(state: string): { hatch: unknown[]; tint: unknown[] } {
  return coverageFiltersForStates([state])
}

export function coverageFiltersForStates(states: readonly string[]): { hatch: unknown[]; tint: unknown[] } {
  const covered = states.filter(state => state === 'ID' || state === 'CO')
  const stateFilter = covered.length === 1
    ? ['==', ['get', 'state'], covered[0]]
    : covered.length
      ? ['in', ['get', 'state'], ['literal', covered]]
      : ['==', ['literal', 1], 0]
  return {
    hatch: ['all', stateFilter, ['==', ['get', 'status'], NOT_PUBLISHED]],
    tint: ['all', stateFilter, ['==', ['get', 'status'], BOUNDARIES_ONLY]],
  }
}

export function isCountyCoverageLayer(id: string | null | undefined): boolean {
  return id === COVERAGE_HATCH_ID || id === COVERAGE_TINT_ID || id === COVERAGE_LINE_ID
}

/** Put the coverage draw before the first parcel layer so parcels receive the click. */
export function withCountyCoverageBeforeParcels<T extends { sourceLayer?: string | null }>(
  layers: readonly T[],
): Array<T | 'county-coverage'> {
  const out: Array<T | 'county-coverage'> = []
  let placed = false
  for (const layer of layers) {
    if (!placed && layer.sourceLayer === 'parcels') {
      out.push('county-coverage')
      placed = true
    }
    out.push(layer)
  }
  if (!placed) out.push('county-coverage')
  return out
}

function countyKey(state: string, county: string): string {
  let name = county.trim().toLowerCase()
  if (name.endsWith(' county')) name = name.slice(0, -' county'.length).trim()
  return `${state.trim().toLowerCase()}|${name}`
}

export function indexCoverage(rows: unknown): Map<string, CoverageCounty> {
  const index = new Map<string, CoverageCounty>()
  if (!Array.isArray(rows)) return index
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const item = row as Partial<CoverageCounty>
    const state = typeof item.state === 'string' ? item.state.trim() : ''
    const county = typeof item.county === 'string' ? item.county.trim() : ''
    const status = typeof item.status === 'string' ? item.status : ''
    const reason = typeof item.reason === 'string' ? item.reason : ''
    if (!state || !county || !status) continue
    index.set(countyKey(state, county), { state, county, status, reason })
  }
  return index
}

export function lookupCoverage(
  index: ReadonlyMap<string, CoverageCounty>,
  state: string | null | undefined,
  county: unknown,
): CoverageCounty | undefined {
  if (!state || county == null) return undefined
  const name = String(county).trim()
  if (!name) return undefined
  return index.get(countyKey(state, name))
}

function countyLabel(name: string): string {
  const text = name.trim()
  if (!text) return ''
  if (text.toLowerCase().endsWith(' county')) return text
  return `${text} County`
}

/** County name, status, and the JSON reason. Empty when the county is already drawn as parcels with owners. */
export function coverageDetailRows(props: Record<string, unknown> | null | undefined): CoverageRow[] | null {
  if (!props) return null
  const status = typeof props.status === 'string' ? props.status : ''
  const paint = coveragePaint(status)
  if (paint === 'none') return null
  const county = countyLabel(typeof props.county === 'string' ? props.county : '')
  if (!county) return null
  const rows: CoverageRow[] = [
    { label: 'County', value: county },
    { label: 'Status', value: status },
  ]
  const reason = typeof props.reason === 'string' ? props.reason : ''
  if (reason) rows.push({ label: 'Reason', value: reason })
  return rows
}

/** Reason from the JSON when a parcel in that county has no owner name. Blank when an owner is present. */
export function parcelGapNote(
  index: ReadonlyMap<string, CoverageCounty>,
  state: string | null | undefined,
  county: unknown,
  owner: unknown,
): string {
  if (String(owner ?? '').trim()) return ''
  const row = lookupCoverage(index, state, county)
  if (!row || row.status !== BOUNDARIES_ONLY) return ''
  return row.reason
}

/** Pick the click target: parcel beats other real layers, which beat the unpublished-county polygon, whatever order the hits are listed in. */
export function parcelOverCounty<T>(hits: Array<{ kind: ClickKind; item: T }>): T | null {
  let best: { kind: ClickKind; item: T } | null = null
  for (const hit of hits) {
    if (!best || RANK[hit.kind] < RANK[best.kind]) best = hit
  }
  return best ? best.item : null
}
