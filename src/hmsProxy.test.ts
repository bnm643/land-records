import { describe, expect, it } from 'vitest'
import { HMS_KML_ROOT, hmsKmlUrl, onRequestGet, parseHmsKml } from '../functions/api/hms-smoke'

describe('HMS smoke proxy', () => {
  it('rejects query parameters so the upstream URL stays fixed', async () => {
    const response = await onRequestGet({
      request: new Request('https://openlandrecords.org/api/hms-smoke?url=https://example.invalid/smoke.kml'),
    })
    expect(response.status).toBe(400)
    const dated = await onRequestGet({
      request: new Request('https://openlandrecords.org/api/hms-smoke?date=20261226'),
    })
    expect(dated.status).toBe(400)
  })

  it('builds only the official NOAA KML path', () => {
    const url = hmsKmlUrl(new Date(Date.UTC(2026, 11, 26)))
    expect(url).toBe(`${HMS_KML_ROOT}/2026/12/hms_smoke20261226.kml`)
    expect(url.startsWith('https://satepsanone.nesdis.noaa.gov/')).toBe(true)
  })

  it('parses density bands from the published KML', () => {
    const features = parseHmsKml(`
      <Placemark>
        <description>Density: Medium<br>Satellite: GOES-EAST</description>
        <styleUrl>#Smoke_Medium_style</styleUrl>
        <Polygon><coordinates>-105.2,39.7,0 -105.1,39.7,0 -105.1,39.8,0 -105.2,39.7,0</coordinates></Polygon>
      </Placemark>
    `)
    expect(features).toHaveLength(1)
    expect(features[0].properties.density).toBe('Medium')
    expect(features[0].geometry.type).toBe('Polygon')
  })
})
