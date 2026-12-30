#!/usr/bin/env node
/**
 * Collect official western-state curtailment orders, priority calls, and
 * critical groundwater / control areas for Utah, Montana, Oregon, Nevada,
 * and Wyoming.
 *
 *   node scripts/collect-curtailment-west.mjs
 *
 * Writes public/data/curtailment-west.json. Geometries come from official
 * state GIS services. Order text and dates come from official agency pages.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public', 'data', 'curtailment-west.json')
const NV_BASINS_FALLBACK = path.join(ROOT, 'public', 'data', 'nv-basins.geojson')
const UA = 'basin34-water-transparency/curtailment-west'
const MAX_BYTES = 2.5 * 1024 * 1024

export const KINDS = ['curtailment_order', 'priority_call', 'mitigation_zone', 'critical_groundwater_area']
export const STATUSES = ['active', 'stayed', 'seasonal', 'historical']
export const STATES = ['UT', 'MT', 'OR', 'NV', 'WY']

const SOURCES = [
  { name: 'Oregon Water Resources Department GIS', url: 'https://gis.wrd.state.or.us/server/rest/services' },
  { name: 'Oregon Water Resources Department watermaster basin status', url: 'https://apps.wrd.state.or.us/apps/misc/dsb_area_status/Default.aspx' },
  { name: 'Nevada Division of Water Resources State Engineer orders', url: 'https://tools.water.nv.gov/StateEnginersOrdersList.aspx' },
  { name: 'Nevada Division of Water Resources hydrographic basins', url: 'https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Basins_State_Engineer_Admin_Boundaries/FeatureServer/0' },
  { name: 'Utah Division of Water Rights groundwater management plans', url: 'https://www.waterrights.utah.gov/groundwater/' },
  { name: 'Utah Division of Water Rights GIS', url: 'https://services.arcgis.com/ZzrwjTRez6FJiOq4/ArcGIS/rest/services' },
  { name: 'Montana DNRC Water Resources GIS', url: 'https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRD/MapServer' },
  { name: 'Wyoming State Engineer groundwater control areas', url: 'https://seo.wyo.gov/ground-water/control-areas-and-advisory-boards' },
  { name: 'Wyoming State Engineer e-Permit GIS', url: 'https://seomap.wyo.gov/arcgis/rest/services/V8/ePermit/MapServer/16' },
]

const OR_CGWA = 'https://gis.wrd.state.or.us/server/rest/services/rules/Rule_Boundaries_Restricted_Statuses_WGS84/FeatureServer/18'
const OR_RULES = 'https://gis.wrd.state.or.us/server/rest/services/rules/Rule_Boundaries_Restricted_Statuses_WGS84/FeatureServer/24'
const OR_DISTRICTS = 'https://gis.wrd.state.or.us/server/rest/services/adm/Watermaster_Districts_WGS84/FeatureServer/12'
const OR_KLAMATH = 'https://gis.wrd.state.or.us/server/rest/services/special_programs/klamath_tirbal_instream_watershed/FeatureServer/0'
const OR_STATUS = 'https://apps.wrd.state.or.us/apps/misc/dsb_area_status/Default.aspx'
const NV_ORDERS = 'https://tools.water.nv.gov/StateEnginersOrdersList.aspx'
const NV_BASINS = 'https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Basins_State_Engineer_Admin_Boundaries/FeatureServer/0'
const UT_AREAS = 'https://services.arcgis.com/ZzrwjTRez6FJiOq4/ArcGIS/rest/services/Utah_Water_Right_Areas/FeatureServer/0'
const UT_BERYL = 'https://services.arcgis.com/ZzrwjTRez6FJiOq4/ArcGIS/rest/services/beryl_enterprise_boundary/FeatureServer/0'
const MT_CGWA = 'https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRD/MapServer/11'
const MT_CLOSURES = 'https://gis.dnrc.mt.gov/arcgis/rest/services/Hosted/WRB_BasinClosures/FeatureServer/0'
const MT_ENFORCE = 'https://gis.dnrc.mt.gov/arcgis/rest/services/Hosted/Enforcement_Area_Shapes_WaterMapper_View/FeatureServer/0'
const WY_CONTROL = 'https://seomap.wyo.gov/arcgis/rest/services/V8/ePermit/MapServer/16'

const UT_PLANS = [
  {
    id: 'ut-udwri-beryl-enterprise-gwmp',
    basin: 'Beryl-Enterprise / Escalante Valley',
    title: 'Beryl-Enterprise groundwater management plan',
    areaCodes: [],
    geometry: 'beryl',
    effectiveDate: '2012-12-21',
    sourceUrl: 'https://waterrights.utah.gov/groundwater/ManagementReports/BerylEnt/berylEnterprise.asp',
    affectedSummary: 'The State Engineer adopted this plan on December 21, 2012 to bring depletion down to a safe yield of about 34,000 acre-feet per year. Required reductions start at 5 percent by October 31, 2030 and continue by priority until withdrawals meet safe yield.',
    mitigationNote: 'Phase 1 requires a 5 percent depletion reduction by October 31, 2030 and 10 percent by October 31, 2050. Later phases add 5 percent cuts each decade through 2130.',
  },
  {
    id: 'ut-udwri-cedar-city-valley-gwmp',
    basin: 'Cedar City Valley',
    title: 'Cedar City Valley groundwater management plan',
    areaCodes: ['73'],
    effectiveDate: '2021-01-11',
    sourceUrl: 'https://waterrights.utah.gov/groundwater/ManagementReports/CedarValley/CedarValley.asp',
    affectedSummary: 'The State Engineer adopted this plan on January 11, 2021 for Water Right Area 73. Groundwater rights will be regulated by priority on a phased schedule beginning January 1, 2035, when rights junior to December 31, 1957 are scheduled for curtailment.',
    mitigationNote: 'Later phases move the priority cutoff to December 31, 1954 (2050), December 31, 1951 (2060), December 31, 1935 (2070), and July 25, 1934 (2080).',
    priorityCutoff: null,
  },
  {
    id: 'ut-udwri-parowan-valley-gwmp',
    basin: 'Parowan Valley',
    title: 'Parowan Valley groundwater management plan',
    areaCodes: ['75'],
    effectiveDate: '2024-10-15',
    sourceUrl: 'https://www.waterrights.utah.gov/groundwater/ManagementReports/Parowan/Parowan.asp',
    affectedSummary: 'The State Engineer adopted this plan on October 15, 2024. Beginning January 1, 2043, groundwater rights with a priority of January 1, 1955 or later are scheduled for curtailment, with later phases tightening the priority date through 2080.',
    mitigationNote: 'The published schedule lists priority dates of 1955-01-01 (2043), 1954-01-01 (2060), 1953-01-01 (2070), and 1951-12-05 (2080).',
  },
  {
    id: 'ut-udwri-cedar-valley-utah-county-gwmp',
    basin: 'Cedar Valley (Utah County)',
    title: 'Cedar Valley and Northern Utah Valley groundwater management plan',
    areaCodes: ['54', '55'],
    effectiveDate: '2014-04-08',
    sourceUrl: 'https://waterrights.utah.gov/groundwater/ManagementReports/CedarNoUtah/CedarNoUtah.asp',
    affectedSummary: 'The State Engineer adopted this plan on April 8, 2014 for Cedar Valley (Area 54) and northern Utah Valley (Area 55). The plan sets safe-yield limits and requires monitoring so withdrawals do not exceed recharge; junior rights may be curtailed by priority if safe yield is exceeded.',
    mitigationNote: 'Published safe-yield figures are 26,000 acre-feet per year for Area 54 and 145,000 acre-feet per year for the northern Utah Valley portion of Area 55. The Area 55 GIS polygon is the official water-right area; the plan boundary follows the topographic high on the east.',
  },
]

const WY_NOTES = {
  LA: {
    title: 'Laramie County groundwater control area',
    effectiveDate: '1981-09-02',
    sourceUrl: 'https://seo.wyo.gov/ground-water/control-areas-and-advisory-boards/laramie-county-ca',
    affectedSummary: 'The Board of Control established the Laramie County Control Area on September 2, 1981 over generally the eastern three-quarters of Laramie County. New high-capacity groundwater appropriations and change petitions require public notice and an advisory-board recommendation, and the State Engineer may impose corrective controls if supply is inadequate.',
    mitigationNote: 'A 2015 State Engineer order required adjudication, flow meters, and well spacing for irrigation, municipal, industrial, and miscellaneous underground appropriations in the control area.',
  },
  PL: {
    title: 'Platte County groundwater control area',
    effectiveDate: '1982-02-01',
    sourceUrl: 'https://seo.wyo.gov/ground-water/control-areas-and-advisory-boards/platte-county-ca',
    affectedSummary: 'The Board of Control issued the order designating the Platte County Control Area on February 1, 1982 over generally the middle half of Platte County. Special permitting, notice, and advisory-board review apply, and corrective groundwater controls may be imposed if the supply cannot meet all appropriators.',
    mitigationNote: 'The control area is divided into five districts. Domestic, stock, and miscellaneous uses under 25 gallons per minute follow the statutory exceptions.',
  },
  PR: {
    title: 'Prairie Center groundwater control area',
    effectiveDate: '1977-12-02',
    sourceUrl: 'https://seo.wyo.gov/ground-water/control-areas-and-advisory-boards/prairie-center-ca',
    affectedSummary: 'The Board of Control designated the Prairie Center Control Area on December 2, 1977 after local appropriators reported a declining water table and well interference. The area covers portions of northern Goshen County and southern Niobrara County and is not divided into districts.',
    mitigationNote: 'New appropriations other than domestic, stock, and miscellaneous uses under 25 gallons per minute, and change petitions, require notice and advisory-board review.',
  },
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
  const text = await fetchText(url, opts)
  return JSON.parse(text)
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

function polygonArea(ring) {
  let a = 0
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
  return Math.abs(a / 2)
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
    if (!polys.length) {
      const fallback = geometry.coordinates
        .map(poly => poly.map(roundRing).filter(Boolean))
        .filter(poly => poly.length)
      if (!fallback.length) return null
      if (fallback.length === 1) return { type: 'Polygon', coordinates: fallback[0] }
      return { type: 'MultiPolygon', coordinates: fallback }
    }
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

function mergePolygons(geometries) {
  const polys = []
  for (const g of geometries) {
    if (!g) continue
    if (g.type === 'Polygon') polys.push(g.coordinates)
    else if (g.type === 'MultiPolygon') polys.push(...g.coordinates)
  }
  if (!polys.length) return null
  if (polys.length === 1) return { type: 'Polygon', coordinates: polys[0] }
  return { type: 'MultiPolygon', coordinates: polys }
}

function slug(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
}

function isoDateFromMs(ms) {
  if (ms == null || ms === '') return null
  const n = Number(ms)
  if (!Number.isFinite(n)) return null
  const d = new Date(n)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString().slice(0, 10)
}

export function parseUsDate(value) {
  const text = String(value || '').trim()
  let m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/)
  if (m) {
    const year = Number(m[3]) + (Number(m[3]) > 50 ? 1900 : 2000)
    return `${year}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  }
  m = text.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? text : null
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

export function parseOwrdStatusHtml(html, district) {
  const titleMatch = html.match(/Watermaster District\s+(\d+)\s+-\s+([^<]+)/i)
  const basin = titleMatch ? decodeHtml(titleMatch[2]).replace(/\s+Status$/i, '') : `Watermaster District ${district}`
  if (/No Regulatory Actions Found/i.test(html)) return { district, basin, rows: [] }
  const rows = []
  const trs = html.match(/<tr[\s\S]*?<\/tr>/gi) || []
  for (const tr of trs) {
    const cells = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m => decodeHtml(m[1]))
    if (cells.length < 5) continue
    if (!/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(cells[0])) continue
    rows.push({
      updated: parseUsDate(cells[0]),
      area: cells[1],
      description: cells[2],
      status: cells[3],
      priority: cells[4],
    })
  }
  const latest = new Map()
  for (const row of rows) {
    const prev = latest.get(row.area)
    if (!prev || String(row.updated) >= String(prev.updated)) latest.set(row.area, row)
  }
  const active = [...latest.values()].filter(row => /regulated|call for water/i.test(row.status) && !/lifted/i.test(row.description))
  return { district, basin, rows: active }
}

export function parseNvOrdersHtml(html) {
  const orders = []
  const rows = html.match(/<tr[\s\S]*?<\/tr>/gi) || []
  for (const tr of rows) {
    const cells = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m => decodeHtml(m[1]))
    if (cells.length < 4) continue
    if (!/^\d/.test(cells[0]) || !/^\d{4}-\d{2}-\d{2}$/.test(cells[1])) continue
    orders.push({
      order: cells[0],
      date: cells[1],
      basin: cells[2],
      type: cells[3],
    })
  }
  return orders
}

function nvOrderUrl(order) {
  const token = String(order).replace(/[^0-9A-Za-z-]/g, '')
  return `https://images.water.nv.gov/images/Orders/${token}o.pdf`
}

function record(base) {
  const geometry = simplifyGeometry(base.geometry, base.simplifyTol ?? 0.002)
  if (!geometry) throw new Error(`missing geometry for ${base.id}`)
  const centroid = centroidOf(geometry)
  return {
    id: base.id,
    state: base.state,
    basin: base.basin,
    title: base.title,
    kind: base.kind,
    status: base.status,
    priorityCutoff: base.priorityCutoff ?? null,
    effectiveDate: base.effectiveDate ?? null,
    callingRight: base.callingRight ?? null,
    affectedSummary: base.affectedSummary,
    mitigationNote: base.mitigationNote ?? null,
    agency: base.agency,
      sourceUrl: String(base.sourceUrl || '').replace(/^http:\/\//i, 'https://'),
    waterRightIds: base.waterRightIds || [],
    geometry,
    centroid,
  }
}

async function collectOregon() {
  const records = []
  const cgwa = await fetchLayer(OR_CGWA, '*')
  for (const feat of cgwa) {
    const p = feat.properties || {}
    const name = p.gwra_area_name || p.gwra_area_name_key
    const uses = p.allowable_uses ? ` Allowable uses: ${p.allowable_uses}.` : ''
    const aquifer = p.affected_aquifer_formation ? ` Affected aquifer: ${p.affected_aquifer_formation}.` : ''
    records.push(record({
      id: `or-owrd-cgwa-${slug(p.gwra_area_name_key || name)}`,
      state: 'OR',
      basin: name,
      title: `${name} critical groundwater area`,
      kind: 'critical_groundwater_area',
      status: 'active',
      effectiveDate: isoDateFromMs(p.effective_date),
      callingRight: p.gwra_ors || 'Oregon Water Resources Commission',
      affectedSummary: `OWRD lists ${name} as a critical groundwater area.${aquifer}${uses}`.trim(),
      mitigationNote: p.other_limitations || null,
      agency: 'OWRD',
      sourceUrl: p.source_link || 'https://gis.wrd.state.or.us/server/rest/services/rules/Rule_Boundaries_Restricted_Statuses_WGS84/FeatureServer/18',
      geometry: feat.geometry,
      simplifyTol: name && /Harney/i.test(name) ? 0.004 : 0.0015,
    }))
  }

  const rules = await fetchLayer(OR_RULES, '*')
  for (const feat of rules) {
    const p = feat.properties || {}
    const name = p.gwra_area_name || ''
    const status = String(p.gwra_status || '')
    if (/Harney Basin SWMPA|Walla Walla SWMPA/i.test(name) || status === 'SWMPA') {
      records.push(record({
        id: `or-owrd-swmpa-${slug(p.gwra_area_name_key || name)}`,
        state: 'OR',
        basin: name.replace(/\s+SWMPA$/i, ''),
        title: name,
        kind: 'mitigation_zone',
        status: 'active',
        effectiveDate: isoDateFromMs(p.effective_date),
        callingRight: p.gwra_ors || 'OWRD',
        affectedSummary: `OWRD designated ${name} as a serious water management problem area. Measuring and reporting rules apply to covered groundwater uses.`,
        mitigationNote: p.other_limitations || p.allowable_uses || null,
        agency: 'OWRD',
        sourceUrl: p.source_link || 'https://www.oregon.gov/owrd/programs/policylawandrules/oars/pages/division-512-rulemaking.aspx',
        geometry: feat.geometry,
        simplifyTol: 0.004,
      }))
    } else if (/Upper Deschutes/i.test(name) || /mitigation/i.test(status)) {
      records.push(record({
        id: `or-owrd-mitigation-${slug(p.gwra_area_name_key || name)}`,
        state: 'OR',
        basin: name,
        title: `${name} groundwater mitigation area`,
        kind: 'mitigation_zone',
        status: 'active',
        effectiveDate: isoDateFromMs(p.effective_date),
        callingRight: p.gwra_ors || 'OWRD',
        affectedSummary: `OWRD maps ${name} as a groundwater mitigation program area. New groundwater uses in the mapped area must provide mitigation under the Deschutes Basin rules.`,
        mitigationNote: p.other_limitations || 'Mitigation required',
        agency: 'OWRD',
        sourceUrl: p.source_link || 'https://gis.wrd.state.or.us/server/rest/services/rules/Rule_Boundaries_Restricted_Statuses_WGS84/FeatureServer/24',
        geometry: feat.geometry,
        simplifyTol: 0.005,
      }))
    }
  }

  const districts = await fetchLayer(OR_DISTRICTS, 'district_nbr,region')
  const districtGeom = new Map()
  for (const feat of districts) {
    districtGeom.set(Number(feat.properties?.district_nbr), feat.geometry)
  }
  let klamathGeom = null
  try {
    const klamath = await fetchLayer(OR_KLAMATH, '*')
    klamathGeom = mergePolygons(klamath.map(f => f.geometry))
  } catch (err) {
    console.warn('Klamath claim-area GIS unavailable:', err.message)
  }

  for (let district = 1; district <= 24; district++) {
    const url = `${OR_STATUS}?wm_district=${district}`
    let html
    try {
      html = await fetchText(url)
    } catch (err) {
      console.warn(`OWRD status district ${district} failed:`, err.message)
      continue
    }
    const parsed = parseOwrdStatusHtml(html, district)
    const geom = district === 17 && klamathGeom ? klamathGeom : districtGeom.get(district)
    if (!geom) continue
    for (const row of parsed.rows) {
      const cutoff = parseUsDate(row.priority)
      records.push(record({
        id: `or-owrd-call-d${district}-${slug(row.area)}`,
        state: 'OR',
        basin: parsed.basin,
        title: `${row.area} ${row.status.toLowerCase()}`,
        kind: /call for water/i.test(row.status) ? 'priority_call' : 'curtailment_order',
        status: /monitor/i.test(row.status) ? 'seasonal' : 'active',
        priorityCutoff: cutoff,
        effectiveDate: row.updated,
        callingRight: row.description.slice(0, 180) || parsed.basin,
        affectedSummary: `${row.area} is listed as ${row.status} on the OWRD watermaster status page as of ${row.updated}. Water use is regulated off back to, and including, priority ${row.priority}.`,
        mitigationNote: row.description.slice(0, 280) || null,
        agency: 'OWRD',
        sourceUrl: url,
        geometry: geom,
        simplifyTol: 0.004,
      }))
    }
  }
  return records
}

async function loadNvBasins() {
  try {
    const live = await fetchLayer(NV_BASINS, 'BasinID,BasinName,SubAreaName,DesignationStatus')
    if (live.length) return { features: live, source: NV_BASINS, live: true }
  } catch (err) {
    console.warn('Nevada NDWR basin GIS unavailable:', err.message)
  }
  if (!fs.existsSync(NV_BASINS_FALLBACK)) throw new Error('Nevada basin polygons unavailable from NDWR GIS and no local official extract')
  const gj = JSON.parse(fs.readFileSync(NV_BASINS_FALLBACK, 'utf8'))
  const features = (gj.features || []).map(feat => ({
    type: 'Feature',
    properties: {
      BasinID: String(feat.properties?.b ?? feat.properties?.id ?? ''),
      BasinName: feat.properties?.name || '',
    },
    geometry: feat.geometry,
  }))
  return { features, source: NV_BASINS, live: false }
}

function nvBasinKey(id) {
  return String(id || '').replace(/^0+/, '').toUpperCase()
}

async function collectNevada() {
  const { features, live } = await loadNvBasins()
  if (!live) console.warn('Using the repository NDWR hydrographic-basin extract because the live NDWR GIS service returned 503.')
  const byId = new Map()
  for (const feat of features) {
    const id = nvBasinKey(feat.properties?.BasinID || feat.properties?.b)
    if (!id) continue
    const prev = byId.get(id)
    if (!prev) byId.set(id, feat)
    else {
      prev.geometry = mergePolygons([prev.geometry, feat.geometry])
    }
  }

  const html = await fetchText(NV_ORDERS)
  const orders = parseNvOrdersHtml(html)
  const wanted = orders.filter(o => /curtailment|critical management area|relinquishment/i.test(o.type))
  const latest = new Map()
  for (const order of wanted) {
    const key = `${nvBasinKey(order.basin)}|${order.type.toLowerCase()}`
    const prev = latest.get(key)
    if (!prev || order.date >= prev.date) latest.set(key, order)
  }

  const records = []
  for (const order of latest.values()) {
    const basinId = nvBasinKey(order.basin)
    const feat = byId.get(basinId) || byId.get(basinId.replace(/[A-Z]$/, ''))
    if (!feat) {
      console.warn(`No Nevada basin polygon for ${order.basin} order ${order.order}`)
      continue
    }
    const name = feat.properties?.BasinName || `Basin ${order.basin}`
    const isCma = /critical management/i.test(order.type)
    const isRelinq = /relinquishment/i.test(order.type)
    records.push(record({
      id: `nv-ndwr-order-${slug(order.order)}-b${slug(order.basin)}`,
      state: 'NV',
      basin: `${name} (${order.basin})`,
      title: isCma
        ? `${name} critical management area (Order ${order.order})`
        : isRelinq
          ? `${name} domestic-well relinquishment order ${order.order}`
          : `${name} curtailment order ${order.order}`,
      kind: isCma ? 'critical_groundwater_area' : 'curtailment_order',
      status: 'active',
      effectiveDate: order.date,
      callingRight: `Nevada State Engineer Order ${order.order}`,
      affectedSummary: isCma
        ? `The State Engineer designated ${name} a critical management area. Official orders on the NDWR list include Order ${order.order} dated ${order.date}.`
        : isRelinq
          ? `State Engineer Order ${order.order} requires relinquishment of an existing water right before a new domestic well may be drilled in ${name}.`
          : `State Engineer Order ${order.order} is listed by NDWR as a curtailment order for ${name}, dated ${order.date}.`,
      mitigationNote: isCma
        ? 'Diamond Valley is Nevada’s designated critical management area and is administered under the approved groundwater management plan unless the State Engineer orders priority curtailment.'
        : null,
      agency: 'NDWR',
      sourceUrl: nvOrderUrl(order.order),
      geometry: feat.geometry,
      simplifyTol: 0.003,
    }))
  }
  return records
}

async function collectUtah() {
  const records = []
  const areas = await fetchLayer(UT_AREAS, 'AREA_CODE,REGIONAL_O,Office')
  const byCode = new Map()
  for (const feat of areas) {
    const code = String(feat.properties?.AREA_CODE || '').padStart(2, '0')
    const prev = byCode.get(code)
    if (!prev) byCode.set(code, feat)
    else prev.geometry = mergePolygons([prev.geometry, feat.geometry])
  }
  let beryl = null
  try {
    const feats = await fetchLayer(UT_BERYL, '*')
    beryl = mergePolygons(feats.map(f => f.geometry))
  } catch (err) {
    console.warn('Beryl-Enterprise boundary GIS unavailable:', err.message)
  }

  for (const plan of UT_PLANS) {
    let geometry = null
    if (plan.geometry === 'beryl') geometry = beryl || byCode.get('71')?.geometry
    else geometry = mergePolygons(plan.areaCodes.map(code => byCode.get(code)?.geometry))
    if (!geometry) {
      console.warn(`No Utah geometry for ${plan.id}`)
      continue
    }
    records.push(record({
      id: plan.id,
      state: 'UT',
      basin: plan.basin,
      title: plan.title,
      kind: 'critical_groundwater_area',
      status: 'active',
      priorityCutoff: plan.priorityCutoff ?? null,
      effectiveDate: plan.effectiveDate,
      callingRight: 'Utah State Engineer groundwater management plan',
      affectedSummary: plan.affectedSummary,
      mitigationNote: plan.mitigationNote,
      agency: 'UDWRi',
      sourceUrl: plan.sourceUrl,
      geometry,
      simplifyTol: 0.002,
    }))
  }
  return records
}

async function collectMontana() {
  const records = []
  const cgwa = await fetchLayer(MT_CGWA, 'NAME,STATUS,ORDER_EFFECTIVE,HYPERLINK,ACREAGE')
  for (const feat of cgwa) {
    const p = feat.properties || {}
    const status = String(p.STATUS || '')
    if (!/ACTIVE/i.test(status)) continue
    records.push(record({
      id: `mt-dnrc-cgwa-${slug(p.NAME)}`,
      state: 'MT',
      basin: p.NAME,
      title: `${p.NAME} controlled groundwater area`,
      kind: 'critical_groundwater_area',
      status: /TEMPORARY/i.test(status) ? 'seasonal' : 'active',
      effectiveDate: isoDateFromMs(p.ORDER_EFFECTIVE),
      callingRight: 'Montana DNRC controlled groundwater area',
      affectedSummary: `DNRC lists ${p.NAME} as an active controlled groundwater area. Additional permit and use controls apply inside the mapped boundary.`,
      mitigationNote: p.ACREAGE ? `Mapped area is about ${Math.round(p.ACREAGE).toLocaleString('en-US')} acres.` : null,
      agency: 'MT DNRC',
      sourceUrl: p.HYPERLINK || 'https://dnrc.mt.gov/Water-Resources/Water-Rights/Basin-Closures-Stream-Depletion-Controlled-Ground-Water-Areas',
      geometry: feat.geometry,
      simplifyTol: 0.003,
    }))
  }

  const closures = await fetchLayer(MT_CLOSURES, 'name,closure_type,status,hyperlink,acreage')
  for (const feat of closures) {
    const p = feat.properties || {}
    const name = p.name || p.NAME
    const status = String(p.status || p.Status || p.STATUS || '')
    const type = String(p.closure_type || p.CLOSURE_TYPE || '')
    const acres = p.acreage ?? p.ACREAGE
    const link = p.hyperlink || p.HYPERLINK
    if (!/^Active$/i.test(status)) continue
    if (/FRWMB Administrative Area/i.test(type)) continue
    const oid = p.objectid || p.OBJECTID || records.length
    records.push(record({
      id: `mt-dnrc-closure-${slug(name)}-${slug(type)}-${oid}`,
      state: 'MT',
      basin: name,
      title: `${name} basin closure`,
      kind: 'curtailment_order',
      status: 'active',
      callingRight: type || 'Montana DNRC basin closure',
      affectedSummary: `DNRC maps ${name} as an active ${type || 'basin'} closure or restriction. New appropriations in the mapped area are limited by the cited closure authority.`,
      mitigationNote: acres ? `Mapped area is about ${Math.round(acres).toLocaleString('en-US')} acres.` : null,
      agency: 'MT DNRC',
      sourceUrl: link || 'https://dnrc.mt.gov/Water-Resources/Water-Rights/Basin-Closures-Stream-Depletion-Controlled-Ground-Water-Areas',
      geometry: feat.geometry,
      simplifyTol: /Compact Impoundment/i.test(type) ? 0.004 : 0.006,
    }))
  }

  try {
    const projects = await fetchLayer(MT_ENFORCE, 'enfno,source,enforcementarea,f_status,dnrc_url,basin')
    for (const feat of projects) {
      const p = feat.properties || {}
      if (String(p.f_status) !== 'Active') continue
      records.push(record({
        id: `mt-dnrc-enforce-${slug(p.enfno || p.enforcementarea)}`,
        state: 'MT',
        basin: p.basin || p.source || p.enforcementarea,
        title: `${p.enforcementarea || p.source} water-distribution project`,
        kind: 'priority_call',
        status: 'seasonal',
        callingRight: p.enfno || 'District court water commissioner',
        affectedSummary: `DNRC lists ${p.enforcementarea || p.source} as an active 2026 water-distribution project. A court-appointed commissioner distributes water by priority on the mapped source.`,
        mitigationNote: 'The polygon is the DNRC WaterMapper project area, not a court-decreed legal boundary.',
        agency: 'MT DNRC',
        sourceUrl: p.dnrc_url || 'https://gis.dnrc.mt.gov/arcgis/rest/services/Hosted/Enforcement_Area_Shapes_WaterMapper_View/FeatureServer/0',
        geometry: feat.geometry,
        simplifyTol: 0.003,
      }))
    }
  } catch (err) {
    console.warn('Montana enforcement GIS unavailable:', err.message)
  }
  return records
}

async function collectWyoming() {
  const feats = await fetchLayer(WY_CONTROL, '*')
  const groups = new Map()
  for (const feat of feats) {
    const code = String(feat.properties?.CONTOLAREACODE || '').trim()
    if (!code) continue
    const row = groups.get(code) || { code, geoms: [], districts: [] }
    row.geoms.push(feat.geometry)
    if (feat.properties?.DISTRICT_NO) row.districts.push(String(feat.properties.DISTRICT_NO))
    groups.set(code, row)
  }
  const records = []
  for (const row of groups.values()) {
    const note = WY_NOTES[row.code]
    if (!note) continue
    records.push(record({
      id: `wy-seo-control-${slug(row.code)}`,
      state: 'WY',
      basin: note.title.replace(/ groundwater control area$/i, ''),
      title: note.title,
      kind: 'critical_groundwater_area',
      status: 'active',
      effectiveDate: note.effectiveDate,
      callingRight: 'Wyoming Board of Control / State Engineer',
      affectedSummary: note.affectedSummary,
      mitigationNote: note.mitigationNote,
      agency: 'WY SEO',
      sourceUrl: note.sourceUrl,
      geometry: mergePolygons(row.geoms),
      simplifyTol: 0.002,
    }))
  }
  return records
}

export function validateDataset(dataset) {
  const errors = []
  if (dataset.version !== 1) errors.push('version must be 1')
  if (dataset.state !== 'WEST') errors.push('state must be WEST')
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

const STATE_CODES = { Oregon: 'OR', Nevada: 'NV', Utah: 'UT', Montana: 'MT', Wyoming: 'WY' }

// Records for one state from the previously written dataset, used only when that
// state's official source is unreachable. Returns [] when there is nothing to keep.
export function previousStateRecords(state, file = OUT) {
  try {
    const prev = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (!Array.isArray(prev?.records)) return []
    return prev.records.filter(r => r && r.state === state)
  } catch {
    return []
  }
}

function describeError(err) {
  const cause = err?.cause
  const detail = cause?.code || cause?.message
  return detail ? `${err.message} (${detail})` : String(err?.message || err)
}

async function main() {
  const generatedAt = new Date().toISOString()
  const parts = []
  const carried = []
  for (const [name, fn] of [
    ['Oregon', collectOregon],
    ['Nevada', collectNevada],
    ['Utah', collectUtah],
    ['Montana', collectMontana],
    ['Wyoming', collectWyoming],
  ]) {
    const code = STATE_CODES[name]
    process.stdout.write(`Collecting ${name}...\n`)
    let recs
    let failure = null
    try {
      recs = await fn()
      if (!Array.isArray(recs) || recs.length === 0) failure = `${name} returned no records`
    } catch (err) {
      failure = describeError(err)
    }
    if (failure) {
      // One unreachable state must not discard fresh data for the others.
      // Keep that state's last published official records; if there are none, fail the step.
      const kept = previousStateRecords(code)
      if (!kept.length) throw new Error(`${name} failed and no previous ${code} records exist: ${failure}`)
      console.warn(`  WARN ${name} unavailable: ${failure}; keeping ${kept.length} previous ${code} records`)
      carried.push(code)
      recs = kept
    }
    process.stdout.write(`  ${recs.length} records\n`)
    parts.push(...recs)
  }
  if (carried.length === STATES.length) throw new Error('every western source failed; keeping previous dataset')
  parts.sort((a, b) => a.state.localeCompare(b.state) || a.id.localeCompare(b.id))
  const dataset = {
    version: 1,
    state: 'WEST',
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
  const counts = Object.fromEntries(STATES.map(st => [st, parts.filter(r => r.state === st).length]))
  console.log('wrote', OUT)
  console.log('bytes', bytes)
  console.log('counts', counts)
  if (carried.length) console.log('carriedForward', carried.join(','))
  if (bytes > MAX_BYTES) throw new Error(`dataset is ${bytes} bytes; limit is ${MAX_BYTES}`)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().catch(err => {
    console.error(err)
    process.exit(1)
  })
}
