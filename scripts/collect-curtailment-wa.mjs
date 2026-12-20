#!/usr/bin/env node
/**
 * Collect official Washington drought, Yakima curtailment, and instream-flow
 * closure records from Department of Ecology public sources.
 *
 *   node scripts/collect-curtailment-wa.mjs
 *
 * Writes public/data/curtailment-wa.json.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  centroidOf,
  fetchLayer,
  fetchText,
  simplifyGeometry,
} from './collect-curtailment-west.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public', 'data', 'curtailment-wa.json')
const MAX_BYTES = 2.5 * 1024 * 1024

export const KINDS = ['curtailment_order', 'priority_call', 'mitigation_zone', 'critical_groundwater_area']
export const STATUSES = ['active', 'stayed', 'seasonal', 'historical']
export const STATES = ['WA']

const DROUGHT_PAGE = 'https://ecology.wa.gov/water-shorelines/water-supply/water-availability/statewide-conditions/drought-response'
const DROUGHT_ORDER = 'https://ecology.wa.gov/getattachment/40b0a4a1-efc8-4326-9d51-bbfc4cab6e54/Drought-2026-Order-and-Determination.pdf'
const YAKIMA_PAGE = 'https://ecology.wa.gov/water-shorelines/water-supply/water-availability/yakima-basin'
const CURTAIL_PAGE = 'https://ecology.wa.gov/regulations-permits/compliance-enforcement/water-use-compliance/curtailing-water-use'
const WRIA = 'https://gis.ecology.wa.gov/serverext/rest/services/Authoritative/ECY/MapServer/11'
const INSTREAM = 'https://gis.ecology.wa.gov/serverext/rest/services/Authoritative/WR/MapServer/2'
const YAKIMA = 'https://gis.ecology.wa.gov/serverext/rest/services/WR/Yakima_Curtailment_Surface_Water_Rights_service/MapServer/0'

const SOURCES = [
  { name: 'Washington Department of Ecology drought response', url: DROUGHT_PAGE },
  { name: 'Washington Department of Ecology 2026 drought order', url: DROUGHT_ORDER },
  { name: 'Washington Department of Ecology Yakima Basin water supply', url: YAKIMA_PAGE },
  { name: 'Washington Department of Ecology curtailing water use', url: CURTAIL_PAGE },
  { name: 'Washington Department of Ecology WRIA boundaries', url: WRIA },
  { name: 'Washington Department of Ecology instream flow rules', url: INSTREAM },
  { name: 'Washington Department of Ecology Yakima curtailment surface water rights', url: YAKIMA },
]

function slug(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
}

function mergePolygons(geometries) {
  const polys = []
  for (const geometry of geometries) {
    if (!geometry) continue
    if (geometry.type === 'Polygon') polys.push(geometry.coordinates)
    else if (geometry.type === 'MultiPolygon') polys.push(...geometry.coordinates)
  }
  if (!polys.length) return null
  if (polys.length === 1) return { type: 'Polygon', coordinates: polys[0] }
  return { type: 'MultiPolygon', coordinates: polys }
}

export function parseDroughtHtml(html) {
  const text = String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const declared = /declared drought on April 8, 2026/i.test(text) || /April 8, 2026/.test(text)
  const through = text.match(/through April 7, 2027/i) || text.match(/April 7, 2027/)
  return {
    declared,
    effectiveDate: declared ? '2026-04-08' : null,
    throughDate: through ? '2027-04-07' : null,
    statewide: /statewide/i.test(text) || /all watersheds/i.test(text),
  }
}

export function parseYakimaHtml(html) {
  const text = String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  return {
    juniorCutoff: /May 10, 1905/.test(text) ? '1905-05-10' : null,
    droughtYear: /fourth consecutive drought year/i.test(text) || /declared drought on April 8, 2026/i.test(text),
    pageMentionsRestrictions: /restrict/i.test(text) || /curtail/i.test(text) || /reduce or stop water use/i.test(text),
  }
}

function record(fields) {
  const geometry = simplifyGeometry(fields.geometry, fields.simplifyTol ?? 0.004)
  const centroid = centroidOf(geometry)
  if (!geometry || !centroid) return null
  return {
    id: fields.id,
    state: 'WA',
    basin: fields.basin,
    title: fields.title,
    kind: fields.kind,
    status: fields.status,
    priorityCutoff: fields.priorityCutoff ?? null,
    effectiveDate: fields.effectiveDate ?? null,
    callingRight: fields.callingRight ?? null,
    affectedSummary: fields.affectedSummary,
    mitigationNote: fields.mitigationNote ?? null,
    agency: 'Washington State Department of Ecology',
    sourceUrl: fields.sourceUrl,
    waterRightIds: fields.waterRightIds || [],
    geometry,
    centroid,
  }
}

async function collectDrought(drought) {
  const wrias = await fetchLayer(WRIA, 'WRIA_NR,WRIA_NM')
  const geometry = mergePolygons(wrias.map(feature => feature.geometry))
  if (!geometry) return []
  const status = drought.declared ? 'active' : 'historical'
  const row = record({
    id: 'wa-ecology-drought-2026',
    basin: 'Statewide',
    title: 'Washington statewide drought emergency',
    kind: 'mitigation_zone',
    status,
    effectiveDate: drought.effectiveDate || '2026-04-08',
    callingRight: 'Washington State Department of Ecology',
    affectedSummary: 'Ecology declared a statewide drought emergency on April 8, 2026 after the Water Supply Availability Committee found water supply below 75 percent of normal. The order remains in effect through April 7, 2027 unless ended earlier. A drought declaration opens emergency tools and does not by itself curtail every water right.',
    mitigationNote: 'Ecology may issue emergency drought permits and temporary transfers while the declaration is in effect. Junior rights can still be curtailed where an instream-flow rule or a senior call applies.',
    sourceUrl: DROUGHT_PAGE,
    geometry,
    simplifyTol: 0.02,
  })
  return row ? [row] : []
}

async function collectYakima(yakima) {
  const feats = await fetchLayer(YAKIMA, 'WR_Doc_NR,Curtailed,Geographic_Area,PriorityDate', "Curtailed='Yes'")
  const rights = [...new Set(feats.map(feature => String(feature.properties?.WR_Doc_NR || '').trim()).filter(Boolean))]
  const geometry = mergePolygons(feats.map(feature => feature.geometry))
  const records = []
  if (geometry && rights.length) {
    const row = record({
      id: 'wa-ecology-yakima-curtailed',
      basin: 'Yakima',
      title: 'Yakima Basin curtailed surface water rights',
      kind: 'curtailment_order',
      status: 'active',
      priorityCutoff: yakima.juniorCutoff,
      effectiveDate: '2026-04-08',
      callingRight: 'Senior Yakima Basin surface water rights',
      affectedSummary: `Ecology's Yakima curtailment map currently marks ${rights.length} surface water rights as curtailed. Junior rights with a priority date after May 10, 1905 are the first to be restricted when the basin cannot meet senior rights and instream flows.`,
      mitigationNote: 'Restriction status can change day to day. Confirm the current Yakima curtailment map and the riverflow hotline before diverting.',
      sourceUrl: YAKIMA_PAGE,
      waterRightIds: rights,
      geometry,
      simplifyTol: 0.002,
    })
    if (row) records.push(row)
  }
  const wrias = await fetchLayer(WRIA, 'WRIA_NR,WRIA_NM', 'WRIA_NR IN (37,38,39)')
  const basinGeom = mergePolygons(wrias.map(feature => feature.geometry))
  if (basinGeom) {
    const row = record({
      id: 'wa-ecology-yakima-junior-restrictions',
      basin: 'Yakima',
      title: 'Yakima Basin junior surface-water restrictions',
      kind: 'priority_call',
      status: yakima.droughtYear ? 'seasonal' : 'historical',
      priorityCutoff: yakima.juniorCutoff || '1905-05-10',
      effectiveDate: '2026-04-08',
      callingRight: 'Yakima Basin senior surface water rights, priority before May 10, 1905',
      affectedSummary: 'Ecology reports that Yakima Basin junior surface water rights, those with a priority date after May 10, 1905, face restrictions in most years and earlier in drought years. The 2026 season is the fourth consecutive drought year in the basin.',
      mitigationNote: 'Proratable rights dated May 10, 1905 can also be reduced. Senior rights dated before May 10, 1905 may be restricted after September 30 when reservoir storage is low.',
      sourceUrl: YAKIMA_PAGE,
      geometry: basinGeom,
      simplifyTol: 0.008,
    })
    if (row) records.push(row)
  }
  return records
}

async function collectInstream() {
  const feats = await fetchLayer(
    INSTREAM,
    'WRIA_NR,WRIA_Subbasin,SWSL_Type,Type,Subbasin_NM,Administration,Admin_Type',
    "SWSL_Type='C' OR Type IN ('ISFC','ISFSC') OR Admin_Type='Proposed Closure'",
  )
  const records = []
  for (const feature of feats) {
    const props = feature.properties || {}
    const wria = String(props.WRIA_NR || '').trim()
    const name = String(props.Subbasin_NM || props.WRIA_Subbasin || `WRIA ${wria}`).trim()
    const closed = String(props.SWSL_Type || '') === 'C' || /ISFC|ISFSC/.test(String(props.Type || ''))
    const proposed = String(props.Admin_Type || '') === 'Proposed Closure'
    const row = record({
      id: `wa-ecology-isf-${slug(wria)}-${slug(name)}-${slug(props.Type || props.SWSL_Type || 'rule')}-${records.length + 1}`,
      basin: wria ? `WRIA ${wria}` : 'Washington',
      title: closed ? `${name} instream-flow closure` : `${name} proposed instream-flow closure`,
      kind: 'curtailment_order',
      status: proposed && !closed ? 'stayed' : 'active',
      callingRight: 'Instream flow rule',
      affectedSummary: `Ecology publishes this ${closed ? 'closed' : 'proposed'} instream-flow area in ${wria ? `WRIA ${wria}` : 'Washington'}. Water rights junior to the instream-flow rule can be curtailed when streamflow is below the regulatory minimum.`,
      mitigationNote: 'The mapped polygon is the published rule area. Confirm the current closure status with Ecology before diverting.',
      sourceUrl: CURTAIL_PAGE,
      geometry: feature.geometry,
      simplifyTol: 0.003,
    })
    if (row) records.push(row)
  }
  return records
}

export function validateDataset(dataset) {
  const errors = []
  if (dataset.version !== 1) errors.push('version must be 1')
  if (dataset.state !== 'WA') errors.push('state must be WA')
  if (!dataset.generatedAt || Number.isNaN(Date.parse(dataset.generatedAt))) errors.push('generatedAt must be ISO-8601')
  if (!Array.isArray(dataset.sources) || !dataset.sources.length) errors.push('sources required')
  if (!Array.isArray(dataset.records) || !dataset.records.length) errors.push('records required')
  const ids = new Set()
  for (const rec of dataset.records || []) {
    if (!rec.id || ids.has(rec.id)) errors.push(`duplicate or missing id ${rec.id}`)
    ids.add(rec.id)
    if (rec.state !== 'WA') errors.push(`${rec.id} bad state`)
    if (!KINDS.includes(rec.kind)) errors.push(`${rec.id} bad kind`)
    if (!STATUSES.includes(rec.status)) errors.push(`${rec.id} bad status`)
    if (!rec.title || !rec.basin || !rec.affectedSummary || !rec.agency || !rec.sourceUrl) errors.push(`${rec.id} missing text fields`)
    if (!/^https:\/\//.test(rec.sourceUrl || '')) errors.push(`${rec.id} sourceUrl`)
    if (!rec.geometry || !['Point', 'Polygon', 'MultiPolygon'].includes(rec.geometry.type)) errors.push(`${rec.id} geometry`)
    if (!Array.isArray(rec.centroid) || rec.centroid.length !== 2) errors.push(`${rec.id} centroid`)
  }
  return errors
}

async function main() {
  process.stdout.write('Collecting Washington drought page...\n')
  const droughtHtml = await fetchText(DROUGHT_PAGE)
  const yakimaHtml = await fetchText(YAKIMA_PAGE)
  const drought = parseDroughtHtml(droughtHtml)
  const yakima = parseYakimaHtml(yakimaHtml)
  const parts = []
  process.stdout.write('Collecting statewide drought geometry...\n')
  parts.push(...await collectDrought(drought))
  process.stdout.write('Collecting Yakima curtailment...\n')
  parts.push(...await collectYakima(yakima))
  process.stdout.write('Collecting instream-flow closures...\n')
  parts.push(...await collectInstream())
  parts.sort((a, b) => a.id.localeCompare(b.id))
  const dataset = {
    version: 1,
    state: 'WA',
    generatedAt: new Date().toISOString(),
    sources: SOURCES,
    records: parts,
  }
  const errors = validateDataset(dataset)
  if (errors.length) {
    console.error(errors.slice(0, 20).join('\n'))
    throw new Error(`dataset failed validation (${errors.length} issues)`)
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  const body = `${JSON.stringify(dataset)}\n`
  fs.writeFileSync(OUT, body)
  console.log('wrote', OUT)
  console.log('bytes', Buffer.byteLength(body))
  console.log('records', parts.length)
  if (Buffer.byteLength(body) > MAX_BYTES) throw new Error(`dataset is ${Buffer.byteLength(body)} bytes; limit is ${MAX_BYTES}`)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().catch(err => {
    console.error(err)
    process.exit(1)
  })
}
