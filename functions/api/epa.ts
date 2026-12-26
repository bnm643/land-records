/**
 * Browser proxy for EPA Superfund, Brownfields, and ECHO facility points.
 * The official ArcGIS MapServers send no usable CORS headers for this site,
 * so the map cannot query them directly.
 * GET /api/epa?layer=superfund|brownfields|echo&west=&south=&east=&north=
 * -> GeoJSON FeatureCollection
 */

const HEADERS = {
  'content-type': 'application/geo+json; charset=utf-8',
  'cache-control': 'public, max-age=300',
  'access-control-allow-origin': '*',
}

const FRS_FIELDS = 'PRIMARY_NAME,REGISTRY_ID,PGM_SYS_ID,INTEREST_TYPE,ACTIVE_STATUS,CITY_NAME,COUNTY_NAME,STATE_CODE,FAC_URL,PGM_REPORT_URL'
const ECHO_FIELDS = [
  'FAC_NAME',
  'REGISTRY_ID',
  'FAC_STREET',
  'FAC_CITY',
  'FAC_STATE',
  'FAC_COUNTY',
  'FAC_QTRS_IN_NC',
  'FAC_CURR_SNC_FLG',
  'FAC_CURR_COMPLIANCE_STATUS',
  'FAC_3YR_COMPLIANCE_STATUS',
  'FAC_PROGRAMS_IN_SNC',
  'FAC_INSPECTION_COUNT',
  'FAC_DATE_LAST_INSPECTION',
  'FAC_INFORMAL_COUNT',
  'FAC_FORMAL_ACTION_COUNT',
  'FAC_DATE_LAST_FORMAL_ACTION',
  'FAC_TOTAL_PENALTIES',
  'FAC_PENALTY_COUNT',
  'AIR_FLAG',
  'NPDES_FLAG',
  'RCRA_FLAG',
  'SDWIS_FLAG',
  'CAA_CURR_COMPLIANCE_STATUS',
  'CAA_QTRS_IN_NC',
  'CAA_CURR_HPV_FLAG',
  'CWA_CURR_COMPLIANCE_STATUS',
  'CWA_QTRS_IN_NC',
  'CWA_CURR_SNC_FLAG',
  'RCRA_CURR_COMPLIANCE_STATUS',
  'RCRA_QTRS_IN_NC',
  'RCRA_CURR_SNC_FLAG',
  'SDWA_CURR_COMPLIANCE_STATUS',
  'SDWA_CURR_SNC_FLAG',
  'DFR_URL',
  'FAC_LAT',
  'FAC_LONG',
].join(',')

export const EPA_LAYER_IDS = ['superfund', 'brownfields', 'echo'] as const
export type EpaLayerId = typeof EPA_LAYER_IDS[number]

interface EpaLayerSpec {
  hosts: string[]
  outFields: string
  resultRecordCount: string
}

const LAYERS: Record<EpaLayerId, EpaLayerSpec> = {
  superfund: {
    hosts: [
      'https://geodata.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/22',
      'https://gispub.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/22',
    ],
    outFields: FRS_FIELDS,
    resultRecordCount: '2000',
  },
  brownfields: {
    hosts: [
      'https://geodata.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/0',
      'https://gispub.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/0',
    ],
    outFields: FRS_FIELDS,
    resultRecordCount: '2000',
  },
  echo: {
    hosts: [
      'https://echogeo.epa.gov/arcgis/rest/services/ECHO/Facilities/MapServer/0',
    ],
    outFields: ECHO_FIELDS,
    resultRecordCount: '1000',
  },
}

function num(value: string | null): number | null {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function emptyCollection(status = 200, cache = true): Response {
  return new Response(JSON.stringify({ type: 'FeatureCollection', features: [] }), {
    status,
    headers: cache ? HEADERS : { ...HEADERS, 'cache-control': 'no-store' },
  })
}

export function isEpaLayerId(value: string | null | undefined): value is EpaLayerId {
  return !!value && (EPA_LAYER_IDS as readonly string[]).includes(value)
}

export function epaUpstreamQuery(layer: EpaLayerId, west: number, south: number, east: number, north: number, hostIndex = 0): string {
  const spec = LAYERS[layer]
  const host = spec.hosts[hostIndex] || spec.hosts[0]
  const params = new URLSearchParams({
    geometry: `${west},${south},${east},${north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: spec.outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: spec.resultRecordCount,
  })
  return `${host}/query?${params.toString()}`
}

function geometryOf(geometry: Record<string, unknown> | undefined): { type: string; coordinates: unknown } | null {
  if (!geometry) return null
  if (typeof geometry.type === 'string' && geometry.coordinates != null) {
    return { type: geometry.type, coordinates: geometry.coordinates }
  }
  if (typeof geometry.x === 'number' && typeof geometry.y === 'number') {
    return { type: 'Point', coordinates: [geometry.x, geometry.y] }
  }
  return null
}

function asGeoJsonFeatures(payload: unknown): unknown[] {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  if (!Array.isArray(features)) return []
  const out: unknown[] = []
  for (const feature of features) {
    if (!feature || typeof feature !== 'object') continue
    const row = feature as {
      id?: unknown
      properties?: Record<string, unknown>
      attributes?: Record<string, unknown>
      geometry?: Record<string, unknown>
    }
    const geometry = geometryOf(row.geometry)
    if (!geometry) continue
    out.push({
      type: 'Feature',
      ...(row.id != null ? { id: row.id } : {}),
      properties: { ...(row.attributes || {}), ...(row.properties || {}) },
      geometry,
    })
  }
  return out
}

async function fetchLayer(layer: EpaLayerId, west: number, south: number, east: number, north: number): Promise<{ features: unknown[] } | { error: 502 | 504 }> {
  const spec = LAYERS[layer]
  let timedOut = false
  for (let i = 0; i < spec.hosts.length; i += 1) {
    try {
      const response = await fetch(epaUpstreamQuery(layer, west, south, east, north, i), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(12000),
      })
      if (!response.ok) continue
      const payload = await response.json() as { error?: unknown; features?: unknown }
      if (payload.error) continue
      return { features: asGeoJsonFeatures(payload) }
    } catch {
      timedOut = true
    }
  }
  return { error: timedOut ? 504 : 502 }
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const url = new URL(context.request.url)
  const layer = url.searchParams.get('layer')
  if (!isEpaLayerId(layer)) {
    return new Response(JSON.stringify({ error: 'layer must be superfund, brownfields, or echo' }), { status: 400, headers: HEADERS })
  }
  const west = num(url.searchParams.get('west'))
  const south = num(url.searchParams.get('south'))
  const east = num(url.searchParams.get('east'))
  const north = num(url.searchParams.get('north'))
  if (west == null || south == null || east == null || north == null) {
    return new Response(JSON.stringify({ error: 'west, south, east, and north are required' }), { status: 400, headers: HEADERS })
  }
  if (east <= west || north <= south || east - west > 4 || north - south > 4) {
    return emptyCollection()
  }
  const result = await fetchLayer(layer, west, south, east, north)
  if ('error' in result) return emptyCollection(result.error, false)
  return new Response(JSON.stringify({
    type: 'FeatureCollection',
    features: result.features,
  }), { headers: HEADERS })
}
