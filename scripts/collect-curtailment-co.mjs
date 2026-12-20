#!/usr/bin/env node
/**
 * Collect Colorado DWR administrative priority calls and recent curtailments.
 *
 * Live sources (public GET, no API key):
 *   https://dwr.state.co.us/Rest/GET/api/v2/administrativecalls/active/
 *   https://dwr.state.co.us/Rest/GET/api/v2/administrativecalls/historical/
 *   https://dwr.state.co.us/Rest/GET/api/v2/structures/?wdid=...
 *   https://dwr.state.co.us/Rest/GET/api/v2/referencetables/waterdivision
 *   https://dwr.state.co.us/Rest/GET/api/v2/referencetables/waterdistrict
 *
 *   node scripts/collect-curtailment-co.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const API = 'https://dwr.state.co.us/Rest/GET/api/v2'
export const SOURCE_NAME = 'Colorado Division of Water Resources (DWR)'
export const SOURCE_URL = 'https://dwr.state.co.us/Rest/GET/Help'
export const AGENCY = 'Colorado DWR'
export const RECENT_DAYS = 90
export const STRUCTURE_BATCH = 40
export const OUTPUT_REL = path.join('public', 'data', 'curtailment-co.json')

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const COLORADO = { west: -109.35, south: 36.8, east: -101.8, north: 41.15 }
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const KINDS = new Set(['curtailment_order', 'priority_call', 'mitigation_zone', 'critical_groundwater_area'])
const STATUSES = new Set(['active', 'stayed', 'seasonal', 'historical'])

export function rowsOf(payload) {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.ResultList)) return payload.ResultList
  return []
}

export function text(value) {
  if (value == null) return ''
  return String(value).replace(/\s+/g, ' ').trim()
}

export function isoDate(value) {
  const raw = text(value)
  if (!raw) return null
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/)
  if (match) return match[1]
  const us = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (!us) return null
  const month = us[1].padStart(2, '0')
  const day = us[2].padStart(2, '0')
  return `${us[3]}-${month}-${day}`
}

export function padWdid(value) {
  const token = text(value)
  if (!token) return ''
  if (/^\d{1,7}$/.test(token)) return token.padStart(7, '0')
  return token
}

export function districtFromWdid(wdid) {
  const token = padWdid(wdid)
  if (!/^\d{7}$/.test(token)) return null
  const district = Number(token.slice(0, 2))
  return district > 0 ? district : null
}

export function titleCase(value) {
  const raw = text(value)
  if (!raw) return ''
  return raw.toLowerCase().replace(/\b([a-z])/g, letter => letter.toUpperCase())
}

export function finiteNumber(value) {
  if (value == null || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

export function validLonLat(lon, lat) {
  const x = finiteNumber(lon)
  const y = finiteNumber(lat)
  if (x == null || y == null) return null
  if (x < COLORADO.west || x > COLORADO.east || y < COLORADO.south || y > COLORADO.north) return null
  return [roundCoord(x), roundCoord(y)]
}

export function roundCoord(value) {
  return Math.round(Number(value) * 1e6) / 1e6
}

export function callKind(callType) {
  const type = text(callType).toUpperCase()
  if (type === 'CALL' || type === 'FUTILE CALL' || type === 'NONCONSUMPTIVE CALL' || type === 'AUTHORIZED DIVERSION') {
    return 'priority_call'
  }
  return 'priority_call'
}

export function callStatus(row) {
  return isoDate(row?.dateTimeReleased) ? 'historical' : 'active'
}

export function callTypeLabel(callType) {
  const type = text(callType).toUpperCase()
  if (type === 'FUTILE CALL') return 'futile call'
  if (type === 'NONCONSUMPTIVE CALL') return 'nonconsumptive call'
  if (type === 'AUTHORIZED DIVERSION') return 'authorized diversion'
  return 'call'
}

export function officialCallUrl(row) {
  const number = Number(row?.callNumber)
  if (Number.isInteger(number) && number > 0) {
    return `https://dwr.state.co.us/Tools/AdministrativeCalls/${number}`
  }
  const more = text(row?.moreInformation)
  if (/^https:\/\/dwr\.state\.co\.us\//i.test(more)) return more.replace('http://', 'https://')
  return SOURCE_URL
}

export function uniqueIds(values) {
  const out = []
  const seen = new Set()
  for (const value of values) {
    const id = padWdid(value)
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

export function lookupStructure(structures, wdid) {
  const id = padWdid(wdid)
  if (!id || !structures) return null
  if (structures instanceof Map) return structures.get(id) || null
  return structures[id] || null
}

export function structureCoords(structure) {
  if (!structure) return null
  return validLonLat(structure.longdecdeg, structure.latdecdeg)
}

export function callCoords(row) {
  return validLonLat(row?.locationStructureLongitude, row?.locationStructureLatitude)
}

export function geocodeCall(row, structures) {
  const location = lookupStructure(structures, row?.locationWdid)
  const fromStructure = structureCoords(location)
  if (fromStructure) return { coords: fromStructure, source: 'structures', structure: location }
  const fromCall = callCoords(row)
  if (fromCall) return { coords: fromCall, source: 'administrativecalls', structure: location }
  const priority = lookupStructure(structures, row?.priorityWdid)
  const fromPriority = structureCoords(priority)
  if (fromPriority) return { coords: fromPriority, source: 'structures', structure: priority }
  return null
}

export function divisionName(divisions, division) {
  const number = Number(division)
  if (!number) return ''
  if (divisions instanceof Map) return text(divisions.get(number))
  return text(divisions?.[number] || divisions?.[String(number)])
}

export function districtName(districts, district) {
  const number = Number(district)
  if (!number) return ''
  if (districts instanceof Map) return text(districts.get(number))
  return text(districts?.[number] || districts?.[String(number)])
}

export function basinLabel(row, structure, divisions, districts) {
  const division = Number(structure?.division || row?.division) || null
  const district = Number(structure?.waterDistrict) || districtFromWdid(row?.locationWdid)
  const stream = text(row?.waterSourceName || structure?.waterSource)
  const parts = []
  if (division) {
    const name = divisionName(divisions, division)
    parts.push(name ? `Division ${division} ${name}` : `Division ${division}`)
  }
  if (district) {
    const name = districtName(districts, district)
    parts.push(name ? `District ${district} ${name}` : `District ${district}`)
  }
  if (stream) parts.push(stream)
  return parts.join(' / ') || 'Colorado'
}

export function callingRightLabel(row) {
  const name = text(row?.priorityStructureName || row?.locationStructureName)
  const wdid = padWdid(row?.priorityWdid || row?.locationWdid)
  const date = isoDate(row?.priorityDate)
  const priorityNumber = text(row?.priorityNumber)
  const bits = []
  if (name && wdid) bits.push(`${name} (WDID ${wdid})`)
  else if (name) bits.push(name)
  else if (wdid) bits.push(`WDID ${wdid}`)
  if (date) bits.push(`priority ${date}`)
  if (priorityNumber) bits.push(`priority no. ${priorityNumber}`)
  return bits.join('; ') || null
}

export function affectedSummary(row, basin) {
  const stream = titleCase(row?.waterSourceName) || 'this stream'
  const type = callTypeLabel(row?.callType)
  const caller = text(row?.priorityStructureName || row?.locationStructureName) || 'the calling structure'
  const cutoff = isoDate(row?.priorityDate)
  const location = text(row?.locationStructureName)
  const bounding = text(row?.boundingStructureName)
  const released = isoDate(row?.dateTimeReleased)
  const sentences = []

  let scope
  if (bounding) {
    scope = `${stream} is under a ${type} by ${caller} from ${location || 'the calling location'} upstream to ${bounding}.`
  } else {
    scope = `${stream} is under a ${type} by ${caller}; with no bounding structure listed, the call extends to the headwaters of the basin.`
  }
  if (cutoff) scope = scope.replace(/\.$/, `, curtailing rights junior to ${cutoff}.`)
  sentences.push(scope)

  const detail = []
  if (basin) detail.push(basin)
  const comment = text(row?.setComments).replace(/[.]+$/, '')
  if (comment) detail.push(`DWR note: ${comment}`)
  if (released) detail.push(`Released ${released}`)
  if (detail.length) sentences.push(`${detail.join('. ')}.`)
  return sentences.join(' ')
}

export function mitigationNote(row) {
  const comment = text(row?.setComments)
  if (!comment) return null
  if (/\b(augment|replacement|exchange|non-?consumptive|winter water|storage account)\b/i.test(comment)) {
    return comment
  }
  return null
}

export function mapCallRecord(row, { structures, divisions, districts } = {}) {
  const callNumber = Number(row?.callNumber)
  if (!Number.isInteger(callNumber) || callNumber <= 0) return null
  const geo = geocodeCall(row, structures)
  if (!geo) return null
  const structure = lookupStructure(structures, row?.locationWdid) || geo.structure
  const [lon, lat] = geo.coords
  const basin = basinLabel(row, structure, divisions, districts)
  const stream = titleCase(row?.waterSourceName) || 'Colorado stream'
  const caller = text(row?.priorityStructureName || row?.locationStructureName) || 'calling structure'
  const status = callStatus(row)
  const record = {
    id: `co-dwr-call-${callNumber}`,
    state: 'CO',
    basin,
    title: `${stream} ${callTypeLabel(row?.callType)} by ${caller}`,
    kind: callKind(row?.callType),
    status,
    priorityCutoff: isoDate(row?.priorityDate),
    effectiveDate: isoDate(row?.dateTimeSet),
    callingRight: callingRightLabel(row),
    affectedSummary: affectedSummary(row, basin),
    mitigationNote: mitigationNote(row),
    agency: AGENCY,
    sourceUrl: officialCallUrl(row),
    waterRightIds: uniqueIds([row?.priorityWdid, row?.locationWdid, row?.boundingWdid]),
    geometry: { type: 'Point', coordinates: [lon, lat] },
    centroid: [lon, lat],
  }
  return record
}

export function dedupeRecords(records) {
  const byId = new Map()
  for (const record of records) {
    if (!record?.id) continue
    const previous = byId.get(record.id)
    if (!previous) {
      byId.set(record.id, record)
      continue
    }
    if (previous.status !== 'active' && record.status === 'active') byId.set(record.id, record)
  }
  return [...byId.values()].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1
    return a.id.localeCompare(b.id)
  })
}

export function buildDataset(records, generatedAt = new Date().toISOString()) {
  return {
    version: 1,
    state: 'CO',
    generatedAt,
    sources: [{ name: SOURCE_NAME, url: SOURCE_URL }],
    records: dedupeRecords(records),
  }
}

export function recentStartDate(now = new Date(), days = RECENT_DAYS) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  start.setUTCDate(start.getUTCDate() - days)
  const month = String(start.getUTCMonth() + 1).padStart(2, '0')
  const day = String(start.getUTCDate()).padStart(2, '0')
  return `${month}/${day}/${start.getUTCFullYear()}`
}

export function collectWdids(rows) {
  const ids = new Set()
  for (const row of rows) {
    for (const key of ['locationWdid', 'priorityWdid', 'boundingWdid']) {
      const id = padWdid(row?.[key])
      if (id) ids.add(id)
    }
  }
  return [...ids].sort()
}

export function indexStructures(rows) {
  const map = new Map()
  for (const row of rows) {
    const id = padWdid(row?.wdid)
    if (id) map.set(id, row)
  }
  return map
}

export function indexDivisions(rows) {
  const map = new Map()
  for (const row of rows) {
    const division = Number(row?.division)
    const name = text(row?.divisionName)
    if (division && name) map.set(division, name)
  }
  return map
}

export function indexDistricts(rows) {
  const map = new Map()
  for (const row of rows) {
    const district = Number(row?.waterDistrict)
    const name = text(row?.waterDistrictName)
    if (district && name) map.set(district, name)
  }
  return map
}

export function validateRecord(record) {
  const problems = []
  if (!record || typeof record !== 'object') return ['record is missing']
  if (!/^co-dwr-call-\d+$/.test(record.id || '')) problems.push(`${record.id || '?'} has an unstable id`)
  if (record.state !== 'CO') problems.push(`${record.id} state is not CO`)
  if (!text(record.basin)) problems.push(`${record.id} is missing basin`)
  if (!text(record.title)) problems.push(`${record.id} is missing title`)
  if (!KINDS.has(record.kind)) problems.push(`${record.id} has invalid kind`)
  if (!STATUSES.has(record.status)) problems.push(`${record.id} has invalid status`)
  if (record.priorityCutoff != null && !DATE_RE.test(record.priorityCutoff)) {
    problems.push(`${record.id} priorityCutoff is not YYYY-MM-DD`)
  }
  if (record.effectiveDate != null && !DATE_RE.test(record.effectiveDate)) {
    problems.push(`${record.id} effectiveDate is not YYYY-MM-DD`)
  }
  if (record.agency !== AGENCY) problems.push(`${record.id} agency is not Colorado DWR`)
  if (!/^https:\/\/dwr\.state\.co\.us\//.test(record.sourceUrl || '')) {
    problems.push(`${record.id} sourceUrl is not an official DWR URL`)
  }
  if (!Array.isArray(record.waterRightIds)) problems.push(`${record.id} waterRightIds must be an array`)
  const geom = record.geometry
  if (!geom || geom.type !== 'Point' || !Array.isArray(geom.coordinates) || geom.coordinates.length < 2) {
    problems.push(`${record.id} geometry must be a Point`)
  } else if (!validLonLat(geom.coordinates[0], geom.coordinates[1])) {
    problems.push(`${record.id} geometry is outside Colorado`)
  }
  if (!Array.isArray(record.centroid) || record.centroid.length < 2 || !validLonLat(record.centroid[0], record.centroid[1])) {
    problems.push(`${record.id} centroid is missing or outside Colorado`)
  }
  return problems
}

export function validateDataset(dataset) {
  const problems = []
  if (!dataset || typeof dataset !== 'object') return ['dataset is missing']
  if (dataset.version !== 1) problems.push('version must be 1')
  if (dataset.state !== 'CO') problems.push('state must be CO')
  if (!dataset.generatedAt || Number.isNaN(Date.parse(dataset.generatedAt))) problems.push('generatedAt must be ISO-8601')
  if (!Array.isArray(dataset.sources) || !dataset.sources.length) problems.push('sources must be a non-empty array')
  if (!Array.isArray(dataset.records)) problems.push('records must be an array')
  const ids = new Set()
  for (const record of dataset.records || []) {
    if (ids.has(record.id)) problems.push(`duplicate id ${record.id}`)
    ids.add(record.id)
    problems.push(...validateRecord(record))
  }
  return problems
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function fetchJson(url, { retries = 4, fetchImpl = fetch } = {}) {
  let lastError
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetchImpl(url, { headers: { Accept: 'application/json' } })
      if (res.status === 404) return { ResultList: [], ResultCount: 0, PageCount: 1 }
      if (res.status === 403 || res.status === 429 || res.status >= 500) {
        lastError = new Error(`${res.status} ${url}`)
        await sleep(500 * 2 ** attempt)
        continue
      }
      if (!res.ok) throw new Error(`${res.status} ${url}`)
      return await res.json()
    } catch (error) {
      lastError = error
      if (attempt === retries) break
      await sleep(500 * 2 ** attempt)
    }
  }
  throw lastError
}

async function fetchPaged(url, fetchImpl) {
  const rows = []
  let page = 1
  let pageCount = 1
  do {
    const join = url.includes('?') ? '&' : '?'
    const payload = await fetchJson(`${url}${join}pageIndex=${page}&pageSize=5000`, { fetchImpl })
    rows.push(...rowsOf(payload))
    pageCount = Number(payload?.PageCount) || 1
    page += 1
    if (page <= pageCount) await sleep(120)
  } while (page <= pageCount)
  return rows
}

export async function fetchStructures(wdids, fetchImpl = fetch) {
  const structures = new Map()
  for (let i = 0; i < wdids.length; i += STRUCTURE_BATCH) {
    const batch = wdids.slice(i, i + STRUCTURE_BATCH)
    const url = `${API}/structures/?format=json&wdid=${encodeURIComponent(batch.join(','))}`
    const payload = await fetchJson(url, { fetchImpl })
    for (const row of rowsOf(payload)) {
      const id = padWdid(row.wdid)
      if (id) structures.set(id, row)
    }
    if (i + STRUCTURE_BATCH < wdids.length) await sleep(120)
  }
  return structures
}

export async function collectColoradoCurtailment({
  fetchImpl = fetch,
  now = new Date(),
  recentDays = RECENT_DAYS,
} = {}) {
  const activeUrl = `${API}/administrativecalls/active/?format=json`
  const historicalUrl = `${API}/administrativecalls/historical/?format=json&min-dateTimeReleased=${encodeURIComponent(recentStartDate(now, recentDays))}`
  const [activeRows, historicalRows, divisionRows, districtRows] = await Promise.all([
    fetchPaged(activeUrl, fetchImpl),
    fetchPaged(historicalUrl, fetchImpl),
    fetchPaged(`${API}/referencetables/waterdivision?format=json`, fetchImpl),
    fetchPaged(`${API}/referencetables/waterdistrict?format=json`, fetchImpl),
  ])

  const activeIds = new Set(activeRows.map(row => Number(row.callNumber)))
  const recentRows = historicalRows.filter(row => !activeIds.has(Number(row.callNumber)))
  const allRows = [...activeRows, ...recentRows]
  const structures = await fetchStructures(collectWdids(allRows), fetchImpl)
  const divisions = indexDivisions(divisionRows)
  const districts = indexDistricts(districtRows)

  const records = []
  const skipped = []
  for (const row of allRows) {
    const record = mapCallRecord(row, { structures, divisions, districts })
    if (record) records.push(record)
    else skipped.push(row?.callNumber ?? null)
  }

  const dataset = buildDataset(records, now.toISOString())
  const problems = validateDataset(dataset)
  if (problems.length) {
    throw new Error(`Colorado curtailment dataset failed validation:\n${problems.join('\n')}`)
  }
  return {
    dataset,
    stats: {
      active: dataset.records.filter(record => record.status === 'active').length,
      historical: dataset.records.filter(record => record.status === 'historical').length,
      skipped: skipped.length,
      skippedIds: skipped,
      divisions: [...new Set(allRows.map(row => Number(row.division)).filter(Boolean))].sort((a, b) => a - b),
      structures: structures.size,
      recentDays,
    },
  }
}

export function writeDataset(dataset, file = path.join(ROOT, OUTPUT_REL)) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `${JSON.stringify(dataset, null, 2)}\n`)
  return file
}

async function main() {
  const { dataset, stats } = await collectColoradoCurtailment()
  const file = writeDataset(dataset)
  const bytes = fs.statSync(file).size
  console.log(`Wrote ${dataset.records.length} Colorado DWR call records to ${path.relative(ROOT, file)}`)
  console.log(`Active ${stats.active}; recent/historical ${stats.historical}; skipped ${stats.skipped}`)
  console.log(`Divisions covered: ${stats.divisions.join(', ') || 'none'}`)
  console.log(`Structures geocoded: ${stats.structures}; file size ${bytes} bytes`)
  if (bytes > 2 * 1024 * 1024) {
    throw new Error(`Dataset is ${bytes} bytes, over the 2 MB limit`)
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().catch(error => {
    console.error(error)
    process.exit(1)
  })
}
