#!/usr/bin/env node
/**
 * Rebuild public/data/links from PMTiles when the GeoJSONL scratch is gone.
 * Does not write a .pmtiles file. Prefer build_right_links.py when the
 * GeoJSONL extract is available — tile geometries are clipped.
 *
 *   node scripts/etl/build_right_links_from_tiles.mjs \
 *     --pods public/data/tiles/id-pods.pmtiles \
 *     --pou public/data/tiles/id-pou.pmtiles \
 *     --out public/data/links
 */
import fs from 'node:fs'
import path from 'node:path'
import { PMTiles, tileIdToZxy } from 'pmtiles'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'

class NodeSource {
  constructor(file) {
    this.path = file
    this.fd = fs.openSync(file, 'r')
  }
  getKey() { return this.path }
  getBytes(offset, length) {
    const buf = Buffer.alloc(length)
    const n = fs.readSync(this.fd, buf, 0, length, offset)
    return Promise.resolve({ data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + n) })
  }
}

function round5(value) {
  return Math.round(value * 1e5) / 1e5
}

function basinOf(props, wr) {
  const raw = props.b
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && /^\d+$/.test(raw)) return Number(raw)
  const match = /^(\d+)\s*-\s*\d+/.exec(String(wr || '').trim())
  return match ? Number(match[1]) : null
}

function rightsOf(props) {
  const wrs = String(props.wrs || '').trim()
  if (wrs) {
    const seen = []
    for (const part of wrs.split(',')) {
      const wr = part.trim()
      if (wr && !seen.includes(wr)) seen.push(wr)
    }
    if (seen.length) return seen
  }
  const wr = String(props.wr || '').trim()
  return wr ? [wr] : []
}

async function tilesAtMaxZoom(archive) {
  const header = await archive.getHeader()
  async function leaves(offset, length) {
    const entries = await archive.cache.getDirectory(archive.source, offset, length, header)
    const out = []
    for (const entry of entries) {
      if (entry.runLength === 0) out.push(...await leaves(header.leafDirectoryOffset + entry.offset, entry.length))
      else out.push(entry)
    }
    return out
  }
  const root = await archive.cache.getDirectory(
    archive.source,
    header.rootDirectoryOffset,
    header.rootDirectoryLength,
    header,
  )
  const dirs = []
  for (const entry of root) {
    if (entry.runLength === 0) dirs.push(...await leaves(header.leafDirectoryOffset + entry.offset, entry.length))
    else dirs.push(entry)
  }
  const tiles = []
  for (const entry of dirs) {
    for (let i = 0; i < entry.runLength; i++) {
      const [z, x, y] = tileIdToZxy(entry.tileId + i)
      if (z === header.maxZoom) tiles.push([z, x, y])
    }
  }
  return tiles
}

function addUnique(rows, row) {
  if (rows.some(item => item[0] === row[0] && item[1] === row[1])) return
  rows.push(row)
}

async function readPods(file) {
  const archive = new PMTiles(new NodeSource(file))
  const tiles = await tilesAtMaxZoom(archive)
  const byBasin = new Map()
  let points = 0
  let done = 0
  for (const [z, x, y] of tiles) {
    const resp = await archive.getZxy(z, x, y)
    done += 1
    if (done % 4000 === 0) console.log(`  pods ${done}/${tiles.length}`, flushLog())
    if (!resp) continue
    const tile = new VectorTile(new PbfReader(new Uint8Array(resp.data)))
    const layer = tile.layers.pods
    if (!layer) continue
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i)
      const props = feature.properties
      const wr = String(props.wr || '').trim()
      const basin = basinOf(props, wr)
      const geom = feature.toGeoJSON(x, y, z).geometry
      if (!wr || basin == null || geom?.type !== 'Point') continue
      const lon = round5(geom.coordinates[0])
      const lat = round5(geom.coordinates[1])
      const owner = String(props.o || '').trim()
      const row = owner ? [lon, lat, owner] : [lon, lat]
      const bucket = byBasin.get(basin) || new Map()
      byBasin.set(basin, bucket)
      const rows = bucket.get(wr) || []
      addUnique(rows, row)
      bucket.set(wr, rows)
      points += 1
    }
  }
  console.log(`pods read ${points} from ${tiles.length} tiles`)
  return byBasin
}

function ringAnchor(ring) {
  if (!ring || ring.length < 3) return null
  const closed = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
  const pts = closed ? ring.slice(0, -1) : ring
  if (pts.length < 3) return null
  let twice = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < pts.length; i++) {
    const x1 = pts[i][0]
    const y1 = pts[i][1]
    const next = pts[(i + 1) % pts.length]
    const cross = x1 * next[1] - next[0] * y1
    twice += cross
    cx += (x1 + next[0]) * cross
    cy += (y1 + next[1]) * cross
  }
  if (Math.abs(twice) < 1e-12) return null
  return { lon: cx / (3 * twice), lat: cy / (3 * twice), area: Math.abs(twice) / 2 }
}

function largestAnchor(geometry) {
  if (!geometry) return null
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : []
  let best = null
  for (const poly of polys) {
    const hit = ringAnchor(poly[0] || [])
    if (hit && (!best || hit.area > best.area)) best = hit
  }
  return best
}

async function readPous(file) {
  const archive = new PMTiles(new NodeSource(file))
  const tiles = await tilesAtMaxZoom(archive)
  /** gid -> largest clipped piece, used as the line anchor */
  const fields = new Map()
  let done = 0
  for (const [z, x, y] of tiles) {
    const resp = await archive.getZxy(z, x, y)
    done += 1
    if (done % 2000 === 0) console.log(`  pou ${done}/${tiles.length}`)
    if (!resp) continue
    const tile = new VectorTile(new PbfReader(new Uint8Array(resp.data)))
    const layer = tile.layers.pou
    if (!layer) continue
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i)
      const props = feature.properties
      const rights = rightsOf(props)
      const basin = basinOf(props, rights[0])
      if (!rights.length || basin == null) continue
      const gid = String(props.gid || '')
      const geom = feature.toGeoJSON(x, y, z).geometry
      const anchor = largestAnchor(geom)
      if (!anchor) continue
      const key = gid || `${basin}|${rights.join(',')}|${round5(anchor.lon)}|${round5(anchor.lat)}`
      const row = fields.get(key) || { basin, rights, lon: anchor.lon, lat: anchor.lat, area: anchor.area }
      for (const wr of rights) if (!row.rights.includes(wr)) row.rights.push(wr)
      if (anchor.area > row.area) {
        row.lon = anchor.lon
        row.lat = anchor.lat
        row.area = anchor.area
      }
      fields.set(key, row)
    }
  }
  const byBasin = new Map()
  for (const row of fields.values()) {
    const coord = [round5(row.lon), round5(row.lat)]
    const bucket = byBasin.get(row.basin) || new Map()
    byBasin.set(row.basin, bucket)
    for (const wr of row.rights) {
      const rows = bucket.get(wr) || []
      addUnique(rows, coord)
      bucket.set(wr, rows)
    }
  }
  console.log(`pou fields ${fields.size} from ${tiles.length} tiles`)
  return byBasin
}

function flushLog() { return '' }

function writeBasins(byBasin, dest, prefix) {
  fs.mkdirSync(dest, { recursive: true })
  const basins = [...byBasin.keys()].sort((a, b) => a - b)
  let multi = 0
  let rights = 0
  for (const basin of basins) {
    const rows = byBasin.get(basin)
    const payload = {}
    for (const wr of [...rows.keys()].sort()) {
      payload[wr] = rows.get(wr)
      rights += 1
      if (rows.get(wr).length > 1) multi += 1
    }
    fs.writeFileSync(path.join(dest, `${prefix}${basin}.json`), JSON.stringify(payload))
  }
  console.log(`${prefix} basins ${basins.length} rights ${rights} with multiple points ${multi}`)
}

function arg(name) {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : ''
}

const pods = arg('--pods')
const pou = arg('--pou')
const out = arg('--out')
if (!out || (!pods && !pou)) {
  console.error('usage: build_right_links_from_tiles.mjs --out DIR [--pods FILE] [--pou FILE]')
  process.exit(2)
}
if (pods) writeBasins(await readPods(pods), out, 'p')
if (pou) writeBasins(await readPous(pou), out, 'u')
