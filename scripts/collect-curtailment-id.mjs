#!/usr/bin/env node
/**
 * Collect official Idaho Department of Water Resources curtailment orders,
 * conjunctive-management delivery calls, ESPA / GWMA / CGWA boundaries, and
 * mitigation safe-harbor groundwater districts for the public land-records map.
 *
 * Every record is built from a live IDWR page, PDF, or ArcGIS layer. Dates,
 * priority cutoffs, and polygons are copied from those sources; nothing is
 * inferred when the official text is silent.
 *
 *   node scripts/collect-curtailment-id.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public', 'data', 'curtailment-id.json')
const UA = 'LandRecords-ETL/1.0 (public records extract)'
const MAX_BYTES = 2 * 1024 * 1024
const OFFSET = 0.001
const PRECISION = 5

export const KINDS = ['curtailment_order', 'priority_call', 'mitigation_zone', 'critical_groundwater_area']
export const STATUSES = ['active', 'stayed', 'seasonal', 'historical']

const GIS = {
  cgwa: 'https://gis.idwr.idaho.gov/hosting/rest/services/regulatory/CriticalGroundwaterAreas/FeatureServer/0',
  gwma: 'https://gis.idwr.idaho.gov/hosting/rest/services/regulatory/GroundwaterManagementAreas/FeatureServer/0',
  acgws: 'https://gis.idwr.idaho.gov/hosting/rest/services/Modeling/EspaACGWSBoundary/FeatureServer/0',
  gwd: 'https://gis.idwr.idaho.gov/hosting/rest/services/regulatory/GroundwaterDistricts/FeatureServer/0',
  wd: 'https://gis.idwr.idaho.gov/hosting/rest/services/regulatory/WaterDistricts/FeatureServer/0',
  basins: 'https://gis.idwr.idaho.gov/hosting/rest/services/Administrative/AdministrativeBasins/FeatureServer/0',
}

const PAGES = {
  legal: 'https://idwr.idaho.gov/legal-matters/',
  archived: 'https://idwr.idaho.gov/legal-matters/archived-matters/',
  curtailments: 'https://idwr.idaho.gov/legal-matters/curtailments/',
  swcSummary: 'https://idwr.idaho.gov/legal-matters/swc-delivery-call/',
  swcDocket: 'https://idwr.idaho.gov/delivery-call-action/swc-2010/',
  rangen2011: 'https://idwr.idaho.gov/delivery-call-action/rangen-2011/',
  rangen2014: 'https://idwr.idaho.gov/delivery-call-action/rangen-2014/',
  blueLakes2010: 'https://idwr.idaho.gov/delivery-call-action/blue-lakes-clear-springs-2010/',
  bigWood2015: 'https://idwr.idaho.gov/delivery-call-action/bwlwwua-2015-big-wood/',
  littleWood2015: 'https://idwr.idaho.gov/delivery-call-action/bwlwwua-2015-little-wood/',
  bigWood2017: 'https://idwr.idaho.gov/delivery-call-action/bwlwwua-2017/',
  cgwa: 'https://idwr.idaho.gov/water-resource-protection-safety/groundwater-management-overview/critical-groundwater-areas/',
  gwma: 'https://idwr.idaho.gov/water-resource-protection-safety/groundwater-management-overview/groundwater-managment-areas/',
  gwdPlan: 'https://idwr.idaho.gov/mitigation-actions/swc-gwd-2024/',
  bigLostGwd: 'https://idwr.idaho.gov/mitigation-actions/swc-blrgwd-2025/',
  acgwsBigLost: 'https://idwr.idaho.gov/admin-actions/espa-acgws-big-lost/',
  acgwsLittleLost: 'https://idwr.idaho.gov/admin-actions/espa-acgws-little-lost/',
  acgwsRaft: 'https://idwr.idaho.gov/admin-actions/espa-acgws-raft/',
  basin37: 'https://idwr.idaho.gov/admin-actions/basin-37-administrative-proceeding/',
  wd34: 'https://idwr.idaho.gov/admin-actions/wd34-rotation/',
  bigLostCgwaPetition: 'https://idwr.idaho.gov/admin-actions/big-lost-river-basin-petition-for-critical-groundwater-area/',
  bigWoodMoratorium: 'https://idwr.idaho.gov/admin-actions/big-wood-river-ground-water-management-area-moratorium/',
}

const MONTHS = {
  january: '01', february: '02', march: '03', april: '04', may: '05', june: '06',
  july: '07', august: '08', september: '09', october: '10', november: '11', december: '12',
}

const GWMA_GIS_ALIASES = {
  'banbury hot springs': ['banbury hot springs'],
  'bear river': ['bear river'],
  'big wood river': ['big wood river'],
  'boise front': ['boise front'],
  'grand view bruneau': ['bruneau grandview', 'grand view bruneau', 'bruneau grand view'],
  'eastern snake plain aquifer espa': ['eastern snake plain aquifer'],
  'eastern snake plain aquifer': ['eastern snake plain aquifer'],
  'lewiston plateau': ['lewiston plateau'],
  'malad valley': ['malad valley'],
  'mountain home': ['mountain home'],
  'rathdrum prairie': ['rathdrum prairie'],
  'southeast boise': ['southeast boise'],
  'twin falls': ['twin falls'],
}

export function decodeHtml(value) {
  return String(value || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&ndash;|&mdash;/gi, '-')
    .replace(/&rsquo;|&lsquo;|&#8217;|&#8216;/gi, "'")
    .replace(/&ldquo;|&rdquo;|&#8220;|&#8221;/gi, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function slug(value) {
  return decodeHtml(value)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function parseMonthDayYear(text) {
  const match = String(text || '').match(
    /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})\b/i,
  )
  if (!match) return null
  const month = MONTHS[match[1].toLowerCase()]
  const day = String(match[2]).padStart(2, '0')
  return `${match[3]}-${month}-${day}`
}

export function parsePriorityCutoff(text) {
  const match = String(text || '').match(
    /junior to\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})/i,
  )
  if (!match) return null
  return parseMonthDayYear(`${match[1]} ${match[2]}, ${match[3]}`)
}

export function parsePriorityCutoffs(text) {
  const dates = []
  const re = /junior to\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})/gi
  let match
  while ((match = re.exec(String(text || '')))) {
    const date = parseMonthDayYear(`${match[1]} ${match[2]}, ${match[3]}`)
    if (date && !dates.includes(date)) dates.push(date)
  }
  return dates
}

export function parseUrlDate(url) {
  const value = String(url || '')
  const ymd = value.match(/(?:^|[^\d])((?:19|20)\d{2})(\d{2})(\d{2})(?:[^\d]|$)/)
  if (ymd) {
    const month = Number(ymd[2])
    const day = Number(ymd[3])
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`
  }
  const mdy = value.match(/(?:^|[^\d])(\d{2})(\d{2})((?:19|20)\d{2})(?:[^\d]|$)/)
  if (mdy) {
    const month = Number(mdy[1])
    const day = Number(mdy[2])
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return `${mdy[3]}-${mdy[1]}-${mdy[2]}`
  }
  return null
}

export function officialUrl(href, base = 'https://idwr.idaho.gov/') {
  const raw = decodeHtml(href).replace(/&amp;/g, '&')
  if (!raw) return ''
  try {
    const url = new URL(raw, base)
    if (!/(^|\.)idwr\.idaho\.gov$/i.test(url.hostname) && !/(^|\.)idaho\.gov$/i.test(url.hostname)) return ''
    url.hash = ''
    return url.toString()
  } catch {
    return ''
  }
}

export function parseLinkedFilings(html, base = 'https://idwr.idaho.gov/') {
  const filings = []
  const re = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi
  let match
  while ((match = re.exec(html))) {
    const title = decodeHtml(match[2])
    if (!title || title.length < 8) continue
    const url = officialUrl(match[1], base)
    if (!url) continue
    const after = String(html).slice(match.index + match[0].length, match.index + match[0].length + 80)
    const tail = decodeHtml(after.split(/<a\b/i)[0])
    const titleDate = /junior to/i.test(title) ? null : parseMonthDayYear(title)
    const date = parseUrlDate(url) || parseMonthDayYear(tail) || titleDate
    filings.push({ title, date, url })
  }
  return filings
}

export function parseLegalTable(html) {
  const rows = []
  for (const row of html.match(/<tr[\s\S]*?<\/tr>/gi) || []) {
    const cells = [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(item => decodeHtml(item[1]))
    if (cells.length < 3 || cells[0] === 'Action') continue
    const href = (row.match(/href="([^"]+)"/i) || [])[1] || ''
    rows.push({
      action: cells[0],
      docket: cells[1] || '',
      title: cells[2],
      url: officialUrl(href, PAGES.legal),
    })
  }
  return rows.filter(row => row.title && row.url)
}

export function parseDesignatedAreas(html) {
  const areas = []
  const rows = html.match(/<tr[\s\S]*?<\/tr>/gi) || []
  for (const row of rows) {
    const nameMatch = row.match(/<strong>([\s\S]*?)<\/strong>/i)
    const dateMatch = row.match(/<td class="column-2">\s*([^<]+)\s*<\/td>/i)
    const rescindedMatch = row.match(/<td class="column-3">\s*([^<]+)\s*<\/td>/i)
    if (!nameMatch || !dateMatch) continue
    const name = decodeHtml(nameMatch[1])
    const designated = parseMonthDayYear(decodeHtml(dateMatch[1]))
    const rescinded = parseMonthDayYear(decodeHtml(rescindedMatch?.[1] || ''))
    if (!name || !designated || rescinded) continue
    const paragraphs = [...row.matchAll(/<p>([\s\S]*?)<\/p>/gi)].map(item => decodeHtml(item[1])).filter(Boolean)
    const orders = [...row.matchAll(/<a href="([^"]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/gi)]
      .map(item => ({ url: officialUrl(item[1], PAGES.cgwa), title: decodeHtml(item[2]) }))
      .filter(item => /order/i.test(item.title) && item.url)
    const order = pickDesignationOrder(orders, name, designated)
    areas.push({
      name,
      designated,
      summary: paragraphs.slice(0, 2).join(' '),
      orderUrl: order?.url || '',
    })
  }
  return areas
}

export function uniqueWaterRightIds(ids) {
  const seen = new Set()
  const out = []
  for (const id of ids) {
    const key = String(id).toUpperCase().replace(/^(\d{2}-)0+/, '$1')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(id)
  }
  return out
}

export function waterRightIdsFromText(text) {
  const ids = []
  const seen = new Set()
  for (const match of String(text || '').matchAll(/\b(\d{2}-\d{4,5}[A-Z]?)\b/g)) {
    const id = match[1].toUpperCase()
    if (seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  return ids
}

// Water-right IDs named in a continuing/amending order, excluding rights the order
// only mentions as rescinded (e.g. the Dec 15, 2026 continuing order recounts the
// July 24, 2026 rescission of DOE 34-10901 but does not curtail it).
// A right is dropped only when every mention of it sits in a sentence that says the
// curtailment was rescinded as to that right.
export function continuingOrderWaterRightIds(text) {
  const flat = String(text || '').replace(/\s+/g, ' ')
  const sentences = flat.split(/(?<=\.)\s+(?=[A-Z“"(])/)
  const rescindedOnly = new Map()
  for (const sentence of sentences) {
    const ids = waterRightIdsFromText(sentence)
    if (!ids.length) continue
    const rescinds = /\brescind(?:ed|s)\b[^.]{0,200}\bas to\b/i.test(sentence)
      || /\brescind(?:ed|s|ing)\s+(?:the\s+)?(?:\d{4}\s+)?curtailment\s+of\b/i.test(sentence)
    for (const id of ids) {
      rescindedOnly.set(id, (rescindedOnly.get(id) ?? true) && rescinds)
    }
  }
  return waterRightIdsFromText(flat).filter(id => !rescindedOnly.get(id))
}

export function roundCoord(value) {
  return Number(Number(value).toFixed(PRECISION))
}

function closeRing(ring) {
  if (!ring.length) return ring
  const first = ring[0]
  const last = ring[ring.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]])
  return ring
}

function simplifyRing(ring) {
  const out = []
  for (const point of ring) {
    if (!Array.isArray(point) || point.length < 2) continue
    const next = [roundCoord(point[0]), roundCoord(point[1])]
    const prev = out[out.length - 1]
    if (prev && prev[0] === next[0] && prev[1] === next[1]) continue
    out.push(next)
  }
  return closeRing(out)
}

export function normalizeGeometry(geometry) {
  if (!geometry || !geometry.type || !geometry.coordinates) return null
  if (geometry.type === 'Polygon') {
    const rings = geometry.coordinates.map(simplifyRing).filter(ring => ring.length >= 4)
    if (!rings.length) return null
    return { type: 'Polygon', coordinates: rings }
  }
  if (geometry.type === 'MultiPolygon') {
    const polys = geometry.coordinates
      .map(poly => poly.map(simplifyRing).filter(ring => ring.length >= 4))
      .filter(poly => poly.length)
    if (!polys.length) return null
    if (polys.length === 1) return { type: 'Polygon', coordinates: polys[0] }
    return { type: 'MultiPolygon', coordinates: polys }
  }
  if (geometry.type === 'Point') {
    return { type: 'Point', coordinates: [roundCoord(geometry.coordinates[0]), roundCoord(geometry.coordinates[1])] }
  }
  return null
}

function ringCentroid(ring) {
  let area = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x1, y1] = ring[i]
    const [x2, y2] = ring[i + 1]
    const cross = x1 * y2 - x2 * y1
    area += cross
    cx += (x1 + x2) * cross
    cy += (y1 + y2) * cross
  }
  if (!area) {
    const xs = ring.map(pt => pt[0])
    const ys = ring.map(pt => pt[1])
    return [roundCoord(xs.reduce((a, b) => a + b, 0) / xs.length), roundCoord(ys.reduce((a, b) => a + b, 0) / ys.length)]
  }
  return [roundCoord(cx / (3 * area)), roundCoord(cy / (3 * area))]
}

export function geometryCentroid(geometry) {
  if (!geometry) return null
  if (geometry.type === 'Point') return geometry.coordinates
  if (geometry.type === 'Polygon') return ringCentroid(geometry.coordinates[0])
  if (geometry.type === 'MultiPolygon') {
    let best = geometry.coordinates[0]
    let bestLen = 0
    for (const poly of geometry.coordinates) {
      if ((poly[0] || []).length > bestLen) {
        best = poly
        bestLen = poly[0].length
      }
    }
    return ringCentroid(best[0])
  }
  return null
}

export function normalizeName(value) {
  return decodeHtml(value)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|gwma|cgwa|ground water|groundwater|area|district)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function firstSentences(text, count = 2) {
  const clean = decodeHtml(text)
    .replace(/\bFINAL ORDER[\s\S]{0,80}?Page\s+\d+\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const parts = clean.split(/(?<=\.)\s+/).filter(Boolean)
  return parts.slice(0, count).join(' ')
}

function pickDesignationOrder(orders, areaName, designated) {
  const shortName = areaName.replace(/^Oakley Fan:\s*/i, '')
  const ranked = orders.map(order => {
    let score = 0
    if (/recommend/i.test(order.title)) score -= 5
    if (/moratorium/i.test(order.title)) score -= 4
    if (/designat|creating|\bcreate\b/i.test(order.title)) score += 5
    if (/establish/i.test(order.title) && !/moratorium/i.test(order.title)) score += 4
    if (new RegExp(shortName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(order.title)) score += 6
    if (parseUrlDate(order.url) === designated) score += 8
    if (/^final order/i.test(order.title)) score += 2
    return { order, score }
  }).sort((a, b) => b.score - a.score || a.order.title.localeCompare(b.order.title))
  return ranked[0]?.order
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/json,*/*' } })
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status}`)
  return res.text()
}

async function fetchBuffer(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } })
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status}`)
  return res.json()
}

function pdfText(buffer) {
  const tmp = path.join('/tmp', `idwr-curtailment-${process.pid}-${Math.random().toString(16).slice(2)}.pdf`)
  fs.writeFileSync(tmp, buffer)
  try {
    const result = spawnSync('pdftotext', ['-layout', tmp, '-'], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 })
    if (result.status !== 0) throw new Error(result.stderr || 'pdftotext failed')
    return result.stdout || ''
  } finally {
    fs.unlinkSync(tmp)
  }
}

async function fetchPdfText(url) {
  return pdfText(await fetchBuffer(url))
}

async function queryGeojson(layerUrl, where = '1=1') {
  const features = []
  let offset = 0
  for (;;) {
    const params = new URLSearchParams({
      where,
      outFields: '*',
      returnGeometry: 'true',
      outSR: '4326',
      f: 'geojson',
      geometryPrecision: String(PRECISION),
      maxAllowableOffset: String(OFFSET),
      resultOffset: String(offset),
      resultRecordCount: '2000',
    })
    const payload = await fetchJson(`${layerUrl}/query?${params}`)
    const batch = payload.features || []
    features.push(...batch)
    if (!payload.exceededTransferLimit && batch.length < 2000) break
    if (!batch.length) break
    offset += batch.length
  }
  return features
}

function record(partial) {
  const geometry = normalizeGeometry(partial.geometry)
  const centroid = geometryCentroid(geometry)
  if (!geometry || !centroid) throw new Error(`Missing geometry for ${partial.id}`)
  if (!partial.sourceUrl || !/^https:\/\/([a-z0-9.-]+\.)?idaho\.gov\//i.test(partial.sourceUrl)) {
    throw new Error(`Non-official sourceUrl for ${partial.id}: ${partial.sourceUrl}`)
  }
  return {
    id: partial.id,
    state: 'ID',
    basin: partial.basin,
    title: partial.title,
    kind: partial.kind,
    status: partial.status,
    priorityCutoff: partial.priorityCutoff ?? null,
    effectiveDate: partial.effectiveDate ?? null,
    callingRight: partial.callingRight ?? null,
    affectedSummary: partial.affectedSummary,
    mitigationNote: partial.mitigationNote ?? null,
    agency: 'IDWR',
    sourceUrl: partial.sourceUrl,
    waterRightIds: partial.waterRightIds || [],
    geometry,
    centroid,
  }
}

function findFeature(features, predicate) {
  return features.find(feature => predicate(feature.properties || feature.attributes || {}))
}

function featureGeom(feature) {
  return feature?.geometry || null
}

function latestFiling(filings, pattern) {
  return filings
    .filter(item => pattern.test(item.title) && item.date)
    .sort((a, b) => b.date.localeCompare(a.date) || b.title.localeCompare(a.title))[0] || null
}

function namedDistrictsFromPlan(text) {
  const names = []
  const collapsed = decodeHtml(text).replace(/\s+/g, ' ')
  const block = collapsed.match(/and\s+(.{20,800}?)\s+\(collectively,\s+the\s+[“"]Districts[”"]\)/i)
  const source = block ? block[1] : collapsed
  for (const match of source.matchAll(/([A-Z][A-Za-z'’.\-]+(?:\s+[A-Z][A-Za-z'’.\-]+){0,6}\s+Ground Water District)/g)) {
    const name = match[1].replace(/\s+/g, ' ').trim()
    if (!names.includes(name)) names.push(name)
  }
  return names
}

function compactName(value) {
  return normalizeName(value).replace(/\s+/g, '')
}

function matchGwdFeature(features, districtName) {
  const want = compactName(districtName)
  const named = features.map(feature => {
    const props = feature.properties || {}
    return { feature, names: [props.NAME, props.DisName].map(compactName).filter(Boolean) }
  })
  const exact = named.find(item => item.names.some(name => name === want))
  if (exact) return exact.feature
  const partial = named.filter(item => item.names.some(name => name.includes(want) || want.includes(name)))
  return partial.length === 1 ? partial[0].feature : undefined
}

function matchGwmaFeatures(features, areaName) {
  const key = normalizeName(areaName)
  const aliases = GWMA_GIS_ALIASES[key] || [key]
  return features.filter(feature => {
    const props = feature.properties || {}
    const names = [props.NAME, props.DisName].map(normalizeName)
    return names.some(name => aliases.some(alias => name === alias || name.startsWith(alias)))
  })
}

function matchCgwaFeature(features, areaName) {
  const want = normalizeName(areaName.replace(/^Oakley Fan:\s*/i, ''))
  return features.find(feature => normalizeName((feature.properties || {}).NAME) === want)
}

async function collect() {
  const sources = [
    { name: 'Idaho Department of Water Resources (IDWR)', url: 'https://idwr.idaho.gov/' },
    { name: 'IDWR legal matters', url: PAGES.legal },
    { name: 'IDWR Surface Water Coalition delivery call docket CM-DC-2010-001', url: PAGES.swcDocket },
    { name: 'IDWR curtailment notices and orders', url: PAGES.curtailments },
    { name: 'IDWR critical groundwater areas', url: PAGES.cgwa },
    { name: 'IDWR groundwater management areas', url: PAGES.gwma },
    { name: 'IDWR ESPA Area of Common Ground Water Supply GIS', url: GIS.acgws },
    { name: 'IDWR Critical Groundwater Areas GIS', url: GIS.cgwa },
    { name: 'IDWR Groundwater Management Areas GIS', url: GIS.gwma },
    { name: 'IDWR Groundwater Districts GIS', url: GIS.gwd },
    { name: 'IDWR Water Districts GIS', url: GIS.wd },
    { name: 'IDWR Administrative Basins GIS', url: GIS.basins },
  ]

  const [
    legalHtml,
    archivedHtml,
    curtailHtml,
    swcSummaryHtml,
    swcDocketHtml,
    rangen2011Html,
    rangen2014Html,
    blueLakesHtml,
    bigWood2015Html,
    littleWood2015Html,
    bigWood2017Html,
    cgwaHtml,
    gwmaHtml,
    gwdPlanHtml,
    bigLostGwdHtml,
    acgwsBigLostHtml,
    acgwsLittleLostHtml,
    acgwsRaftHtml,
    basin37Html,
    wd34Html,
    bigLostPetitionHtml,
    moratoriumHtml,
    cgwaFeatures,
    gwmaFeatures,
    acgwsFeatures,
    gwdFeatures,
    wd34Features,
    wd33Features,
    wd37Features,
    wd43Features,
    basin34Features,
    basin33Features,
    basin37Features,
    basin43Features,
  ] = await Promise.all([
    fetchText(PAGES.legal),
    fetchText(PAGES.archived),
    fetchText(PAGES.curtailments),
    fetchText(PAGES.swcSummary),
    fetchText(PAGES.swcDocket),
    fetchText(PAGES.rangen2011),
    fetchText(PAGES.rangen2014),
    fetchText(PAGES.blueLakes2010),
    fetchText(PAGES.bigWood2015),
    fetchText(PAGES.littleWood2015),
    fetchText(PAGES.bigWood2017),
    fetchText(PAGES.cgwa),
    fetchText(PAGES.gwma),
    fetchText(PAGES.gwdPlan),
    fetchText(PAGES.bigLostGwd),
    fetchText(PAGES.acgwsBigLost),
    fetchText(PAGES.acgwsLittleLost),
    fetchText(PAGES.acgwsRaft),
    fetchText(PAGES.basin37),
    fetchText(PAGES.wd34),
    fetchText(PAGES.bigLostCgwaPetition),
    fetchText(PAGES.bigWoodMoratorium),
    queryGeojson(GIS.cgwa),
    queryGeojson(GIS.gwma),
    queryGeojson(GIS.acgws),
    queryGeojson(GIS.gwd),
    queryGeojson(GIS.wd, "DISTRICT = '34'"),
    queryGeojson(GIS.wd, "DISTRICT = '33'"),
    queryGeojson(GIS.wd, "DISTRICT = '37'"),
    queryGeojson(GIS.wd, "DISTRICT = '43'"),
    queryGeojson(GIS.basins, 'BasinNumber = 34'),
    queryGeojson(GIS.basins, 'BasinNumber = 33'),
    queryGeojson(GIS.basins, 'BasinNumber = 37'),
    queryGeojson(GIS.basins, 'BasinNumber = 43'),
  ])

  const records = []
  const acgwsGeom = featureGeom(acgwsFeatures[0])
  const wd34Geom = featureGeom(wd34Features[0])
  const wd33Geom = featureGeom(wd33Features[0])
  const wd37Geom = featureGeom(wd37Features[0])
  const wd43Geom = featureGeom(wd43Features[0])
  const basin34Geom = featureGeom(basin34Features[0])
  const basin33Geom = featureGeom(basin33Features[0])
  const basin37Geom = featureGeom(basin37Features[0])
  const basin43Geom = featureGeom(basin43Features[0])
  if (!acgwsGeom) throw new Error('ESPA ACGWS GIS layer returned no geometry')

  const swcFilings = parseLinkedFilings(swcDocketHtml, PAGES.swcDocket)
  const curtailFilings = parseLinkedFilings(curtailHtml, PAGES.curtailments)
  const activeLegal = parseLegalTable(legalHtml)
  const archivedLegal = parseLegalTable(archivedHtml)

  const continuing = latestFiling(swcFilings, /^(?:final order|order)\b.*\bcontinuing\b.+\bcurtailment order/i)
  const currentCurtail = latestFiling(swcFilings, /^final order curtailing ground water rights junior to/i)
  const currentOrder = continuing && currentCurtail && continuing.date >= currentCurtail.date ? continuing : currentCurtail
  if (!currentCurtail || !currentOrder) throw new Error('SWC docket did not list a current curtailment order')

  const curtailPdf = currentCurtail.url.endsWith('.pdf') ? await fetchPdfText(currentCurtail.url) : ''
  const currentPdf = currentOrder.url === currentCurtail.url
    ? curtailPdf
    : (currentOrder.url.endsWith('.pdf') ? await fetchPdfText(currentOrder.url) : '')
  const currentCutoff = parsePriorityCutoff(currentCurtail.title) || parsePriorityCutoff(curtailPdf) || parsePriorityCutoff(currentPdf)
  const currentActive = /remains in full force and effect/i.test(currentPdf)
    || /shall remain curtailed/i.test(currentPdf)
    || /shall continue to be curtailed/i.test(swcSummaryHtml)
  const mitigatedSafeHarbor = /approved mitigation plan/i.test(`${curtailPdf} ${currentPdf} ${swcSummaryHtml}`)
  const namedRights = continuingOrderWaterRightIds(currentPdf).filter(id => /^(34|35|36)-/.test(id)).slice(0, 12)

  records.push(record({
    id: 'id-idwr-swc-delivery-call-cm-dc-2010-001',
    basin: 'ESPA / Snake River',
    title: 'Surface Water Coalition delivery call',
    kind: 'priority_call',
    status: activeLegal.some(row => row.docket === 'CM-DC-2010-001') ? 'active' : 'historical',
    priorityCutoff: currentCutoff,
    effectiveDate: currentOrder.date,
    callingRight: 'Surface Water Coalition',
    affectedSummary: firstSentences(
      `IDWR lists Docket CM-DC-2010-001 as an active Surface Water Coalition delivery call. ${
        currentCutoff
          ? `The current curtailment cutoff published on the docket is junior to ${currentCutoff}.`
          : 'See the docket for the current curtailment cutoff.'
      }`,
    ),
    mitigationNote: mitigatedSafeHarbor
      ? 'Junior groundwater users covered by an approved mitigation plan are not curtailed while that plan remains in effect.'
      : null,
    sourceUrl: PAGES.swcDocket,
    waterRightIds: namedRights,
    geometry: acgwsGeom,
  }))

  records.push(record({
    id: `id-idwr-swc-curtailment-${currentCurtail.date}`,
    basin: 'ESPA ACGWS',
    title: currentCurtail.title,
    kind: 'curtailment_order',
    status: currentActive ? 'active' : 'seasonal',
    priorityCutoff: currentCutoff,
    effectiveDate: currentCurtail.date,
    callingRight: 'Surface Water Coalition',
    affectedSummary: firstSentences(
      curtailPdf.match(/IT IS HEREBY ORDERED[\s\S]{0,700}/i)?.[0]
        || `IDWR posted ${currentCurtail.title} on the SWC delivery-call docket.`,
    ),
    mitigationNote: /approved mitigation plan/i.test(curtailPdf)
      ? 'Holders who are mitigating under an approved mitigation plan are excluded from curtailment under this order.'
      : null,
    sourceUrl: currentCurtail.url,
    waterRightIds: waterRightIdsFromText(curtailPdf).filter(id => /^(34|35|36)-/.test(id)).slice(0, 12),
    geometry: acgwsGeom,
  }))

  if (continuing && continuing.url !== currentCurtail.url) {
    records.push(record({
      id: `id-idwr-swc-curtailment-continuing-${continuing.date}`,
      basin: 'ESPA ACGWS',
      title: continuing.title,
      kind: 'curtailment_order',
      status: currentActive ? 'active' : 'seasonal',
      priorityCutoff: currentCutoff,
      effectiveDate: continuing.date,
      callingRight: 'Surface Water Coalition',
      affectedSummary: firstSentences(
        currentPdf.match(/IT IS HEREBY ORDERED[\s\S]{0,700}/i)?.[0]
          || `IDWR posted ${continuing.title} on the SWC delivery-call docket.`,
      ),
      mitigationNote: /approved mitigation plan/i.test(currentPdf)
        ? 'The continuing order keeps the curtailment in effect unless the right is mitigating under an approved mitigation plan.'
        : null,
      sourceUrl: continuing.url,
      waterRightIds: namedRights,
      geometry: acgwsGeom,
    }))
  }

  const recentCurtailments = swcFilings
    .filter(item => /final order curtailing ground water rights junior to/i.test(item.title) && item.date && item.date >= '2024-01-01')
    .sort((a, b) => b.date.localeCompare(a.date))
  for (const filing of recentCurtailments) {
    if (filing.url === currentCurtail.url) continue
    const cutoff = parsePriorityCutoff(filing.title)
    records.push(record({
      id: `id-idwr-swc-curtailment-${filing.date}-${slug(cutoff || filing.title).slice(0, 40)}`,
      basin: 'ESPA ACGWS',
      title: filing.title.replace(/[—-]\s*[A-Z][a-z]+ \d{1,2}, \d{4}$/, '').trim(),
      kind: 'curtailment_order',
      status: filing.date.slice(0, 4) === currentOrder.date?.slice(0, 4) ? 'seasonal' : 'historical',
      priorityCutoff: cutoff,
      effectiveDate: filing.date,
      callingRight: 'Surface Water Coalition',
      affectedSummary: `IDWR posted ${filing.title} in the Surface Water Coalition delivery-call docket.`,
      mitigationNote: 'The order curtails listed junior groundwater rights unless the holder is covered by an approved mitigation plan or IDWR later modifies the order.',
      sourceUrl: filing.url,
      waterRightIds: [],
      geometry: acgwsGeom,
    }))
  }

  const phasing = latestFiling(swcFilings, /phasing in administration/i)
  if (phasing) {
    const phasingText = phasing.url.endsWith('.pdf') ? await fetchPdfText(phasing.url) : ''
    const phaseDate = parseMonthDayYear((phasingText.match(/April 1, 2027/) || [])[0] || '') || null
    const phaseRights = waterRightIdsFromText(phasingText)
    records.push(record({
      id: 'id-idwr-swc-phasing-newly-included-acgws-2026',
      basin: 'ESPA ACGWS tributaries',
      title: 'Phased administration of groundwater rights newly included in the ESPA ACGWS',
      kind: 'curtailment_order',
      status: 'stayed',
      priorityCutoff: currentCutoff,
      effectiveDate: phasing.date,
      callingRight: 'Surface Water Coalition',
      affectedSummary: firstSentences(
        phasingText.match(/IT IS HEREBY ORDERED[\s\S]{0,500}/i)?.[0]
          || 'IDWR ordered that groundwater rights newly included in the ESPA ACGWS will not be subject to administration in the SWC delivery call sooner than the date stated in the phasing order.',
      ),
      mitigationNote: phaseDate
        ? `The phasing order states these newly included rights will not be subject to administration sooner than ${phaseDate}.`
        : null,
      sourceUrl: phasing.url,
      waterRightIds: phaseRights.slice(0, 40),
      geometry: acgwsGeom,
    }))
  }

  const doeRescind = latestFiling(swcFilings, /rescinding 2026 curtailment of DOE water right/i)
  if (doeRescind) {
    const doeText = doeRescind.url.endsWith('.pdf') ? await fetchPdfText(doeRescind.url) : doeRescind.title
    records.push(record({
      id: 'id-idwr-wd34-doe-34-10901-curtailment-rescinded',
      basin: 'Water District 34 / Basin 34 Big Lost River',
      title: 'Rescission of 2026 curtailment of DOE water right 34-10901',
      kind: 'curtailment_order',
      status: 'historical',
      priorityCutoff: currentCutoff,
      effectiveDate: doeRescind.date,
      callingRight: 'Surface Water Coalition',
      affectedSummary: firstSentences(
        doeText.match(/IT IS HEREBY ORDERED[\s\S]{0,500}/i)?.[0]
          || doeRescind.title,
      ),
      mitigationNote: /remain(?:ed|s) in (?:full force and )?effect/i.test(doeText)
        ? 'The rescission order states the curtailment otherwise remained in effect.'
        : null,
      sourceUrl: doeRescind.url,
      waterRightIds: ['34-10901'],
      geometry: wd34Geom || basin34Geom,
    }))
  }

  records.push(record({
    id: 'id-idwr-espa-acgws-boundary',
    basin: 'ESPA ACGWS',
    title: 'Eastern Snake Plain Aquifer Area of Common Ground Water Supply',
    kind: 'priority_call',
    status: 'active',
    priorityCutoff: currentCutoff,
    effectiveDate: latestFiling(parseLinkedFilings(acgwsBigLostHtml, PAGES.acgwsBigLost), /order expanding the espa acgws/i)?.date || null,
    callingRight: 'Surface Water Coalition',
    affectedSummary: 'IDWR publishes the ESPA ACGWS as the administrative boundary used to administer groundwater rights in the Surface Water Coalition delivery call.',
    mitigationNote: 'Groundwater rights inside this boundary are subject to SWC conjunctive administration unless a later IDWR order phases them in or an approved mitigation plan covers them.',
    sourceUrl: GIS.acgws,
    waterRightIds: [],
    geometry: acgwsGeom,
  }))

  const expansions = [
    {
      id: 'id-idwr-acgws-expansion-big-lost',
      basin: 'Basin 34 Big Lost River',
      title: 'ESPA ACGWS expansion: Big Lost River tributary basin',
      html: acgwsBigLostHtml,
      page: PAGES.acgwsBigLost,
      geom: basin34Geom || wd34Geom,
    },
    {
      id: 'id-idwr-acgws-expansion-little-lost',
      basin: 'Basin 33 Little Lost River',
      title: 'ESPA ACGWS expansion: Little Lost River tributary basin',
      html: acgwsLittleLostHtml,
      page: PAGES.acgwsLittleLost,
      geom: basin33Geom || wd33Geom,
    },
    {
      id: 'id-idwr-acgws-expansion-raft',
      basin: 'Basin 43 Raft River',
      title: 'ESPA ACGWS expansion: Raft River tributary basin',
      html: acgwsRaftHtml,
      page: PAGES.acgwsRaft,
      geom: basin43Geom || wd43Geom,
    },
  ]
  for (const item of expansions) {
    const filings = parseLinkedFilings(item.html, item.page)
    const order = latestFiling(filings, /order expanding the espa acgws/i) || filings.find(row => /order expanding/i.test(row.title))
    const date = order?.date || null
    records.push(record({
      id: item.id,
      basin: item.basin,
      title: item.title,
      kind: 'priority_call',
      status: 'active',
      priorityCutoff: currentCutoff,
      effectiveDate: date,
      callingRight: 'Surface Water Coalition',
      affectedSummary: firstSentences(
        `${item.title}. IDWR posted the expansion order on the official administrative-action page. Newly included groundwater rights are subject to the SWC delivery call except where a later phasing order delays administration.`,
      ),
      mitigationNote: phasing
        ? `IDWR posted a ${phasing.date} order phasing in administration of groundwater rights newly included in the ESPA ACGWS.`
        : null,
      sourceUrl: order?.url || item.page,
      waterRightIds: [],
      geometry: item.geom,
    }))
  }

  records.push(record({
    id: 'id-idwr-wd34-big-lost-swc-administration',
    basin: 'Water District 34 / Basin 34 Big Lost River',
    title: 'Water District 34 Big Lost River groundwater administration under the SWC call',
    kind: 'priority_call',
    status: 'active',
    priorityCutoff: currentCutoff,
    effectiveDate: currentOrder.date,
    callingRight: 'Surface Water Coalition',
    affectedSummary: 'Water District 34 covers the Big Lost River drainage. IDWR brought Big Lost groundwater into the ESPA ACGWS and administers junior groundwater rights there in the Surface Water Coalition delivery call, subject to the published phasing and mitigation orders.',
    mitigationNote: 'IDWR approved a first addendum allowing the Big Lost River, Upper Big Lost River, and Little Lost River groundwater districts to join the 2024 stipulated mitigation plan.',
    sourceUrl: PAGES.acgwsBigLost,
    waterRightIds: ['34-10901'],
    geometry: wd34Geom || basin34Geom,
  }))

  const wd34Measure = latestFiling(curtailFilings, /curtailment order in the matter of requiring measuring devices for groundwater diversions in water districts 31, 34/i)
    || curtailFilings.find(item => /water districts 31, 34/i.test(item.title))
  if (wd34Measure) {
    records.push(record({
      id: 'id-idwr-wd34-measurement-curtailment-2018',
      basin: 'Water District 34 / Basin 34 Big Lost River',
      title: '2018 measuring-device curtailment covering Water District 34',
      kind: 'curtailment_order',
      status: 'historical',
      priorityCutoff: null,
      effectiveDate: wd34Measure.date || parseMonthDayYear(wd34Measure.title),
      callingRight: null,
      affectedSummary: 'IDWR posted a 2018 curtailment order for groundwater diversions in Water Districts 31, 34, 100, 110, 120, 130, and 140 that lacked required measuring devices.',
      mitigationNote: null,
      sourceUrl: wd34Measure.url,
      waterRightIds: [],
      geometry: wd34Geom || basin34Geom,
    }))
  }

  const petitionFilings = parseLinkedFilings(bigLostPetitionHtml, PAGES.bigLostCgwaPetition)
  const petitionDismiss = latestFiling(petitionFilings, /dismissing contested case/i)
  records.push(record({
    id: 'id-idwr-basin34-cgwa-petition-dismissed',
    basin: 'Basin 34 Big Lost River',
    title: 'Big Lost River Basin petition for a critical groundwater area',
    kind: 'critical_groundwater_area',
    status: 'historical',
    priorityCutoff: null,
    effectiveDate: petitionDismiss?.date || null,
    callingRight: null,
    affectedSummary: 'IDWR docket P-CGWA-2016-001 considered a petition to designate the Big Lost River Basin as a critical groundwater area. The contested case was dismissed after the petitions were withdrawn.',
    mitigationNote: null,
    sourceUrl: petitionDismiss?.url || PAGES.bigLostCgwaPetition,
    waterRightIds: [],
    geometry: basin34Geom || wd34Geom,
  }))

  const rangen2011Filings = parseLinkedFilings(rangen2011Html, PAGES.rangen2011)
  const rangenReaffirm = latestFiling(rangen2011Filings, /reaffirming curtailment/i)
    || curtailFilings.find(item => /reaffirming curtailment of ground water rights junior to july 13, 1962/i.test(item.title))
  const rangen2011Active = activeLegal.some(row => row.docket === 'CM-DC-2011-004')
  const rangenCutoff = parsePriorityCutoff(rangen2011Html) || parsePriorityCutoff(rangenReaffirm?.title || '') || parsePriorityCutoff(curtailHtml)
  const rangenPdf = rangenReaffirm?.url?.endsWith('.pdf') ? await fetchPdfText(rangenReaffirm.url) : ''
  records.push(record({
    id: 'id-idwr-rangen-2011-delivery-call',
    basin: 'ESPA / Thousand Springs',
    title: 'Rangen 2011 delivery call',
    kind: 'priority_call',
    status: rangen2011Active ? 'active' : 'historical',
    priorityCutoff: rangenCutoff,
    effectiveDate: rangenReaffirm?.date || null,
    callingRight: 'Rangen, Inc.',
    affectedSummary: `IDWR lists the Rangen 2011 delivery call as an active conjunctive-management docket.${
      rangenCutoff ? ` Curtailment applies to groundwater rights junior to ${rangenCutoff} that are not included in a mitigation plan.` : ''
    }`,
    mitigationNote: 'Curtailment applies to junior groundwater rights that are not included in an approved mitigation plan.',
    sourceUrl: rangenReaffirm?.url || PAGES.rangen2011,
    waterRightIds: waterRightIdsFromText(rangenPdf).filter(id => /^(36|37)-/.test(id)).slice(0, 12),
    geometry: acgwsGeom,
  }))
  if (rangenReaffirm) {
    records.push(record({
      id: 'id-idwr-rangen-2020-curtailment-reaffirmation',
      basin: 'ESPA / Thousand Springs',
      title: rangenCutoff
        ? `Rangen order reaffirming curtailment junior to ${rangenCutoff}`
        : 'Rangen order reaffirming curtailment',
      kind: 'curtailment_order',
      status: rangen2011Active ? 'active' : 'historical',
      priorityCutoff: rangenCutoff,
      effectiveDate: rangenReaffirm.date,
      callingRight: 'Rangen, Inc.',
      affectedSummary: rangenCutoff
        ? `IDWR reaffirmed curtailment of groundwater rights junior to ${rangenCutoff} that were not included in a mitigation plan in the Rangen 2011 delivery call.`
        : 'IDWR reaffirmed curtailment of junior groundwater rights that were not included in a mitigation plan in the Rangen 2011 delivery call.',
      mitigationNote: 'Water District 130 and Water District 140 notices accompanied the 2020 reaffirmation.',
      sourceUrl: rangenReaffirm.url,
      waterRightIds: [],
      geometry: acgwsGeom,
    }))
  }

  const rangen2014Active = activeLegal.some(row => row.docket === 'CM-DC-2014-004')
  const rangen2014Filings = parseLinkedFilings(rangen2014Html, PAGES.rangen2014)
  const rangen2014Order = rangen2014Filings
    .filter(item => /petition for delivery call/i.test(item.title) && !/withdraw/i.test(item.title) && item.date)
    .sort((a, b) => a.date.localeCompare(b.date))[0] || null
  records.push(record({
    id: 'id-idwr-rangen-2014-delivery-call',
    basin: 'ESPA / Thousand Springs',
    title: 'Rangen 2014 delivery call',
    kind: 'priority_call',
    status: rangen2014Active ? 'active' : 'historical',
    priorityCutoff: parsePriorityCutoff(rangen2014Html),
    effectiveDate: rangen2014Order?.date || parseMonthDayYear(rangen2014Html),
    callingRight: 'Rangen, Inc. water right 36-15501',
    affectedSummary: 'IDWR lists the Rangen 2014 delivery call, concerning water right 36-15501, among active delivery-call dockets.',
    mitigationNote: 'The docket includes approved or conditionally approved mitigation plans for cities and other groundwater users.',
    sourceUrl: PAGES.rangen2014,
    waterRightIds: ['36-15501'],
    geometry: acgwsGeom,
  }))

  const blueFilings = parseLinkedFilings(blueLakesHtml, PAGES.blueLakes2010)
  const blueAmended = latestFiling(blueFilings, /^amended final order regarding seasonal variability/i)
  const blueActive = activeLegal.some(row => /CM-DC-2010-002/.test(row.docket))
  const bluePdf = blueAmended?.url?.endsWith('.pdf') ? await fetchPdfText(blueAmended.url) : ''
  const blueCutoffs = [...bluePdf.matchAll(
    /junior to\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})\s+shall be curtailed/gi,
  )].map(match => parseMonthDayYear(`${match[1]} ${match[2]}, ${match[3]}`)).filter(Boolean)
  const uniqueBlueCutoffs = [...new Set(blueCutoffs)]
  const blueCutoff = uniqueBlueCutoffs.slice().sort()[0] || parsePriorityCutoff(blueLakesHtml)
  records.push(record({
    id: 'id-idwr-blue-lakes-clear-springs-2010',
    basin: 'ESPA / Thousand Springs',
    title: 'Blue Lakes and Clear Springs 2010 delivery calls',
    kind: 'priority_call',
    status: blueActive ? 'active' : 'historical',
    priorityCutoff: blueCutoff,
    effectiveDate: blueAmended?.date || parseMonthDayYear(blueLakesHtml),
    callingRight: 'Blue Lakes Trout Farm and Clear Springs Foods',
    affectedSummary: uniqueBlueCutoffs.length
      ? `IDWR lists the Blue Lakes and Clear Springs 2010 delivery calls as active. The amended final order set phased curtailment of groundwater rights junior to ${uniqueBlueCutoffs.join(' and ')} unless an approved mitigation plan was in place.`
      : 'IDWR lists the Blue Lakes and Clear Springs 2010 delivery calls as active. The amended final order set phased curtailment of junior groundwater rights unless an approved mitigation plan was in place.',
    mitigationNote: /Southwest Irrigation District/i.test(blueLakesHtml)
      ? 'IDWR posted an order approving groundwater-district and Southwest Irrigation District mitigation for the Blue Lakes call.'
      : null,
    sourceUrl: blueAmended?.url || PAGES.blueLakes2010,
    waterRightIds: uniqueWaterRightIds(waterRightIdsFromText(bluePdf.slice(0, 1800)).filter(id => id.startsWith('36-'))),
    geometry: acgwsGeom,
  }))

  const dismissedCalls = [
    {
      id: 'id-idwr-bwlwwua-2015-big-wood',
      html: bigWood2015Html,
      page: PAGES.bigWood2015,
      title: 'Big Wood River 2015 delivery call',
      basin: 'Basin 37 Big Wood River',
      geom: wd37Geom || basin37Geom,
    },
    {
      id: 'id-idwr-bwlwwua-2015-little-wood',
      html: littleWood2015Html,
      page: PAGES.littleWood2015,
      title: 'Little Wood River 2015 delivery call',
      basin: 'Basin 37 Little Wood River',
      geom: basin37Geom || wd37Geom,
    },
    {
      id: 'id-idwr-bwlwwua-2017',
      html: bigWood2017Html,
      page: PAGES.bigWood2017,
      title: 'Big Wood and Little Wood 2017 delivery call',
      basin: 'Basin 37 Big and Little Wood',
      geom: basin37Geom || wd37Geom,
    },
  ]
  for (const call of dismissedCalls) {
    const filings = parseLinkedFilings(call.html, call.page)
    const dismiss = latestFiling(filings, /dismiss/i)
    records.push(record({
      id: call.id,
      basin: call.basin,
      title: call.title,
      kind: 'priority_call',
      status: 'historical',
      priorityCutoff: null,
      effectiveDate: dismiss?.date || parseMonthDayYear(call.html),
      callingRight: 'Big Wood & Little Wood Water Users Association',
      affectedSummary: dismiss
        ? `IDWR posted ${dismiss.title} on ${dismiss.date} for this archived delivery call.`
        : `IDWR lists this delivery call on the archived legal-matters page.`,
      mitigationNote: null,
      sourceUrl: dismiss?.url || call.page,
      waterRightIds: [],
      geometry: call.geom,
    }))
  }

  const basin37Filings = parseLinkedFilings(basin37Html, PAGES.basin37)
  const basin37Stay = latestFiling(basin37Filings, /staying curtailment/i)
  if (basin37Stay) {
    records.push(record({
      id: 'id-idwr-basin37-bellevue-triangle-curtailment-stayed',
      basin: 'Basin 37 Big Wood River',
      title: 'Basin 37 Bellevue Triangle curtailment stayed by mitigation plan',
      kind: 'curtailment_order',
      status: 'stayed',
      priorityCutoff: null,
      effectiveDate: basin37Stay.date,
      callingRight: null,
      affectedSummary: `IDWR posted ${basin37Stay.title} on ${basin37Stay.date} in the Basin 37 administrative proceeding.`,
      mitigationNote: /mitigation plan/i.test(basin37Stay.title)
        ? 'The posted order stays curtailment in connection with an approved mitigation plan.'
        : null,
      sourceUrl: basin37Stay.url,
      waterRightIds: [],
      geometry: basin37Geom || wd37Geom,
    }))
  }

  const moratoriumFilings = parseLinkedFilings(moratoriumHtml, PAGES.bigWoodMoratorium)
  const moratoriumOrder = latestFiling(moratoriumFilings, /amended order establishing moratorium|order establishing moratorium/i)
  const bigWoodGwma = matchGwmaFeatures(gwmaFeatures, 'Big Wood River')[0]
  if (moratoriumOrder && bigWoodGwma) {
    records.push(record({
      id: 'id-idwr-big-wood-gwma-moratorium',
      basin: 'Basin 37 Big Wood River',
      title: 'Big Wood River Groundwater Management Area moratorium',
      kind: 'curtailment_order',
      status: activeLegal.some(row => /Big Wood River Ground Water Management Area Moratorium/i.test(row.title)) ? 'active' : 'historical',
      priorityCutoff: null,
      effectiveDate: moratoriumOrder.date,
      callingRight: null,
      affectedSummary: 'IDWR lists the Big Wood River Groundwater Management Area moratorium as an active administrative matter. The moratorium stays processing and approval of new and pending applications to appropriate water in the Big Wood River GWMA.',
      mitigationNote: null,
      sourceUrl: moratoriumOrder.url || PAGES.bigWoodMoratorium,
      waterRightIds: [],
      geometry: featureGeom(bigWoodGwma),
    }))
  }

  const cgwaAreas = parseDesignatedAreas(cgwaHtml)
  if (cgwaAreas.length < 5) throw new Error('CGWA page parser found too few designated areas')
  for (const area of cgwaAreas) {
    const feature = matchCgwaFeature(cgwaFeatures, area.name)
    if (!feature) throw new Error(`No CGWA GIS polygon for ${area.name}`)
    records.push(record({
      id: `id-idwr-cgwa-${slug(area.name)}`,
      basin: area.name,
      title: `${area.name.replace(/^Oakley Fan:\s*/i, 'Oakley Fan ')} Critical Groundwater Area`,
      kind: 'critical_groundwater_area',
      status: 'active',
      priorityCutoff: null,
      effectiveDate: area.designated,
      callingRight: null,
      affectedSummary: firstSentences(area.summary || `${area.name} is a designated Idaho critical groundwater area.`),
      mitigationNote: /new (groundwater )?appropriations are not allowed|new appropriations of water shall not be allowed/i.test(area.summary)
        ? 'The designation order limits or prohibits new groundwater appropriations in this area.'
        : null,
      sourceUrl: area.orderUrl || PAGES.cgwa,
      waterRightIds: [],
      geometry: featureGeom(feature),
    }))
  }

  const gwmaAreas = parseDesignatedAreas(gwmaHtml)
  if (gwmaAreas.length < 8) throw new Error('GWMA page parser found too few designated areas')
  for (const area of gwmaAreas) {
    const features = matchGwmaFeatures(gwmaFeatures, area.name)
    if (!features.length) throw new Error(`No GWMA GIS polygon for ${area.name}`)
    for (const feature of features) {
      const props = feature.properties || {}
      const label = decodeHtml(props.DisName || props.NAME || area.name)
      records.push(record({
        id: `id-idwr-gwma-${slug(label)}`,
        basin: area.name,
        title: `${label} Groundwater Management Area`,
        kind: 'critical_groundwater_area',
        status: 'active',
        priorityCutoff: null,
        effectiveDate: area.designated,
        callingRight: null,
        affectedSummary: firstSentences(area.summary || `${area.name} is a designated Idaho groundwater management area.`),
        mitigationNote: 'A GWMA is approaching critical-groundwater conditions. New appropriations may be approved only after IDWR finds a sufficient supply that will not injure prior rights.',
        sourceUrl: area.orderUrl || PAGES.gwma,
        waterRightIds: [],
        geometry: featureGeom(feature),
      }))
    }
  }

  const gwdPlanFilings = parseLinkedFilings(gwdPlanHtml, PAGES.gwdPlan)
  const amendedPlan = latestFiling(gwdPlanFilings, /amended final order approving stipulated mitigation plan/i)
    || latestFiling(gwdPlanFilings, /final order approving stipulated mitigation plan/i)
  if (!amendedPlan) throw new Error('Ground Water Districts mitigation docket missing approval order')
  const planText = await fetchPdfText(amendedPlan.url)
  const planDistricts = namedDistrictsFromPlan(planText)
  if (planDistricts.length < 5) throw new Error('Could not read groundwater districts from the approved mitigation plan')

  const addendumDistricts = []
  let addendumDate = null
  const may14Text = curtailPdf
  if (/Big Lost River Ground Water District/i.test(may14Text) && /First Addendum/i.test(may14Text)) {
    addendumDistricts.push(
      'Big Lost River Ground Water District',
      'Upper Big Lost River Ground Water District',
      'Little Lost River Ground Water District',
    )
    addendumDate = parseMonthDayYear(
      may14Text.match(/On\s+[A-Z][a-z]+\s+\d{1,2},\s+\d{4},\s+the Director issued an Order Approving First Addendum/i)?.[0] || '',
    )
  }

  const mitigationDistricts = [...planDistricts, ...addendumDistricts]
  for (const name of mitigationDistricts) {
    const feature = matchGwdFeature(gwdFeatures, name)
    if (!feature) throw new Error(`No groundwater-district GIS polygon for ${name}`)
    const joinedLater = addendumDistricts.includes(name)
    records.push(record({
      id: `id-idwr-mitigation-${slug(name)}`,
      basin: /big lost/i.test(name) ? 'Basin 34 Big Lost River' : /little lost/i.test(name) ? 'Basin 33 Little Lost River' : 'ESPA',
      title: `${name} SWC mitigation safe-harbor area`,
      kind: 'mitigation_zone',
      status: 'active',
      priorityCutoff: currentCutoff,
      effectiveDate: joinedLater ? addendumDate : amendedPlan.date,
      callingRight: 'Surface Water Coalition',
      affectedSummary: joinedLater
        ? `${name} joined the 2024 stipulated mitigation plan through the first addendum described in the ${currentCurtail.date} SWC curtailment order. Junior groundwater users entitled to that plan are not subject to the SWC curtailment while the plan is implemented.`
        : `${name} is named in the approved 2024 stipulated mitigation plan for the Surface Water Coalition delivery call. Participants in that plan receive safe harbor from SWC curtailment while the plan is implemented.`,
      mitigationNote: 'Safe harbor applies only while the district and its participating rights remain in compliance with the approved mitigation plan.',
      sourceUrl: joinedLater ? currentCurtail.url : amendedPlan.url,
      waterRightIds: [],
      geometry: featureGeom(feature),
    }))
  }

  const ids = new Set()
  for (const item of records) {
    if (ids.has(item.id)) throw new Error(`Duplicate record id ${item.id}`)
    ids.add(item.id)
    if (!KINDS.includes(item.kind)) throw new Error(`Bad kind ${item.kind}`)
    if (!STATUSES.includes(item.status)) throw new Error(`Bad status ${item.status}`)
  }

  const payload = {
    version: 1,
    state: 'ID',
    generatedAt: new Date().toISOString(),
    sources,
    records,
  }
  const json = `${JSON.stringify(payload)}\n`
  if (Buffer.byteLength(json) > MAX_BYTES) {
    throw new Error(`Dataset is ${Buffer.byteLength(json)} bytes; limit is ${MAX_BYTES}`)
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, json)
  const counts = Object.fromEntries(KINDS.map(kind => [kind, records.filter(item => item.kind === kind).length]))
  console.log(`Wrote ${records.length} Idaho curtailment records to ${path.relative(ROOT, OUT)} (${Buffer.byteLength(json)} bytes)`)
  console.log(JSON.stringify({ counts, statuses: Object.fromEntries(STATUSES.map(status => [status, records.filter(item => item.status === status).length])) }))
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isDirect) {
  collect().catch(error => {
    console.error(error)
    process.exit(1)
  })
}
