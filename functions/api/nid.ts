/**
 * Browser proxy for the USACE National Inventory of Dams.
 * The official FeatureServer sends no CORS headers, so the map cannot query it directly.
 * GET /api/nid?west=&south=&east=&north= -> GeoJSON FeatureCollection
 */

const NID_QUERY =
  'https://geospatial.sec.usace.army.mil/dls/rest/services/NID/National_Inventory_of_Dams_Public_Service/FeatureServer/0/query'

const HEADERS = {
  'content-type': 'application/geo+json; charset=utf-8',
  'cache-control': 'public, max-age=300',
  'access-control-allow-origin': '*',
}

const OUT_FIELDS = 'NIDID,NAME,STATE,COUNTYSTATE,DAM_HEIGHT,HAZARD_POTENTIAL,PRIMARY_DAM_TYPE,PRIMARY_OWNER_TYPE,RIVER_OR_STREAM,NID_STORAGE,YEAR_COMPLETED'

function num(value: string | null): number | null {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const url = new URL(context.request.url)
  const west = num(url.searchParams.get('west'))
  const south = num(url.searchParams.get('south'))
  const east = num(url.searchParams.get('east'))
  const north = num(url.searchParams.get('north'))
  if (west == null || south == null || east == null || north == null) {
    return new Response(JSON.stringify({ error: 'west, south, east, and north are required' }), { status: 400, headers: HEADERS })
  }
  if (east <= west || north <= south || east - west > 4 || north - south > 4) {
    return new Response(JSON.stringify({ type: 'FeatureCollection', features: [] }), { headers: HEADERS })
  }
  const params = new URLSearchParams({
    geometry: `${west},${south},${east},${north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: OUT_FIELDS,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: '2000',
  })
  try {
    const response = await fetch(`${NID_QUERY}?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    })
    if (!response.ok) {
      return new Response(JSON.stringify({ type: 'FeatureCollection', features: [] }), { status: 502, headers: { ...HEADERS, 'cache-control': 'no-store' } })
    }
    const payload = await response.json() as { type?: string; features?: unknown }
    return new Response(JSON.stringify({
      type: 'FeatureCollection',
      features: Array.isArray(payload.features) ? payload.features : [],
    }), { headers: HEADERS })
  } catch {
    return new Response(JSON.stringify({ type: 'FeatureCollection', features: [] }), { status: 504, headers: { ...HEADERS, 'cache-control': 'no-store' } })
  }
}
