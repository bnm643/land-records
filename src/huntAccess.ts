/** Hunting units and public access.
 * Polygons are requested for the current view. The statewide files are not downloaded.
 * Surface management is the BLM cached map, plus a point query for the manager name.
 */

export const HUNT_MIN_ZOOM = 5
export const HUNT_MAX_SPAN = 14
export const ACCESS_MIN_ZOOM = 7
export const ACCESS_MAX_SPAN = 5

export type AccessKind = 'hunt' | 'access' | 'manager'

export interface AccessRecord {
  unit: string
  name: string
  label: string
  agency: string
  program: string
  manager: string
  href: string
  acres: string
  note: string
  noteLabel: string
}

interface ServiceDef {
  id: string
  kind: AccessKind
  query: string
  outFields: string
  where?: string
  agency: string
  program: string
  cap: string
}

const SERVICES: ServiceDef[] = [
  {
    id: 'id-gmu',
    kind: 'hunt',
    query: 'https://gisportal-idfg.idaho.gov/hosting/rest/services/Hunting/MapServer/3/query',
    outFields: 'NAME,Elk_Zone,regular_deer_url,elkZone_url_1,gmu_wtd_url',
    agency: 'Idaho Fish and Game',
    program: 'Game management unit',
    cap: '200',
  },
  {
    id: 'co-gmu',
    kind: 'hunt',
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWAdminData/FeatureServer/6/query',
    outFields: 'GMUID,COUNTY',
    agency: 'Colorado Parks and Wildlife',
    program: 'Big game game management unit',
    cap: '300',
  },
  {
    id: 'mt-hunt',
    kind: 'hunt',
    query: 'https://fwp-gis.mt.gov/arcgis/rest/services/admbnd/huntingDistricts/MapServer/11/query',
    outFields: 'DISTRICT,DEERWEBPAGE,ELKWEBPAGE,MAPLINK,REGYEAR',
    agency: 'Montana Fish, Wildlife & Parks',
    program: 'Deer, elk, and mountain lion district',
    cap: '200',
  },
  {
    id: 'ut-gmu',
    kind: 'hunt',
    query: 'https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/WMUs/FeatureServer/0/query',
    outFields: 'Boundary_Name,Unit_ID',
    agency: 'Utah Division of Wildlife Resources',
    program: 'Mule deer wildlife management unit',
    cap: '200',
  },
  {
    id: 'id-access',
    kind: 'access',
    query: 'https://gisportal-idfg.idaho.gov/hosting/rest/services/Access/Access/MapServer/1/query',
    outFields: 'NAME,ACTIVE,GeneralArea,Acreage',
    where: "ACTIVE='Y'",
    agency: 'Idaho Fish and Game',
    program: 'Access Yes!',
    cap: '200',
  },
  {
    id: 'co-trust',
    kind: 'access',
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWAdminData/FeatureServer/5/query',
    outFields: 'PropName,PropType,Acres,CPW_URL',
    where: "PropType='STL'",
    agency: 'Colorado Parks and Wildlife',
    program: 'State Trust Land access',
    cap: '800',
  },
  {
    id: 'mt-block',
    kind: 'access',
    query: 'https://fwp-gis.mt.gov/arcgis/rest/services/wild/hpNewBMA_MIL/MapServer/5/query',
    outFields: 'BMANUM,BMANAME,PTYPE,PDFMAP,ACCESSINFO',
    agency: 'Montana Fish, Wildlife & Parks',
    program: 'Block Management',
    cap: '800',
  },
  {
    id: 'or-wmu',
    kind: 'hunt',
    query: 'https://nrimp.dfw.state.or.us/arcgis/rest/services/ODFW_Admin/WildlifeManagementUnits/FeatureServer/0/query',
    outFields: 'UNIT_NUM,UNIT_NAME,Acres',
    agency: 'Oregon Department of Fish and Wildlife',
    program: 'Wildlife management unit',
    cap: '200',
  },
  {
    id: 'nv-hunt',
    kind: 'hunt',
    query: 'https://services.arcgis.com/RyxlXSfFi87rAosq/arcgis/rest/services/NDOW_Hunt_Units/FeatureServer/0/query',
    outFields: 'display_name,is_open,is_active',
    where: "is_active='true'",
    agency: 'Nevada Department of Wildlife',
    program: 'Hunt unit',
    cap: '200',
  },
  {
    id: 'wy-elk',
    kind: 'hunt',
    query: 'https://services6.arcgis.com/cWzdqIyxbijuhPLw/ArcGIS/rest/services/ElkHuntAreas/FeatureServer/0/query',
    outFields: 'HUNTAREA,HUNTNAME,HERDNAME,Region',
    agency: 'Wyoming Game and Fish Department',
    program: 'Elk hunt area',
    cap: '200',
  },
  {
    id: 'or-access',
    kind: 'access',
    query: 'https://nrimp.dfw.state.or.us/arcgis/rest/services/ORHAM/Access_and_Habitat_Areas/FeatureServer/0/query',
    outFields: 'NAME,Acres,OpenAccess',
    where: 'OpenAccess=1',
    agency: 'Oregon Department of Fish and Wildlife',
    program: 'Access and Habitat',
    cap: '200',
  },
  {
    id: 'wy-walkin',
    kind: 'access',
    query: 'https://services6.arcgis.com/cWzdqIyxbijuhPLw/ArcGIS/rest/services/WalkInHuntingBoundaries/FeatureServer/0/query',
    outFields: 'WIA_NO,COUNTY,Label,AccessDates,Acres,Species,WIH_Name',
    where: "Type='Boundary'",
    agency: 'Wyoming Game and Fish Department',
    program: 'Walk-in hunting',
    cap: '200',
  },
  {
    id: 'wy-hma',
    kind: 'access',
    query: 'https://services6.arcgis.com/cWzdqIyxbijuhPLw/ArcGIS/rest/services/HunterManagementAreaBoundaries/FeatureServer/0/query',
    outFields: 'HMA_NAME,Label,Acres,Species',
    where: "Type='Boundary'",
    agency: 'Wyoming Game and Fish Department',
    program: 'Hunter management area',
    cap: '200',
  },
  {
    id: 'blm-sma',
    kind: 'manager',
    query: 'https://gis.blm.gov/natl/rest/services/lands/BLM_Natl_SMA_Cached_with_PriUnk/MapServer/1/query',
    outFields: 'ADMIN_AGENCY_CODE,ADMIN_UNIT_NAME',
    agency: 'Bureau of Land Management',
    program: 'Surface Management Agency',
    cap: '5',
  },
]

const MANAGER_LABEL: Record<string, string> = {
  BLM: 'BLM',
  USFS: 'U.S. Forest Service',
  FS: 'U.S. Forest Service',
  ST: 'State',
  STATE: 'State',
  PVT: 'Private',
  PRI: 'Private',
  NPS: 'National Park Service',
  FWS: 'U.S. Fish and Wildlife Service',
  USFW: 'U.S. Fish and Wildlife Service',
  BOR: 'Bureau of Reclamation',
  USBR: 'Bureau of Reclamation',
  BIA: 'Bureau of Indian Affairs',
  DOD: 'Department of Defense',
  DOE: 'Department of Energy',
  LOC: 'Local government',
  UNK: 'Unknown',
}

const byId = new Map(SERVICES.map(service => [service.id, service]))

/** Property MapLibre promotes to the feature id. Hover state needs one id per polygon. */
export const ACCESS_ID_PROP = 'fid'

export function huntGeoJsonPromoteId(sourceLayer: string | null | undefined): string | undefined {
  if (sourceLayer === 'hunt' || sourceLayer === 'access') return ACCESS_ID_PROP
  return undefined
}

/** A feature id safe to pass to setFeatureState. A missing id would highlight every feature. */
export function accessFeatureId(id: unknown): string | number | null {
  if (typeof id === 'number') return Number.isFinite(id) ? id : null
  if (typeof id === 'string' && id.trim()) return id
  return null
}

export function accessFid(record: AccessRecord, index: number): string {
  return `${index + 1}:${record.unit}:${record.label}:${record.name}`
}

export function isAccessSource(sourceLayer: string | null | undefined): boolean {
  return sourceLayer === 'hunt' || sourceLayer === 'access' || sourceLayer === 'manager'
}

export function polygonsInView(kind: 'hunt' | 'access', zoom: number, spanDeg: number): boolean {
  if (!Number.isFinite(zoom) || !Number.isFinite(spanDeg) || spanDeg <= 0) return false
  if (kind === 'hunt') return zoom >= HUNT_MIN_ZOOM && spanDeg <= HUNT_MAX_SPAN
  return zoom >= ACCESS_MIN_ZOOM && spanDeg <= ACCESS_MAX_SPAN
}

/** Generalize boundaries in degrees. Full agency geometry is too heavy for a view query. */
export function outlineOffsetDegrees(zoom: number): number {
  if (!Number.isFinite(zoom)) return 0.02
  if (zoom >= 12) return 0.001
  if (zoom >= 10) return 0.002
  if (zoom >= 8) return 0.006
  return 0.02
}

export function safeHttpsUrl(value: unknown): string {
  if (value == null) return ''
  const text = String(value).trim()
  if (!text || /\s/.test(text) || text.length > 500) return ''
  try {
    const url = new URL(text)
    if (url.protocol !== 'https:') return ''
    return url.toString()
  } catch {
    return ''
  }
}

/** First https URL in a published field. Some services wrap the link in an anchor. */
export function firstHttpsUrl(value: unknown): string {
  if (value == null) return ''
  const direct = safeHttpsUrl(value)
  if (direct) return direct
  const match = String(value).match(/https:\/\/[^\s"'<>]+/i)
  if (!match) return ''
  return safeHttpsUrl(match[0].replace(/&amp;/g, '&').replace(/["']+$/, ''))
}

function text(value: unknown): string {
  if (value == null) return ''
  const raw = String(value).trim()
  if (!raw || raw.toLowerCase() === 'null') return ''
  return raw
}

function unitCode(value: unknown): string {
  const raw = text(value)
  return raw.replace(/^0+(?=\d)/, '')
}

function placeName(value: unknown): string {
  const raw = text(value)
  if (raw.length > 2 && raw === raw.toUpperCase() && /[A-Z]/.test(raw)) {
    return raw.toLowerCase().replace(/(^|[\s/])([a-z])/g, (_all, sep: string, char: string) => sep + char.toUpperCase())
  }
  return raw
}

function acresLabel(value: unknown): string {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return ''
  return String(Math.round(number)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

function blank(service: ServiceDef, patch: Partial<AccessRecord>): AccessRecord {
  return {
    unit: '',
    name: '',
    label: '',
    agency: service.agency,
    program: service.program,
    manager: '',
    href: '',
    acres: '',
    note: '',
    noteLabel: '',
    ...patch,
  }
}

export function managerLabel(code: unknown): string {
  const key = text(code).toUpperCase()
  if (!key) return ''
  return MANAGER_LABEL[key] || key
}

function recordFromAttributes(service: ServiceDef, attrs: Record<string, unknown>): AccessRecord | null {
  if (service.id === 'id-gmu') {
    const unit = unitCode(attrs.NAME)
    if (!unit) return null
    const zone = text(attrs.Elk_Zone)
    return blank(service, {
      unit,
      label: unit,
      note: zone,
      noteLabel: zone ? 'Elk zone' : '',
      href: firstHttpsUrl(attrs.regular_deer_url) || firstHttpsUrl(attrs.elkZone_url_1) || firstHttpsUrl(attrs.gmu_wtd_url),
    })
  }
  if (service.id === 'co-gmu') {
    const unit = unitCode(attrs.GMUID)
    if (!unit) return null
    return blank(service, { unit, label: unit, name: placeName(attrs.COUNTY) })
  }
  if (service.id === 'mt-hunt') {
    const unit = unitCode(attrs.DISTRICT)
    if (!unit) return null
    const year = text(attrs.REGYEAR)
    return blank(service, {
      unit,
      label: unit,
      note: year ? `${year} season` : '',
      noteLabel: year ? 'Season' : '',
      href: safeHttpsUrl(attrs.DEERWEBPAGE) || safeHttpsUrl(attrs.ELKWEBPAGE) || safeHttpsUrl(attrs.MAPLINK),
    })
  }
  if (service.id === 'ut-gmu') {
    const unit = text(attrs.Unit_ID)
    const name = text(attrs.Boundary_Name)
    if (!unit && !name) return null
    return blank(service, { unit, name, label: unit || name })
  }
  if (service.id === 'id-access') {
    if (text(attrs.ACTIVE) === 'N') return null
    const name = text(attrs.NAME) || text(attrs.GeneralArea)
    if (!name) return null
    return blank(service, { name, label: name, acres: acresLabel(attrs.Acreage) })
  }
  if (service.id === 'co-trust') {
    const name = text(attrs.PropName)
    if (!name) return null
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      href: safeHttpsUrl(attrs.CPW_URL),
    })
  }
  if (service.id === 'mt-block') {
    const name = text(attrs.BMANAME)
    const unit = unitCode(attrs.BMANUM)
    if (!name && !unit) return null
    const kind = Number(attrs.PTYPE)
    const permission = kind === 1
      ? 'Hunter requests permission'
      : kind === 2
        ? 'Landowner or FWP gives permission'
        : ''
    return blank(service, {
      unit,
      name: name || `Block ${unit}`,
      label: name || unit,
      href: safeHttpsUrl(attrs.PDFMAP) || safeHttpsUrl(attrs.ACCESSINFO),
      note: permission,
      noteLabel: permission ? 'Permission' : '',
    })
  }
  if (service.id === 'or-wmu') {
    const unit = unitCode(attrs.UNIT_NUM)
    const name = placeName(attrs.UNIT_NAME)
    if (!unit && !name) return null
    return blank(service, { unit, name, label: unit || name, acres: acresLabel(attrs.Acres) })
  }
  if (service.id === 'nv-hunt') {
    const name = text(attrs.display_name)
    if (!name) return null
    const open = text(attrs.is_open).toLowerCase()
    const closed = open === 'false' || open === '0'
    return blank(service, {
      unit: name,
      label: name,
      note: closed ? 'Closed' : '',
      noteLabel: closed ? 'Status' : '',
    })
  }
  if (service.id === 'wy-elk') {
    const unit = text(attrs.HUNTAREA)
    const name = text(attrs.HUNTNAME) || text(attrs.HERDNAME)
    if (!unit && !name) return null
    const herd = text(attrs.HERDNAME)
    const note = herd && herd !== name ? herd : ''
    return blank(service, { unit, name, label: unit || name, note, noteLabel: note ? 'Herd' : '' })
  }
  if (service.id === 'or-access') {
    const name = text(attrs.NAME)
    if (!name) return null
    return blank(service, { name, label: name, acres: acresLabel(attrs.Acres) })
  }
  if (service.id === 'wy-walkin') {
    const name = text(attrs.WIH_Name) || text(attrs.Label)
    if (!name) return null
    const species = text(attrs.Species)
    const dates = text(attrs.AccessDates)
    const note = [species, dates].filter(Boolean).join(', ')
    return blank(service, {
      unit: text(attrs.WIA_NO),
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      note,
      noteLabel: note ? 'Season' : '',
    })
  }
  if (service.id === 'wy-hma') {
    const name = text(attrs.HMA_NAME) || text(attrs.Label)
    if (!name) return null
    const species = text(attrs.Species)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      note: species,
      noteLabel: species ? 'Species' : '',
    })
  }
  if (service.id === 'blm-sma') {
    const manager = managerLabel(attrs.ADMIN_AGENCY_CODE)
    if (!manager) return null
    const name = text(attrs.ADMIN_UNIT_NAME)
    return blank(service, { manager, name, label: manager })
  }
  return null
}

function queryParams(service: ServiceDef, geometry: string, geometryType: 'esriGeometryPoint' | 'esriGeometryEnvelope', offset?: number): string {
  const params = new URLSearchParams({
    geometry,
    geometryType,
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: service.outFields,
    returnGeometry: geometryType === 'esriGeometryPoint' ? 'false' : 'true',
    outSR: '4326',
    returnZ: 'false',
    returnM: 'false',
    resultRecordCount: geometryType === 'esriGeometryPoint' ? '5' : service.cap,
    f: 'json',
  })
  if (service.where) params.set('where', service.where)
  if (offset != null) params.set('maxAllowableOffset', String(offset))
  return `${service.query}?${params.toString()}`
}

export function pointQueryUrl(id: string, lng: number, lat: number): string | null {
  const service = byId.get(id)
  if (!service || !Number.isFinite(lng) || !Number.isFinite(lat)) return null
  return queryParams(service, `${lng},${lat}`, 'esriGeometryPoint')
}

export function viewQueryUrl(
  id: string,
  west: number,
  south: number,
  east: number,
  north: number,
  offsetDegrees: number,
): string | null {
  const service = byId.get(id)
  if (!service || service.kind === 'manager') return null
  if (![west, south, east, north, offsetDegrees].every(Number.isFinite)) return null
  return queryParams(service, `${west},${south},${east},${north}`, 'esriGeometryEnvelope', offsetDegrees)
}

interface EsriFeature {
  attributes?: Record<string, unknown>
  geometry?: { rings?: number[][][] }
}

function asFeatures(payload: unknown): EsriFeature[] {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as EsriFeature[] : []
}

export function recordFromPayload(id: string, payload: unknown): AccessRecord | null {
  const service = byId.get(id)
  if (!service) return null
  for (const feature of asFeatures(payload)) {
    const record = recordFromAttributes(service, feature.attributes || {})
    if (record) return record
  }
  return null
}

function round5(value: number): number {
  return Math.round(value * 1e5) / 1e5
}

function cleanRing(ring: number[][]): [number, number][] {
  const line: [number, number][] = []
  for (const pair of ring) {
    if (!pair || pair.length < 2 || !Number.isFinite(pair[0]) || !Number.isFinite(pair[1])) continue
    const next: [number, number] = [round5(pair[0]), round5(pair[1])]
    const prev = line.at(-1)
    if (prev && prev[0] === next[0] && prev[1] === next[1]) continue
    line.push(next)
  }
  if (line.length >= 3) {
    const first = line[0]
    const last = line[line.length - 1]
    if (first[0] !== last[0] || first[1] !== last[1]) line.push([first[0], first[1]])
  }
  return line.length >= 4 ? line : []
}

function signedArea(ring: [number, number][]): number {
  let sum = 0
  for (let i = 0; i < ring.length - 1; i += 1) {
    const a = ring[i]
    const b = ring[i + 1]
    sum += a[0] * b[1] - b[0] * a[1]
  }
  return sum / 2
}

function ringInterior(ring: [number, number][]): [number, number] {
  let lon = 0
  let lat = 0
  const count = Math.max(1, ring.length - 1)
  for (let i = 0; i < count; i += 1) {
    lon += ring[i][0]
    lat += ring[i][1]
  }
  return [lon / count, lat / count]
}

function ringContains(lon: number, lat: number, ring: [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]
    const yi = ring[i][1]
    const xj = ring[j][0]
    const yj = ring[j][1]
    const intersect = ((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi)
    if (intersect) inside = !inside
  }
  return inside
}

/** Esri exterior rings are clockwise (negative area in longitude/latitude). */
export function geometryFromRings(rings: number[][][] | undefined): GeoJSON.Polygon | GeoJSON.MultiPolygon | null {
  const cleaned = (rings || []).map(cleanRing).filter(ring => ring.length >= 4)
  if (!cleaned.length) return null
  const outers: [number, number][][] = []
  const holes: [number, number][][] = []
  for (const ring of cleaned) {
    if (signedArea(ring) < 0) outers.push(ring)
    else holes.push(ring)
  }
  const shells = outers.length ? outers : cleaned
  const extras = outers.length ? holes : []
  const polygons: [number, number][][][] = shells.map(outer => [outer])
  for (const hole of extras) {
    const sample = ringInterior(hole)
    const host = polygons.findIndex(poly => ringContains(sample[0], sample[1], poly[0]))
    if (host >= 0) polygons[host].push(hole)
    else polygons.push([hole])
  }
  if (polygons.length === 1) return { type: 'Polygon', coordinates: polygons[0] }
  return { type: 'MultiPolygon', coordinates: polygons }
}

export function featuresFromEsri(id: string, payload: unknown): GeoJSON.FeatureCollection {
  const service = byId.get(id)
  const features: GeoJSON.Feature[] = []
  if (!service) return { type: 'FeatureCollection', features }
  let index = 0
  for (const feature of asFeatures(payload)) {
    const record = recordFromAttributes(service, feature.attributes || {})
    const geometry = geometryFromRings(feature.geometry?.rings)
    if (!record || !geometry) continue
    const fid = accessFid(record, index)
    index += 1
    features.push({
      type: 'Feature',
      id: fid,
      properties: { ...record, [ACCESS_ID_PROP]: fid },
      geometry,
    })
  }
  return { type: 'FeatureCollection', features }
}

export function accessDetailRows(props: Record<string, unknown>): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = []
  const push = (label: string, value: unknown) => {
    const shown = text(value)
    if (shown) rows.push({ label, value: shown })
  }
  push('Unit', props.unit)
  if (text(props.name) && text(props.name) !== text(props.unit)) push('Name', props.name)
  push('Manager', props.manager)
  push('Program', props.program)
  push('Acres', props.acres)
  push(text(props.noteLabel) || 'Note', props.note)
  return rows
}
