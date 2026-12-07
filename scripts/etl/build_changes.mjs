/**
 * Build public/data/changes/recent.json from free public endpoints.
 *
 * "New" is a dated filing on the source. Where a source has no such date,
 * the coverage notes say so. Owner and contact names are not copied.
 * Transfer applicant names are copied from the public new-transfers workbook.
 * No paid service and no account.
 *
 *   node scripts/etl/build_changes.mjs
 *   CHANGES_WINDOW_DAYS=90 node scripts/etl/build_changes.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const OUT = path.join(ROOT, 'public', 'data', 'changes', 'recent.json')
const UA = 'land-records-changes/1.0 (public filings index; land-records.pages.dev)'
const WINDOW_DAYS = Number(process.env.CHANGES_WINDOW_DAYS || 180)

const ID_APPS = 'https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/AppropriationApplicationPods/FeatureServer/0/query'
const ID_PERMS = 'https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/AppropriationPermitPods/FeatureServer/0/query'
const ID_PODS = 'https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/WaterRightPods/FeatureServer/0/query'
const ID_WELLS = 'https://gis.idwr.idaho.gov/hosting/rest/services/Groundwater/Wells/FeatureServer/0/query'
const MT_PODS = 'https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/1/query'
const CDSS = 'https://dwr.state.co.us/Rest/GET/api/v2/wellpermits/wellpermitactionhistory/'

const CO_ACTIONS = [
  ['Application Received', 'new_application', 'CDSS well-permit application received date'],
  ['Permit Issued', 'permit', 'CDSS well-permit issued date'],
  ['Well Constructed', 'new_well', 'CDSS well constructed date'],
  ['Change in Owner Name / Mailing Address', 'ownership_change', 'CDSS well-permit owner-name action date. The name is not copied.'],
]

function isoDay(date) {
  return date.toISOString().slice(0, 10)
}

function addDays(day, count) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return isoDay(date)
}

const THROUGH = process.env.CHANGES_THROUGH || isoDay(new Date())
const SINCE = addDays(THROUGH, -WINDOW_DAYS)
const UNTIL = addDays(THROUGH, 1)

function clip(text, max = 280) {
  const value = String(text || '').replace(/\s+/g, ' ').trim()
  if (value.length <= max) return value
  return `${value.slice(0, max - 1).trim()}…`
}

function httpUrl(value) {
  const text = String(value || '').trim()
  if (text.startsWith('https://') || text.startsWith('http://')) return text
  return ''
}

function esriDay(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return ''
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return ''
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Boise',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return ''
  const year = Number(day.slice(0, 4))
  if (year < 1800 || year > 2100) return ''
  return day
}

function textDay(value) {
  const match = String(value || '').match(/^(\d{4}-\d{2}-\d{2})/)
  if (!match) return ''
  const year = Number(match[1].slice(0, 4))
  if (year < 1800 || year > 2100) return ''
  return match[1]
}

function inWindow(day) {
  return Boolean(day) && day >= SINCE && day < UNTIL
}

function round5(value) {
  return Math.round(value * 1e5) / 1e5
}

function pointOk(lon, lat) {
  return Number.isFinite(lon) && Number.isFinite(lat) && lon >= -170 && lon <= -60 && lat >= 24 && lat <= 55
}

function esriPoint(feature) {
  const geometry = feature?.geometry
  if (!geometry || typeof geometry.x !== 'number' || typeof geometry.y !== 'number') return null
  if (!pointOk(geometry.x, geometry.y)) return null
  return [round5(geometry.x), round5(geometry.y)]
}

function slug(value) {
  return String(value || '').trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)
}

const items = new Map()

function pointList(row) {
  const out = []
  const push = (lon, lat) => {
    const x = Number(lon)
    const y = Number(lat)
    if (!pointOk(x, y) || out.length >= 80) return
    const pair = [round5(x), round5(y)]
    if (out.some(item => item[0] === pair[0] && item[1] === pair[1])) return
    out.push(pair)
  }
  if (Array.isArray(row.points)) {
    for (const pair of row.points) {
      if (Array.isArray(pair)) push(pair[0], pair[1])
    }
  }
  if (!out.length && row.lon != null && row.lat != null) push(row.lon, row.lat)
  return out
}

function transferFields(row) {
  const extra = {}
  if (row.applicant) extra.applicant = clip(row.applicant, 200)
  if (Array.isArray(row.current) && row.current.length) extra.current = row.current.slice(0, 40)
  if (Array.isArray(row.proposed) && row.proposed.length) extra.proposed = row.proposed.slice(0, 40)
  const protest = textDay(row.protest)
  if (protest) extra.protest = protest
  for (const key of ['cfs', 'acreFeet', 'acres']) {
    if (typeof row[key] === 'number' && Number.isFinite(row[key])) extra[key] = row[key]
  }
  const docs = httpUrl(row.docs)
  if (docs) extra.docs = docs
  if (Array.isArray(row.places) && row.places.length) {
    extra.places = row.places.filter(place => place && (place.kind === 'pod' || place.kind === 'pou') && pointOk(Number(place.lon), Number(place.lat))).slice(0, 80).map(place => ({
      lon: round5(Number(place.lon)),
      lat: round5(Number(place.lat)),
      kind: place.kind,
    }))
  }
  return extra
}

function addItem(row) {
  const record = slug(row.record)
  const date = row.date
  if (!record || !inWindow(date)) return
  const key = `${row.kind}|${row.state}|${record}|${date}`
  const listed = Array.isArray(row.points) ? pointList(row) : null
  const point = listed
    ? (listed[0] || null)
    : (row.lon != null && row.lat != null && pointOk(row.lon, row.lat) ? [round5(row.lon), round5(row.lat)] : null)
  const extra = transferFields(row)
  const existing = items.get(key)
  if (!existing) {
    items.set(key, {
      id: slug(`${row.state}-${row.kind}-${record}-${date}`),
      kind: row.kind,
      state: row.state,
      area: String(row.area ?? ''),
      ...(row.div ? { div: Number(row.div) } : {}),
      date,
      record: String(row.record).trim(),
      status: clip(row.status || '', 80),
      summary: clip(row.summary),
      url: httpUrl(row.url),
      basis: clip(row.basis, 180),
      ...(point ? { lat: point[1], lon: point[0] } : {}),
      ...((listed ? listed.length : point) ? { pts: listed || [point] } : {}),
      ...extra,
    })
    return
  }
  if (listed) {
    if (!existing.pts) existing.pts = []
    for (const pair of listed) {
      if (existing.pts.length >= 80) break
      if (!existing.pts.some(item => item[0] === pair[0] && item[1] === pair[1])) existing.pts.push(pair)
    }
    if (existing.lat == null && existing.pts[0]) {
      existing.lon = existing.pts[0][0]
      existing.lat = existing.pts[0][1]
    }
    Object.assign(existing, extra)
    return
  }
  if (point && existing.pts.length < 8 && !existing.pts.some(pair => pair[0] === point[0] && pair[1] === point[1])) {
    existing.pts.push(point)
  }
}

async function getJson(url) {
  const response = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } })
  if (!response.ok) {
    const detail = await response.text()
    throw new Error(`${response.status} ${url.split('?')[0]} ${detail.slice(0, 180)}`)
  }
  return response.json()
}

async function arcgisPages(base, where, outFields) {
  const features = []
  let offset = 0
  for (let page = 0; page < 40; page += 1) {
    const params = new URLSearchParams({
      where,
      outFields,
      returnGeometry: 'true',
      outSR: '4326',
      resultRecordCount: '2000',
      resultOffset: String(offset),
      f: 'json',
    })
    const data = await getJson(`${base}?${params}`)
    if (data.error) throw new Error(JSON.stringify(data.error).slice(0, 240))
    const batch = Array.isArray(data.features) ? data.features : []
    features.push(...batch)
    if (!data.exceededTransferLimit || batch.length === 0) break
    offset += batch.length
  }
  return features
}

function text(value) {
  if (value == null) return ''
  return String(value).trim()
}

async function loadIdaho() {
  const stamp = `timestamp '${SINCE} 00:00:00'`
  const end = `timestamp '${UNTIL} 00:00:00'`
  const apps = await arcgisPages(
    ID_APPS,
    `(ListDate >= ${stamp} AND ListDate < ${end}) OR (PriorityDate >= ${stamp} AND PriorityDate < ${end})`,
    'WaterRightNumber,BasinNumber,Status,PriorityDate,ListDate,ProtestBy,Uses,Source,WRReport',
  )
  for (const feature of apps) {
    const attrs = feature.attributes || {}
    const listed = esriDay(attrs.ListDate)
    const priority = esriDay(attrs.PriorityDate)
    const dated = inWindow(listed)
      ? { date: listed, basis: 'IDWR application listing date' }
      : inWindow(priority)
        ? { date: priority, basis: 'IDWR application priority date. No listing date falls in this window.' }
        : null
    if (!dated) continue
    const record = text(attrs.WaterRightNumber)
    const point = esriPoint(feature)
    const protest = esriDay(attrs.ProtestBy)
    const use = text(attrs.Uses)
    const source = text(attrs.Source)
    addItem({
      kind: 'new_application',
      state: 'ID',
      area: text(attrs.BasinNumber),
      date: dated.date,
      record,
      status: text(attrs.Status),
      summary: `New water-right application ${record} in basin ${text(attrs.BasinNumber)}${use ? `, use ${use}` : ''}${source ? `, source ${source}` : ''}${protest ? `. Protest deadline ${protest}` : ''}.`,
      url: httpUrl(attrs.WRReport),
      basis: dated.basis,
      lon: point?.[0],
      lat: point?.[1],
    })
  }
  const permits = await arcgisPages(
    ID_PERMS,
    `PriorityDate >= ${stamp} AND PriorityDate < ${end}`,
    'WaterRightNumber,BasinNumber,Status,PriorityDate,Uses,Source,WRReport',
  )
  for (const feature of permits) {
    const attrs = feature.attributes || {}
    const date = esriDay(attrs.PriorityDate)
    const record = text(attrs.WaterRightNumber)
    const point = esriPoint(feature)
    const use = text(attrs.Uses)
    addItem({
      kind: 'permit',
      state: 'ID',
      area: text(attrs.BasinNumber),
      date,
      record,
      status: text(attrs.Status),
      summary: `Permit ${record} in basin ${text(attrs.BasinNumber)}${use ? `, use ${use}` : ''}. Dated by priority date. This service does not publish a permit-issued date.`,
      url: httpUrl(attrs.WRReport),
      basis: 'IDWR permit priority date. The permit service does not publish an issue date.',
      lon: point?.[0],
      lat: point?.[1],
    })
  }
  const rights = await arcgisPages(
    ID_PODS,
    `PriorityDate >= ${stamp} AND PriorityDate < ${end}`,
    'WaterRightNumber,BasinNumber,Status,PriorityDate,Uses,Source,DiversionType,WRReport',
  )
  for (const feature of rights) {
    const attrs = feature.attributes || {}
    const date = esriDay(attrs.PriorityDate)
    const record = text(attrs.WaterRightNumber)
    const point = esriPoint(feature)
    const kind = text(attrs.DiversionType)
    addItem({
      kind: 'new_diversion',
      state: 'ID',
      area: text(attrs.BasinNumber),
      date,
      record,
      status: text(attrs.Status),
      summary: `Diversion on water right ${record} in basin ${text(attrs.BasinNumber)}${kind ? `, ${kind}` : ''}. Dated by priority date.`,
      url: httpUrl(attrs.WRReport),
      basis: 'IDWR water-right priority date. A newly licensed right with an older priority date is not listed.',
      lon: point?.[0],
      lat: point?.[1],
    })
  }
  const wells = await arcgisPages(
    ID_WELLS,
    `ConstructionDate >= ${stamp} AND ConstructionDate < ${end}`,
    'WellID,BasinNumber,ConstructionDate,WellUse,WellDocs,Latitude,Longitude',
  )
  for (const feature of wells) {
    const attrs = feature.attributes || {}
    const date = esriDay(attrs.ConstructionDate)
    const record = text(attrs.WellID)
    const fromFields = pointOk(Number(attrs.Longitude), Number(attrs.Latitude))
      ? [round5(Number(attrs.Longitude)), round5(Number(attrs.Latitude))]
      : esriPoint(feature)
    const use = text(attrs.WellUse)
    addItem({
      kind: 'new_well',
      state: 'ID',
      area: text(attrs.BasinNumber),
      date,
      record,
      status: '',
      summary: `New well ${record} in basin ${text(attrs.BasinNumber)}${use ? `, use ${use}` : ''}.`,
      url: httpUrl(attrs.WellDocs),
      basis: 'IDWR well construction date. Year 9999 placeholders are dropped.',
      lon: fromFields?.[0],
      lat: fromFields?.[1],
    })
  }
}

function loadTransfers() {
  const script = `
import json, sys
sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'scripts/etl/event-collectors/collectors'))})
from collect_transfers import fetch_transfers
for row in fetch_transfers(${JSON.stringify(THROUGH)}):
    print(json.dumps(row))
`
  const run = spawnSync('python3', ['-c', script], { encoding: 'utf8', timeout: 90000 })
  if (run.status !== 0) {
    throw new Error((run.stderr || run.stdout || 'transfer workbook failed').slice(0, 400))
  }
  for (const line of run.stdout.split('\n')) {
    if (!line.trim()) continue
    const row = JSON.parse(line)
    const places = Array.isArray(row.places) ? row.places : []
    addItem({
      kind: 'transfer',
      state: 'ID',
      area: text(row.basin),
      date: textDay(row.filed),
      record: text(row.record_id),
      status: text(row.status),
      summary: text(row.summary),
      url: row.docs_url || row.source_url,
      basis: 'IDWR new-transfers workbook received date.',
      applicant: text(row.applicant),
      current: Array.isArray(row.current_rights) ? row.current_rights : [],
      proposed: Array.isArray(row.proposed_rights) ? row.proposed_rights : [],
      protest: text(row.protest),
      cfs: typeof row.cfs === 'number' ? row.cfs : undefined,
      acreFeet: typeof row.acre_feet === 'number' ? row.acre_feet : undefined,
      acres: typeof row.acres === 'number' ? row.acres : undefined,
      docs: row.docs_url || row.source_url,
      places,
      points: places.map(place => [place.lon, place.lat]),
    })
  }
}

async function loadColorado() {
  for (const division of [1, 2, 3, 4, 5, 6, 7]) {
    for (const [action, kind, basis] of CO_ACTIONS) {
      let page = 1
      let pages = 1
      while (page <= pages && page <= 30) {
        const params = new URLSearchParams({
          format: 'json',
          pageSize: '500',
          pageIndex: String(page),
          dateFormat: 'spaceSepToMinutes',
          division: String(division),
          actionName: action,
          'min-actionDate': SINCE,
          'max-actionDate': THROUGH,
        })
        const data = await getJson(`${CDSS}?${params}`)
        pages = Number(data.PageCount) || 1
        const rows = Array.isArray(data.ResultList) ? data.ResultList : []
        if (!rows.length) break
        for (const row of rows) {
          const date = textDay(row.actionDate)
          const record = text(row.permit) || text(row.receipt)
          const district = row.waterDistrict == null ? '' : String(row.waterDistrict)
          const lat = Number(row.latitude)
          const lon = Number(row.longitude)
          const label = kind === 'ownership_change'
            ? `Owner-name change on well permit ${record} in district ${district}. The name is not copied.`
            : `${action} for well permit ${record} in district ${district}.`
          addItem({
            kind,
            state: 'CO',
            area: district,
            div: division,
            date,
            record,
            status: text(row.permitCurrentStatusDescr) || action,
            summary: label,
            url: httpUrl(row.moreInformation),
            basis,
            lon: pointOk(lon, lat) ? lon : null,
            lat: pointOk(lon, lat) ? lat : null,
          })
        }
        page += 1
      }
    }
  }
}

async function loadMontana() {
  const features = await arcgisPages(
    MT_PODS,
    `APPLICATION_ISSUE_DT >= timestamp '${SINCE} 00:00:00' AND APPLICATION_ISSUE_DT < timestamp '${UNTIL} 00:00:00'`,
    'WR_NUMBER,BOCA_CD,WR_STATUS,APPLICATION_ISSUE_DT,URL_SCAN,URL_ABSTRACT',
  )
  for (const feature of features) {
    const attrs = feature.attributes || {}
    const date = esriDay(attrs.APPLICATION_ISSUE_DT)
    const record = text(attrs.WR_NUMBER)
    const point = esriPoint(feature)
    const url = httpUrl(attrs.URL_SCAN) || httpUrl(attrs.URL_ABSTRACT)
    addItem({
      kind: 'new_application',
      state: 'MT',
      area: text(attrs.BOCA_CD).toUpperCase(),
      date,
      record,
      status: text(attrs.WR_STATUS),
      summary: `Application ${record} in basin ${text(attrs.BOCA_CD)}.`,
      url,
      basis: 'Montana DNRC application issue date.',
      lon: point?.[0],
      lat: point?.[1],
    })
  }
}

const coverage = [
  { state: 'ID', topic: 'New applications', signal: 'Listing date on IDWR appropriation-application points, or the priority date when the listing date is outside this window.' },
  { state: 'ID', topic: 'Permits', signal: 'Priority date on the IDWR permit points. That service does not publish a separate permit-issued date.' },
  { state: 'ID', topic: 'New diversions', signal: 'Priority date on licensed water-right points. A right that reaches license with an older priority date is not listed.' },
  { state: 'ID', topic: 'Wells', signal: 'Construction date. Placeholder dates in the year 9999 are dropped.' },
  { state: 'ID', topic: 'Transfers', signal: 'Received date, applicant, amounts, protest deadline, and document link on the public new-transfers workbook. The place is the current right\'s existing diversion or place of use.' },
  { state: 'ID', topic: 'Ownership changes', signal: 'Not published as a dated field on the water-right point service. This repo has no earlier owner snapshot to diff, and owner names are not stored for a later diff.', gap: true },
  { state: 'CO', topic: 'Well permits', signal: 'CDSS well-permit action history: application received, permit issued, and well constructed, by action date. Contact names are not copied.' },
  { state: 'CO', topic: 'Permit ownership', signal: 'CDSS action for a change in owner name or mailing address. The name is not copied.' },
  { state: 'CO', topic: 'Decreed rights and transfers', signal: 'Not listed. The free net-amount and transaction endpoints ignore an appropriation-date filter and do not publish water-court change cases. Transfers of decreed rights are not in this feed.', gap: true },
  { state: 'MT', topic: 'Applications', signal: 'Application issue date on the DNRC diversion service.' },
  { state: 'MT', topic: 'Transfers and wells', signal: 'No transfer date on that service. GWIC wells do not publish a construction date.', gap: true },
  { state: 'UT', topic: 'Rights and wells', signal: 'Points of diversion store priority as text, not a filing date. Well logs have no construction date. Utah filings are not in this feed.', gap: true },
]

const failures = []

async function runStep(name, fn) {
  try {
    await fn()
    console.log(`${name}: ok, items ${items.size}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    failures.push(`${name}: ${message}`)
    coverage.push({ state: name.slice(0, 2), topic: name, signal: `This build could not read the source (${message.slice(0, 160)}).`, gap: true })
    console.error(`${name} failed: ${message}`)
  }
}

await runStep('ID', loadIdaho)
await runStep('ID transfers', loadTransfers)
await runStep('CO', loadColorado)
await runStep('MT', loadMontana)

const list = [...items.values()]
  .map(item => {
    if (!item.pts || item.pts.length < 2) {
      const { pts, ...rest } = item
      return rest
    }
    return item
  })
  .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))

const banned = ['"contactName"', '"TransferApplicant"', '"Applicant"', '"OWNERS"', '"Owner"']
const body = `${JSON.stringify({
  generated: THROUGH,
  since: SINCE,
  through: THROUGH,
  windowDays: WINDOW_DAYS,
  failures,
  coverage,
  items: list,
})}\n`
for (const word of banned) {
  if (body.includes(word)) {
    console.error(`Refusing to write changes index; found ${word}`)
    process.exit(1)
  }
}
fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, body)
const counts = {}
for (const item of list) counts[`${item.state}:${item.kind}`] = (counts[`${item.state}:${item.kind}`] || 0) + 1
console.log(JSON.stringify({ items: list.length, bytes: body.length, since: SINCE, through: THROUGH, counts, failures }, null, 2))
