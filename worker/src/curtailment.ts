import { geometryContains } from './geo'
import {
  curtailmentRecords,
  geometrySummary,
  type CurtailmentRecord,
} from './catalog'
import { normalizeRightId, rightIdsMatch } from './pmtiles'

export const CURTAILMENT_STATUSES = ['active', 'seasonal', 'stayed', 'historical'] as const

export interface CurtailmentQuery {
  state?: string | null
  status?: string | null
  lat?: number | null
  lon?: number | null
  includeGeometry?: boolean
}

export function normalizeCurtailment(record: CurtailmentRecord, includeGeometry: boolean) {
  const row: Record<string, unknown> = {
    id: record.id,
    state: record.state,
    basin: record.basin,
    title: record.title,
    kind: record.kind,
    status: record.status,
    priorityCutoff: record.priorityCutoff,
    effectiveDate: record.effectiveDate,
    callingRight: record.callingRight,
    affectedSummary: record.affectedSummary,
    mitigationNote: record.mitigationNote,
    agency: record.agency,
    sourceUrl: record.sourceUrl,
    officialOrderUrl: record.sourceUrl,
    waterRightIds: record.waterRightIds,
    centroid: record.centroid,
    geometrySummary: geometrySummary(record.geometry),
  }
  if (includeGeometry) row.geometry = record.geometry
  return row
}

export function queryCurtailment(query: CurtailmentQuery) {
  const state = query.state?.trim().toUpperCase() || ''
  const status = query.status?.trim().toLowerCase() || ''
  const hasPoint = Number.isFinite(query.lat) && Number.isFinite(query.lon)
  const records = curtailmentRecords().filter(record => {
    if (state && record.state !== state) return false
    if (status && record.status !== status) return false
    if (hasPoint && !geometryContains(query.lon as number, query.lat as number, record.geometry)) return false
    return true
  })
  return {
    count: records.length,
    filters: {
      state: state || null,
      status: status || null,
      lat: hasPoint ? query.lat : null,
      lon: hasPoint ? query.lon : null,
    },
    records: records.map(record => normalizeCurtailment(record, Boolean(query.includeGeometry))),
  }
}

export function curtailmentsAtPoint(lon: number, lat: number) {
  return curtailmentRecords()
    .filter(record => geometryContains(lon, lat, record.geometry))
    .map(record => normalizeCurtailment(record, false))
}

export function curtailmentsForRight(state: string, id: string) {
  const code = state.trim().toUpperCase()
  const needle = normalizeRightId(id)
  return curtailmentRecords()
    .filter(record => {
      if (record.state !== code) return false
      if (record.waterRightIds.some(right => rightIdsMatch(right, needle))) return true
      const calling = record.callingRight || ''
      return calling.toUpperCase().includes(needle)
    })
    .map(record => normalizeCurtailment(record, false))
}
