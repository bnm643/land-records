#!/usr/bin/env node
/**
 * Collect Arizona Active Management Areas, Irrigation Non-Expansion Areas,
 * and assured-water-supply designations as critical groundwater areas.
 *
 *   node scripts/collect-curtailment-az.mjs
 *
 * Writes public/data/curtailment-az.json. Geometries come from the official
 * ADWR AMA and INA feature service. Designation dates come from ADWR pages.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public', 'data', 'curtailment-az.json')
const UA = 'basin34-water-transparency/curtailment-az'
const MAX_BYTES = 2.5 * 1024 * 1024

export const KINDS = ['curtailment_order', 'priority_call', 'mitigation_zone', 'critical_groundwater_area']
export const STATUSES = ['active', 'stayed', 'seasonal', 'historical']
export const STATES = ['AZ']

export const AMA_LAYER = 'https://azwatermaps.azwater.gov/arcgis/rest/services/General/AMA_and_INA_2024/FeatureServer/0'

const SOURCES = [
  { name: 'Arizona Department of Water Resources AMA and INA boundaries', url: AMA_LAYER },
  { name: 'Arizona Department of Water Resources Active Management Area overview', url: 'https://www.azwater.gov/ama/active-management-area-overview' },
  { name: 'Arizona Department of Water Resources Douglas AMA', url: 'https://www.azwater.gov/ama/douglas-ama' },
  { name: 'Arizona Department of Water Resources Willcox AMA', url: 'https://www.azwater.gov/ama/willcox-ama' },
  { name: 'Arizona Department of Water Resources Ranegras Plain AMA', url: 'https://www.azwater.gov/ranegras-plain-active-management-area' },
]

export const AREA_NOTES = {
  PHX: {
    title: 'Phoenix Active Management Area',
    kindLabel: 'AMA',
    effectiveDate: '1980-06-12',
    sourceUrl: 'https://www.azwater.gov/ama/active-management-area-overview',
    affectedSummary: 'The 1980 Groundwater Code designated the Phoenix Active Management Area. Groundwater withdrawals are managed toward safe-yield, and new subdivisions need an assured water supply.',
    mitigationNote: 'Assured water supply requires a 100-year supply for subdivided land inside the AMA.',
  },
  PIN: {
    title: 'Pinal Active Management Area',
    kindLabel: 'AMA',
    effectiveDate: '1980-06-12',
    sourceUrl: 'https://www.azwater.gov/ama/active-management-area-overview',
    affectedSummary: 'The 1980 Groundwater Code designated the Pinal Active Management Area. The management goal is to preserve the agricultural economy while protecting groundwater for future non-irrigation uses.',
    mitigationNote: 'Assured water supply requirements apply to subdivided land inside the AMA.',
  },
  TUC: {
    title: 'Tucson Active Management Area',
    kindLabel: 'AMA',
    effectiveDate: '1980-06-12',
    sourceUrl: 'https://www.azwater.gov/ama/active-management-area-overview',
    affectedSummary: 'The 1980 Groundwater Code designated the Tucson Active Management Area. Groundwater withdrawals are managed toward safe-yield, and new subdivisions need an assured water supply.',
    mitigationNote: 'Assured water supply requires a 100-year supply for subdivided land inside the AMA.',
  },
  PRE: {
    title: 'Prescott Active Management Area',
    kindLabel: 'AMA',
    effectiveDate: '1980-06-12',
    sourceUrl: 'https://www.azwater.gov/ama/active-management-area-overview',
    affectedSummary: 'The 1980 Groundwater Code designated the Prescott Active Management Area. Groundwater withdrawals are managed toward safe-yield, and new subdivisions need an assured water supply.',
    mitigationNote: 'Assured water supply requires a 100-year supply for subdivided land inside the AMA.',
  },
  SCA: {
    title: 'Santa Cruz Active Management Area',
    kindLabel: 'AMA',
    effectiveDate: null,
    sourceUrl: 'https://www.azwater.gov/ama/active-management-area-overview',
    affectedSummary: 'Santa Cruz is an Active Management Area designated after the original 1980 AMAs. The management goal is to maintain a safe-yield condition and to prevent long-term local water-table declines. Surface water other than stored water is included.',
    mitigationNote: 'Assured water supply requirements apply to subdivided land inside the AMA.',
  },
  DOU: {
    title: 'Douglas Active Management Area',
    kindLabel: 'AMA',
    effectiveDate: '2022-12-01',
    sourceUrl: 'https://www.azwater.gov/ama/douglas-ama',
    affectedSummary: 'Voters designated the Douglas groundwater basin as an Active Management Area on December 1, 2022. Irrigation of new acres is prohibited, and a non-exempt well needs a grandfathered groundwater right.',
    mitigationNote: 'The former Douglas Irrigation Non-Expansion Area was superseded by the AMA. Assured water supply applies to subdivided land.',
  },
  WIL: {
    title: 'Willcox Active Management Area',
    kindLabel: 'AMA',
    effectiveDate: '2025-01-08',
    sourceUrl: 'https://www.azwater.gov/ama/willcox-ama',
    affectedSummary: 'The ADWR Director designated the Willcox groundwater basin as an Active Management Area on January 8, 2025. Irrigation of new acres is prohibited, and AMA groundwater rules apply.',
    mitigationNote: 'Assured water supply requirements apply to subdivided land inside the AMA.',
  },
  RAN: {
    title: 'Ranegras Plain Active Management Area',
    kindLabel: 'AMA',
    effectiveDate: '2026-01-09',
    sourceUrl: 'https://www.azwater.gov/ranegras-plain-active-management-area',
    affectedSummary: 'The ADWR Director issued the Findings, Decision and Order designating the Ranegras Plain groundwater basin as an Active Management Area on January 9, 2026. Irrigation of new acres is prohibited.',
    mitigationNote: 'Assured water supply requirements apply to subdivided land inside the AMA.',
  },
  JCI: {
    title: 'Joseph City Irrigation Non-Expansion Area',
    kindLabel: 'INA',
    effectiveDate: '1980-06-12',
    sourceUrl: 'https://www.azwater.gov/ama/active-management-area-overview',
    affectedSummary: 'The 1980 Groundwater Code established the Joseph City Irrigation Non-Expansion Area. New irrigated acres are restricted, and irrigation grandfathered-right holders report annual water use.',
    mitigationNote: 'INA rules limit expansion of irrigated acreage. They are administered by ADWR AMA staff.',
  },
  HAR: {
    title: 'Harquahala Irrigation Non-Expansion Area',
    kindLabel: 'INA',
    effectiveDate: null,
    sourceUrl: 'https://www.azwater.gov/ama/active-management-area-overview',
    affectedSummary: 'ADWR established the Harquahala Irrigation Non-Expansion Area after the 1980 Groundwater Code. New irrigated acres are restricted, and irrigation grandfathered-right holders report annual water use.',
    mitigationNote: 'INA rules limit expansion of irrigated acreage. They are administered by ADWR AMA staff.',
  },
  HUA: {
    title: 'Hualapai Valley Irrigation Non-Expansion Area',
    kindLabel: 'INA',
    effectiveDate: '2022-12-19',
    sourceUrl: 'https://www.azwater.gov/ama/active-management-area-overview',
    affectedSummary: 'ADWR designated the Hualapai Valley Irrigation Non-Expansion Area on December 19, 2022. New irrigated acres are restricted, and irrigation grandfathered-right holders report annual water use.',
    mitigationNote: 'INA rules limit expansion of irrigated acreage. They are administered by ADWR AMA staff.',
  },
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function fetchJson(url, { timeoutMs = 120000, retries = 3 } = {}) {
  let last
  for (let i = 0; i < retries; i++) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json,application/geo+json,*/*' },
        signal: ctrl.signal,
      })
      if (!res.ok) throw new Error(`${res.status} ${url}`)
      return JSON.parse(await res.text())
    } catch (err) {
      last = err
      await sleep(500 * (i + 1) * (i + 1))
    } finally {
      clearTimeout(timer)
    }
  }
  throw last
}

function queryUrl(layer, params) {
  const q = new URLSearchParams({ f: 'geojson', outSR: '4326', returnGeometry: 'true', ...params })
  return `${layer}/query?${q}`
}

export async function fetchLayer(layer, outFields, where = '1=1') {
  const payload = await fetchJson(queryUrl(layer, { where, outFields, resultRecordCount: '50' }))
  if (payload?.error) throw new Error(payload.error.message || 'ArcGIS error')
  return payload.features || []
}

function roundCoord(n) {
  return Math.round(n * 1e5) / 1e5
}

function roundRing(ring) {
  if (!ring || ring.length < 4) return null
  const rounded = ring.map(([x, y]) => [roundCoord(x), roundCoord(y)])
  const first = rounded[0]
  const last = rounded[rounded.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) rounded.push([first[0], first[1]])
  return rounded.length >= 4 ? rounded : null
}

export function simplifyGeometry(geometry) {
  if (!geometry) return null
  if (geometry.type === 'Polygon') {
    const rings = geometry.coordinates.map(roundRing).filter(Boolean)
    return rings.length ? { type: 'Polygon', coordinates: rings } : null
  }
  if (geometry.type === 'MultiPolygon') {
    const polys = geometry.coordinates
      .map(poly => poly.map(roundRing).filter(Boolean))
      .filter(poly => poly.length)
    if (!polys.length) return null
    if (polys.length === 1) return { type: 'Polygon', coordinates: polys[0] }
    return { type: 'MultiPolygon', coordinates: polys }
  }
  return null
}

function walkCoords(geometry, fn) {
  if (!geometry) return
  if (geometry.type === 'Polygon') geometry.coordinates.forEach(ring => ring.forEach(fn))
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

export function areaKind(name) {
  const text = String(name || '').toUpperCase()
  if (text.includes(' INA')) return 'INA'
  if (text.includes(' AMA')) return 'AMA'
  return ''
}

export function recordFromFeature(feature) {
  const props = feature.properties || feature.attributes || {}
  const code = String(props.NAME_ABBR || '').trim().toUpperCase()
  const note = AREA_NOTES[code]
  if (!note) return null
  const geometry = simplifyGeometry(feature.geometry)
  if (!geometry) return null
  const centroid = centroidOf(geometry)
  if (!centroid) return null
  return {
    id: `az-adwr-${note.kindLabel.toLowerCase()}-${code.toLowerCase()}`,
    state: 'AZ',
    basin: code,
    title: note.title,
    kind: 'critical_groundwater_area',
    status: 'active',
    priorityCutoff: null,
    effectiveDate: note.effectiveDate,
    callingRight: `ADWR ${note.kindLabel}`,
    affectedSummary: note.affectedSummary,
    mitigationNote: note.mitigationNote,
    agency: 'Arizona Department of Water Resources',
    sourceUrl: note.sourceUrl,
    waterRightIds: [],
    geometry,
    centroid,
  }
}

export function validateDataset(dataset) {
  const errors = []
  if (dataset.version !== 1) errors.push('version must be 1')
  if (dataset.state !== 'AZ') errors.push('state must be AZ')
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
    if (rec.effectiveDate && !/^\d{4}-\d{2}-\d{2}$/.test(rec.effectiveDate)) errors.push(`${rec.id} effectiveDate`)
  }
  return errors
}

async function main() {
  const features = await fetchLayer(AMA_LAYER, 'BASIN_NAME,NAME_ABBR,BASIN_NAME_GWSI')
  const records = features.map(recordFromFeature).filter(Boolean)
  records.sort((a, b) => a.id.localeCompare(b.id))
  const dataset = {
    version: 1,
    state: 'AZ',
    generatedAt: new Date().toISOString(),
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
  console.log('wrote', OUT)
  console.log('bytes', Buffer.byteLength(body))
  console.log('records', records.length)
  if (Buffer.byteLength(body) > MAX_BYTES) throw new Error(`dataset is ${Buffer.byteLength(body)} bytes; limit is ${MAX_BYTES}`)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().catch(err => {
    console.error(err)
    process.exit(1)
  })
}
