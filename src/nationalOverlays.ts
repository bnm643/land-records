/** Nationwide dam and federal incentive overlays. Official publishers stay on the agency server.
 * NID is queried through /api/nid because the USACE FeatureServer sends no CORS headers.
 */

export const DAM_LAYER_ID = 'nid-dams'
export const OZ_LAYER_ID = 'opportunity-zones'
export const IRA_LAYER_ID = 'ira-energy-communities'
export const HUBZONE_LAYER_ID = 'hubzones'

export const NATIONAL_OVERLAY_IDS = [DAM_LAYER_ID, OZ_LAYER_ID, IRA_LAYER_ID, HUBZONE_LAYER_ID] as const
export const NATIONAL_OVERLAY_DATASETS = ['dams', 'opportunity-zones', 'energy-communities', 'hubzones'] as const

export const NID_PROXY = '/api/nid'
export const NID_OFFICIAL = 'https://nid.sec.usace.army.mil/'
export const NID_SOURCE =
  'https://geospatial.sec.usace.army.mil/dls/rest/services/NID/National_Inventory_of_Dams_Public_Service/FeatureServer/0'
export const OZ_URL =
  'https://services.arcgis.com/VTyQ9soqVukalItT/ArcGIS/rest/services/Opportunity_Zones/FeatureServer/13'
export const OZ_OFFICIAL = 'https://www.cdfifund.gov/opportunity-zones'
export const IRA_COAL_URL =
  'https://arcgis.netl.doe.gov/server/rest/services/Hosted/2024_Coal_Closure_Energy_Communities/FeatureServer/0'
export const IRA_MSA_URL =
  'https://arcgis.netl.doe.gov/server/rest/services/Hosted/2024_MSAs_NonMSAs_that_are_Energy_Communities/FeatureServer/0'
export const IRA_OFFICIAL = 'https://energycommunities.gov/energy-community-tax-credit-bonus/'
export const HUBZONE_WFS = 'https://maps.certify.sba.gov/geoserver/hubzone/ows'
export const HUBZONE_OFFICIAL = 'https://maps.certify.sba.gov/hubzone/map'

export const DAM_MIN_ZOOM = 7
export const OZ_MIN_ZOOM = 6
export const IRA_MIN_ZOOM = 6
export const HUBZONE_MIN_ZOOM = 7

export interface ViewBox {
  west: number
  south: number
  east: number
  north: number
}

export interface OverlayFeature {
  type: 'Feature'
  id?: string
  properties: Record<string, unknown>
  geometry: { type: string; coordinates: unknown }
}

export interface OverlayRow {
  label: string
  value: string
}

function text(value: unknown): string {
  if (value == null) return ''
  const raw = String(value).replace(/\s+/g, ' ').trim()
  if (!raw || /^(null|undefined|nan|n\/a|none)$/i.test(raw)) return ''
  return raw
}

function attr(props: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const want = key.toLowerCase()
    for (const [name, value] of Object.entries(props)) {
      if (name.toLowerCase() === want) {
        const found = text(value)
        if (found) return found
      }
    }
  }
  return ''
}

export function isNationalOverlayLayer(id: string | null | undefined): boolean {
  return !!id && (NATIONAL_OVERLAY_IDS as readonly string[]).includes(id.split('--')[0])
}

export function isNationalOverlayDataset(dataset: string | null | undefined): boolean {
  return !!dataset && (NATIONAL_OVERLAY_DATASETS as readonly string[]).includes(dataset)
}

export function nationalMinZoom(dataset: string): number {
  if (dataset === 'dams') return DAM_MIN_ZOOM
  if (dataset === 'opportunity-zones') return OZ_MIN_ZOOM
  if (dataset === 'energy-communities') return IRA_MIN_ZOOM
  if (dataset === 'hubzones') return HUBZONE_MIN_ZOOM
  return 8
}

function envelopeQuery(base: string, box: ViewBox, outFields: string, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({
    where: extra.where || '1=1',
    geometry: `${box.west},${box.south},${box.east},${box.north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: '2000',
    ...extra,
  })
  return `${base}/query?${params.toString()}`
}

function wfsUrl(typeName: string, box: ViewBox): string {
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.1.0',
    request: 'GetFeature',
    typeName,
    outputFormat: 'application/json',
    srsName: 'EPSG:4326',
    bbox: `${box.west},${box.south},${box.east},${box.north},EPSG:4326`,
    maxFeatures: '400',
  })
  return `${HUBZONE_WFS}?${params.toString()}`
}

export function nationalQueryUrls(dataset: string, box: ViewBox): string[] {
  if (dataset === 'dams') {
    const params = new URLSearchParams({
      west: String(box.west),
      south: String(box.south),
      east: String(box.east),
      north: String(box.north),
    })
    return [`${NID_PROXY}?${params.toString()}`]
  }
  if (dataset === 'opportunity-zones') {
    return [envelopeQuery(OZ_URL, box, 'GEOID10,STATE,COUNTY,TRACT,STUSAB,STATE_NAME,Rural')]
  }
  if (dataset === 'energy-communities') {
    return [
      envelopeQuery(IRA_COAL_URL, box, 'geoid_tract_2020,state_name,county_name,label,mine_closure,generator_closure'),
      envelopeQuery(IRA_MSA_URL, box, 'geoid_cty_2020,county_name_2020,state_name,ec_qual_status,msa_nmsa_label,label_ec', { where: "ec_qual_status='Yes'" }),
    ]
  }
  if (dataset === 'hubzones') {
    return [wfsUrl('hubzone:qct_e', box), wfsUrl('hubzone:qnmc_e', box), wfsUrl('hubzone:indian_lands', box)]
  }
  return []
}

function asFeatures(payload: unknown): Array<{ id?: unknown; properties?: Record<string, unknown>; attributes?: Record<string, unknown>; geometry?: Record<string, unknown> }> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as Array<{ id?: unknown; properties?: Record<string, unknown>; attributes?: Record<string, unknown>; geometry?: Record<string, unknown> }> : []
}

function geometryOf(geometry: Record<string, unknown> | undefined): OverlayFeature['geometry'] | null {
  if (!geometry) return null
  if (typeof geometry.type === 'string' && geometry.coordinates != null) {
    return { type: geometry.type, coordinates: geometry.coordinates }
  }
  if (typeof geometry.x === 'number' && typeof geometry.y === 'number') {
    return { type: 'Point', coordinates: [geometry.x, geometry.y] }
  }
  const rings = geometry.rings
  if (Array.isArray(rings) && rings.length) return { type: 'Polygon', coordinates: rings }
  return null
}

function normalize(dataset: string, props: Record<string, unknown>): Record<string, unknown> {
  if (dataset === 'dams') {
    return {
      name: attr(props, 'NAME', 'name') || 'Dam',
      id: attr(props, 'NIDID', 'id'),
      state: attr(props, 'STATE', 'state'),
      county: attr(props, 'COUNTYSTATE', 'county'),
      hazard: attr(props, 'HAZARD_POTENTIAL', 'hazard'),
      height: attr(props, 'DAM_HEIGHT', 'height'),
      kind: attr(props, 'PRIMARY_DAM_TYPE', 'kind'),
      owner: attr(props, 'PRIMARY_OWNER_TYPE', 'owner'),
      river: attr(props, 'RIVER_OR_STREAM', 'river'),
      href: NID_OFFICIAL,
    }
  }
  if (dataset === 'opportunity-zones') {
    return {
      name: [attr(props, 'STATE_NAME'), attr(props, 'COUNTY'), attr(props, 'TRACT')].filter(Boolean).join(' · ') || 'Opportunity Zone',
      id: attr(props, 'GEOID10', 'TRACT'),
      state: attr(props, 'STUSAB', 'STATE_NAME'),
      rural: attr(props, 'Rural'),
      program: 'Opportunity Zone',
      href: OZ_OFFICIAL,
    }
  }
  if (dataset === 'energy-communities') {
    const tract = attr(props, 'geoid_tract_2020')
    const county = attr(props, 'county_name', 'county_name_2020')
    return {
      name: attr(props, 'msa_nmsa_label') || [county, attr(props, 'state_name')].filter(Boolean).join(', ') || 'Energy community',
      id: tract || attr(props, 'geoid_cty_2020'),
      state: attr(props, 'state_name'),
      county,
      detail: attr(props, 'label', 'label_ec'),
      program: 'IRA Energy Community',
      href: IRA_OFFICIAL,
    }
  }
  return {
    name: [attr(props, 'county'), attr(props, 'state')].filter(Boolean).join(', ') || 'HUBZone',
    id: attr(props, 'tract_fips', 'county_fips', 'gid'),
    state: attr(props, 'state'),
    county: attr(props, 'county'),
    detail: attr(props, 'current_status') || 'HUBZone',
    program: 'HUBZone',
    href: HUBZONE_OFFICIAL,
  }
}

export function nationalFeatures(dataset: string, payload: unknown): OverlayFeature[] {
  const out: OverlayFeature[] = []
  for (const feature of asFeatures(payload)) {
    const geometry = geometryOf(feature.geometry)
    if (!geometry) continue
    const properties = normalize(dataset, { ...(feature.attributes || {}), ...(feature.properties || {}) })
    const id = text(properties.id) || text(feature.id)
    out.push({
      type: 'Feature',
      ...(id ? { id } : {}),
      properties,
      geometry,
    })
  }
  return out
}

function push(rows: OverlayRow[], label: string, value: unknown) {
  const raw = text(value)
  if (!raw) return
  rows.push({ label, value: raw })
}

export function nationalDetailRows(layerId: string, props: Record<string, unknown>): OverlayRow[] {
  const rows: OverlayRow[] = []
  if (layerId === DAM_LAYER_ID) {
    push(rows, 'NID ID', attr(props, 'id'))
    push(rows, 'Hazard potential', attr(props, 'hazard'))
    push(rows, 'Height (ft)', attr(props, 'height'))
    push(rows, 'Dam type', attr(props, 'kind'))
    push(rows, 'Owner type', attr(props, 'owner'))
    push(rows, 'River or stream', attr(props, 'river'))
    push(rows, 'County', attr(props, 'county'))
    push(rows, 'State', attr(props, 'state'))
    return rows
  }
  push(rows, 'Program', attr(props, 'program'))
  push(rows, 'Identifier', attr(props, 'id'))
  push(rows, 'Detail', attr(props, 'detail', 'rural'))
  push(rows, 'County', attr(props, 'county'))
  push(rows, 'State', attr(props, 'state'))
  return rows
}

export function nationalSpotLabel(layerId: string, props: Record<string, unknown>, title: string): { label: string; detail: string } {
  const name = text(props.name) || title
  const rows = nationalDetailRows(layerId, props)
  return {
    label: name,
    detail: rows.filter(row => row.value !== name).slice(0, 3).map(row => row.value).join(' · '),
  }
}

export function nationalOfficialHref(props: Record<string, unknown>): string {
  const href = text(props.href)
  return href.startsWith('https://') ? href : ''
}
