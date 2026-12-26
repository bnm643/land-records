/**
 * Browser proxy for NOAA HMS wildfire smoke polygons.
 * The daily KML feed sends no CORS headers, so the map cannot read it directly.
 * GET /api/hms-smoke -> GeoJSON FeatureCollection
 * The upstream host and path pattern are fixed. Callers cannot pass a URL or date.
 */

export const HMS_KML_ROOT = 'https://satepsanone.nesdis.noaa.gov/pub/FIRE/web/HMS/Smoke_Polygons/KML'

const HEADERS = {
  'content-type': 'application/geo+json; charset=utf-8',
  'cache-control': 'public, max-age=600',
  'access-control-allow-origin': '*',
}

export type SmokeDensity = 'Light' | 'Medium' | 'Heavy'

export interface SmokeFeature {
  type: 'Feature'
  properties: {
    name: string
    density: SmokeDensity
    satellite: string
    start: string
    end: string
  }
  geometry: { type: 'Polygon'; coordinates: number[][][] }
}

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), { status, headers: { ...HEADERS, 'cache-control': 'no-store' } })
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function hmsKmlUrl(day: Date): string {
  const year = day.getUTCFullYear()
  const month = pad(day.getUTCMonth() + 1)
  const date = pad(day.getUTCDate())
  return `${HMS_KML_ROOT}/${year}/${month}/hms_smoke${year}${month}${date}.kml`
}

export function hmsCandidateDays(now: Date = new Date()): Date[] {
  return [0, 1, 2].map(offset => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset)))
}

export function smokeDensity(raw: string): SmokeDensity | null {
  const text = raw.toLowerCase()
  if (text.includes('heavy')) return 'Heavy'
  if (text.includes('medium')) return 'Medium'
  if (text.includes('light')) return 'Light'
  return null
}

function tagText(block: string, tag: string): string {
  const match = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(block)
  return match ? match[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : ''
}

function fieldFromHtml(html: string, label: string): string {
  const match = new RegExp(`${label}:\\s*([^<]+)`, 'i').exec(html)
  return match ? match[1].trim() : ''
}

function ringFromKml(text: string): number[][] | null {
  const coords: number[][] = []
  for (const token of text.trim().split(/\s+/)) {
    if (!token) continue
    const [lonRaw, latRaw] = token.split(',')
    const lon = Number(lonRaw)
    const lat = Number(latRaw)
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue
    if (lon < -180 || lon > 180 || lat < -90 || lat > 90) continue
    coords.push([lon, lat])
  }
  if (coords.length < 3) return null
  const first = coords[0]
  const last = coords[coords.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) coords.push([first[0], first[1]])
  return coords.length >= 4 ? coords : null
}

export function parseHmsKml(kml: string): SmokeFeature[] {
  const features: SmokeFeature[] = []
  const blocks = kml.split(/<Placemark[\s>]/i).slice(1)
  for (const block of blocks) {
    const polygon = /<Polygon[\s>][\s\S]*?<\/Polygon>/i.exec(block)
    if (!polygon) continue
    const coordText = tagText(polygon[0], 'coordinates')
    const ring = ringFromKml(coordText)
    if (!ring) continue
    const description = tagText(block, 'description')
    const style = tagText(block, 'styleUrl')
    const name = tagText(block, 'name')
    const density = smokeDensity(fieldFromHtml(description, 'Density') || style || name)
    if (!density) continue
    features.push({
      type: 'Feature',
      properties: {
        name: `Smoke (${density})`,
        density,
        satellite: fieldFromHtml(description, 'Satellite'),
        start: fieldFromHtml(description, 'Start Time'),
        end: fieldFromHtml(description, 'End Time'),
      },
      geometry: { type: 'Polygon', coordinates: [ring] },
    })
  }
  return features
}

async function fetchKml(url: string): Promise<string | null> {
  if (!url.startsWith(`${HMS_KML_ROOT}/`)) return null
  const response = await fetch(url, {
    headers: { Accept: 'application/vnd.google-earth.kml+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) return null
  return response.text()
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const url = new URL(context.request.url)
  if ([...url.searchParams.keys()].length) {
    return jsonError(400, 'this endpoint takes no query parameters')
  }
  let timedOut = false
  for (const day of hmsCandidateDays()) {
    try {
      const kml = await fetchKml(hmsKmlUrl(day))
      if (kml == null) continue
      return new Response(JSON.stringify({
        type: 'FeatureCollection',
        features: parseHmsKml(kml),
      }), { headers: HEADERS })
    } catch {
      timedOut = true
    }
  }
  return jsonError(timedOut ? 504 : 502, 'smoke polygons unavailable')
}
