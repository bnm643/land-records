/** EPA Superfund, Brownfields, and ECHO facility overlays.
 * Official MapServers send no usable CORS headers, so the map queries /api/epa.
 */

export const SUPERFUND_LAYER_ID = 'epa-superfund'
export const BROWNFIELDS_LAYER_ID = 'epa-brownfields'
export const ECHO_LAYER_ID = 'epa-echo'

export const EPA_OVERLAY_IDS = [SUPERFUND_LAYER_ID, BROWNFIELDS_LAYER_ID, ECHO_LAYER_ID] as const
export const EPA_OVERLAY_DATASETS = ['epa-superfund', 'epa-brownfields', 'epa-echo'] as const

export const EPA_PROXY = '/api/epa'
export const SUPERFUND_SOURCE =
  'https://geodata.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/22'
export const BROWNFIELDS_SOURCE =
  'https://geodata.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/0'
export const ECHO_SOURCE =
  'https://echogeo.epa.gov/arcgis/rest/services/ECHO/Facilities/MapServer/0'
export const SUPERFUND_OFFICIAL = 'https://www.epa.gov/superfund'
export const BROWNFIELDS_OFFICIAL = 'https://www.epa.gov/brownfields'
export const ECHO_OFFICIAL = 'https://echo.epa.gov/'

export const SUPERFUND_MIN_ZOOM = 7
export const BROWNFIELDS_MIN_ZOOM = 7
export const ECHO_MIN_ZOOM = 8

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
  if (!raw || /^(null|undefined|nan|n\/a|none|no data yet)$/i.test(raw)) return ''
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

function httpsHref(value: string): string {
  if (value.startsWith('https://')) return value
  if (value.startsWith('http://')) return `https://${value.slice('http://'.length)}`
  return ''
}

export function isEpaOverlayLayer(id: string | null | undefined): boolean {
  return !!id && (EPA_OVERLAY_IDS as readonly string[]).includes(id.split('--')[0])
}

export function isEpaOverlayDataset(dataset: string | null | undefined): boolean {
  return !!dataset && (EPA_OVERLAY_DATASETS as readonly string[]).includes(dataset)
}

export function epaMinZoom(dataset: string): number {
  if (dataset === 'epa-superfund') return SUPERFUND_MIN_ZOOM
  if (dataset === 'epa-brownfields') return BROWNFIELDS_MIN_ZOOM
  if (dataset === 'epa-echo') return ECHO_MIN_ZOOM
  return 8
}

function proxyLayer(dataset: string): string {
  if (dataset === 'epa-superfund') return 'superfund'
  if (dataset === 'epa-brownfields') return 'brownfields'
  if (dataset === 'epa-echo') return 'echo'
  return ''
}

export function epaQueryUrls(dataset: string, box: ViewBox): string[] {
  const layer = proxyLayer(dataset)
  if (!layer) return []
  const params = new URLSearchParams({
    layer,
    west: String(box.west),
    south: String(box.south),
    east: String(box.east),
    north: String(box.north),
  })
  return [`${EPA_PROXY}?${params.toString()}`]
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
  return null
}

function echoViolation(props: Record<string, unknown>): 'snc' | 'nc' | 'clean' {
  const flag = attr(props, 'FAC_CURR_SNC_FLG', 'snc').toUpperCase()
  const compliance = attr(props, 'FAC_CURR_COMPLIANCE_STATUS', 'compliance')
  const quarters = Number(attr(props, 'FAC_QTRS_IN_NC', 'quartersNc') || '0')
  if (flag === 'Y' || flag === 'YES' || /significant/i.test(compliance)) return 'snc'
  if ((Number.isFinite(quarters) && quarters > 0) || /violation|noncompliance|non-compliance/i.test(compliance)) return 'nc'
  return 'clean'
}

function normalize(dataset: string, props: Record<string, unknown>): Record<string, unknown> {
  if (dataset === 'epa-echo') {
    const href = httpsHref(attr(props, 'DFR_URL', 'href')) || ECHO_OFFICIAL
    return {
      name: attr(props, 'FAC_NAME', 'name') || attr(props, 'REGISTRY_ID', 'id'),
      id: attr(props, 'REGISTRY_ID', 'id'),
      street: attr(props, 'FAC_STREET', 'street'),
      city: attr(props, 'FAC_CITY', 'city'),
      county: attr(props, 'FAC_COUNTY', 'county'),
      state: attr(props, 'FAC_STATE', 'state'),
      snc: attr(props, 'FAC_CURR_SNC_FLG', 'snc'),
      quartersNc: attr(props, 'FAC_QTRS_IN_NC', 'quartersNc'),
      compliance: attr(props, 'FAC_CURR_COMPLIANCE_STATUS', 'compliance'),
      formalActions: attr(props, 'FAC_FORMAL_ACTION_COUNT', 'formalActions'),
      penalties: attr(props, 'FAC_TOTAL_PENALTIES', 'penalties'),
      violation: echoViolation(props),
      href,
    }
  }
  const official = dataset === 'epa-brownfields' ? BROWNFIELDS_OFFICIAL : SUPERFUND_OFFICIAL
  const href = httpsHref(attr(props, 'FAC_URL', 'PGM_REPORT_URL', 'href')) || official
  return {
    name: attr(props, 'PRIMARY_NAME', 'name') || attr(props, 'REGISTRY_ID', 'PGM_SYS_ID', 'id'),
    id: attr(props, 'REGISTRY_ID', 'id') || attr(props, 'PGM_SYS_ID'),
    programId: attr(props, 'PGM_SYS_ID', 'programId'),
    interest: attr(props, 'INTEREST_TYPE', 'interest'),
    status: attr(props, 'ACTIVE_STATUS', 'status'),
    city: attr(props, 'CITY_NAME', 'city'),
    county: attr(props, 'COUNTY_NAME', 'county'),
    state: attr(props, 'STATE_CODE', 'state'),
    href,
  }
}

export function epaFeatures(dataset: string, payload: unknown): OverlayFeature[] {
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

export function epaDetailRows(layerId: string, props: Record<string, unknown>): OverlayRow[] {
  const rows: OverlayRow[] = []
  const id = layerId.split('--')[0]
  if (id === ECHO_LAYER_ID) {
    push(rows, 'Registry ID', attr(props, 'id'))
    push(rows, 'Compliance', attr(props, 'compliance'))
    push(rows, 'Significant violation', attr(props, 'snc'))
    push(rows, 'Quarters in noncompliance', attr(props, 'quartersNc'))
    push(rows, 'Formal actions', attr(props, 'formalActions'))
    push(rows, 'Penalties', attr(props, 'penalties'))
    push(rows, 'Street', attr(props, 'street'))
    push(rows, 'City', attr(props, 'city'))
    push(rows, 'County', attr(props, 'county'))
    push(rows, 'State', attr(props, 'state'))
    return rows
  }
  push(rows, 'Registry ID', attr(props, 'id'))
  push(rows, 'Program ID', attr(props, 'programId'))
  push(rows, 'Interest type', attr(props, 'interest'))
  push(rows, 'Status', attr(props, 'status'))
  push(rows, 'City', attr(props, 'city'))
  push(rows, 'County', attr(props, 'county'))
  push(rows, 'State', attr(props, 'state'))
  return rows
}

export function epaSpotLabel(layerId: string, props: Record<string, unknown>, title: string): { label: string; detail: string } {
  const name = text(props.name) || text(props.id) || title
  const rows = epaDetailRows(layerId, props)
  return {
    label: name,
    detail: rows.filter(row => row.value !== name).slice(0, 3).map(row => row.value).join(' · '),
  }
}

export function epaOfficialHref(props: Record<string, unknown>): string {
  return httpsHref(text(props.href))
}
