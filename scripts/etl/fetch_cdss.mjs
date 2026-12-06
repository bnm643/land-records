/**
 * Colorado water rights from the CDSS HydroBase REST API.
 *
 * Reads the cached JSON under data/etl-work/cdss/ (or downloads it) and writes
 * diversion points, wells, per-district search files, and structure→place links.
 * `--pou` maps the irrigated-parcel scratch file from fetch_cdss_pou.py.
 *
 *   node scripts/etl/fetch_cdss.mjs
 *   python3 scripts/etl/fetch_cdss_pou.py
 *   node scripts/etl/fetch_cdss.mjs --pou
 */
import fs from 'node:fs'
import path from 'node:path'
import { finished } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import {
  diversionGroupKey,
  mapDiversionGroup,
  mapParcelProps,
  mapWell,
} from './cdss_fields.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const CACHE = path.join(ROOT, 'data', 'etl-work', 'cdss')
const WORK = path.join(ROOT, 'data', 'etl-work')
const SEARCH = path.join(ROOT, 'public', 'data', 'search')
const LINKS = path.join(ROOT, 'public', 'data', 'links')
const API = 'https://dwr.state.co.us/Rest/GET/api/v2'
const DIVISIONS = {
  1: 'South Platte',
  2: 'Arkansas',
  3: 'Rio Grande',
  4: 'Gunnison',
  5: 'Colorado',
  6: 'Yampa/White',
  7: 'San Juan/Dolores',
}

function rowsOf(payload) {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.ResultList)) return payload.ResultList
  return []
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function writeJson(file, value, pretty = false) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const body = pretty ? JSON.stringify(value, null, 2) : JSON.stringify(value)
  fs.writeFileSync(file, `${body}\n`)
}

function districtOf(wdid) {
  const token = String(wdid || '').trim()
  if (!/^\d{5,8}$/.test(token)) return null
  const district = Number(token.padStart(7, '0').slice(0, 2))
  return district > 0 ? district : null
}

function bump(map, key) {
  map.set(key, (map.get(key) || 0) + 1)
}

function boundsOf(box) {
  if (!box) return null
  const pad = 0.02
  return [
    [Math.round((box.w - pad) * 1000) / 1000, Math.round((box.s - pad) * 1000) / 1000],
    [Math.round((box.e + pad) * 1000) / 1000, Math.round((box.n + pad) * 1000) / 1000],
  ]
}

function grow(box, lon, lat) {
  if (!box) return { w: lon, s: lat, e: lon, n: lat }
  box.w = Math.min(box.w, lon)
  box.s = Math.min(box.s, lat)
  box.e = Math.max(box.e, lon)
  box.n = Math.max(box.n, lat)
  return box
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

async function districtNames() {
  const cache = path.join(CACHE, 'waterdistrict.json')
  let payload
  if (fs.existsSync(cache)) payload = readJson(cache)
  else {
    fs.mkdirSync(CACHE, { recursive: true })
    payload = await fetchJson(`${API}/referencetables/waterdistrict?format=json`)
    writeJson(cache, payload)
  }
  const names = new Map()
  for (const row of rowsOf(payload)) {
    const district = Number(row.waterDistrict)
    const name = String(row.waterDistrictName || '').trim()
    if (district && name) names.set(district, name)
  }
  return names
}

function loadAreaBounds() {
  const file = path.join(CACHE, 'area-bounds.json')
  if (!fs.existsSync(file)) return null
  return readJson(file)
}

async function writePoints() {
  const netFiles = fs.readdirSync(CACHE).filter(name => /^netamount-\d+\.json$/.test(name)).sort()
  if (!netFiles.length) throw new Error(`No net-amount cache in ${CACHE}`)
  const groups = new Map()
  let netRows = 0
  for (const name of netFiles) {
    for (const row of rowsOf(readJson(path.join(CACHE, name)))) {
      netRows += 1
      const key = diversionGroupKey(row)
      const list = groups.get(key)
      if (list) list.push(row)
      else groups.set(key, [row])
    }
  }
  const podOut = fs.createWriteStream(path.join(WORK, 'co-pods.geojsonl'))
  const podSearch = new Map()
  const podLinks = new Map()
  const podCounts = new Map()
  const divPod = new Map()
  const boxes = new Map()
  const divBoxes = new Map()
  const divisionByDistrict = new Map()
  let pods = 0
  let bothUnits = 0
  let skipped = 0
  const senior = new Map()
  for (const rows of groups.values()) {
    const feature = mapDiversionGroup(rows)
    if (!feature) {
      skipped += 1
      continue
    }
    const props = feature.properties
    if (props.cfs != null && props.af != null) bothUnits += 1
    podOut.write(`${JSON.stringify(feature)}\n`)
    pods += 1
    const district = Number(props.b) || 0
    const division = Number(props.div) || 0
    bump(podCounts, district)
    bump(divPod, division)
    if (district && division && !divisionByDistrict.has(district)) divisionByDistrict.set(district, division)
    const [lon, lat] = feature.geometry.coordinates
    boxes.set(district, grow(boxes.get(district), lon, lat))
    divBoxes.set(division, grow(divBoxes.get(division), lon, lat))
    const hit = { lat, lon }
    if (props.wr) hit.wr = props.wr
    if (props.o) hit.o = props.o
    if (props.y) hit.y = props.y
    if (props.sid) hit.sid = props.sid
    const list = podSearch.get(district) || []
    list.push(hit)
    podSearch.set(district, list)
    if (!props.sid) continue
    const year = props.y || 9999
    const current = senior.get(props.sid)
    if (!current || year < current.year) {
      senior.set(props.sid, { year, lon, lat, o: props.o || '', district: districtOf(props.sid) || district })
    }
  }
  podOut.end()
  await finished(podOut)
  for (const [sid, row] of senior) {
    const bucket = podLinks.get(row.district) || {}
    bucket[sid] = [[row.lon, row.lat, row.o]]
    podLinks.set(row.district, bucket)
  }
  fs.mkdirSync(SEARCH, { recursive: true })
  fs.mkdirSync(LINKS, { recursive: true })
  for (const [district, rows] of podSearch) {
    if (!district) continue
    writeJson(path.join(SEARCH, `co-p${district}.json`), rows)
  }
  for (const [district, index] of podLinks) {
    if (!district) continue
    writeJson(path.join(LINKS, `co-p${district}.json`), index)
  }

  const wellFiles = fs.readdirSync(CACHE).filter(name => /^wells-d\d+-p\d+\.json$/.test(name)).sort()
  const wellOut = fs.createWriteStream(path.join(WORK, 'co-wells.geojsonl'))
  const wellSearch = new Map()
  const wellCounts = new Map()
  const divWell = new Map()
  let wells = 0
  let wellsSkipped = 0
  for (const name of wellFiles) {
    for (const row of rowsOf(readJson(path.join(CACHE, name)))) {
      const feature = mapWell(row)
      if (!feature) {
        wellsSkipped += 1
        continue
      }
      wellOut.write(`${JSON.stringify(feature)}\n`)
      wells += 1
      const props = feature.properties
      const district = Number(props.b) || 0
      const division = Number(props.div) || 0
      bump(wellCounts, district)
      bump(divWell, division)
      if (district && division && !divisionByDistrict.has(district)) divisionByDistrict.set(district, division)
      const [lon, lat] = feature.geometry.coordinates
      boxes.set(district, grow(boxes.get(district), lon, lat))
      divBoxes.set(division, grow(divBoxes.get(division), lon, lat))
      const hit = { id: props.id, lat, lon }
      if (props.y) hit.y = props.y
      if (props.sid) hit.sid = props.sid
      const list = wellSearch.get(district) || []
      list.push(hit)
      wellSearch.set(district, list)
    }
  }
  wellOut.end()
  await finished(wellOut)
  for (const [district, rows] of wellSearch) {
    if (!district) continue
    writeJson(path.join(SEARCH, `co-w${district}.json`), rows)
  }
  return {
    netRows,
    groups: groups.size,
    pods,
    skipped,
    bothUnits,
    wells,
    wellsSkipped,
    podCounts,
    wellCounts,
    divPod,
    divWell,
    boxes,
    divBoxes,
    divisionByDistrict,
  }
}

async function writePou() {
  const rawPath = path.join(WORK, 'co-pou-raw.geojsonl')
  if (!fs.existsSync(rawPath)) throw new Error(`Missing ${rawPath}. Run fetch_cdss_pou.py first.`)
  const out = fs.createWriteStream(path.join(WORK, 'co-pou.geojsonl'))
  const links = new Map()
  const pouCounts = new Map()
  const divPou = new Map()
  let pou = 0
  let joined = 0
  let gid = 1
  const raw = fs.readFileSync(rawPath, 'utf8')
  for (const line of raw.split('\n')) {
    if (!line) continue
    const feature = JSON.parse(line)
    const props = mapParcelProps(feature.properties || {})
    if (props.wrs) joined += 1
    props.gid = gid
    const next = {
      type: 'Feature',
      id: gid,
      geometry: feature.geometry,
      properties: props,
    }
    gid += 1
    out.write(`${JSON.stringify(next)}\n`)
    pou += 1
    const district = Number(props.b) || 0
    const division = Number(props.div) || 0
    bump(pouCounts, district)
    bump(divPou, division)
    const anchorLon = Number(feature.properties?._lon)
    const anchorLat = Number(feature.properties?._lat)
    if (!Number.isFinite(anchorLon) || !Number.isFinite(anchorLat) || !props.wrs) continue
    for (const wdid of props.wrs.split(',')) {
      const home = districtOf(wdid)
      if (!home) continue
      const bucket = links.get(home) || {}
      const list = bucket[wdid] || []
      if (!list.some(row => row[0] === anchorLon && row[1] === anchorLat)) list.push([anchorLon, anchorLat])
      bucket[wdid] = list
      links.set(home, bucket)
    }
  }
  out.end()
  await finished(out)
  fs.mkdirSync(LINKS, { recursive: true })
  for (const [district, index] of links) {
    writeJson(path.join(LINKS, `co-u${district}.json`), index)
  }
  return { pou, joined, pouCounts, divPou }
}

async function main() {
  const pouOnly = process.argv.includes('--pou')
  const fetched = new Date().toISOString().slice(0, 10)
  const names = await districtNames()
  const statsPath = path.join(WORK, 'co-stats.json')
  const prior = fs.existsSync(statsPath) ? readJson(statsPath) : {}
  if (pouOnly) {
    const pou = await writePou()
    const areasPath = path.join(ROOT, 'public', 'data', 'co-areas.json')
    if (fs.existsSync(areasPath)) {
      const catalog = readJson(areasPath)
      for (const area of catalog.areas || []) {
        if (area.kind === 'division') area.pou = pou.divPou.get(area.div) || 0
        if (area.kind === 'district') area.pou = pou.pouCounts.get(area.b) || 0
      }
      writeJson(areasPath, catalog, true)
    }
    const stats = { ...prior, fetched, pou: pou.pou, pouJoined: pou.joined }
    writeJson(statsPath, stats)
    console.log(`pou ${pou.pou} joined ${pou.joined}`)
    return
  }
  const points = await writePoints()
  const areas = []
  const polygon = loadAreaBounds()
  for (const div of Object.keys(DIVISIONS).map(Number)) {
    const fromPoly = polygon?.divisions?.find(row => Number(row.div) === div)
    areas.push({
      id: `d${div}`,
      kind: 'division',
      div,
      name: DIVISIONS[div],
      bounds: fromPoly?.bounds || boundsOf(points.divBoxes.get(div)),
      pods: points.divPod.get(div) || 0,
      wells: points.divWell.get(div) || 0,
      pou: prior.divPou?.[div] || 0,
    })
  }
  const districtIds = new Set([...points.podCounts.keys(), ...points.wellCounts.keys(), ...names.keys()])
  for (const district of [...districtIds].filter(id => id > 0).sort((a, b) => a - b)) {
    const fromPoly = polygon?.districts?.find(row => Number(row.b) === district)
    const name = names.get(district) || fromPoly?.name || ''
    const row = {
      id: String(district),
      kind: 'district',
      b: district,
      bounds: fromPoly?.bounds || boundsOf(points.boxes.get(district)),
      pods: points.podCounts.get(district) || 0,
      wells: points.wellCounts.get(district) || 0,
      pou: 0,
    }
    const div = fromPoly?.div || points.divisionByDistrict.get(district)
    if (div) row.div = Number(div)
    if (name) row.name = name
    areas.push(row)
  }
  writeJson(path.join(ROOT, 'public', 'data', 'co-areas.json'), { fetched, areas }, true)
  const stats = {
    fetched,
    netRows: points.netRows,
    groups: points.groups,
    pods: points.pods,
    podsSkipped: points.skipped,
    bothUnits: points.bothUnits,
    wells: points.wells,
    wellsSkipped: points.wellsSkipped,
    districts: areas.filter(row => row.kind === 'district').length,
    pou: prior.pou || 0,
    pouJoined: prior.pouJoined || 0,
  }
  writeJson(statsPath, stats)
  console.log(JSON.stringify(stats))
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
