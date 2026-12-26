/** Natural resources: federal mining claims, BLM oil and gas leases, and Forest Service timber harvest.
 * Public agency ArcGIS layers queried for the current view only.
 * Claimant and lessee names, mailing addresses, phones, and emails stay out.
 */

export const MINING_CLAIMS_LAYER_ID = 'blm-mining-claims'
export const OIL_GAS_LEASES_LAYER_ID = 'blm-oil-gas-leases'
export const TIMBER_HARVEST_LAYER_ID = 'usfs-timber-harvest'

export const NATURAL_RESOURCE_LAYER_IDS = [MINING_CLAIMS_LAYER_ID, OIL_GAS_LEASES_LAYER_ID, TIMBER_HARVEST_LAYER_ID] as const
export const NATURAL_RESOURCE_VIEWPORT_DATASETS = ['mining-claims', 'oil-gas-leases', 'timber-harvest'] as const

/** BLM MLRS mining claims that are not closed. Official BLM hub FeatureServer, public, no key. */
export const MINING_CLAIMS_URL =
  'https://nlsdbpubgis.blm.gov/arcgishub/rest/services/HUB/BLM_Natl_MLRS_Mining_Claims_Not_Closed/FeatureServer/0'
/** BLM MLRS oil and gas leases. Official BLM hub FeatureServer, public, no key. */
export const OIL_GAS_LEASES_URL =
  'https://nlsdbpubgis.blm.gov/arcgishub/rest/services/HUB/BLM_Natl_MLRS_Oil_and_Gas_Leases/FeatureServer/0'
/** Forest Service EDW timber harvest, all years. Public, no key. */
export const TIMBER_HARVEST_URL =
  'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_TimberHarvest_01/MapServer/8'

export const MINING_CLAIMS_MIN_ZOOM = 9
export const OIL_GAS_LEASES_MIN_ZOOM = 9
export const TIMBER_HARVEST_MIN_ZOOM = 9
export const NATURAL_RESOURCE_FEATURE_CAP = 1000

export const BLM_MINING_CLAIMS_PAGE =
  'https://www.blm.gov/programs/energy-and-minerals/mining-and-minerals/locatable-minerals/mining-claims'
export const BLM_OIL_GAS_LEASES_PAGE =
  'https://www.blm.gov/programs/energy-and-minerals/oil-and-gas/leasing'
export const USFS_TIMBER_PAGE = 'https://data.fs.usda.gov/geodata/edw/datasets.php?xmlKeyword=Timber+Harvest'

/** Administrative records on the harvest layer are not harvests. */
const TIMBER_WHERE =
  "activity_name NOT IN ('Administrative Changes','Natural Changes (excludes fire)','No Treatment Matrix')"

const BLOCKED = /address|phone|email|mail|cust_?nm|customer|claimant|owner|holder|operator_?nm/i
const PLACEHOLDER = /^(unknown|not available|n\/a|none|null|-999999)$/i

export interface ViewBox {
  west: number
  south: number
  east: number
  north: number
}

export interface NaturalResourceRow {
  label: string
  value: string
}

export interface NaturalResourceFeature {
  type: 'Feature'
  id?: string
  properties: Record<string, unknown>
  geometry: { type: string; coordinates: unknown }
}

/** One published BLM mining-claim record, kept after identical grid squares collapse. */
export interface MiningClaimRecord {
  name: string
  serial: string
  legacy: string
  kind: string
  status: string
  acres: string
  state: string
  href: string
}

interface DatasetSpec {
  id: string
  dataset: string
  url: string
  outFields: string
  where: string
  official: string
  minzoom: number
}

const DATASETS: Record<string, DatasetSpec> = {
  'mining-claims': {
    id: MINING_CLAIMS_LAYER_ID,
    dataset: 'mining-claims',
    url: MINING_CLAIMS_URL,
    outFields: 'OBJECTID,CSE_NAME,BLM_PROD,CSE_NR,LEG_CSE_NR,CSE_DISP,RCRD_ACRS',
    where: '1=1',
    official: BLM_MINING_CLAIMS_PAGE,
    minzoom: MINING_CLAIMS_MIN_ZOOM,
  },
  'oil-gas-leases': {
    id: OIL_GAS_LEASES_LAYER_ID,
    dataset: 'oil-gas-leases',
    url: OIL_GAS_LEASES_URL,
    outFields: 'OBJECTID,CSE_NAME,BLM_PROD,CSE_NR,LEG_CSE_NR,CSE_DISP,RCRD_ACRS,ADMIN_STATE',
    where: "CSE_DISP<>'Closed'",
    official: BLM_OIL_GAS_LEASES_PAGE,
    minzoom: OIL_GAS_LEASES_MIN_ZOOM,
  },
  'timber-harvest': {
    id: TIMBER_HARVEST_LAYER_ID,
    dataset: 'timber-harvest',
    url: TIMBER_HARVEST_URL,
    outFields: 'objectid,admin_forest_name,admin_district_name,sale_name,activity_name,method_desc,fy_completed,fy_awarded,gis_acres,state_abbr',
    where: TIMBER_WHERE,
    official: USFS_TIMBER_PAGE,
    minzoom: TIMBER_HARVEST_MIN_ZOOM,
  },
}

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).trim()
}

function finite(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

function attr(props: Record<string, unknown>, ...keys: string[]): unknown {
  const lower = new Map(Object.entries(props).map(([key, value]) => [key.toLowerCase().replace(/\s+/g, '_'), value]))
  for (const key of keys) {
    const hit = lower.get(key.toLowerCase().replace(/\s+/g, '_'))
    if (hit != null && hit !== '') return hit
  }
  return undefined
}

function clean(value: unknown): string {
  const raw = text(value)
  return !raw || PLACEHOLDER.test(raw) ? '' : raw
}

function titleCase(raw: string): string {
  return raw.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_all, lead: string, ch: string) => lead + ch.toUpperCase())
}

function acresLabel(value: unknown): string {
  const n = finite(value)
  if (n == null || n <= 0) return ''
  return n >= 100 ? Math.round(n).toLocaleString('en-US') : (Math.round(n * 10) / 10).toLocaleString('en-US')
}

/** Strip the harvest-code suffix, for example "Stand Clearcut (EA/RH/FH)" becomes "Stand clearcut". */
export function timberActivityLabel(value: unknown): string {
  const raw = clean(value).replace(/\s*\([^)]*\)\s*$/, '').replace(/\s*\([^)]*\)\s*$/, '').trim()
  if (!raw) return ''
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase().replace(/\bseed-tree\b/g, 'seed-tree')
}

export function isNaturalResourceLayer(id: string | null | undefined): boolean {
  if (!id) return false
  return (NATURAL_RESOURCE_LAYER_IDS as readonly string[]).includes(id.split('--')[0])
}

export function isNaturalResourceViewportDataset(dataset: string | null | undefined): boolean {
  return !!dataset && (NATURAL_RESOURCE_VIEWPORT_DATASETS as readonly string[]).includes(dataset)
}

export function naturalResourceMinZoom(dataset: string): number {
  return DATASETS[dataset]?.minzoom ?? 9
}

/** Simplify geometry by zoom so wide views stay light. */
export function naturalResourceOffsetDegrees(zoom: number): number {
  if (zoom < 10) return 0.002
  if (zoom < 12) return 0.0008
  return 0.0002
}

export function naturalResourceQueryUrl(dataset: string, box: ViewBox, zoom: number): string | null {
  const spec = DATASETS[dataset]
  if (!spec) return null
  const params = new URLSearchParams({
    where: spec.where,
    geometry: `${box.west},${box.south},${box.east},${box.north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: spec.outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: String(NATURAL_RESOURCE_FEATURE_CAP),
    maxAllowableOffset: String(naturalResourceOffsetDegrees(zoom)),
  })
  return `${spec.url}/query?${params.toString()}`
}

function asFeatures(payload: unknown): Array<{ properties?: Record<string, unknown>; attributes?: Record<string, unknown>; geometry?: Record<string, unknown>; id?: unknown }> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as Array<{ properties?: Record<string, unknown>; attributes?: Record<string, unknown>; geometry?: Record<string, unknown>; id?: unknown }> : []
}

function polygonGeometry(geometry: Record<string, unknown> | undefined): NaturalResourceFeature['geometry'] | null {
  if (!geometry) return null
  if ((geometry.type === 'Polygon' || geometry.type === 'MultiPolygon') && geometry.coordinates != null) {
    return { type: geometry.type, coordinates: geometry.coordinates }
  }
  const rings = geometry.rings
  if (Array.isArray(rings) && rings.length) return { type: 'Polygon', coordinates: rings }
  return null
}

export function stripNaturalResourceFields(props: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(props)) {
    if (BLOCKED.test(key)) continue
    out[key] = value
  }
  return out
}

function normalize(dataset: string, props: Record<string, unknown>): Record<string, unknown> {
  const official = DATASETS[dataset]?.official || ''
  if (dataset === 'mining-claims') {
    const serial = clean(attr(props, 'cse_nr'))
    const legacy = clean(attr(props, 'leg_cse_nr'))
    return {
      name: clean(attr(props, 'cse_name')) || serial || 'Mining claim',
      serial,
      legacy: legacy && legacy !== serial ? legacy : '',
      kind: clean(attr(props, 'blm_prod')),
      status: clean(attr(props, 'cse_disp')),
      acres: acresLabel(attr(props, 'rcrd_acrs')),
      state: serial.slice(0, 2).toUpperCase().match(/^[A-Z]{2}$/) ? serial.slice(0, 2).toUpperCase() : '',
      href: official,
    }
  }
  if (dataset === 'oil-gas-leases') {
    const serial = clean(attr(props, 'cse_nr'))
    const legacy = clean(attr(props, 'leg_cse_nr'))
    const state = clean(attr(props, 'admin_state'))
    const leaseName = clean(attr(props, 'cse_name'))
    return {
      name: leaseName || serial || 'Oil and gas lease',
      leaseName,
      serial,
      legacy: legacy && legacy !== serial ? legacy : '',
      kind: clean(attr(props, 'blm_prod')),
      status: clean(attr(props, 'cse_disp')),
      acres: acresLabel(attr(props, 'rcrd_acrs')),
      state: state || (serial.slice(2, 4).toUpperCase().match(/^[A-Z]{2}$/) ? serial.slice(2, 4).toUpperCase() : ''),
      href: official,
    }
  }
  if (dataset === 'timber-harvest') {
    const sale = clean(attr(props, 'sale_name'))
    const activity = timberActivityLabel(attr(props, 'activity_name'))
    return {
      name: sale ? titleCase(sale) : activity || 'Timber harvest',
      sale: sale ? titleCase(sale) : '',
      activity,
      method: clean(attr(props, 'method_desc')),
      forest: clean(attr(props, 'admin_forest_name')),
      district: clean(attr(props, 'admin_district_name')),
      completed: clean(attr(props, 'fy_completed')),
      awarded: clean(attr(props, 'fy_awarded')),
      acres: acresLabel(attr(props, 'gis_acres')),
      state: clean(attr(props, 'state_abbr')),
      href: official,
    }
  }
  return { href: official }
}

function canonicalCoord(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return value.toFixed(7)
  if (Array.isArray(value)) return `[${value.map(canonicalCoord).join(',')}]`
  return ''
}

/** Deterministic key for a claim polygon so identical PLSS grid squares collapse together. */
export function miningClaimGeometryKey(geometry: { type: string; coordinates: unknown }): string {
  return `${geometry.type}:${canonicalCoord(geometry.coordinates)}`
}

function claimRecordFromProps(props: Record<string, unknown>): MiningClaimRecord {
  return {
    name: text(props.name),
    serial: text(props.serial),
    legacy: text(props.legacy),
    kind: text(props.kind),
    status: text(props.status),
    acres: text(props.acres),
    state: text(props.state),
    href: text(props.href) || BLM_MINING_CLAIMS_PAGE,
  }
}

function parseClaimsValue(raw: unknown): MiningClaimRecord[] {
  let rows: unknown = raw
  if (typeof raw === 'string' && raw.trim()) {
    try {
      rows = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(rows)) return []
  return rows
    .filter((row): row is Record<string, unknown> => !!row && typeof row === 'object')
    .map(row => claimRecordFromProps(row))
}

export function miningClaimCount(props: Record<string, unknown> | null | undefined): number {
  if (!props) return 0
  const listed = parseClaimsValue(props.claims)
  if (listed.length) return listed.length
  const n = Number(props.claimCount)
  if (Number.isFinite(n) && n > 0) return n
  return text(props.name) || text(props.serial) ? 1 : 0
}

/** Individual claims stored on a rendered mining-claim feature, including a collapsed grid square. */
export function miningClaimsFromProperties(props: Record<string, unknown> | null | undefined): MiningClaimRecord[] {
  if (!props) return []
  const listed = parseClaimsValue(props.claims)
  if (listed.length) return listed
  if (text(props.name) || text(props.serial)) return [claimRecordFromProps(props)]
  return []
}

export function miningClaimGridHeading(count: number): string {
  return count === 1
    ? '1 unpatented mining claim in this grid block'
    : `${count} unpatented mining claims in this grid block`
}

function compareClaims(a: MiningClaimRecord, b: MiningClaimRecord): number {
  return a.serial.localeCompare(b.serial) || a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind)
}

/**
 * BLM maps each claim to PLSS quarter-quarter blocks, so many claims share one
 * polygon. Draw that square once and keep every claim on the feature.
 */
export function collapseMiningClaimFeatures(features: NaturalResourceFeature[]): NaturalResourceFeature[] {
  const groups = new Map<string, NaturalResourceFeature[]>()
  const order: string[] = []
  for (const feature of features) {
    const key = miningClaimGeometryKey(feature.geometry)
    const group = groups.get(key)
    if (group) group.push(feature)
    else {
      groups.set(key, [feature])
      order.push(key)
    }
  }
  return order.map(key => {
    const group = groups.get(key)!
    if (group.length === 1) return group[0]
    const claims = group.map(feature => claimRecordFromProps(feature.properties)).sort(compareClaims)
    return {
      type: 'Feature',
      id: `mining-grid:${key}`,
      properties: {
        claimCount: claims.length,
        claims: JSON.stringify(claims),
        name: miningClaimGridHeading(claims.length),
        href: BLM_MINING_CLAIMS_PAGE,
      },
      geometry: group[0].geometry,
    }
  })
}

export function naturalResourceFeatures(dataset: string, payload: unknown): NaturalResourceFeature[] {
  const out: NaturalResourceFeature[] = []
  for (const feature of asFeatures(payload)) {
    const raw = stripNaturalResourceFields({ ...(feature.attributes || {}), ...(feature.properties || {}) })
    const geometry = polygonGeometry(feature.geometry)
    if (!geometry) continue
    const id = text(attr(raw, 'objectid')) || text(feature.id)
    out.push({
      type: 'Feature',
      ...(id ? { id } : {}),
      properties: normalize(dataset, raw),
      geometry,
    })
  }
  return dataset === 'mining-claims' ? collapseMiningClaimFeatures(out) : out
}

/** True when the agency cut the answer off at its record cap. */
export function naturalResourceTruncated(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false
  const row = payload as { exceededTransferLimit?: boolean; properties?: { exceededTransferLimit?: boolean } }
  return Boolean(row.exceededTransferLimit || row.properties?.exceededTransferLimit)
}

function push(rows: NaturalResourceRow[], label: string, value: unknown) {
  const raw = text(value)
  if (!raw) return
  rows.push({ label, value: raw })
}

export function naturalResourceDetailRows(layerId: string, props: Record<string, unknown>): NaturalResourceRow[] {
  const safe = stripNaturalResourceFields(props)
  const rows: NaturalResourceRow[] = []
  const base = layerId.split('--')[0]
  if (base === MINING_CLAIMS_LAYER_ID) {
    const claims = miningClaimsFromProperties(safe)
    if (claims.length > 1) {
      push(rows, 'Claims in this grid block', String(claims.length))
      return rows
    }
    const claim = claims[0]
    push(rows, 'Claim name', claim?.name ?? attr(safe, 'name'))
    push(rows, 'Serial number', claim?.serial ?? attr(safe, 'serial'))
    push(rows, 'Legacy serial', claim?.legacy ?? attr(safe, 'legacy'))
    push(rows, 'Claim type', claim?.kind ?? attr(safe, 'kind'))
    push(rows, 'Status', claim?.status ?? attr(safe, 'status'))
    push(rows, 'Acres', claim?.acres ?? attr(safe, 'acres'))
    push(rows, 'State', claim?.state ?? attr(safe, 'state'))
    return rows
  }
  if (base === OIL_GAS_LEASES_LAYER_ID) {
    push(rows, 'Lease name', attr(safe, 'leaseName'))
    push(rows, 'Serial number', attr(safe, 'serial'))
    push(rows, 'Legacy serial', attr(safe, 'legacy'))
    push(rows, 'Lease type', attr(safe, 'kind'))
    push(rows, 'Status', attr(safe, 'status'))
    push(rows, 'Acres', attr(safe, 'acres'))
    push(rows, 'State', attr(safe, 'state'))
    return rows
  }
  if (base === TIMBER_HARVEST_LAYER_ID) {
    push(rows, 'Sale', attr(safe, 'sale'))
    push(rows, 'Activity', attr(safe, 'activity'))
    push(rows, 'Harvest method', attr(safe, 'method'))
    push(rows, 'National forest', attr(safe, 'forest'))
    push(rows, 'District', attr(safe, 'district'))
    push(rows, 'Completed', attr(safe, 'completed') ? `FY ${text(attr(safe, 'completed'))}` : '')
    push(rows, 'Awarded', attr(safe, 'awarded') ? `FY ${text(attr(safe, 'awarded'))}` : '')
    push(rows, 'Acres', attr(safe, 'acres'))
    push(rows, 'State', attr(safe, 'state'))
    return rows
  }
  return rows
}

export function naturalResourceOfficialHref(layerId: string, props: Record<string, unknown>): string {
  const href = text(props.href)
  if (href.startsWith('https://')) return href
  const base = layerId.split('--')[0]
  for (const spec of Object.values(DATASETS)) {
    if (spec.id === base) return spec.official
  }
  return ''
}

export function naturalResourceSpotLabel(layerId: string, props: Record<string, unknown>, title: string): { label: string; detail: string } {
  if (layerId.split('--')[0] === MINING_CLAIMS_LAYER_ID) {
    const claims = miningClaimsFromProperties(props)
    if (claims.length > 1) {
      return {
        label: miningClaimGridHeading(claims.length),
        detail: claims.slice(0, 3).map(claim => claim.name || claim.serial).filter(Boolean).join(' · '),
      }
    }
  }
  const rows = naturalResourceDetailRows(layerId, props)
  const name = text(props.name) || rows[0]?.value || title
  const detail = rows
    .filter(row => row.value !== name)
    .slice(0, 3)
    .map(row => row.value)
    .join(' · ')
  return { label: name, detail }
}

export function miningClaimDetailRows(claim: MiningClaimRecord): NaturalResourceRow[] {
  const rows: NaturalResourceRow[] = []
  push(rows, 'Claim name', claim.name)
  push(rows, 'Serial number', claim.serial)
  push(rows, 'Legacy serial', claim.legacy)
  push(rows, 'Claim type', claim.kind)
  push(rows, 'Status', claim.status)
  push(rows, 'Acres', claim.acres)
  push(rows, 'State', claim.state)
  return rows
}

/** Expand a collapsed grid square into one What's here feature per claim. */
export function expandMiningClaimSpotFeatures<T extends { layerId: string; properties: Record<string, unknown> }>(feature: T): T[] {
  if (feature.layerId.split('--')[0] !== MINING_CLAIMS_LAYER_ID) return [feature]
  const claims = miningClaimsFromProperties(feature.properties)
  if (claims.length <= 1) return [feature]
  return claims.map(claim => ({
    ...feature,
    properties: { ...claim, id: claim.serial || claim.name },
  }))
}
