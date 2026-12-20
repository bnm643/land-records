/** Curtailment orders, priority calls, mitigation zones, and critical groundwater areas.
 *
 * State files share one schema. A missing file is an empty list so the
 * Four state files share one schema. A missing file is an empty list so the
 * layer still draws after any of the extracts is published.
 */

import { polygonContains } from './wd34Click'
import { formatCalendarDate } from './transfersNearby'
import { disputeKey, disputeRights } from './disputes'

export const CURTAILMENT_LAYER_ID = 'water-curtailment'
export const CURTAILMENT_CHIP_LIMIT = 8
export const CURTAILMENT_HATCH_IMAGE = 'curtailment-zone-hatch'
export const CURTAILMENT_PATHS = [
  '/data/curtailment-id.json',
  '/data/curtailment-co.json',
  '/data/curtailment-west.json',
  '/data/curtailment-az.json',
  '/data/curtailment-wa.json',
  '/data/curtailment-nm.json',
  '/data/curtailment-ca.json',
] as const

export const CURTAILMENT_KINDS = [
  'curtailment_order',
  'priority_call',
  'mitigation_zone',
  'critical_groundwater_area',
] as const
export const CURTAILMENT_STATUSES = ['active', 'stayed', 'seasonal', 'historical'] as const
export const CURTAILMENT_STATES = ['ID', 'CO', 'UT', 'MT', 'OR', 'NV', 'WY', 'AZ', 'WA', 'NM', 'CA'] as const

export type CurtailmentKind = (typeof CURTAILMENT_KINDS)[number]
export type CurtailmentStatus = (typeof CURTAILMENT_STATUSES)[number]
export type CurtailmentState = (typeof CURTAILMENT_STATES)[number]

export interface CurtailmentSource {
  name: string
  url: string
}

export type CurtailmentGeometry =
  | { type: 'Point'; coordinates: [number, number] | number[] }
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] }

export interface CurtailmentRecord {
  id: string
  state: CurtailmentState
  basin: string
  title: string
  kind: CurtailmentKind
  status: CurtailmentStatus
  priorityCutoff: string | null
  effectiveDate: string | null
  callingRight: string | null
  affectedSummary: string
  mitigationNote: string | null
  agency: string
  sourceUrl: string
  waterRightIds: string[]
  geometry: CurtailmentGeometry
  centroid: [number, number]
}

export interface CurtailmentChip {
  id: string
  title: string
  detail: string
  url: string
  source: string
  status: CurtailmentStatus
  kind: CurtailmentKind
}

export interface CurtailmentInspect {
  rights: string[]
  state: string
  basin: string
  lon: number | null
  lat: number | null
  priorityDate: string | null
  priorityYear: number | null
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const KIND_SET = new Set<string>(CURTAILMENT_KINDS)
const STATUS_SET = new Set<string>(CURTAILMENT_STATUSES)
const STATE_SET = new Set<string>(CURTAILMENT_STATES)

function httpsUrl(value: string): string {
  const text = value.trim()
  if (text.startsWith('https://') || text.startsWith('http://')) return text
  return ''
}

function textOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  return text ? text : null
}

function dayOrNull(value: unknown): string | null {
  const text = textOrNull(value)
  return text && DAY.test(text) ? text : null
}

function finitePair(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length < 2) return null
  const lon = Number(value[0])
  const lat = Number(value[1])
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null
  return [lon, lat]
}

function parseGeometry(value: unknown): CurtailmentGeometry | null {
  if (!value || typeof value !== 'object') return null
  const item = value as { type?: unknown; coordinates?: unknown }
  if (item.type !== 'Point' && item.type !== 'Polygon' && item.type !== 'MultiPolygon') return null
  if (item.coordinates == null) return null
  return { type: item.type, coordinates: item.coordinates } as CurtailmentGeometry
}

function ringAnchor(ring: unknown): [number, number] | null {
  if (!Array.isArray(ring) || !ring.length) return null
  let lon = 0
  let lat = 0
  let n = 0
  for (const pair of ring) {
    const point = finitePair(pair)
    if (!point) continue
    lon += point[0]
    lat += point[1]
    n += 1
  }
  return n ? [lon / n, lat / n] : null
}

export function geometryCentroid(geometry: CurtailmentGeometry): [number, number] | null {
  if (geometry.type === 'Point') return finitePair(geometry.coordinates)
  if (geometry.type === 'Polygon') return ringAnchor(geometry.coordinates[0])
  const first = geometry.coordinates[0]
  return ringAnchor(first?.[0])
}

export function parseCurtailmentIndex(payload: unknown): CurtailmentRecord[] {
  const rows = payload && typeof payload === 'object'
    ? (payload as { records?: unknown }).records
    : null
  if (!Array.isArray(rows)) return []
  const out: CurtailmentRecord[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const item = row as Record<string, unknown>
    const id = typeof item.id === 'string' ? item.id.trim() : ''
    const state = typeof item.state === 'string' ? item.state.trim().toUpperCase() : ''
    const kind = typeof item.kind === 'string' ? item.kind.trim() : ''
    const status = typeof item.status === 'string' ? item.status.trim() : ''
    const title = typeof item.title === 'string' ? item.title.trim() : ''
    const geometry = parseGeometry(item.geometry)
    if (!id || !STATE_SET.has(state) || !KIND_SET.has(kind) || !STATUS_SET.has(status) || !title || !geometry) continue
    const centroid = finitePair(item.centroid) || geometryCentroid(geometry)
    if (!centroid) continue
    const rights = Array.isArray(item.waterRightIds)
      ? item.waterRightIds.map(value => String(value).trim()).filter(Boolean)
      : []
    out.push({
      id,
      state: state as CurtailmentState,
      basin: typeof item.basin === 'string' ? item.basin.trim() : '',
      title,
      kind: kind as CurtailmentKind,
      status: status as CurtailmentStatus,
      priorityCutoff: dayOrNull(item.priorityCutoff),
      effectiveDate: dayOrNull(item.effectiveDate),
      callingRight: textOrNull(item.callingRight),
      affectedSummary: typeof item.affectedSummary === 'string' ? item.affectedSummary.trim() : '',
      mitigationNote: textOrNull(item.mitigationNote),
      agency: typeof item.agency === 'string' ? item.agency.trim() : '',
      sourceUrl: httpsUrl(typeof item.sourceUrl === 'string' ? item.sourceUrl : ''),
      waterRightIds: rights,
      geometry,
      centroid,
    })
  }
  return out
}

export function parseCurtailmentSources(payload: unknown): CurtailmentSource[] {
  const rows = payload && typeof payload === 'object'
    ? (payload as { sources?: unknown }).sources
    : null
  if (!Array.isArray(rows)) return []
  const out: CurtailmentSource[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const item = row as { name?: unknown; url?: unknown }
    const name = typeof item.name === 'string' ? item.name.trim() : ''
    const url = httpsUrl(typeof item.url === 'string' ? item.url : '')
    if (!name || !url) continue
    out.push({ name, url })
  }
  return out
}

/** Basin picker codes are numbers or short ids. Names stay as published text. */
export function basinCode(basin: string): string | number | null {
  const text = basin.trim()
  if (!text) return null
  if (/^\d+$/.test(text)) return Number(text)
  const named = /(?:basin|area|district|wd|water\s*district|division)\s*([0-9]+[A-Za-z]?)/i.exec(text)
  if (named) return /^\d+$/.test(named[1]) ? Number(named[1]) : named[1]
  const trailing = /\b(\d{1,3}[A-Za-z]?)\b/.exec(text)
  if (trailing && /^\d+$/.test(trailing[1])) return Number(trailing[1])
  return text
}

export function kindLabel(kind: CurtailmentKind): string {
  if (kind === 'priority_call') return 'Priority call'
  if (kind === 'mitigation_zone') return 'Mitigation zone'
  if (kind === 'critical_groundwater_area') return 'Critical groundwater area'
  return 'Curtailment order'
}

export function statusLabel(status: CurtailmentStatus): string {
  if (status === 'stayed') return 'Stayed'
  if (status === 'seasonal') return 'Seasonal'
  if (status === 'historical') return 'Historical'
  return 'Active'
}

const STATUS_RANK: Record<string, number> = {
  active: 4,
  seasonal: 3,
  stayed: 2,
  historical: 1,
}

export function curtailmentStatusRank(status: string): number {
  return STATUS_RANK[status] ?? 0
}

function normalizeCoords(value: unknown): unknown {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value * 1e6) / 1e6
  if (Array.isArray(value)) return value.map(normalizeCoords)
  return value
}

/** Stable signature so identical published polygons group together. */
export function curtailmentGeometrySignature(geometry: CurtailmentGeometry): string {
  return JSON.stringify({ type: geometry.type, coordinates: normalizeCoords(geometry.coordinates) })
}

export interface CurtailmentAreaGroup {
  kind: CurtailmentKind
  signature: string
  records: CurtailmentRecord[]
  representative: CurtailmentRecord
}

function pickRepresentative(records: readonly CurtailmentRecord[]): CurtailmentRecord {
  return [...records].sort((left, right) => {
    const rank = curtailmentStatusRank(right.status) - curtailmentStatusRank(left.status)
    if (rank) return rank
    const leftDate = left.effectiveDate || ''
    const rightDate = right.effectiveDate || ''
    if (leftDate !== rightDate) return rightDate.localeCompare(leftDate)
    return left.id.localeCompare(right.id)
  })[0]
}

/** One group per identical area geometry and kind. Point marks stay separate. */
export function groupCurtailmentAreas(records: readonly CurtailmentRecord[]): CurtailmentAreaGroup[] {
  const groups = new Map<string, CurtailmentRecord[]>()
  for (const record of records) {
    if (record.geometry.type === 'Point') continue
    const signature = `${record.kind}|${curtailmentGeometrySignature(record.geometry)}`
    const list = groups.get(signature)
    if (list) list.push(record)
    else groups.set(signature, [record])
  }
  return [...groups.entries()].map(([signature, grouped]) => ({
    kind: grouped[0].kind,
    signature,
    records: grouped,
    representative: pickRepresentative(grouped),
  }))
}

function recordProperties(
  record: CurtailmentRecord,
  extras: { ids?: string[]; count?: number; geom: 'area' | 'point' },
): Record<string, string | number> {
  const basin = basinCode(record.basin)
  const ids = extras.ids?.length ? extras.ids : [record.id]
  const properties: Record<string, string | number> = {
    id: record.id,
    ids: ids.join(','),
    n: extras.count ?? ids.length,
    title: record.title,
    kind: record.kind,
    status: record.status,
    st: record.state,
    basin: record.basin,
    agency: record.agency,
    sourceUrl: record.sourceUrl,
    affectedSummary: record.affectedSummary,
    waterRightIds: record.waterRightIds.join(', '),
    geom: extras.geom,
  }
  if (basin != null) properties.b = basin
  if (record.priorityCutoff) properties.priorityCutoff = record.priorityCutoff
  if (record.effectiveDate) properties.effectiveDate = record.effectiveDate
  if (record.callingRight) properties.callingRight = record.callingRight
  if (record.mitigationNote) properties.mitigationNote = record.mitigationNote
  return properties
}

export function curtailmentCollection(records: readonly CurtailmentRecord[]): {
  type: 'FeatureCollection'
  features: Array<{
    type: 'Feature'
    id: string
    properties: Record<string, string | number>
    geometry: CurtailmentGeometry
  }>
} {
  const areaGroups = groupCurtailmentAreas(records)
  const points = records.filter(record => record.geometry.type === 'Point')
  return {
    type: 'FeatureCollection',
    features: [
      ...areaGroups.map(group => ({
        type: 'Feature' as const,
        id: group.representative.id,
        properties: recordProperties(group.representative, {
          ids: group.records.map(record => record.id),
          count: group.records.length,
          geom: 'area',
        }),
        geometry: group.representative.geometry,
      })),
      ...points.map(record => ({
        type: 'Feature' as const,
        id: record.id,
        properties: recordProperties(record, { geom: 'point' }),
        geometry: record.geometry,
      })),
    ],
  }
}

export function curtailmentPointCollection(records: readonly CurtailmentRecord[]): {
  type: 'FeatureCollection'
  features: Array<{
    type: 'Feature'
    id: string
    properties: Record<string, string | number>
    geometry: { type: 'Point'; coordinates: [number, number] }
  }>
} {
  const areaGroups = groupCurtailmentAreas(records)
  const points = records.filter(record => record.geometry.type === 'Point')
  return {
    type: 'FeatureCollection',
    features: [
      ...areaGroups.map(group => ({
        type: 'Feature' as const,
        id: `${group.representative.id}-mark`,
        properties: {
          ...recordProperties(group.representative, {
            ids: group.records.map(record => record.id),
            count: group.records.length,
            geom: 'point',
          }),
        },
        geometry: { type: 'Point' as const, coordinates: group.representative.centroid },
      })),
      ...points.map(record => ({
        type: 'Feature' as const,
        id: `${record.id}-mark`,
        properties: recordProperties(record, { geom: 'point' }),
        geometry: { type: 'Point' as const, coordinates: record.centroid },
      })),
    ],
  }
}

/** Area polygons plus a centroid mark so a call stays clickable at low zoom. */
export function combinedCurtailmentCollection(records: readonly CurtailmentRecord[]) {
  const areas = curtailmentCollection(records.filter(record => record.geometry.type !== 'Point'))
  const points = curtailmentPointCollection(records)
  return {
    type: 'FeatureCollection' as const,
    features: [...areas.features, ...points.features],
  }
}

async function readCurtailmentFile(
  path: string,
  fetcher: typeof fetch,
): Promise<{ records: CurtailmentRecord[]; sources: CurtailmentSource[] }> {
  try {
    const res = await fetcher(path)
    if (!res.ok) return { records: [], sources: [] }
    const payload = await res.json()
    return { records: parseCurtailmentIndex(payload), sources: parseCurtailmentSources(payload) }
  } catch {
    return { records: [], sources: [] }
  }
}

export async function loadCurtailmentCatalog(
  fetcher: typeof fetch = fetch,
): Promise<{ records: CurtailmentRecord[]; sources: CurtailmentSource[] }> {
  const parts = await Promise.all(CURTAILMENT_PATHS.map(path => readCurtailmentFile(path, fetcher)))
  const records: CurtailmentRecord[] = []
  const sources: CurtailmentSource[] = []
  const seen = new Set<string>()
  const seenSource = new Set<string>()
  for (const part of parts) {
    for (const record of part.records) {
      if (seen.has(record.id)) continue
      seen.add(record.id)
      records.push(record)
    }
    for (const source of part.sources) {
      if (seenSource.has(source.url)) continue
      seenSource.add(source.url)
      sources.push(source)
    }
  }
  return { records, sources }
}

export function inspectFromFeature(
  props: Record<string, unknown> | null | undefined,
  place: { lon?: number | null; lat?: number | null; state?: string } = {},
): CurtailmentInspect {
  const rights = disputeRights(props)
  const basinRaw = props?.b ?? props?.basin ?? ''
  const date = typeof props?.pd === 'string' && DAY.test(props.pd) ? props.pd : null
  const yearRaw = props?.y
  const year = yearRaw == null || yearRaw === '' ? Number.NaN : Number(yearRaw)
  const lon = place.lon == null ? Number(props?.lon) : Number(place.lon)
  const lat = place.lat == null ? Number(props?.lat) : Number(place.lat)
  return {
    rights,
    state: (place.state || (typeof props?.state === 'string' ? props.state : '') || '').toUpperCase(),
    basin: basinRaw == null ? '' : String(basinRaw).trim(),
    lon: Number.isFinite(lon) ? lon : null,
    lat: Number.isFinite(lat) ? lat : null,
    priorityDate: date,
    priorityYear: Number.isFinite(year) ? year : (date ? Number(date.slice(0, 4)) : null),
  }
}

function basinsMatch(recordBasin: string, inspectBasin: string): boolean {
  if (!recordBasin || !inspectBasin) return true
  const left = basinCode(recordBasin)
  const right = basinCode(inspectBasin)
  if (left == null || right == null) return recordBasin.trim().toLowerCase() === inspectBasin.trim().toLowerCase()
  return String(left) === String(right)
}

function coversPlace(record: CurtailmentRecord, inspect: CurtailmentInspect): boolean {
  if (inspect.state && record.state !== inspect.state) return false
  if (!basinsMatch(record.basin, inspect.basin)) return false
  if (inspect.lon == null || inspect.lat == null) return true
  if (record.geometry.type === 'Point') {
    const [lon, lat] = record.centroid
    const dlon = lon - inspect.lon
    const dlat = lat - inspect.lat
    return (dlon * dlon + dlat * dlat) < 0.04
  }
  return polygonContains(inspect.lon, inspect.lat, record.geometry)
}

export function juniorToCutoff(inspect: CurtailmentInspect, cutoff: string | null): boolean {
  if (!cutoff) return false
  if (inspect.priorityDate) return inspect.priorityDate > cutoff
  if (inspect.priorityYear == null) return false
  const cutoffYear = Number(cutoff.slice(0, 4))
  return Number.isFinite(cutoffYear) && inspect.priorityYear > cutoffYear
}

function namedOnRecord(record: CurtailmentRecord, rights: readonly string[]): boolean {
  if (!rights.length || !record.waterRightIds.length) return false
  const wanted = new Set(rights.map(disputeKey).filter(Boolean))
  return record.waterRightIds.some(id => wanted.has(disputeKey(id)))
}

export function curtailmentsForInspect(
  records: readonly CurtailmentRecord[],
  inspect: CurtailmentInspect,
): CurtailmentRecord[] {
  const hits: CurtailmentRecord[] = []
  const seen = new Set<string>()
  for (const record of records) {
    const named = namedOnRecord(record, inspect.rights)
    const junior = record.status === 'active'
      && juniorToCutoff(inspect, record.priorityCutoff)
      && coversPlace(record, inspect)
    if (!named && !junior) continue
    if (seen.has(record.id)) continue
    seen.add(record.id)
    hits.push(record)
  }
  return hits
}

function chipDetail(record: CurtailmentRecord): string {
  const bits = [kindLabel(record.kind), statusLabel(record.status)]
  if (record.priorityCutoff) bits.push(`Priority cutoff ${formatCalendarDate(record.priorityCutoff)}`)
  if (record.affectedSummary) bits.push(record.affectedSummary)
  return bits.join('. ')
}

export function curtailmentChips(records: readonly CurtailmentRecord[]): CurtailmentChip[] {
  return records.map(record => ({
    id: record.id,
    title: 'Curtailment / Call',
    detail: `${record.title}. ${chipDetail(record)}`,
    url: record.sourceUrl,
    source: record.agency,
    status: record.status,
    kind: record.kind,
  }))
}

export function appendCurtailmentChips(host: HTMLElement, chips: readonly CurtailmentChip[]): void {
  if (!chips.length) return
  const block = document.createElement('div')
  block.className = 'dispute-marks curtailment-marks'
  const shown = chips.slice(0, CURTAILMENT_CHIP_LIMIT)
  for (const chip of shown) {
    const row = document.createElement('p')
    row.className = `dispute-chip curtailment-chip curtailment-chip-${chip.kind}`
    row.dataset.kind = chip.kind
    row.dataset.status = chip.status
    const title = document.createElement('strong')
    title.textContent = chip.title
    row.append(title)
    const detail = document.createElement('span')
    detail.className = 'dispute-detail'
    detail.textContent = chip.detail
    row.append(detail)
    if (chip.url) {
      const link = document.createElement('a')
      link.href = chip.url
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = 'Official order'
      row.append(link)
    }
    if (chip.source) {
      const source = document.createElement('span')
      source.className = 'fine'
      source.textContent = chip.source
      row.append(source)
    }
    block.append(row)
  }
  if (chips.length > shown.length) {
    const more = document.createElement('p')
    more.className = 'fine'
    more.dataset.kind = 'more'
    more.textContent = `${chips.length - shown.length} more curtailment records on this place.`
    block.append(more)
  }
  host.append(block)
}

export function curtailmentDetailRows(record: CurtailmentRecord): Array<[string, string]> {
  const rows: Array<[string, string]> = [
    ['Title', record.title],
    ['Agency', record.agency],
    ['Status', statusLabel(record.status)],
    ['Kind', kindLabel(record.kind)],
  ]
  if (record.priorityCutoff) rows.push(['Priority-date cutoff', formatCalendarDate(record.priorityCutoff)])
  if (record.effectiveDate) rows.push(['Effective date', formatCalendarDate(record.effectiveDate)])
  if (record.callingRight) rows.push(['Calling right', record.callingRight])
  if (record.affectedSummary) rows.push(['Affected rights', record.affectedSummary])
  if (record.mitigationNote) rows.push(['Mitigation', record.mitigationNote])
  if (record.basin) rows.push(['Basin', record.basin])
  return rows.filter(([, value]) => Boolean(value))
}

export function recordFromProperties(
  records: readonly CurtailmentRecord[],
  props: Record<string, unknown> | null | undefined,
): CurtailmentRecord | null {
  return recordsFromProperties(records, props)[0] || null
}

function listedIds(props: Record<string, unknown> | null | undefined): string[] {
  const listed = typeof props?.ids === 'string' ? props.ids.split(',') : []
  const ids = listed.map(value => value.trim().replace(/-mark$/, '')).filter(Boolean)
  const single = props?.id == null ? '' : String(props.id).replace(/-mark$/, '')
  if (single && !ids.includes(single)) ids.unshift(single)
  return ids
}

/** Every stacked order or call that shares the clicked polygon. */
export function recordsFromProperties(
  records: readonly CurtailmentRecord[],
  props: Record<string, unknown> | null | undefined,
): CurtailmentRecord[] {
  const ids = listedIds(props)
  if (!ids.length) return []
  const byId = new Map(records.map(record => [record.id, record]))
  const hits: CurtailmentRecord[] = []
  const seen = new Set<string>()
  for (const id of ids) {
    const record = byId.get(id)
    if (!record || seen.has(record.id)) continue
    seen.add(record.id)
    hits.push(record)
  }
  return hits
}

export function curtailmentHatchImage(): ImageData | null {
  const size = 12
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.clearRect(0, 0, size, size)
  ctx.fillStyle = 'rgba(15, 118, 110, 0.08)'
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = 'rgba(15, 118, 110, 0.48)'
  ctx.lineWidth = 1.15
  ctx.beginPath()
  ctx.moveTo(0, size)
  ctx.lineTo(size, 0)
  ctx.moveTo(-size / 2, size / 2)
  ctx.lineTo(size / 2, -size / 2)
  ctx.moveTo(size / 2, size + size / 2)
  ctx.lineTo(size + size / 2, size / 2)
  ctx.stroke()
  return ctx.getImageData(0, 0, size, size)
}
