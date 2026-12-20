/** Phased zoning overlays. Only verified public feeds are queried.
 * A click outside those feeds gets a plain fallback and a GIS portal link.
 */

export const ZONING_LAYER_ID = 'zoning'
export const ZONING_MIN_ZOOM = 11
export const ZONING_UNPUBLISHED = 'County zoning feed not yet published here'
export const ZONING_NO_DISTRICT = 'No zoning district published at this point'
export const ZONING_UNSHARED = 'This jurisdiction did not share zoning attributes'

export interface ViewBox {
  west: number
  south: number
  east: number
  north: number
}

export interface ZoningFeed {
  id: string
  title: string
  url: string
  attribution: string
  official: string
  portal: string
  west: number
  south: number
  east: number
  north: number
  outFields: string
  codeKeys: string[]
  descKeys: string[]
  ownerKeys: string[]
}

export interface ZoningHit {
  code: string
  description: string
  jurisdiction: string
  href: string
  feedId: string
  feedTitle: string
}

export interface ZoningFallback {
  message: string
  href: string
  portalLabel: string
}

export interface ZoningRow {
  label: string
  value: string
}

/** Oregon DLCD statewide zoning, City of Twin Falls, and City of Bozeman. */
export const ZONING_FEEDS: readonly ZoningFeed[] = [
  {
    id: 'or-statewide',
    title: 'Oregon statewide zoning',
    url: 'https://services8.arcgis.com/8PAo5HGmvRMlF2eU/ArcGIS/rest/services/Zoning/FeatureServer/0',
    attribution: 'Oregon Department of Land Conservation and Development',
    official: 'https://www.oregon.gov/lcd/About/Pages/Maps-Data-and-Tools.aspx',
    portal: 'https://geohub-oregon-geo.hub.arcgis.com/',
    west: -124.57,
    south: 41.99,
    east: -116.46,
    north: 46.29,
    outFields: 'OBJECTID,localZCode,localZDesc,orZCode,orZDesc,ownerName,ownerType',
    codeKeys: ['localZCode', 'orZCode'],
    descKeys: ['localZDesc', 'orZDesc'],
    ownerKeys: ['ownerName'],
  },
  {
    id: 'twin-falls-city',
    title: 'City of Twin Falls zoning',
    url: 'https://tfportal.tfid.org/arcgisserver/rest/services/PandZ_for_Zoning_Map/FeatureServer/15',
    attribution: 'City of Twin Falls',
    official: 'https://www.tfid.org/',
    portal: 'https://twinfallscounty.org/community-development-services/maps/',
    west: -114.54,
    south: 42.44,
    east: -114.37,
    north: 42.64,
    outFields: 'OBJECTID,District,ZONEDESC,PURPOSE,STANDARDS',
    codeKeys: ['District'],
    descKeys: ['ZONEDESC', 'PURPOSE'],
    ownerKeys: [],
  },
  {
    id: 'bozeman-city',
    title: 'City of Bozeman zoning',
    url: 'https://gisweb.bozeman.net/arcgis/rest/services/Open_Data/Zoning/FeatureServer/1',
    attribution: 'City of Bozeman',
    official: 'https://www.bozeman.net/departments/community-development',
    portal: 'https://gisweb.bozeman.net/arcgis/rest/services/Open_Data/Zoning/MapServer',
    west: -111.12,
    south: 45.63,
    east: -110.97,
    north: 45.74,
    outFields: 'OBJECTID,ZONING,Acreage',
    codeKeys: ['ZONING'],
    descKeys: [],
    ownerKeys: [],
  },
]

const STATE_PORTALS: Record<string, { href: string; label: string }> = {
  ID: { href: 'https://gis.idaho.gov/', label: 'Idaho GIS portal' },
  MT: { href: 'https://msl.mt.gov/geoinfo/', label: 'Montana GIS portal' },
  CO: { href: 'https://gis.colorado.gov/', label: 'Colorado GIS portal' },
  OR: { href: 'https://geohub-oregon-geo.hub.arcgis.com/', label: 'Oregon GEOHub' },
  UT: { href: 'https://gis.utah.gov/', label: 'Utah GIS portal' },
  WY: { href: 'https://gis.wyo.gov/', label: 'Wyoming GIS portal' },
  NV: { href: 'https://www.nbmg.unr.edu/', label: 'Nevada GIS resources' },
  AZ: { href: 'https://azgeo-open-data-agic.hub.arcgis.com/', label: 'Arizona GeoHub' },
  WA: { href: 'https://geo.wa.gov/', label: 'Washington GIS portal' },
  NM: { href: 'https://rgis.unm.edu/', label: 'New Mexico RGIS' },
  CA: { href: 'https://gis.data.ca.gov/', label: 'California Open Data GIS' },
}

const COUNTY_PORTALS: Array<{ west: number; south: number; east: number; north: number; href: string; label: string }> = [
  {
    west: -114.90,
    south: 42.20,
    east: -114.20,
    north: 42.80,
    href: 'https://twinfallscounty.org/community-development-services/maps/',
    label: 'Twin Falls County maps',
  },
  {
    west: -111.55,
    south: 45.20,
    east: -110.70,
    north: 46.00,
    href: 'https://gallatinmt.gov/597/Zoning-Regulations',
    label: 'Gallatin County zoning maps',
  },
  {
    west: -108.80,
    south: 38.90,
    east: -108.30,
    north: 39.25,
    href: 'https://www.mesacounty.us/departments-and-services/planning',
    label: 'Mesa County planning maps',
  },
]

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).trim()
}

function attr(props: Record<string, unknown>, keys: string[]): string {
  const lower = new Map(Object.entries(props).map(([key, value]) => [key.toLowerCase(), value]))
  for (const key of keys) {
    const hit = text(lower.get(key.toLowerCase()))
    if (hit) return hit
  }
  return ''
}

function unshared(code: string, description: string): boolean {
  return /^(ns|not shared)$/i.test(code) || /not shared/i.test(description)
}

export function isZoningLayer(id: string | null | undefined): boolean {
  return id === ZONING_LAYER_ID
}

export function boxesOverlap(a: ViewBox, b: ViewBox): boolean {
  return a.west <= b.east && a.east >= b.west && a.south <= b.north && a.north >= b.south
}

export function feedContains(feed: ZoningFeed, lng: number, lat: number): boolean {
  return lng >= feed.west && lng <= feed.east && lat >= feed.south && lat <= feed.north
}

export function feedsInView(box: ViewBox): ZoningFeed[] {
  return ZONING_FEEDS.filter(feed => boxesOverlap(box, feed))
}

export function feedAtPoint(lng: number, lat: number): ZoningFeed | null {
  return ZONING_FEEDS.find(feed => feedContains(feed, lng, lat)) || null
}

function envelopeQuery(feed: ZoningFeed, box: ViewBox, zoom: number): string {
  const offset = zoom < 13 ? 0.0008 : 0.0002
  const params = new URLSearchParams({
    where: '1=1',
    geometry: `${box.west},${box.south},${box.east},${box.north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: feed.outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: '2000',
    maxAllowableOffset: String(offset),
  })
  return `${feed.url}/query?${params.toString()}`
}

export function zoningViewUrl(feed: ZoningFeed, box: ViewBox, zoom: number): string {
  return envelopeQuery(feed, box, zoom)
}

export function zoningPointUrl(feed: ZoningFeed, lng: number, lat: number): string {
  const params = new URLSearchParams({
    where: '1=1',
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: feed.outFields,
    returnGeometry: 'false',
    f: 'json',
    resultRecordCount: '5',
  })
  return `${feed.url}/query?${params.toString()}`
}

function featureProps(payload: unknown): Record<string, unknown>[] {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  if (!Array.isArray(features)) return []
  return features.map(feature => {
    if (!feature || typeof feature !== 'object') return {}
    const row = feature as { properties?: Record<string, unknown>; attributes?: Record<string, unknown> }
    return { ...(row.attributes || {}), ...(row.properties || {}) }
  })
}

export function parseZoningHit(feed: ZoningFeed, payload: unknown): ZoningHit | null {
  for (const props of featureProps(payload)) {
    const code = attr(props, feed.codeKeys)
    const description = attr(props, feed.descKeys)
    if (unshared(code, description)) {
      return {
        code: '',
        description: ZONING_UNSHARED,
        jurisdiction: attr(props, feed.ownerKeys) || feed.title,
        href: feed.official,
        feedId: feed.id,
        feedTitle: feed.title,
      }
    }
    if (!code && !description) continue
    return {
      code,
      description,
      jurisdiction: attr(props, feed.ownerKeys) || feed.title,
      href: text(props.STANDARDS).startsWith('https://') ? text(props.STANDARDS) : feed.official,
      feedId: feed.id,
      feedTitle: feed.title,
    }
  }
  return null
}

export function zoningFeatures(feed: ZoningFeed, payload: unknown): Array<{
  type: 'Feature'
  properties: Record<string, unknown>
  geometry: { type: string; coordinates: unknown }
}> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  if (!Array.isArray(features)) return []
  const out = []
  for (const feature of features) {
    if (!feature || typeof feature !== 'object') continue
    const row = feature as { properties?: Record<string, unknown>; attributes?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown; rings?: unknown } }
    const props = { ...(row.attributes || {}), ...(row.properties || {}) }
    const hit = parseZoningHit(feed, { features: [{ properties: props }] })
    let geometry = row.geometry && row.geometry.type && row.geometry.coordinates
      ? { type: row.geometry.type, coordinates: row.geometry.coordinates }
      : null
    if (!geometry && Array.isArray(row.geometry?.rings)) {
      geometry = { type: 'Polygon', coordinates: row.geometry.rings }
    }
    if (!geometry) continue
    out.push({
      type: 'Feature' as const,
      properties: {
        name: hit?.code || hit?.description || feed.title,
        code: hit?.code || '',
        description: hit?.description || '',
        jurisdiction: hit?.jurisdiction || feed.title,
        href: hit?.href || feed.official,
        feed: feed.title,
      },
      geometry,
    })
  }
  return out
}

export function zoningFallback(lng: number, lat: number, stateId?: string | null): ZoningFallback {
  for (const portal of COUNTY_PORTALS) {
    if (lng >= portal.west && lng <= portal.east && lat >= portal.south && lat <= portal.north) {
      return { message: ZONING_UNPUBLISHED, href: portal.href, portalLabel: portal.label }
    }
  }
  const state = (stateId || '').toUpperCase()
  const named = STATE_PORTALS[state]
  if (named) return { message: ZONING_UNPUBLISHED, href: named.href, portalLabel: named.label }
  return { message: ZONING_UNPUBLISHED, href: '', portalLabel: '' }
}

export function zoningDetailRows(props: Record<string, unknown>): ZoningRow[] {
  const rows: ZoningRow[] = []
  const code = text(props.code)
  const description = text(props.description)
  const jurisdiction = text(props.jurisdiction || props.feed)
  if (code) rows.push({ label: 'District', value: code })
  if (description && description !== code) rows.push({ label: 'Description', value: description })
  if (jurisdiction) rows.push({ label: 'Jurisdiction', value: jurisdiction })
  return rows
}

export function zoningSpotLabel(props: Record<string, unknown>): { label: string; detail: string } {
  if (props.unpublished) {
    return { label: ZONING_UNPUBLISHED, detail: text(props.portalLabel) }
  }
  const code = text(props.code)
  const description = text(props.description)
  return {
    label: code || description || 'Zoning district',
    detail: [description && description !== code ? description : '', text(props.jurisdiction)].filter(Boolean).join(' · '),
  }
}
