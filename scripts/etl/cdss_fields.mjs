/**
 * Map CDSS HydroBase rows onto the shared land-records fields.
 * Water right/case number, owner (structure name), priority date,
 * diversion rate, annual volume, use, status, source, and water district.
 * Permit contact names are never copied.
 */

export const USE_CODES = {
  0: 'Storage',
  1: 'Irrigation',
  2: 'Municipal',
  3: 'Commercial',
  4: 'Industrial',
  5: 'Recreation',
  6: 'Fishery',
  7: 'Fire',
  8: 'Domestic',
  9: 'Stock',
  A: 'Augmentation',
  B: 'Sub-basin export',
  C: 'Change of use return flow',
  E: 'Evaporative',
  F: 'Federal reserved',
  G: 'Geothermal',
  H: 'Household use only',
  K: 'Snowmaking',
  M: 'Minimum streamflow',
  P: 'Power generation',
  Q: 'Other',
  R: 'Recharge',
  S: 'Export from state',
  T: 'Transmountain export',
  W: 'Wildlife',
  X: 'All beneficial uses',
}

const COLORADO = { west: -109.2, south: 36.9, east: -101.9, north: 41.1 }

function text(value) {
  if (value == null) return ''
  return String(value).trim()
}

function num(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function round(value, places) {
  const factor = 10 ** places
  return Math.round(value * factor) / factor
}

/** YYYY-MM-DD, or blank when the sentinel year 0001 or a non-date comes through. */
export function cleanDate(value) {
  const match = text(value).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return ''
  const year = Number(match[1])
  if (year < 1800 || year > 2100) return ''
  return `${match[1]}-${match[2]}-${match[3]}`
}

export function decodeUses(raw) {
  const seen = []
  for (const ch of text(raw).toUpperCase()) {
    const word = USE_CODES[ch]
    if (word && !seen.includes(word)) seen.push(word)
  }
  return seen.join(', ')
}

function inColorado(lat, lon) {
  return lat >= COLORADO.south && lat <= COLORADO.north && lon >= COLORADO.west && lon <= COLORADO.east
}

function point(lat, lon) {
  if (lat == null || lon == null || !inColorado(lat, lon)) return null
  return [round(lon, 5), round(lat, 5)]
}

function positiveAmount(row) {
  const absolute = num(row.netAbsolute) || 0
  const conditional = num(row.netConditional) || 0
  if (absolute > 0) return { amount: absolute, conditional: false }
  if (conditional > 0) return { amount: conditional, conditional: true }
  return null
}

function unitKind(row) {
  const unit = text(row.decreedUnits).toUpperCase()
  if (unit === 'C' || unit === 'CFS') return 'cfs'
  if (unit === 'A' || unit === 'AF') return 'af'
  return ''
}

function mergeCases(rows) {
  const out = []
  for (const row of rows) {
    for (const part of text(row.associatedCaseNumbers).split(',')) {
      const token = part.trim()
      if (token && !out.includes(token)) out.push(token)
    }
  }
  return out.join(', ')
}

function bestDate(rows) {
  const appropriation = rows.map(row => cleanDate(row.appropriationDate)).filter(Boolean).sort()
  if (appropriation.length) return appropriation[0]
  const adjudication = rows.map(row => cleanDate(row.adjudicationDate)).filter(Boolean).sort()
  return adjudication[0] || ''
}

function sourceText(rows) {
  const source = text(rows.find(row => text(row.waterSource))?.waterSource)
  const well = rows.some(row => /well/i.test(text(row.structureType)))
  if (well && !/ground/i.test(source)) return source ? `Groundwater — ${source}` : 'Groundwater'
  return source
}

function statusText(parts) {
  const absolute = parts.some(part => part && !part.conditional)
  const conditional = parts.some(part => part?.conditional)
  if (absolute && conditional) return 'Absolute and conditional'
  if (absolute) return 'Absolute'
  if (conditional) return 'Conditional'
  return 'No net amount'
}

/**
 * One diversion feature for every net-amount row that shares a structure and
 * admin number. A decree in cfs and the same decree in acre-feet stay together.
 */
export function mapDiversionGroup(rows) {
  const located = rows.find(row => point(num(row.latitude), num(row.longitude)))
  if (!located) return null
  const coordinates = point(num(located.latitude), num(located.longitude))
  const cfsRow = rows.find(row => unitKind(row) === 'cfs' && positiveAmount(row))
    || rows.find(row => unitKind(row) === 'cfs')
  const afRow = rows.find(row => unitKind(row) === 'af' && positiveAmount(row))
    || rows.find(row => unitKind(row) === 'af')
  const cfs = cfsRow ? positiveAmount(cfsRow) : null
  const af = afRow ? positiveAmount(afRow) : null
  const props = {}
  const cases = mergeCases(rows)
  if (cases) props.wr = cases
  const owner = text(rows.find(row => text(row.structureName))?.structureName)
  if (owner) props.o = owner
  const priority = bestDate(rows)
  if (priority) {
    props.pd = priority
    props.y = Number(priority.slice(0, 4))
  }
  if (cfs) props.cfs = round(cfs.amount, 4)
  if (af) props.af = round(af.amount, 4)
  const uses = decodeUses(rows.map(row => text(row.decreedUses)).join(''))
  if (uses) props.u = uses
  props.st = statusText([cfs, af])
  const source = sourceText(rows)
  if (source) props.src = source
  const district = num(located.waterDistrict)
  if (district != null) props.b = district
  const division = num(located.division)
  if (division != null) props.div = division
  const wdid = text(located.wdid)
  if (wdid) props.sid = wdid
  const doc = text((cfsRow || afRow || located).moreInformation)
  if (doc.startsWith('http')) props.doc = doc
  return { type: 'Feature', geometry: { type: 'Point', coordinates }, properties: props }
}

export function diversionGroupKey(row) {
  const wdid = text(row.wdid) || 'none'
  const admin = row.adminNumber == null || row.adminNumber === '' ? `net-${row.waterRightNetAmtNum}` : String(row.adminNumber)
  return `${wdid}|${admin}`
}

export function mapWell(row) {
  const coordinates = point(num(row.latitude), num(row.longitude))
  if (!coordinates) return null
  const permit = text(row.permit).replace(/-+$/g, '')
  const id = permit || text(row.receipt)
  if (!id) return null
  const props = { id }
  const issued = cleanDate(row.datePermitIssued)
  if (issued) props.y = Number(issued.slice(0, 4))
  const status = text(row.permitCurrentStatusDescr)
  if (status) props.st = status
  const use = text(row.associatedUses)
  if (use) props.use = use
  const county = text(row.county)
  if (county) props.cty = county
  const depth = num(row.depthTotal)
  if (depth != null && depth > 0) props.dep = round(depth, 1)
  const level = num(row.staticWaterLevel)
  if (level != null && level >= 0) props.swl = round(level, 2)
  const yieldRate = num(row.pumpTestYield)
  if (yieldRate != null && yieldRate > 0) props.gpm = round(yieldRate, 2)
  const district = num(row.waterDistrict)
  if (district != null) props.b = district
  const division = num(row.division)
  if (division != null) props.div = division
  const wdid = text(row.wdid)
  if (wdid) props.sid = wdid
  const doc = text(row.moreInformation)
  if (doc.startsWith('http')) props.doc = doc
  return { type: 'Feature', geometry: { type: 'Point', coordinates }, properties: props }
}

function addStructureId(ids, value) {
  const token = text(value)
  if (!/^\d{5,8}$/.test(token) || token === '0') return
  const wdid = token.padStart(7, '0')
  if (!ids.includes(wdid)) ids.push(wdid)
}

function isWellType(kind) {
  return kind === 'PERMIT' || kind === 'WELL' || kind === 'PERMITNO'
}

/** Well permit ids on a groundwater record. Structure WDIDs and receipt numbers are not well ids. */
export function parcelWellIds(props) {
  const ids = []
  const source = props || {}
  for (let index = 1; index <= 20; index += 1) {
    const kind = text(source[`GW_TYPE${index}`] ?? source[`gw_type${index}`]).toUpperCase()
    if (!isWellType(kind)) continue
    const token = text(source[`GW_ID${index}`] ?? source[`gw_id${index}`]).replace(/-$/, '')
    if (!/^\d{3,8}$/.test(token) || token === '0' || ids.includes(token)) continue
    ids.push(token)
  }
  return ids
}

/** Structure WDIDs printed on an irrigated-parcel record. Receipt numbers are not structure ids. */
export function parcelStructureIds(props) {
  const ids = []
  const source = props || {}
  for (let index = 1; index <= 9; index += 1) {
    addStructureId(ids, source[`SW_WDID${index}`] ?? source[`sw_wdid${index}`])
  }
  for (let index = 1; index <= 20; index += 1) {
    const kind = text(source[`GW_TYPE${index}`] ?? source[`gw_type${index}`]).toUpperCase()
    if (kind !== 'WDID') continue
    addStructureId(ids, source[`GW_ID${index}`] ?? source[`gw_id${index}`])
  }
  return ids
}

export function mapParcelProps(props) {
  const sids = parcelStructureIds(props)
  const out = {}
  if (sids.length) {
    out.sid = sids[0]
    out.wrs = sids.join(',')
    if (sids.length > 1) out.n = sids.length
    out.doc = `https://dwr.state.co.us/Tools/Structures/${sids[0]}`
  }
  const crop = text(props.CROP_TYPE ?? props.crop_type)
  if (crop) out.u = crop
  const acres = num(props.ACRES ?? props.acres)
  if (acres != null && acres > 0) out.ac = round(acres, 2)
  const division = num(props.DIV ?? props.div)
  if (division != null) out.div = division
  const district = num(props.DISTRICT ?? props.b)
  if (district != null) out.b = district
  else if (sids[0]) out.b = Number(sids[0].slice(0, 2))
  const area = num(props._a ?? props.a)
  if (area != null && area > 0) out.a = round(area, 3)
  const wells = parcelWellIds(props)
  if (!sids.length && wells.length) out.wid = wells.join(',')
  return out
}
