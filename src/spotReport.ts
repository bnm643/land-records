/** What's here: every layer feature at one point, plus the nearest stream and canal. */

import { canalFacts } from './canals'
import { fieldSpotLabel } from './fieldOverlays'
import { safeHttpsUrl } from './huntAccess'
import { wildlifeAccessSpotLabel } from './wildlifeAccess'
import { infraSpotLabel, isInfraLayer } from './infraLayers'
import { isNationalOverlayLayer, nationalSpotLabel } from './nationalOverlays'
import { epaSpotLabel, isEpaOverlayLayer } from './epaOverlays'
import { isNaturalResourceLayer, naturalResourceSpotLabel } from './naturalResourceLayers'
import { isTrustLeaseLayer, trustLeaseSpotLabel } from './trustLeases'
import { isZoningLayer, zoningSpotLabel } from './zoningLayers'
import { isNortheastLayer, northeastSpotLabel } from './northeastLayers'
import { isProMapLayer, proMapSpotLabel } from './proMapLayers'

export type SpotGroup =
  | 'water'
  | 'parcel'
  | 'public'
  | 'hunt'
  | 'sage'
  | 'winter'
  | 'manager'
  | 'access'
  | 'grazing'
  | 'easement'
  | 'survey'
  | 'flood'
  | 'soil'
  | 'stream'
  | 'canal'
  | 'fire'
  | 'snow'
  | 'drought'
  | 'route'
  | 'wetland'
  | 'range'
  | 'habitat'
  | 'migration'
  | 'infra'
  | 'natural'
  | 'zoning'
  | 'oil'
  | 'dam'
  | 'epa'
  | 'incentive'

export interface SpotFeature {
  layerId: string
  title: string
  sourceLayer?: string | null
  properties: Record<string, unknown>
}

export interface SpotRow {
  group: SpotGroup
  heading: string
  label: string
  detail: string
  href?: string
}

const HEADING: Record<SpotGroup, string> = {
  water: 'Water',
  parcel: 'Parcel',
  public: 'Public land',
  hunt: 'Hunt unit',
  sage: 'Sage-grouse habitat',
  winter: 'Winter range',
  manager: 'Land manager',
  access: 'Public access',
  grazing: 'Grazing',
  easement: 'Easement',
  survey: 'Public land survey',
  flood: 'Flood zone',
  soil: 'Soils',
  stream: 'Nearest stream',
  canal: 'Nearby canal',
  fire: 'Wildfire',
  snow: 'SNOTEL snowpack',
  drought: 'Drought',
  route: 'Road or trail',
  wetland: 'Wetland',
  range: 'Forest Service range',
  habitat: 'Critical habitat',
  migration: 'Migration corridor',
  infra: 'Infrastructure',
  natural: 'Natural resources',
  zoning: 'Zoning',
  oil: 'Oil and gas',
  dam: 'Dam',
  epa: 'EPA site',
  incentive: 'Federal incentive tract',
}

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).trim()
}

function formatNccpi(value: unknown): string {
  if (value == null || value === '') return ''
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return ''
  return numeric.toFixed(3)
}

export function spotGroup(feature: SpotFeature): SpotGroup {
  const id = feature.layerId
  const source = feature.sourceLayer || ''
  if (source === 'flood' || id.endsWith('-flood') || id === 'nfhl-flood') return 'flood'
  if (source === 'soils' || id.endsWith('-soils') || id === 'ssurgo-soils') return 'soil'
  if (source === 'streams' || source === 'waterbodies' || id === 'nhd-streams' || id === 'nhd-waterbodies') return 'stream'
  if (source === 'canals' || id === 'nhd-canals') return 'canal'
  if (source === 'hunt' || id === 'id-gmu' || id === 'co-gmu' || id === 'mt-hunt' || id === 'ut-gmu') return 'hunt'
  if (source === 'sagegrouse' || id.endsWith('-sage-grouse')) return 'sage'
  if (source === 'winter' || id.includes('-winter-')) return 'winter'
  if (source === 'manager' || id === 'blm-sma') return 'manager'
  if (source === 'access' || id === 'id-access' || id === 'co-trust' || id === 'mt-block') return 'access'
  if (source === 'parcels' || id.endsWith('-parcels') || source === 'taxlots' || id === 'tax-lots') return 'parcel'
  if (source === 'publicland' || id.endsWith('-public-land')) return 'public'
  if (source === 'grazing' || id.endsWith('-grazing') || isTrustLeaseLayer(id)) return 'grazing'
  if (source === 'easements' || id.endsWith('-easements')) return 'easement'
  if (source === 'plss' || id === 'plss-grid') return 'survey'
  if (id === 'nifc-fires' || source === 'fires') return 'fire'
  if (id === 'snotel-stations' || source === 'snotel') return 'snow'
  if (id === 'usdm-drought' || source === 'drought') return 'drought'
  if (id === 'usfs-mvum' || id === 'blm-gtlf' || source === 'mvum' || source === 'blm-routes') return 'route'
  if (id === 'nwi-wetlands' || source === 'wetlands') return 'wetland'
  if (id === 'usfs-range' || source === 'range') return 'range'
  if (id === 'usfws-critical-habitat' || source === 'habitat') return 'habitat'
  if (source === 'migration' || id.endsWith('-migration')) return 'migration'
  if (isInfraLayer(id) || source === 'transmission' || source === 'substations' || source === 'pipelines' || source === 'rail' || source === 'cell-towers' || source === 'asr-towers' || source === 'broadband' || source === 'airports' || source === 'fire-stations' || source === 'hospitals') return 'infra'
  if (id === 'nid-dams' || source === 'dams') return 'dam'
  if (isEpaOverlayLayer(id) || source === 'epa-superfund' || source === 'epa-brownfields' || source === 'epa-echo') return 'epa'
  if (isNationalOverlayLayer(id) || source === 'opportunity-zones' || source === 'energy-communities' || source === 'hubzones') return 'incentive'
  if (isNaturalResourceLayer(id) || isProMapLayer(id)) return 'natural'
  if (isZoningLayer(id) || source === 'zoning') return 'zoning'
  if (source === 'oilgas' || id.endsWith('-oil-gas')) return 'oil'
  return 'water'
}

function rowLabel(group: SpotGroup, props: Record<string, unknown>, title: string, layerId = ''): { label: string; detail: string } {
  if (group === 'flood') {
    const zone = text(props.FLD_ZONE || props.zone)
    const sub = text(props.ZONE_SUBTY || props.subtype)
    const id = text(props.FLD_AR_ID || props.id)
    return {
      label: zone ? `Zone ${zone}` : 'Flood zone',
      detail: [sub, id].filter(Boolean).join(' · '),
    }
  }
  if (group === 'soil') {
    const name = text(props.muname || props.name)
    const key = text(props.mukey)
    const capability = text(props.capability)
    const nccpi = formatNccpi(props.nccpi)
    const bits = [
      capability ? `Capability ${capability}` : '',
      nccpi ? `NCCPI ${nccpi}` : '',
    ].filter(Boolean)
    return {
      label: name || 'Soil map unit',
      detail: bits.length ? bits.join(' · ') : (key ? `Map unit ${key}` : ''),
    }
  }
  if (group === 'stream') {
    const name = text(props.gnis_name || props.name)
    const kind = text(props.kind) === 'waterbody' ? 'Waterbody' : 'Stream'
    return { label: name || `Unnamed ${kind.toLowerCase()}`, detail: kind }
  }
  if (group === 'canal') {
    const facts = canalFacts(props)
    return {
      label: facts.named ? facts.name : `Unnamed ${facts.type.toLowerCase()}`,
      detail: `${facts.type} · ${facts.source}`,
    }
  }
  if (group === 'hunt') {
    const unit = text(props.unit || props.label)
    const name = text(props.name)
    const agency = text(props.agency)
    return {
      label: unit ? `Unit ${unit}` : (name || title),
      detail: [name && name !== unit ? name : '', agency].filter(Boolean).join(' · '),
    }
  }
  if (group === 'sage') {
    return {
      label: text(props.label) || title,
      detail: text(props.agency) || 'Bureau of Land Management',
    }
  }
  if (group === 'winter') {
    const value = text(props.value)
    return {
      label: text(props.species) || title,
      detail: [value, text(props.agency)].filter(Boolean).join(' · '),
    }
  }
  if (group === 'manager') {
    const manager = text(props.manager || props.label)
    const name = text(props.name)
    const program = text(props.program)
    const plain = program === 'Surface Management Agency' ? 'Bureau of Land Management map' : program
    return {
      label: manager || title,
      detail: [name, plain].filter(Boolean).join(' · '),
    }
  }
  if (group === 'access') {
    const name = text(props.name || props.label)
    return {
      label: name || title,
      detail: [text(props.program), text(props.agency)].filter(Boolean).join(' · '),
    }
  }
  if (group === 'parcel') {
    const owner = text(props.o)
    const pid = text(props.pid)
    const acres = text(props.ac)
    const assessed = text(props.assessed)
    const taxClass = text(props.taxClass)
    return {
      label: owner || pid || title,
      detail: [
        pid && owner ? `Parcel ${pid}` : (pid && !owner ? `Parcel ${pid}` : ''),
        acres ? `${acres} acres` : '',
        assessed ? `assessed ${assessed}` : '',
        taxClass,
      ].filter(Boolean).join(' · '),
    }
  }
  if (group === 'public') {
    return { label: text(props.unit || props.mname || props.oname) || title, detail: text(props.mtype) }
  }
  if (group === 'grazing' && isTrustLeaseLayer(layerId)) return trustLeaseSpotLabel(props, title)
  if (group === 'grazing') {
    return { label: text(props.name) || title, detail: text(props.num) }
  }
  if (group === 'easement') {
    return { label: text(props.name) || title, detail: text(props.holder) }
  }
  if (group === 'survey') {
    return { label: text(props.plss || props.label) || title, detail: 'Bureau of Land Management survey' }
  }
  if (group === 'fire' || group === 'snow' || group === 'drought' || group === 'route' || group === 'wetland' || group === 'range') {
    return fieldSpotLabel(layerId, props, title)
  }
  if (group === 'habitat' || group === 'migration') {
    return wildlifeAccessSpotLabel(props, title)
  }
  if (group === 'infra') return infraSpotLabel(layerId, props, title)
  if (group === 'dam' || group === 'incentive') return nationalSpotLabel(layerId, props, title)
  if (group === 'epa') return epaSpotLabel(layerId, props, title)
  if (group === 'natural' && isProMapLayer(layerId)) return proMapSpotLabel(layerId, props, title)
  if (group === 'natural') return naturalResourceSpotLabel(layerId, props, title)
  if (group === 'zoning') return zoningSpotLabel(props)
  if (isNortheastLayer(layerId)) return northeastSpotLabel(props, title)
  if (/-(basins|districts|aquifers|areas|pinelands|highlands)$/.test(layerId) || layerId === 'tx-edwards' || layerId === 'ne-ogallala') {
    const name = text(props.name)
    const code = text(props.b)
    return {
      label: name || title,
      detail: code ? `Area ${code}` : '',
    }
  }
  if (/-(afo|feedlots|oilgas)$/.test(layerId)) {
    const api = text(props.api)
    const name = text(props.name || props.o || props.id)
    return {
      label: api ? 'API ' + api : name || title,
      detail: [api ? text(props.name) : text(props.id), text(props.op || props.o), text(props.lease), text(props.st), text(props.cty), text(props.use), text(props.au) ? text(props.au) + ' animal units' : ''].filter(Boolean).join(' · '),
    }
  }
  if (layerId.endsWith('-ogwells')) {
    const name = text(props.name)
    const id = text(props.id)
    return {
      label: name || id || title,
      detail: [
        id && name ? `API ${id}` : '',
        text(props.o),
        text(props.cty),
        text(props.st) ? `Status ${text(props.st)}` : '',
        text(props.use),
        text(props.dep) ? `Depth ${text(props.dep)}` : '',
      ].filter(Boolean).join(' · '),
    }
  }
  if (layerId.endsWith('-springs')) {
    return {
      label: text(props.name) || title,
      detail: [text(props.cty), text(props.st) ? `Magnitude ${text(props.st)}` : ''].filter(Boolean).join(' · '),
    }
  }
  const right = text(props.wr || props.wrs || props.sid || props.id)
  const source = text(props.src)
  const owner = text(props.o)
  const priority = text(props.pd) || text(props.y)
  return {
    label: right || title,
    detail: [
      priority ? `Priority ${priority}` : '',
      source ? `Source ${source}` : '',
      owner && owner !== right ? owner : '',
    ].filter(Boolean).join(' · '),
  }
}

export const SPOT_QUERY_PX = 4
export const SPOT_POINT_PX = 12
export const SPOT_LINE_PX = 10
export const SPOT_ROW_CAP = 25
export const SPOT_LOOKUP_STATUS = 'Looking up features at this point…'

/** Pixel box around the projected click. Points and lines use a wider box than polygons. */
export function spotHitBox(
  x: number,
  y: number,
  point: boolean,
  line = false,
): [[number, number], [number, number]] {
  const pad = point ? SPOT_POINT_PX : line ? SPOT_LINE_PX : SPOT_QUERY_PX
  return [
    [x - pad, y - pad],
    [x + pad, y + pad],
  ]
}

function rightId(props: Record<string, unknown>): string {
  return text(props.wr || props.wrs || props.sid)
}

export function spotRows(features: SpotFeature[]): SpotRow[] {
  const seen = new Set<string>()
  const rows: SpotRow[] = []
  const taxPids = new Set(
    features
      .filter(feature => feature.layerId === 'tax-lots' || feature.sourceLayer === 'taxlots')
      .map(feature => text(feature.properties.pid))
      .filter(Boolean),
  )
  for (const feature of features) {
    if ((feature.sourceLayer === 'parcels' || feature.layerId.endsWith('-parcels')) && taxPids.has(text(feature.properties.pid))) {
      continue
    }
    const group = spotGroup(feature)
    const { label, detail } = rowLabel(group, feature.properties, feature.title, feature.layerId)
    const right = rightId(feature.properties)
    const key = right
      ? `${group}|${feature.layerId}|${right}`
      : `${group}|${feature.layerId}|${label}|${detail}`
    if (seen.has(key)) continue
    seen.add(key)
    const href = safeHttpsUrl(feature.properties.href)
    rows.push({ group, heading: HEADING[group], label, detail, ...(href ? { href } : {}) })
  }
  const order: SpotGroup[] = ['water', 'parcel', 'zoning', 'public', 'hunt', 'sage', 'winter', 'manager', 'access', 'grazing', 'easement', 'survey', 'flood', 'soil', 'dam', 'epa', 'incentive', 'stream', 'canal', 'fire', 'snow', 'drought', 'route', 'wetland', 'range', 'habitat', 'migration', 'infra', 'natural']
  return rows.toSorted((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.label.localeCompare(b.label))
}

export interface SpotSlice {
  heading: string
  visible: SpotRow[]
  extra: SpotRow[]
  total: number
}

/** Keep the first rows of each group. The rest sit behind a Show all control. */
export function capSpotGroups(rows: SpotRow[], limit = SPOT_ROW_CAP): SpotSlice[] {
  const slices: SpotSlice[] = []
  for (const row of rows) {
    const last = slices[slices.length - 1]
    if (!last || last.heading !== row.heading) {
      slices.push({ heading: row.heading, visible: [], extra: [], total: 0 })
    }
    const slice = slices[slices.length - 1]
    slice.total += 1
    if (slice.visible.length < limit) slice.visible.push(row)
    else slice.extra.push(row)
  }
  return slices
}

function spotLine(row: SpotRow): HTMLParagraphElement {
  const line = document.createElement('p')
  line.className = 'dossier-row'
  const label = document.createElement('strong')
  label.textContent = row.label
  line.append(label)
  if (row.detail) line.append(document.createTextNode(` — ${row.detail}`))
  if (row.href) {
    line.append(document.createTextNode(' '))
    const link = document.createElement('a')
    link.href = row.href
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.textContent = row.group === 'hunt' ? 'Unit page' : (row.group === 'infra' || row.group === 'natural' || row.group === 'zoning' ? 'Official source' : 'Rules')
    line.append(link)
  }
  return line
}

/** Drop a previous What's here paint so a later lookup cannot stack the same sections. */
export function clearSpotGroups(host: HTMLElement): void {
  for (const node of [...host.querySelectorAll('h3.spot-group, p.dossier-row')]) node.remove()
  for (const node of [...host.querySelectorAll('details')]) {
    const summary = node.querySelector('summary')?.textContent || ''
    if (summary.startsWith('Show all ')) node.remove()
  }
}

/** Replace the lookup status with the grouped rows. The loading sentence does not stay. */
export function fillSpotReport(host: HTMLElement, status: HTMLElement, rows: SpotRow[]): void {
  clearSpotGroups(host)
  status.textContent = ''
  status.hidden = true
  if (!rows.length) {
    status.hidden = false
    status.textContent = 'No published features at this point.'
    return
  }
  for (const slice of capSpotGroups(rows)) {
    const title = document.createElement('h3')
    title.className = 'spot-group'
    title.textContent = slice.heading
    host.append(title)
    for (const row of slice.visible) host.append(spotLine(row))
    if (slice.extra.length) {
      const details = document.createElement('details')
      const summary = document.createElement('summary')
      summary.textContent = `Show all ${slice.total}`
      details.append(summary)
      for (const row of slice.extra) details.append(spotLine(row))
      host.append(details)
    }
  }
}

/** A share link is queried at the spot, so the camera has to sit on that point first. */
export function spotCamera(
  spot: string | undefined,
  zoom: number | undefined,
): { lng: number; lat: number; zoom: number | undefined } | null {
  const parsed = parseSpot(spot)
  if (!parsed) return null
  return { lng: parsed.lng, lat: parsed.lat, zoom }
}

export function formatSpot(lat: number, lng: number): string {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`
}

export function parseSpot(value: string | null | undefined): { lat: number; lng: number } | null {
  if (!value) return null
  const [latRaw, lngRaw] = value.split(',')
  const lat = Number(latRaw)
  const lng = Number(lngRaw)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { lat, lng }
}

function ringContains(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = Number(ring[i][0])
    const yi = Number(ring[i][1])
    const xj = Number(ring[j][0])
    const yj = Number(ring[j][1])
    const intersect = ((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi)
    if (intersect) inside = !inside
  }
  return inside
}

function geometryContains(lon: number, lat: number, geometry: { type?: string; coordinates?: unknown } | null | undefined): boolean {
  if (!geometry) return false
  if (geometry.type === 'Polygon') {
    const rings = geometry.coordinates as number[][][]
    return ringContains(lon, lat, rings?.[0] || [])
  }
  if (geometry.type === 'MultiPolygon') {
    return ((geometry.coordinates as number[][][][]) || []).some(poly => ringContains(lon, lat, poly?.[0] || []))
  }
  return false
}

function closestVertex(lon: number, lat: number, coordinates: unknown): number {
  let best = Infinity
  const walk = (value: unknown) => {
    if (!Array.isArray(value)) return
    if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
      const d = (value[0] - lon) ** 2 + (value[1] - lat) ** 2
      if (d < best) best = d
      return
    }
    for (const item of value) walk(item)
  }
  walk(coordinates)
  return best
}

export interface FixtureFeature {
  properties?: Record<string, unknown>
  geometry?: { type?: string; coordinates?: unknown }
}

/** Features whose polygon covers the point, plus the nearest line. Used by fixtures and tests. */
export function featuresAt(features: FixtureFeature[], lon: number, lat: number): FixtureFeature[] {
  const covered = features.filter(feature => geometryContains(lon, lat, feature.geometry))
  let nearest: FixtureFeature | null = null
  let best = Infinity
  for (const feature of features) {
    const type = feature.geometry?.type
    if (type !== 'LineString' && type !== 'MultiLineString') continue
    const distance = closestVertex(lon, lat, feature.geometry?.coordinates)
    if (distance < best) {
      best = distance
      nearest = feature
    }
  }
  return nearest ? [...covered, nearest] : covered
}
