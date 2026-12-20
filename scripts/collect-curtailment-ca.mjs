#!/usr/bin/env node
/**
 * Collect official California curtailment orders and SGMA critically
 * overdrafted basins.
 *
 *   node scripts/collect-curtailment-ca.mjs
 *
 * Writes public/data/curtailment-ca.json. Geometries come from official
 * DWR, USGS, and State Water Board GIS services. Order text comes from
 * official State Water Board drought pages.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public', 'data', 'curtailment-ca.json')
const UA = 'basin34-water-transparency/curtailment-ca'
const MAX_BYTES = 2.5 * 1024 * 1024

export const KINDS = ['curtailment_order', 'priority_call', 'mitigation_zone', 'critical_groundwater_area']
export const STATUSES = ['active', 'stayed', 'seasonal', 'historical']
export const STATES = ['CA']

const SOURCES = [
  { name: 'California Department of Water Resources critically overdrafted basins', url: 'https://gis.water.ca.gov/arcgis/rest/services/Geoscientific/i08_CriticallyOverdraftedBasins/FeatureServer/0' },
  { name: 'California State Water Resources Control Board Scott River curtailment orders', url: 'https://www.waterboards.ca.gov/drought/scott_shasta_rivers/curtailment_addenda/' },
  { name: 'California State Water Resources Control Board Shasta River curtailment orders', url: 'https://www.waterboards.ca.gov/drought/scott_shasta_rivers/shasta_curtailment.html' },
  { name: 'U.S. Geological Survey Watershed Boundary Dataset HUC8', url: 'https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/4' },
  { name: 'California State Water Resources Control Board fully appropriated streams', url: 'https://gispublic.waterboards.ca.gov/arcgis/rest/services/FASS/FASS_Watersheds/MapServer/0' },
  { name: 'California State Water Resources Control Board Russian River regulated tributaries', url: 'https://gispublic.waterboards.ca.gov/arcgis/rest/services/Drought/Russian_River_Tributary_Regulated_Areas/MapServer/2' },
]

const COD = 'https://gis.water.ca.gov/arcgis/rest/services/Geoscientific/i08_CriticallyOverdraftedBasins/FeatureServer/0'
const HUC8 = 'https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/4'
const FASS = 'https://gispublic.waterboards.ca.gov/arcgis/rest/services/FASS/FASS_Watersheds/MapServer/0'
const RUSSIAN = 'https://gispublic.waterboards.ca.gov/arcgis/rest/services/Drought/Russian_River_Tributary_Regulated_Areas/MapServer/2'
const SCOTT_PAGE = 'https://www.waterboards.ca.gov/drought/scott_shasta_rivers/curtailment_addenda/'
const SHASTA_PAGE = 'https://www.waterboards.ca.gov/drought/scott_shasta_rivers/shasta_curtailment.html'

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function fetchText(url, { timeoutMs = 45000, retries = 3 } = {}) {
  let last
  for (let i = 0; i < retries; i++) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json,text/html,application/geo+json,*/*' },
        signal: ctrl.signal,
      })
      if (!res.ok) throw new Error(`${res.status} ${url}`)
      return await res.text()
    } catch (err) {
      last = err
      await sleep(500 * (i + 1) * (i + 1))
    } finally {
      clearTimeout(timer)
    }
  }
  throw last
}

export async function fetchJson(url, opts) {
  return JSON.parse(await fetchText(url, opts))
}

function queryUrl(layer, params) {
  const q = new URLSearchParams({ f: 'geojson', outSR: '4326', returnGeometry: 'true', ...params })
  return `${layer}/query?${q}`
}

export async function fetchLayer(layer, outFields, where = '1=1') {
  const features = []
  let offset = 0
  for (;;) {
    const geoUrl = queryUrl(layer, {
      where,
      outFields,
      resultOffset: String(offset),
      resultRecordCount: '500',
    })
    let payload
    try {
      payload = await fetchJson(geoUrl, { timeoutMs: 120000 })
      if (payload?.error) throw new Error(payload.error.message || 'ArcGIS geojson error')
      if (!payload?.features) throw new Error('ArcGIS geojson missing features')
    } catch {
      const jsonUrl = queryUrl(layer, {
        where,
        outFields,
        f: 'json',
        resultOffset: String(offset),
        resultRecordCount: '500',
      })
      payload = await fetchJson(jsonUrl)
      if (payload?.error) throw new Error(`${payload.error.message || 'ArcGIS error'} ${layer}`)
      const converted = esriToGeoJson(payload)
      features.push(...converted)
      if (converted.length < 500) break
      offset += converted.length
      continue
    }
    const batch = payload.features || []
    features.push(...batch)
    if (batch.length < 500) break
    offset += batch.length
  }
  return features
}

function esriToGeoJson(payload) {
  const out = []
  for (const feat of payload.features || []) {
    const geom = feat.geometry
    if (!geom) continue
    let geometry = null
    if (geom.rings) geometry = { type: 'Polygon', coordinates: geom.rings }
    else if (geom.x != null) geometry = { type: 'Point', coordinates: [geom.x, geom.y] }
    if (!geometry) continue
    out.push({ type: 'Feature', properties: feat.attributes || {}, geometry })
  }
  return out
}

function roundCoord(n) {
  return Math.round(n * 1e5) / 1e5
}

function perpDist(p, a, b) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1])
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

export function douglasPeucker(coords, tol) {
  if (coords.length < 3) return coords
  const keep = new Set([0, coords.length - 1])
  const stack = [[0, coords.length - 1]]
  while (stack.length) {
    const [i, j] = stack.pop()
    let maxD = 0
    let maxI = -1
    for (let k = i + 1; k < j; k++) {
      const d = perpDist(coords[k], coords[i], coords[j])
      if (d > maxD) {
        maxD = d
        maxI = k
      }
    }
    if (maxI >= 0 && maxD > tol) {
      keep.add(maxI)
      stack.push([i, maxI], [maxI, j])
    }
  }
  return [...keep].sort((a, b) => a - b).map(i => coords[i])
}

function roundRing(ring) {
  if (!ring || ring.length < 4) return null
  const rounded = ring.map(([x, y]) => [roundCoord(x), roundCoord(y)])
  const first = rounded[0]
  const last = rounded[rounded.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) rounded.push([first[0], first[1]])
  return rounded.length >= 4 ? rounded : null
}

function simplifyRing(ring, tol) {
  if (!ring || ring.length < 4) return roundRing(ring)
  const closed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
  const body = closed ? ring.slice(0, -1) : ring
  let simplified = douglasPeucker(body, tol).map(([x, y]) => [roundCoord(x), roundCoord(y)])
  if (simplified.length < 3) return roundRing(ring)
  const first = simplified[0]
  const last = simplified[simplified.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) simplified.push([first[0], first[1]])
  return simplified.length >= 4 ? simplified : roundRing(ring)
}

export function simplifyGeometry(geometry, tol = 0.002) {
  if (!geometry) return null
  if (geometry.type === 'Point') {
    return { type: 'Point', coordinates: [roundCoord(geometry.coordinates[0]), roundCoord(geometry.coordinates[1])] }
  }
  if (geometry.type === 'Polygon') {
    const rings = geometry.coordinates.map(r => simplifyRing(r, tol)).filter(r => r && r.length >= 4)
    if (!rings.length) {
      const fallback = geometry.coordinates.map(roundRing).filter(Boolean)
      return fallback.length ? { type: 'Polygon', coordinates: fallback } : null
    }
    return { type: 'Polygon', coordinates: rings }
  }
  if (geometry.type === 'MultiPolygon') {
    const polys = geometry.coordinates
      .map(poly => poly.map(r => simplifyRing(r, tol)).filter(r => r && r.length >= 4))
      .filter(poly => poly.length)
    if (!polys.length) return null
    if (polys.length === 1) return { type: 'Polygon', coordinates: polys[0] }
    return { type: 'MultiPolygon', coordinates: polys }
  }
  return null
}

function walkCoords(geometry, fn) {
  if (!geometry) return
  if (geometry.type === 'Point') fn(geometry.coordinates)
  else if (geometry.type === 'Polygon') geometry.coordinates.forEach(ring => ring.forEach(fn))
  else if (geometry.type === 'MultiPolygon') geometry.coordinates.forEach(poly => poly.forEach(ring => ring.forEach(fn)))
}

export function centroidOf(geometry) {
  let sx = 0
  let sy = 0
  let n = 0
  walkCoords(geometry, ([x, y]) => {
    sx += x
    sy += y
    n += 1
  })
  if (!n) return null
  return [roundCoord(sx / n), roundCoord(sy / n)]
}

function slug(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
}

function decodeHtml(text) {
  return String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseScottStatus(html) {
  const text = decodeHtml(html)
  const active = /Curtailments are still in effect for all water rights in the Scott River Watershed/i.test(text)
  const suspendedGw = /conditionally suspending curtailments for groundwater/i.test(text)
  return {
    active,
    status: active ? 'active' : 'historical',
    summary: active
      ? 'The State Water Board reports that curtailments are still in effect for all water rights in the Scott River watershed. Surface-water Order WR 2026-0005-DWR and groundwater Order WR 2026-0008-DWR remain the cited authorities.'
      : 'The State Water Board Scott River curtailment page does not currently state that watershed-wide curtailments remain in effect.',
    mitigation: suspendedGw
      ? 'Addendum 1 to Order WR 2026-0008-DWR conditionally suspends curtailments for groundwater rights in Attachment A when the published conditions are met.'
      : 'Diverters verify the current addenda on the official Scott River curtailment page before diverting.',
  }
}

export function parseShastaStatus(html) {
  const text = decodeHtml(html)
  const suspended = /Addendum 7 suspending all curtailments in the Shasta River watershed/i.test(text)
  const livestock = /large livestock diversions may be possible/i.test(text)
  return {
    active: !suspended,
    status: suspended ? 'stayed' : 'active',
    summary: suspended
      ? 'On November 20, 2026, the State Water Board issued Addendum 7 suspending all curtailments in the Shasta River watershed. Order WR 2024-0006-DWR remains the underlying curtailment order.'
      : 'The State Water Board Shasta River page lists an active curtailment under Order WR 2024-0006-DWR.',
    mitigation: livestock
      ? 'CDFW determined on November 20, 2026 that flows were sufficient for coho migration. Livestock diversions still require the emergency-regulation connectivity, bypass, and notice conditions.'
      : 'Addenda on the official Shasta River curtailment page set the current diversion conditions.',
  }
}

function record(fields) {
  const geometry = simplifyGeometry(fields.geometry, fields.simplifyTol ?? 0.003)
  if (!geometry) return null
  const centroid = centroidOf(geometry)
  if (!centroid) return null
  return {
    id: fields.id,
    state: 'CA',
    basin: fields.basin,
    title: fields.title,
    kind: fields.kind,
    status: fields.status,
    priorityCutoff: fields.priorityCutoff || null,
    effectiveDate: fields.effectiveDate || null,
    callingRight: fields.callingRight || null,
    affectedSummary: fields.affectedSummary,
    mitigationNote: fields.mitigationNote || null,
    agency: fields.agency,
    sourceUrl: fields.sourceUrl,
    waterRightIds: fields.waterRightIds || [],
    geometry,
    centroid,
  }
}

async function collectCod() {
  const feats = await fetchLayer(COD, 'Basin_Number,Basin_Subbasin_Number,Basin_Subbasin_Name,critical_flag,Area_Acres')
  const records = []
  for (const feat of feats) {
    const p = feat.properties || {}
    if (String(p.critical_flag || '').toUpperCase() !== 'Y') continue
    const name = p.Basin_Subbasin_Name || p.Basin_Number
    records.push(record({
      id: `ca-dwr-cod-${slug(p.Basin_Subbasin_Number || name)}`,
      basin: name,
      title: `${name} critically overdrafted basin`,
      kind: 'critical_groundwater_area',
      status: 'active',
      callingRight: 'Sustainable Groundwater Management Act',
      affectedSummary: `The Department of Water Resources lists ${name} as a critically overdrafted Bulletin 118 basin. Local agencies in a critically overdrafted basin prepare a groundwater sustainability plan under the Sustainable Groundwater Management Act.`,
      mitigationNote: p.Area_Acres ? `Mapped area is about ${Math.round(p.Area_Acres).toLocaleString('en-US')} acres.` : 'The polygon is the Bulletin 118 basin or subbasin boundary published by DWR.',
      agency: 'CA DWR',
      sourceUrl: 'https://water.ca.gov/Programs/Groundwater-Management/Bulletin-118/Critically-Overdrafted-Basins',
      geometry: feat.geometry,
      simplifyTol: 0.004,
    }))
  }
  return records.filter(Boolean)
}

async function collectScottShasta() {
  const scottHtml = await fetchText(SCOTT_PAGE)
  const shastaHtml = await fetchText(SHASTA_PAGE)
  const scott = parseScottStatus(scottHtml)
  const shasta = parseShastaStatus(shastaHtml)
  const feats = await fetchLayer(HUC8, 'huc8,name', "huc8 IN ('18010208','18010207')")
  const records = []
  for (const feat of feats) {
    const huc = String(feat.properties?.huc8 || '')
    if (huc === '18010208') {
      records.push(record({
        id: 'ca-swrcb-scott-curtailment',
        basin: 'Scott River',
        title: 'Scott River watershed curtailment',
        kind: 'curtailment_order',
        status: scott.status,
        effectiveDate: '2026-07-02',
        callingRight: 'Order WR 2026-0005-DWR and Order WR 2026-0008-DWR',
        affectedSummary: scott.summary,
        mitigationNote: scott.mitigation,
        agency: 'CA SWRCB',
        sourceUrl: SCOTT_PAGE,
        geometry: feat.geometry,
        simplifyTol: 0.003,
      }))
    }
    if (huc === '18010207') {
      records.push(record({
        id: 'ca-swrcb-shasta-curtailment',
        basin: 'Shasta River',
        title: 'Shasta River watershed curtailment',
        kind: 'curtailment_order',
        status: shasta.status,
        effectiveDate: '2026-11-20',
        callingRight: 'Order WR 2024-0006-DWR',
        affectedSummary: shasta.summary,
        mitigationNote: shasta.mitigation,
        agency: 'CA SWRCB',
        sourceUrl: SHASTA_PAGE,
        geometry: feat.geometry,
        simplifyTol: 0.003,
      }))
    }
  }
  return records.filter(Boolean)
}

async function collectFass() {
  const feats = await fetchLayer(FASS, 'STREAM,TRIBUTARY,ORDERNUM,ORDER_URL,DECISION1,SEASON_BEG,SEASON_END')
  const records = []
  for (const feat of feats) {
    const p = feat.properties || {}
    const stream = p.STREAM || 'Fully appropriated stream'
    const order = p.ORDERNUM || p.DECISION1
    if (!order) continue
    const href = typeof p.ORDER_URL === 'string' && p.ORDER_URL.startsWith('http')
      ? p.ORDER_URL
      : 'https://www.waterboards.ca.gov/waterrights/water_issues/programs/fully_appropriated_streams/'
    records.push(record({
      id: `ca-swrcb-fass-${slug(stream)}-${slug(order)}-${p.OBJECTID || records.length}`,
      basin: stream,
      title: `${stream} fully appropriated stream`,
      kind: 'mitigation_zone',
      status: 'seasonal',
      callingRight: String(order),
      affectedSummary: `The State Water Board maps ${stream} as a fully appropriated stream${p.TRIBUTARY ? ` tributary to ${p.TRIBUTARY}` : ''}. New appropriations on a fully appropriated stream are limited by the cited Board decision or order.`,
      mitigationNote: p.SEASON_BEG && p.SEASON_END ? `Published season ${p.SEASON_BEG} to ${p.SEASON_END}.` : 'The polygon is the Board fully-appropriated-stream watershed.',
      agency: 'CA SWRCB',
      sourceUrl: href.startsWith('https://') ? href : 'https://www.waterboards.ca.gov/waterrights/water_issues/programs/fully_appropriated_streams/',
      geometry: feat.geometry,
      simplifyTol: 0.004,
    }))
  }
  return records.filter(Boolean)
}

async function collectRussian() {
  const feats = await fetchLayer(RUSSIAN, 'WS_NAME,Critical_Area,OBJECTID')
  const records = []
  for (const feat of feats) {
    const name = String(feat.properties?.WS_NAME || '').trim()
    if (!name) continue
    records.push(record({
      id: `ca-swrcb-russian-${slug(name)}-${feat.properties?.OBJECTID || records.length}`,
      basin: name,
      title: `${name} Russian River tributary regulation`,
      kind: 'curtailment_order',
      status: 'seasonal',
      callingRight: 'Russian River frost and diversion regulation',
      affectedSummary: `The State Water Board maps ${name} as a regulated Russian River tributary. Diversions in the mapped priority watershed follow the Board Russian River frost and low-flow rules.`,
      mitigationNote: 'The polygon is the Board priority-watershed layer for the Russian River tributary regulation.',
      agency: 'CA SWRCB',
      sourceUrl: 'https://www.waterboards.ca.gov/drought/russian_river/',
      geometry: feat.geometry,
      simplifyTol: 0.003,
    }))
  }
  return records.filter(Boolean)
}

export function validateDataset(dataset) {
  const errors = []
  if (dataset.version !== 1) errors.push('version must be 1')
  if (dataset.state !== 'CA') errors.push('state must be CA')
  if (!dataset.generatedAt || Number.isNaN(Date.parse(dataset.generatedAt))) errors.push('generatedAt must be ISO-8601')
  if (!Array.isArray(dataset.sources) || !dataset.sources.length) errors.push('sources required')
  if (!Array.isArray(dataset.records) || !dataset.records.length) errors.push('records required')
  const ids = new Set()
  for (const rec of dataset.records || []) {
    if (!rec.id || ids.has(rec.id)) errors.push(`duplicate or missing id ${rec.id}`)
    ids.add(rec.id)
    if (!STATES.includes(rec.state)) errors.push(`${rec.id} bad state`)
    if (!KINDS.includes(rec.kind)) errors.push(`${rec.id} bad kind`)
    if (!STATUSES.includes(rec.status)) errors.push(`${rec.id} bad status`)
    if (!rec.title || !rec.basin || !rec.affectedSummary || !rec.agency || !rec.sourceUrl) errors.push(`${rec.id} missing text fields`)
    if (!/^https?:\/\//.test(rec.sourceUrl || '')) errors.push(`${rec.id} sourceUrl`)
    if (!rec.geometry || !['Point', 'Polygon', 'MultiPolygon'].includes(rec.geometry.type)) errors.push(`${rec.id} geometry`)
    if (!Array.isArray(rec.centroid) || rec.centroid.length !== 2) errors.push(`${rec.id} centroid`)
    if (rec.priorityCutoff && !/^\d{4}-\d{2}-\d{2}$/.test(rec.priorityCutoff)) errors.push(`${rec.id} priorityCutoff`)
    if (rec.effectiveDate && !/^\d{4}-\d{2}-\d{2}$/.test(rec.effectiveDate)) errors.push(`${rec.id} effectiveDate`)
  }
  return errors
}

async function main() {
  const generatedAt = new Date().toISOString()
  const parts = []
  for (const [name, fn] of [
    ['critically overdrafted basins', collectCod],
    ['Scott and Shasta curtailments', collectScottShasta],
    ['fully appropriated streams', collectFass],
    ['Russian River tributaries', collectRussian],
  ]) {
    process.stdout.write(`Collecting ${name}...\n`)
    const recs = await fn()
    process.stdout.write(`  ${recs.length} records\n`)
    parts.push(...recs)
  }
  parts.sort((a, b) => a.id.localeCompare(b.id))
  const dataset = {
    version: 1,
    state: 'CA',
    generatedAt,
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
  const bytes = Buffer.byteLength(body)
  console.log('wrote', OUT)
  console.log('bytes', bytes)
  console.log('records', parts.length)
  if (bytes > MAX_BYTES) throw new Error(`dataset is ${bytes} bytes; limit is ${MAX_BYTES}`)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().catch(err => {
    console.error(err)
    process.exit(1)
  })
}
