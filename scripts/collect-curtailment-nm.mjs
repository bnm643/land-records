#!/usr/bin/env node
/**
 * Collect New Mexico Office of the State Engineer Active Water Resource
 * Management basins, critical management areas, and closure areas.
 *
 *   node scripts/collect-curtailment-nm.mjs
 *
 * Writes public/data/curtailment-nm.json. Geometries come from official
 * OSE ArcGIS REST services. Basin names and program notes come from the
 * OSE AWRM pages.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public', 'data', 'curtailment-nm.json')
const UA = 'basin34-water-transparency/curtailment-nm'
const MAX_BYTES = 2.5 * 1024 * 1024

export const KINDS = ['curtailment_order', 'priority_call', 'mitigation_zone', 'critical_groundwater_area']
export const STATUSES = ['active', 'stayed', 'seasonal', 'historical']
export const STATES = ['NM']

const SOURCES = [
  { name: 'New Mexico Office of the State Engineer Active Water Resource Management', url: 'https://www.ose.nm.gov/AWRM/index.php' },
  { name: 'New Mexico Office of the State Engineer AWRM priority basins', url: 'https://www.ose.nm.gov/AWRM/PriorityBasins.php' },
  { name: 'New Mexico Office of the State Engineer AWRM basins GIS', url: 'https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services/AWRM/FeatureServer/0' },
  { name: 'New Mexico Office of the State Engineer water right regulations', url: 'https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services/WaterRight_Regulations/FeatureServer/0' },
]

const AWRM = 'https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services/AWRM/FeatureServer/0'
const REGULATIONS = 'https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services/WaterRight_Regulations/FeatureServer/0'
const AWRM_PAGE = 'https://www.ose.nm.gov/AWRM/PriorityBasins.php'
const PRIORITY_PAGE = 'https://www.ose.nm.gov/AWRM/PriorityAdmin.php'

export const AWRM_NAMES = {
  '1': 'Lower Pecos River Basin',
  '2': 'Lower Rio Grande Basin',
  '3': 'San Juan River Basin',
  '4': 'Upper Mimbres Basin',
  '5': 'Rio Chama Basin',
  '6': 'Nambe-Pojoaque-Tesuque Basin',
  '7': 'Rio Gallinas Basin',
  'Lower Pecos': 'Lower Pecos River Basin',
  'Lower Rio Grande': 'Lower Rio Grande Basin',
  'San Juan': 'San Juan River Basin',
  Mimbres: 'Upper Mimbres Basin',
  'Rio Chama': 'Rio Chama Basin',
  NPT: 'Nambe-Pojoaque-Tesuque Basin',
  'Rio Gallinas': 'Rio Gallinas Basin',
}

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
  simplified.push(simplified[0])
  return simplified.length >= 4 ? simplified : roundRing(ring)
}

export function simplifyGeometry(geometry, tol = 0.002) {
  if (!geometry) return null
  if (geometry.type === 'Point') {
    const [x, y] = geometry.coordinates || []
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    return { type: 'Point', coordinates: [roundCoord(x), roundCoord(y)] }
  }
  if (geometry.type === 'Polygon') {
    const rings = (geometry.coordinates || []).map(ring => simplifyRing(ring, tol)).filter(Boolean)
    return rings.length ? { type: 'Polygon', coordinates: rings } : null
  }
  if (geometry.type === 'MultiPolygon') {
    const polygons = []
    for (const polygon of geometry.coordinates || []) {
      const rings = (polygon || []).map(ring => simplifyRing(ring, tol)).filter(Boolean)
      if (rings.length) polygons.push(rings)
    }
    if (!polygons.length) return null
    if (polygons.length === 1) return { type: 'Polygon', coordinates: polygons[0] }
    return { type: 'MultiPolygon', coordinates: polygons }
  }
  return null
}

function ringAnchor(ring) {
  if (!ring?.length) return null
  let lon = 0
  let lat = 0
  let n = 0
  for (const pair of ring) {
    if (!pair || pair.length < 2) continue
    lon += pair[0]
    lat += pair[1]
    n += 1
  }
  return n ? [roundCoord(lon / n), roundCoord(lat / n)] : null
}

function centroidOf(geometry) {
  if (geometry.type === 'Point') return geometry.coordinates
  if (geometry.type === 'Polygon') return ringAnchor(geometry.coordinates[0])
  return ringAnchor(geometry.coordinates[0]?.[0])
}

function slug(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
}

function isoDateFromMs(value) {
  const ms = Number(value)
  if (!Number.isFinite(ms) || ms <= 0) return null
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString().slice(0, 10)
}

export function awrmBasinName(label, name) {
  return AWRM_NAMES[String(label || '').trim()] || AWRM_NAMES[String(name || '').trim()] || String(name || label || '').trim()
}

export function parseAwrmPage(html) {
  const text = String(html || '')
  const names = []
  for (const name of [
    'Lower Pecos River Basin',
    'Lower Rio Grande Basin',
    'Middle Rio Grande Basin',
    'Nambe-Pojoaque-Tesuque Basin',
    'Rio Chama Basin',
    'Rio Gallinas Basin',
    'San Juan River Basin',
    'Upper Mimbres Basin',
  ]) {
    if (text.includes(name)) names.push(name)
  }
  return names
}

function record(base) {
  const geometry = simplifyGeometry(base.geometry, base.simplifyTol ?? 0.003)
  if (!geometry) throw new Error(`missing geometry for ${base.id}`)
  const centroid = centroidOf(geometry)
  return {
    id: base.id,
    state: 'NM',
    basin: base.basin,
    title: base.title,
    kind: base.kind,
    status: base.status,
    priorityCutoff: base.priorityCutoff ?? null,
    effectiveDate: base.effectiveDate ?? null,
    callingRight: base.callingRight ?? null,
    affectedSummary: base.affectedSummary,
    mitigationNote: base.mitigationNote ?? null,
    agency: 'NM OSE',
    sourceUrl: String(base.sourceUrl || '').replace(/^http:\/\//i, 'https://'),
    waterRightIds: base.waterRightIds || [],
    geometry,
    centroid,
  }
}

async function collectAwrm() {
  const feats = await fetchLayer(AWRM, 'OBJECTID,name,Label')
  const records = []
  for (const feat of feats) {
    const props = feat.properties || {}
    const basin = awrmBasinName(props.Label, props.name)
    if (!basin) continue
    records.push(record({
      id: `nm-ose-awrm-${slug(basin)}`,
      basin,
      title: `${basin} Active Water Resource Management`,
      kind: 'priority_call',
      status: 'seasonal',
      callingRight: 'New Mexico State Engineer priority administration',
      affectedSummary: `The State Engineer lists ${basin} as an Active Water Resource Management priority basin. Priority administration can curtail junior rights in shortage so senior rights can be served.`,
      mitigationNote: 'AWRM tools include measuring, district rules, water masters, and shortage-sharing agreements. A priority call is the last resort.',
      sourceUrl: AWRM_PAGE,
      geometry: feat.geometry,
      simplifyTol: 0.004,
    }))
  }
  return records
}

async function collectRegulations() {
  const feats = await fetchLayer(
    REGULATIONS,
    'OBJECTID,Name,reg_type,effect_date,requirements,acres,alt_name,OSE_District',
    "reg_type IN ('CMA','CA')",
  )
  const records = []
  for (const feat of feats) {
    const props = feat.properties || {}
    const name = String(props.Name || props.alt_name || '').trim()
    if (!name) continue
    const kindCode = String(props.reg_type || '').toUpperCase()
    const closure = kindCode === 'CA'
    const acres = Number(props.acres)
    const oid = props.OBJECTID || props.objectid || records.length
    records.push(record({
      id: `nm-ose-${closure ? 'closure' : 'cma'}-${slug(name)}-${oid}`,
      basin: name,
      title: closure ? `${name} closure area` : `${name} critical management area`,
      kind: closure ? 'curtailment_order' : 'critical_groundwater_area',
      status: 'active',
      effectiveDate: isoDateFromMs(props.effect_date),
      callingRight: closure ? 'OSE basin closure' : 'OSE critical management area',
      affectedSummary: closure
        ? `The Office of the State Engineer maps ${name} as a closure area. New appropriations and some well permits in the mapped area follow the cited closure order.`
        : `The Office of the State Engineer maps ${name} as a critical management area. Drawdown limits and permit conditions are stricter inside the mapped boundary.`,
      mitigationNote: [
        props.requirements ? String(props.requirements).trim() : '',
        Number.isFinite(acres) && acres > 0 ? `Mapped area is about ${Math.round(acres).toLocaleString('en-US')} acres.` : '',
      ].filter(Boolean).join(' ') || null,
      sourceUrl: 'https://www.ose.nm.gov/GIS/maps.php',
      geometry: feat.geometry,
      simplifyTol: 0.003,
    }))
  }
  return records
}

export function validateDataset(dataset) {
  const errors = []
  if (dataset.version !== 1) errors.push('version must be 1')
  if (dataset.state !== 'NM') errors.push('state must be NM')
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
  process.stdout.write('Collecting New Mexico AWRM basins...\n')
  const awrm = await collectAwrm()
  process.stdout.write(`  ${awrm.length} records\n`)
  process.stdout.write('Collecting New Mexico CMA and closure areas...\n')
  const regs = await collectRegulations()
  process.stdout.write(`  ${regs.length} records\n`)
  const records = [...awrm, ...regs].sort((a, b) => a.id.localeCompare(b.id))
  const dataset = {
    version: 1,
    state: 'NM',
    generatedAt,
    sources: SOURCES,
    records,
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
  console.log('counts', { AWRM: awrm.length, regulations: regs.length, total: records.length })
  if (bytes > MAX_BYTES) throw new Error(`dataset is ${bytes} bytes; limit is ${MAX_BYTES}`)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().catch(err => {
    console.error(err)
    process.exit(1)
  })
}

// Keep the official priority-administration page in the source list even
// though the collector reads basin names from the AWRM GIS layer.
void PRIORITY_PAGE
