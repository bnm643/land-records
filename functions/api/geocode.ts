/**
 * Server-side address lookup fallback for the search box.
 * The US Census geocoder sends no CORS headers, so browsers cannot call it directly.
 * GET /api/geocode?q=205+Example+St,+Bozeman,+MT -> { hits: [{ label, lat, lon }] }
 */

const CENSUS = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress'
const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'public, max-age=3600',
}

interface CensusMatch {
  matchedAddress?: string
  coordinates?: { x?: number; y?: number }
}

export function parseCensus(data: unknown): { label: string; lat: number; lon: number }[] {
  const matches = (data as { result?: { addressMatches?: CensusMatch[] } } | null)?.result?.addressMatches
  if (!Array.isArray(matches)) return []
  const out: { label: string; lat: number; lon: number }[] = []
  for (const match of matches.slice(0, 5)) {
    const lon = match.coordinates?.x
    const lat = match.coordinates?.y
    if (!match.matchedAddress || typeof lat !== 'number' || typeof lon !== 'number') continue
    out.push({ label: match.matchedAddress, lat, lon })
  }
  return out
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const q = (new URL(context.request.url).searchParams.get('q') || '').trim().slice(0, 160)
  if (q.length < 5) return new Response(JSON.stringify({ hits: [] }), { status: 400, headers: HEADERS })
  const url = `${CENSUS}?address=${encodeURIComponent(q)}&benchmark=Public_AR_Current&format=json`
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) })
    if (!res.ok) return new Response(JSON.stringify({ hits: [] }), { status: 502, headers: { ...HEADERS, 'cache-control': 'no-store' } })
    return new Response(JSON.stringify({ hits: parseCensus(await res.json()) }), { headers: HEADERS })
  } catch {
    return new Response(JSON.stringify({ hits: [] }), { status: 504, headers: { ...HEADERS, 'cache-control': 'no-store' } })
  }
}
