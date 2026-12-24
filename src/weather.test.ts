import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { mapLegendSections, sidebarNote } from './mapLegend'
import {
  ALERT_COLORS,
  ALERT_SERVICE,
  ALERTS_LAYER_ID,
  GOES_CLOUDS_LAYER_ID,
  GOES_MAXZOOM,
  GOES_OPACITY,
  GOES_TILE_BASE,
  RADAR_LAYER_ID,
  RADAR_MAXZOOM,
  RADAR_OPACITY,
  RADAR_TILE_BASE,
  WEATHER_LAYER_IDS,
  WIND_BANDS,
  WIND_LAYER_ID,
  alertCategory,
  alertCollection,
  alertColor,
  alertDetailUrl,
  alertFeatures,
  alertOffsetDegrees,
  alertQueryUrl,
  alertRows,
  alertSummaryLine,
  compassPoint,
  currentWeatherUrl,
  fetchAlertDetail,
  fetchCurrentWeather,
  formatAlertTime,
  isWeatherLayer,
  isWeatherViewportDataset,
  parseAlertDetail,
  parseCurrentWeather,
  goesTileUrl,
  radarBucket,
  radarTileUrl,
  uniqueAlerts,
  weatherLine,
  windArrowImage,
  windBand,
  windFeatures,
  windGridPoints,
  windQueryUrl,
  windText,
} from './weather'

interface RegistryRow {
  id: string
  title: string
  group?: string
  state?: string
  kind?: string
  defaultOn?: boolean
  ready?: boolean
  attribution?: string
  legend?: Array<{ label: string; color: string }>
  styles?: Array<{ type: string; minzoom?: number; paint?: Record<string, unknown>; layout?: Record<string, unknown> }>
  service?: { mode?: string; dataset?: string; tiles?: string; maxzoom?: number; opacity?: number; stack?: string; minzoom?: number }
}

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: RegistryRow[]
  groups: Array<{ id: string; title: string; open?: boolean }>
}
const layer = (id: string) => registry.layers.find(item => item.id === id)

const polygon = { type: 'Polygon', coordinates: [[[-111, 40], [-110, 40], [-110, 41], [-111, 40]]] }

describe('weather registry', () => {
  it('keeps weather layers that all start off, and leaves the Weather group off the research sidebar', () => {
    const group = registry.groups.find(item => item.id === 'weather')
    expect(group).toMatchObject({ title: 'Weather', open: false })
    const ids = registry.groups.map(item => item.id)
    expect(ids.indexOf('weather')).toBeGreaterThan(ids.indexOf('hazards'))
    expect(ids.indexOf('weather')).toBeLessThan(ids.indexOf('imagery'))
    const rows = registry.layers.filter(item => item.group === 'weather')
    expect(rows.map(item => item.id).sort()).toEqual([...WEATHER_LAYER_IDS].sort())
    for (const row of rows) {
      expect(row.defaultOn, row.id).toBe(false)
      expect(row.ready, row.id).toBe(true)
      expect(row.kind, row.id).toBe('service')
      expect(row.attribution, row.id).toBeTruthy()
      expect(row.legend?.length, row.id).toBeGreaterThan(0)
    }
    const app = readFileSync('src/publicApp.ts', 'utf8')
    expect(app).toContain("if (group.id === 'terrain' || group.id === 'imagery' || group.id === 'weather') continue")
    expect(app).toContain('mountWeatherLayerState()')
    expect(app).toContain('weatherPopoverHtml()')
    expect(app).toContain('bindWeatherPopover(document, WEATHER_BUTTON_ID)')
    expect(app).toContain('appendLidarLookup(host, lat, lng)')
    expect(app).toContain('appendLidarLookup(host, lidarAnchor.lat, lidarAnchor.lon)')
  })

  it('draws GOES clouds from the goes protocol under radar at partial opacity', () => {
    const clouds = layer(GOES_CLOUDS_LAYER_ID)
    expect(clouds?.service).toMatchObject({
      mode: 'raster',
      tiles: GOES_TILE_BASE,
      maxzoom: GOES_MAXZOOM,
      opacity: GOES_OPACITY,
      stack: 'under',
    })
    expect(GOES_OPACITY).toBeLessThan(RADAR_OPACITY)
    const ids = registry.layers.map(item => item.id)
    expect(ids.indexOf(GOES_CLOUDS_LAYER_ID)).toBeLessThan(ids.indexOf(RADAR_LAYER_ID))
    expect(goesTileUrl(undefined, '202612232030')).toBe(GOES_TILE_BASE + '?frame=202612232030')
  })

  it('draws radar from the NEXRAD protocol tiles at 65% opacity under the vector layers', () => {
    const radar = layer(RADAR_LAYER_ID)
    expect(radar?.service).toMatchObject({
      mode: 'raster',
      tiles: RADAR_TILE_BASE,
      maxzoom: RADAR_MAXZOOM,
      opacity: RADAR_OPACITY,
      stack: 'under',
    })
    expect(RADAR_OPACITY).toBe(0.65)
    expect(RADAR_TILE_BASE).toBe('nexrad://{z}/{x}/{y}')
    expect(radar?.legend?.map(item => item.label)).toEqual([
      '5–15 dBZ drizzle',
      '20–30 light rain',
      '35–40 moderate',
      '45–50 heavy',
      '55–60 intense',
      '65+ hail',
    ])
  })

  it('keeps alerts and wind as viewport layers with the hazard and speed colors', () => {
    const alerts = layer(ALERTS_LAYER_ID)
    expect(alerts?.service).toMatchObject({ mode: 'viewport', dataset: 'nws-alerts', minzoom: 3 })
    expect(alerts?.styles?.map(style => style.type)).toEqual(['fill', 'line'])
    expect(alerts?.styles?.[0].paint?.['fill-color']).toEqual(['get', 'color'])
    expect(alerts?.legend?.map(item => item.color)).toEqual([
      '#e11d48',
      '#16a34a',
      '#d97706',
      '#2563eb',
      '#9333ea',
      '#64748b',
    ])
    const wind = layer(WIND_LAYER_ID)
    expect(wind?.service).toMatchObject({ mode: 'viewport', dataset: 'wind' })
    expect(wind?.styles?.[0].type).toBe('symbol')
    expect(wind?.styles?.[0].layout?.['icon-rotate']).toEqual(['get', 'rot'])
    expect(wind?.legend?.map(item => item.color)).toEqual(WIND_BANDS.map(band => band.color))
  })

  it('recognizes weather layer ids and datasets', () => {
    expect(isWeatherLayer('weather-wind--0')).toBe(true)
    expect(isWeatherLayer('weather-nexrad-radar--raster')).toBe(true)
    expect(isWeatherLayer('weather-snow-depth')).toBe(true)
    expect(isWeatherLayer('weather-snow-swe--raster')).toBe(true)
    expect(isWeatherLayer('usgs-slope')).toBe(false)
    expect(isWeatherLayer(undefined)).toBe(false)
    expect(isWeatherViewportDataset('wind')).toBe(true)
    expect(isWeatherViewportDataset('nws-alerts')).toBe(true)
    expect(isWeatherViewportDataset('gauges')).toBe(false)
  })

  it('puts the sources on the map key and keeps private hosts out of the copy', () => {
    const on = new Set<string>(WEATHER_LAYER_IDS)
    const rows = registry.layers.filter(item => on.has(item.id))
    const sections = mapLegendSections(rows.map(row => ({ id: row.id, title: row.title, legend: row.legend })), on)
    expect(sections.map(section => section.id)).toEqual(rows.map(row => row.id))
    const notes = sections.flatMap(section => section.notes).join(' ')
    expect(notes).toContain('Open-Meteo.com')
    expect(notes).toContain('NEXRAD')
    expect(notes).toContain('GOES')
    expect(notes).toContain('NOHRSC')
    expect(sidebarNote({ id: ALERTS_LAYER_ID, title: 'x' })).toMatch(/zoom 3/)
    const text = JSON.stringify(rows) + readFileSync('src/weather.ts', 'utf8')
    expect(text).not.toMatch(/bnm\./i)
  })

  it('stays off the service worker cache for every live weather host', () => {
    const sw = readFileSync('public/sw.js', 'utf8')
    for (const host of ['mesonet.agron.iastate.edu', 'opengeo.ncep.noaa.gov', 'mapservices.weather.noaa.gov', 'api.weather.gov', 'api.open-meteo.com']) {
      expect(sw).toContain(host)
    }
    expect(sw).toMatch(/LIVE_HOSTS\.includes\(url\.hostname\)\) return/)
  })
})

describe('radar tiles', () => {
  it('adds a refresh bucket without changing the tile tokens', () => {
    expect(radarTileUrl()).toBe(RADAR_TILE_BASE)
    expect(radarTileUrl(5)).toBe(RADAR_TILE_BASE + '?t=5')
    expect(radarTileUrl(5.9)).toContain('?t=5')
    expect(radarTileUrl(5)).toContain('{z}/{x}/{y}')
    expect(radarTileUrl(undefined, '202612232030')).toBe(RADAR_TILE_BASE + '?frame=202612232030')
    expect(radarTileUrl(5, 'live')).toBe(RADAR_TILE_BASE + '?t=5')
  })

  it('moves to a new bucket every five minutes', () => {
    const t = Date.UTC(2026, 11, 20, 12, 0, 0)
    expect(radarBucket(t)).toBe(radarBucket(t + 4 * 60 * 1000))
    expect(radarBucket(t + 5 * 60 * 1000)).toBe(radarBucket(t) + 1)
  })
})

describe('NWS alert hazard colors', () => {
  it('maps product names to the hazard colors', () => {
    const table: Array<[string, string]> = [
      ['Red Flag Warning', '#e11d48'],
      ['Fire Weather Watch', '#e11d48'],
      ['Flood Warning', '#16a34a'],
      ['Flash Flood Watch', '#16a34a'],
      ['Coastal Flood Advisory', '#16a34a'],
      ['High Wind Warning', '#d97706'],
      ['Wind Advisory', '#d97706'],
      ['Extreme Wind Warning', '#d97706'],
      ['Winter Weather Advisory', '#2563eb'],
      ['Winter Storm Warning', '#2563eb'],
      ['Freeze Warning', '#2563eb'],
      ['Frost Advisory', '#2563eb'],
      ['Wind Chill Warning', '#2563eb'],
      ['Blizzard Warning', '#2563eb'],
      ['Severe Thunderstorm Warning', '#9333ea'],
      ['Tornado Watch', '#9333ea'],
      ['Special Weather Statement', '#64748b'],
      ['Air Quality Alert', '#64748b'],
      ['Dense Fog Advisory', '#64748b'],
      ['', '#64748b'],
    ]
    for (const [event, color] of table) expect(alertColor(event), event).toBe(color)
    expect(alertCategory('Red Flag Warning')).toBe('fire')
    expect(alertCategory(null)).toBe('other')
    expect(Object.values(ALERT_COLORS)).toHaveLength(6)
  })
})

describe('NWS alert query and parsing', () => {
  it('asks the NOAA map service for the view with a zoom-sized simplification', () => {
    const url = new URL(alertQueryUrl({ west: -117.1234567, south: 41, east: -104, north: 49 }, 6))
    expect(url.origin + url.pathname).toBe(ALERT_SERVICE + '/query')
    expect(url.searchParams.get('geometry')).toBe('-117.1235,41.0000,-104.0000,49.0000')
    expect(url.searchParams.get('geometryType')).toBe('esriGeometryEnvelope')
    expect(url.searchParams.get('f')).toBe('geojson')
    expect(url.searchParams.get('outSR')).toBe('4326')
    expect(url.searchParams.get('returnGeometry')).toBe('true')
    expect(Number(url.searchParams.get('maxAllowableOffset'))).toBe(alertOffsetDegrees(6))
    expect(url.searchParams.get('outFields')).not.toContain('*')
  })

  it('clamps the view and shrinks the tolerance as the map zooms in', () => {
    const url = new URL(alertQueryUrl({ west: -200, south: -95, east: 200, north: 95 }, 3))
    expect(url.searchParams.get('geometry')).toBe('-180.0000,-90.0000,180.0000,90.0000')
    expect(alertOffsetDegrees(3)).toBeGreaterThan(alertOffsetDegrees(8))
    expect(alertOffsetDegrees(20)).toBe(0.001)
    expect(alertOffsetDegrees(0)).toBeLessThanOrEqual(0.2)
    expect(alertOffsetDegrees(Number.NaN)).toBe(0.05)
  })

  it('keeps only polygon features and colors them by hazard', () => {
    const payload = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', geometry: polygon, properties: { prod_type: 'Wind Advisory', url: 'https://api.weather.gov/alerts/urn:oid:1', cap_id: 'urn:oid:1', onset: '2026-12-20T12:45:00-07:00', expiration: '2026-12-21T17:00:00-07:00', ends: ' ', issuance: '2026-12-20T12:00:00-07:00' } },
        { type: 'Feature', geometry: null, properties: { prod_type: 'Flood Warning', cap_id: 'urn:oid:2' } },
        { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: { prod_type: 'Flood Warning', cap_id: 'urn:oid:3' } },
        { type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: [polygon.coordinates] }, properties: { prod_type: 'Red Flag Warning', cap_id: 'urn:oid:4' } },
        { type: 'Feature', geometry: polygon, properties: { prod_type: ' ', cap_id: 'urn:oid:5' } },
        { type: 'Feature', geometry: { type: 'Polygon', coordinates: [] }, properties: { prod_type: 'Wind Advisory', cap_id: 'urn:oid:6' } },
        null,
      ],
    }
    const features = alertFeatures(payload)
    expect(features.map(item => item.properties.event)).toEqual(['Wind Advisory', 'Red Flag Warning'])
    expect(features.map(item => item.properties.color)).toEqual(['#d97706', '#e11d48'])
    expect(features[0].properties).toMatchObject({
      cat: 'wind',
      capId: 'urn:oid:1',
      url: 'https://api.weather.gov/alerts/urn:oid:1',
      onset: '2026-12-20T12:45:00-07:00',
      expires: '2026-12-21T17:00:00-07:00',
      ends: '',
    })
    expect(features[1].properties.url).toBe('https://api.weather.gov/alerts/urn%3Aoid%3A4')
    expect(alertCollection(payload)).toMatchObject({ type: 'FeatureCollection' })
  })

  it('drops duplicates and tolerates junk payloads', () => {
    const row = { type: 'Feature', geometry: polygon, properties: { prod_type: 'Wind Advisory', cap_id: 'a' } }
    expect(alertFeatures({ features: [row, row] })).toHaveLength(1)
    expect(alertFeatures(null)).toEqual([])
    expect(alertFeatures({})).toEqual([])
    expect(alertFeatures({ features: 'x' })).toEqual([])
  })

  it('refuses non-https alert links', () => {
    const [feature] = alertFeatures({ features: [{ geometry: polygon, properties: { prod_type: 'Wind Advisory', url: 'javascript:alert(1)', cap_id: 'z' } }] })
    expect(feature.properties.url).toBe('https://api.weather.gov/alerts/z')
  })
})

describe('NWS alert popup content', () => {
  const props = {
    event: 'Wind Advisory',
    onset: '2026-12-20T12:45:00-07:00',
    expires: '2026-12-21T17:00:00-07:00',
    ends: '2026-12-21T17:00:00-07:00',
    capId: 'urn:oid:1',
    url: 'https://api.weather.gov/alerts/urn:oid:1',
  }
  const record = {
    properties: {
      event: 'Wind Advisory',
      severity: 'Moderate',
      urgency: 'Expected',
      headline: 'Wind Advisory issued December 20 at 12:45PM MST until December 21 at 5:00PM MST',
      areaDesc: 'Snake River Plain; Cache Valley',
      effective: '2026-12-20T12:45:00-07:00',
      expires: '2026-12-21T17:00:00-07:00',
      senderName: 'NWS Pocatello ID',
    },
  }

  it('formats times in a named zone with a short label', () => {
    expect(formatAlertTime('2026-12-20T12:45:00-07:00', 'America/Boise')).toBe('Sun, Dec 20, 12:45 PM MST')
    expect(formatAlertTime('2026-12-21T00:00:00Z', 'UTC')).toContain('UTC')
    expect(formatAlertTime('')).toBe('')
    expect(formatAlertTime('not a date')).toBe('')
  })

  it('lists event, severity, urgency, headline, times, and area from the NWS record', () => {
    const detail = parseAlertDetail(record)
    expect(detail).toMatchObject({ severity: 'Moderate', urgency: 'Expected', area: 'Snake River Plain; Cache Valley' })
    const rows = alertRows(props, detail, 'America/Boise')
    expect(rows.map(row => row.label)).toEqual(['Event', 'Severity', 'Urgency', 'Headline', 'Effective', 'Expires', 'Area'])
    expect(rows.find(row => row.label === 'Effective')?.value).toBe('Sun, Dec 20, 12:45 PM MST')
    expect(rows.find(row => row.label === 'Expires')?.value).toBe('Mon, Dec 21, 5:00 PM MST')
  })

  it('still shows event and times before the record loads or when it fails', () => {
    const rows = alertRows(props, null, 'America/Boise')
    expect(rows.map(row => row.label)).toEqual(['Event', 'Effective', 'Expires'])
    expect(parseAlertDetail(null)).toBeNull()
    expect(parseAlertDetail({ properties: {} })).toBeNull()
  })

  it('links the NWS record and summarizes alerts for What\'s here', () => {
    expect(alertDetailUrl(props)).toBe('https://api.weather.gov/alerts/urn:oid:1')
    expect(alertDetailUrl({ url: 'https://evil.example/x', capId: 'abc' })).toBe('https://api.weather.gov/alerts/abc')
    expect(alertDetailUrl({})).toBe('')
    expect(alertSummaryLine(props, 'America/Boise')).toBe('Wind Advisory until Mon, Dec 21, 5:00 PM MST')
    expect(alertSummaryLine({ event: 'Flood Watch' })).toBe('Flood Watch')
  })

  it('lists stacked alerts once each', () => {
    const list = uniqueAlerts([props, { ...props }, { ...props, event: 'Flood Watch', capId: 'b', url: 'https://api.weather.gov/alerts/b' }])
    expect(list.map(item => item.event)).toEqual(['Flood Watch', 'Wind Advisory'])
  })

  it('fetches the NWS record and returns null on failure', async () => {
    const ok = vi.fn(async () => new Response(JSON.stringify(record), { status: 200 }))
    const detail = await fetchAlertDetail(props, ok as unknown as typeof fetch)
    expect(detail?.severity).toBe('Moderate')
    expect(ok.mock.calls[0][0]).toBe('https://api.weather.gov/alerts/urn:oid:1')
    expect(await fetchAlertDetail(props, (async () => new Response('x', { status: 500 })) as unknown as typeof fetch)).toBeNull()
    expect(await fetchAlertDetail(props, (async () => { throw new Error('offline') }) as unknown as typeof fetch)).toBeNull()
    expect(await fetchAlertDetail({}, ok as unknown as typeof fetch)).toBeNull()
  })
})

describe('wind grid', () => {
  it('samples a 6 by 6 grid of cell centers inside the view', () => {
    const points = windGridPoints({ west: -112, south: 40, east: -106, north: 46 })
    expect(points).toHaveLength(36)
    expect(points[0]).toEqual({ lat: 45.5, lng: -111.5 })
    expect(points[35]).toEqual({ lat: 40.5, lng: -106.5 })
    for (const point of points) {
      expect(point.lat).toBeGreaterThan(40)
      expect(point.lat).toBeLessThan(46)
      expect(point.lng).toBeGreaterThan(-112)
      expect(point.lng).toBeLessThan(-106)
    }
  })

  it('caps the grid, clamps polar views, and wraps the antimeridian', () => {
    expect(windGridPoints({ west: 0, south: 0, east: 1, north: 1 }, 50)).toHaveLength(64)
    expect(windGridPoints({ west: 0, south: 0, east: 1, north: 1 }, 0)).toHaveLength(1)
    const polar = windGridPoints({ west: -180, south: -90, east: 180, north: 90 })
    expect(Math.max(...polar.map(point => point.lat))).toBeLessThanOrEqual(85)
    const wrap = windGridPoints({ west: 170, south: 0, east: -170, north: 10 })
    expect(wrap.every(point => point.lng >= -180 && point.lng <= 180)).toBe(true)
    expect(wrap.some(point => point.lng > 170)).toBe(true)
    expect(wrap.some(point => point.lng < -170)).toBe(true)
  })

  it('asks Open-Meteo for the whole grid in one batch URL', () => {
    const points = windGridPoints({ west: -112, south: 40, east: -106, north: 46 })
    const url = new URL(windQueryUrl(points))
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast')
    expect(url.searchParams.get('latitude')?.split(',')).toHaveLength(36)
    expect(url.searchParams.get('longitude')?.split(',')).toHaveLength(36)
    expect(url.searchParams.get('wind_speed_unit')).toBe('mph')
    expect(url.searchParams.get('temperature_unit')).toBe('fahrenheit')
    expect(url.searchParams.get('current')).toContain('wind_direction_10m')
    expect(url.search).not.toContain('%2C')
  })

  it('names the 16 compass points and handles bad input', () => {
    const table: Array<[number, string]> = [
      [0, 'N'], [11, 'N'], [12, 'NNE'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'],
      [247, 'WSW'], [270, 'W'], [292, 'WNW'], [315, 'NW'], [348, 'NNW'], [349, 'N'], [360, 'N'], [-90, 'W'], [450, 'E'],
    ]
    for (const [degrees, name] of table) expect(compassPoint(degrees), String(degrees)).toBe(name)
    expect(compassPoint(null)).toBe('')
    expect(compassPoint('')).toBe('')
    expect(compassPoint(Number.NaN)).toBe('')
  })

  it('colors speeds from calm green-cyan through yellow to orange and red', () => {
    expect(windBand(0).label).toBe('Calm')
    expect(windBand(4.9).label).toBe('Calm')
    expect(windBand(5).label).toBe('Light')
    expect(windBand(15).label).toBe('Breezy')
    expect(windBand(25).label).toBe('Strong')
    expect(windBand(45).label).toBe('Very strong')
    expect(windBand(Number.NaN).label).toBe('Calm')
    expect(WIND_BANDS.map(band => band.color)).toEqual(['#0d9488', '#16a34a', '#ca8a04', '#ea580c', '#dc2626'])
  })

  it('builds rotated arrow features from a batch response', () => {
    const points = [{ lat: 41, lng: -111 }, { lat: 40, lng: -110 }, { lat: 39, lng: -109 }]
    const payload = [
      { current: { wind_speed_10m: 14.4, wind_direction_10m: 292, wind_gusts_10m: 22.1 } },
      { current: { wind_speed_10m: null, wind_direction_10m: 10 } },
      { current: { wind_speed_10m: 31, wind_direction_10m: 0 } },
    ]
    const features = windFeatures(points, payload)
    expect(features).toHaveLength(2)
    expect(features[0].geometry.coordinates).toEqual([-111, 41])
    expect(features[0].properties).toMatchObject({
      mph: 14,
      gust: 22,
      from: 292,
      rot: 112,
      label: '14 mph',
      icon: 'wind-arrow-2',
      color: '#ca8a04',
      compass: 'WNW',
    })
    expect(features[1].properties).toMatchObject({ rot: 180, icon: 'wind-arrow-4', compass: 'N' })
  })

  it('accepts the single-object response and junk', () => {
    const one = windFeatures([{ lat: 1, lng: 2 }], { current: { wind_speed_10m: 3, wind_direction_10m: 90 } })
    expect(one).toHaveLength(1)
    expect(one[0].properties.rot).toBe(270)
    expect(windFeatures([{ lat: 1, lng: 2 }], null)).toEqual([])
    expect(windFeatures([{ lat: 1, lng: 2 }], [{}])).toEqual([])
  })

  it('draws a colored, outlined arrow image without a canvas', () => {
    const image = windArrowImage('#dc2626', 40)
    expect(image.width).toBe(40)
    expect(image.data).toHaveLength(40 * 40 * 4)
    const at = (x: number, y: number) => [...image.data.slice((y * 40 + x) * 4, (y * 40 + x) * 4 + 4)]
    expect(at(20, 30)).toEqual([220, 38, 38, 255])
    expect(at(0, 0)[3]).toBe(0)
    const opaque = [...image.data].filter((_, i) => i % 4 === 3 && image.data[i] > 0).length
    expect(opaque).toBeGreaterThan(100)
  })
})

describe("What's here wind readout", () => {
  const payload = {
    current: {
      temperature_2m: 30.6,
      relative_humidity_2m: 57.2,
      wind_speed_10m: 14.2,
      wind_direction_10m: 292,
      wind_gusts_10m: 22.4,
    },
  }

  it('asks for one point in mph and degrees Fahrenheit', () => {
    const url = new URL(currentWeatherUrl(43.12345678, -113.87654321))
    expect(url.searchParams.get('latitude')).toBe('43.1235')
    expect(url.searchParams.get('longitude')).toBe('-113.8765')
    expect(url.searchParams.get('current')).toBe('temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m')
    expect(url.searchParams.get('wind_speed_unit')).toBe('mph')
    expect(url.searchParams.get('temperature_unit')).toBe('fahrenheit')
  })

  it('writes one compact line with compass, gusts, temperature, and humidity', () => {
    expect(weatherLine(parseCurrentWeather(payload))).toBe('Now: WNW 14 mph, gusts 22 mph, 31°F, 57% humidity')
    expect(weatherLine(parseCurrentWeather([payload]))).toContain('WNW 14 mph')
    expect(windText({ mph: 14.2, gust: 22.4, from: 292 })).toBe('WNW 14 mph, gusts 22 mph')
  })

  it('skips gusts that add nothing and reports calm air', () => {
    expect(windText({ mph: 8, gust: 8.2, from: 90 })).toBe('E 8 mph')
    expect(windText({ mph: 8, gust: null, from: 90 })).toBe('E 8 mph')
    expect(windText({ mph: 0.3, gust: 2, from: 90 })).toBe('Calm')
    expect(windText({ mph: null, gust: 2, from: 90 })).toBe('')
    expect(windText({ mph: 9, gust: null, from: null })).toBe('9 mph')
  })

  it('omits fields the service leaves out and returns nothing when it has nothing', () => {
    expect(weatherLine(parseCurrentWeather({ current: { temperature_2m: -4.4 } }))).toBe('Now: -4°F')
    expect(weatherLine(parseCurrentWeather({ current: { relative_humidity_2m: 40 } }))).toBe('Now: 40% humidity')
    expect(parseCurrentWeather({ current: {} })).toBeNull()
    expect(parseCurrentWeather({})).toBeNull()
    expect(parseCurrentWeather(null)).toBeNull()
    expect(weatherLine(null)).toBe('')
  })

  it('never throws: a failed, slow, or bad answer is simply null', async () => {
    const ok = vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 }))
    expect(await fetchCurrentWeather(43, -113, ok as unknown as typeof fetch)).toMatchObject({ mph: 14.2, tempF: 30.6 })
    expect(ok).toHaveBeenCalledTimes(1)
    expect(await fetchCurrentWeather(43, -113, (async () => new Response('x', { status: 429 })) as unknown as typeof fetch)).toBeNull()
    expect(await fetchCurrentWeather(43, -113, (async () => { throw new TypeError('Failed to fetch') }) as unknown as typeof fetch)).toBeNull()
    expect(await fetchCurrentWeather(43, -113, (async () => new Response('not json', { status: 200 })) as unknown as typeof fetch)).toBeNull()
    expect(await fetchCurrentWeather(Number.NaN, -113, ok as unknown as typeof fetch)).toBeNull()
    expect(ok).toHaveBeenCalledTimes(1)
  })

  it('is wired into What\'s here without blocking it', () => {
    const app = readFileSync('src/publicApp.ts', 'utf8')
    expect(app).toContain('void fetchCurrentWeather(lat, lng).then(')
    expect(app).toContain("line.dataset.field = 'weather'")
    expect(app).toContain('if (!isAppOffline())')
  })
})

describe('request gating', () => {
  it('requests wind and alerts only while their layer is checked', () => {
    const app = readFileSync('src/publicApp.ts', 'utf8')
    expect(app).toMatch(/if \(!fieldLayerOn\(layer\.id\)\) \{\n\s+weatherTimers\.delete\(layer\.id\)/)
    expect(app).toContain('WEATHER_DEBOUNCE_MS')
    expect(app).toMatch(/if \(isWeatherViewportDataset\(layer\.service\.dataset\)\) \{\n\s+scheduleWeatherLayer\(layer\)/)
    expect(app).toContain('isWeatherLayer(layer.id) || isPointLayer(layer.id)')
  })

  it('ships no weather URL in a layer that starts on', () => {
    for (const row of registry.layers.filter(item => item.group === 'weather')) expect(row.defaultOn).toBe(false)
  })
})
