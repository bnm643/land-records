import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { mapLegendSections } from './mapLegend'
import {
  PRECIP_LAYER_ID,
  PRECIP_LEGEND,
  PRECIP_TILES,
  SNOWFALL_LAYER_ID,
  SNOWFALL_LEGEND,
  SNOWFALL_MIN_ZOOM,
  fetchPrecipNormal,
  fetchSnowfallAt,
  isClimateViewportDataset,
  parsePrecipIdentify,
  parseSnowNormals,
  parseSnowStations,
  precipIdentifyUrl,
  precipLine,
  snowfallBand,
  snowfallCollection,
  snowfallLine,
  snowfallStationsUrl,
  snowfallValuesUrl,
} from './climateNormals'
import {
  NOHRSC_MAP,
  SNOW_DEPTH_LAYER_ID,
  SNOW_DEPTH_LEGEND,
  SNOW_SWE_LAYER_ID,
  SNOW_SWE_LEGEND,
  fetchSnowSample,
  parseSnowIdentify,
  snowDepthLine,
  snowDepthTiles,
  snowIdentifyUrl,
  snowSweLine,
  snowSweTiles,
} from './weather'
import { weatherPopoverHtml, WEATHER_POPOVER_TOGGLES } from './weatherPopover'

interface RegistryRow {
  id: string
  title: string
  group?: string
  defaultOn?: boolean
  legend?: Array<{ label: string; color: string; shape?: string }>
  service?: { mode?: string; dataset?: string; tiles?: string; opacity?: number; stack?: string; minzoom?: number }
}

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: RegistryRow[]
  groups: Array<{ id: string; title: string; open?: boolean }>
}
const layer = (id: string) => registry.layers.find(item => item.id === id)

describe('live snow weather layers', () => {
  it('registers snow depth and SWE as off-by-default NOHRSC rasters', () => {
    const depth = layer(SNOW_DEPTH_LAYER_ID)
    const swe = layer(SNOW_SWE_LAYER_ID)
    expect(depth).toMatchObject({ title: 'Snow depth (live)', group: 'weather', defaultOn: false })
    expect(swe).toMatchObject({ title: 'Snow water equivalent (SWE)', group: 'weather', defaultOn: false })
    expect(depth?.service).toMatchObject({ mode: 'raster', tiles: snowDepthTiles(), opacity: 0.62, stack: 'under' })
    expect(swe?.service).toMatchObject({ mode: 'raster', tiles: snowSweTiles(), opacity: 0.62, stack: 'under' })
    expect(depth?.legend?.map(item => item.color)).toEqual(SNOW_DEPTH_LEGEND.map(item => item.color))
    expect(swe?.legend?.map(item => item.label)).toEqual(SNOW_SWE_LEGEND.map(item => item.label))
  })

  it('builds export and identify URLs against the public NOHRSC MapServer', () => {
    expect(snowDepthTiles()).toContain(`${NOHRSC_MAP}/export?`)
    expect(snowDepthTiles()).toContain('layers=show:0')
    expect(snowDepthTiles()).toContain('{bbox-epsg-3857}')
    expect(snowSweTiles(12)).toContain('layers=show:4')
    expect(snowSweTiles(12)).toContain('&t=12')
    const url = new URL(snowIdentifyUrl(45.677, -111.043))
    expect(url.origin + url.pathname).toBe(`${NOHRSC_MAP}/identify`)
    expect(url.searchParams.get('layers')).toBe('all:3,7')
    expect(url.searchParams.get('geometry')).toBe('-111.043,45.677')
  })

  it('reads identify pixels as meters and millimeters and writes inches', () => {
    const sample = parseSnowIdentify({
      results: [
        { layerId: 3, attributes: { 'Service Pixel Value': '0.42' } },
        { layerId: 7, attributes: { 'Service Pixel Value': '95' } },
      ],
    })
    expect(sample?.depthIn).toBeCloseTo(16.5, 1)
    expect(sample?.sweIn).toBeCloseTo(3.7, 1)
    expect(snowDepthLine(sample)).toBe('Snow depth: 16.5 in')
    expect(snowSweLine(sample)).toBe('Snow water equivalent: 3.7 in')
    expect(parseSnowIdentify(null)).toBeNull()
    expect(snowDepthLine({ depthIn: 0, sweIn: null })).toBe('Snow depth: none')
  })

  it('fails silently when the snow identify request misses', async () => {
    expect(await fetchSnowSample(45.7, -111.0, (async () => new Response('x', { status: 500 })) as unknown as typeof fetch)).toBeNull()
    expect(await fetchSnowSample(45.7, -111.0, (async () => { throw new Error('offline') }) as unknown as typeof fetch)).toBeNull()
    const ok = vi.fn(async () => new Response(JSON.stringify({
      results: [{ layerId: 3, attributes: { 'Service Pixel Value': '0.1' } }],
    }), { status: 200 }))
    expect((await fetchSnowSample(45.677, -111.043, ok as unknown as typeof fetch))?.depthIn).toBeCloseTo(3.9, 1)
  })

  it('puts snow and climate toggles on the Weather popover and Terrain & Climate sidebar', () => {
    const html = weatherPopoverHtml()
    expect(html).toContain('Snow depth (live)')
    expect(html).toContain('Snow water equivalent (SWE)')
    expect(html).toContain('Radar')
    expect(html).toContain('Warnings')
    expect(html).toContain('Clouds')
    expect(WEATHER_POPOVER_TOGGLES.map(row => row.layerId)).toEqual(expect.arrayContaining([SNOW_DEPTH_LAYER_ID, SNOW_SWE_LAYER_ID]))
    expect(registry.groups.find(group => group.id === 'climate')).toMatchObject({ title: 'Terrain & Climate', open: false })
    expect(registry.groups.find(group => group.id === 'hazards')?.title).toBe('Hazards')
    expect(layer('ssurgo-soils')?.group).toBe('climate')
    expect(layer('nfhl-flood')?.group).toBe('hazards')
    const app = readFileSync('src/publicApp.ts', 'utf8')
    expect(app).toContain("if (group.id === 'terrain' || group.id === 'imagery' || group.id === 'weather') continue")
    expect(app).not.toContain("group.id === 'climate'")
    expect(registry.groups.find(group => group.id === 'climate')?.title).toBe('Terrain & Climate')
  })
})

describe('1991-2020 precipitation and snowfall normals', () => {
  it('registers precip as a PRISM raster and snowfall as viewport stations', () => {
    const precip = layer(PRECIP_LAYER_ID)
    const snow = layer(SNOWFALL_LAYER_ID)
    expect(precip).toMatchObject({ title: 'Average annual precipitation', group: 'climate', defaultOn: false })
    expect(snow).toMatchObject({ title: 'Average annual snowfall', group: 'climate', defaultOn: false })
    expect(precip?.service).toMatchObject({ mode: 'raster', tiles: PRECIP_TILES, stack: 'under' })
    expect(snow?.service).toMatchObject({ mode: 'viewport', dataset: 'snowfall-normals', minzoom: SNOWFALL_MIN_ZOOM })
    expect(precip?.legend?.map(item => item.label)).toEqual(PRECIP_LEGEND.map(item => item.label))
    expect(snow?.legend?.map(item => item.color)).toEqual(SNOWFALL_LEGEND.map(item => item.color))
    expect(isClimateViewportDataset('snowfall-normals')).toBe(true)
    expect(isClimateViewportDataset('snotel')).toBe(false)
  })

  it('asks the EPA ImageServer for a point and the NCEI services for station snowfall', () => {
    const identify = precipIdentifyUrl(45.677, -111.043)
    expect(identify).toContain('/ImageServer/identify?')
    expect(identify).toContain('4326')
    expect(parsePrecipIdentify({ value: '18.766' })).toBe(18.8)
    expect(parsePrecipIdentify({ value: 'NoData' })).toBeNull()
    expect(precipLine(18.8)).toBe('Average annual precipitation: 18.8 in/yr (1991–2020)')
    const stations = new URL(snowfallStationsUrl({ west: -111.3, south: 45.5, east: -110.8, north: 45.9 }))
    expect(stations.pathname).toContain('/MapServer/20/query')
    expect(snowfallValuesUrl(['USC00241044'])).toContain('ANN-SNOW-NORMAL')
    expect(snowfallValuesUrl(['USC00241044'])).toContain('normals-annualseasonal-1991-2020')
  })

  it('colors station snowfall and writes the nearest-station line', () => {
    const stations = parseSnowStations({
      features: [{ attributes: { STATION_ID: 'USC00241044', STATION_NAME: 'BOZEMAN MONTANA STATE UNIV', STATE: 'MT', LATITUDE: 45.6622, LONGITUDE: -111.0464 } }],
    })
    const normals = parseSnowNormals([{ STATION: 'USC00241044', NAME: 'BOZEMAN MONTANA STATE UNIV, MT US', 'ANN-SNOW-NORMAL': '    91.3', 'ANN-PRCP-NORMAL': '   20.03' }])
    expect(snowfallBand(91.3).label).toBe('48–96 in/yr')
    const collection = snowfallCollection(stations, normals)
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0].properties).toMatchObject({ snow: 91.3, color: '#0284c7' })
    expect(snowfallLine({ station: stations[0], normal: normals[0], miles: 0.4 })).toContain('91.3 in/yr')
    expect(snowfallLine({ station: stations[0], normal: normals[0], miles: 0.4 })).toContain('BOZEMAN MONTANA STATE UNIV')
  })

  it('puts the climate ramps on the map key', () => {
    const on = new Set([PRECIP_LAYER_ID, SNOWFALL_LAYER_ID, SNOW_DEPTH_LAYER_ID])
    const rows = registry.layers.filter(item => on.has(item.id))
    const sections = mapLegendSections(rows.map(row => ({ id: row.id, title: row.title, legend: row.legend })), on)
    expect(sections.map(section => section.title)).toEqual([
      'Average annual precipitation',
      'Average annual snowfall',
      'Snow depth',
    ])
    expect(sections[0].entries[0].label).toBe('Under 10 in/yr')
    expect(sections[2].notes.join(' ')).toContain('NOHRSC')
  })

  it('never throws when precip or snowfall lookups fail', async () => {
    expect(await fetchPrecipNormal(45.7, -111, (async () => new Response('x', { status: 500 })) as unknown as typeof fetch)).toBeNull()
    expect(await fetchSnowfallAt(45.7, -111, (async () => { throw new Error('offline') }) as unknown as typeof fetch)).toBe('')
    const ok = vi.fn(async () => new Response(JSON.stringify({ value: '11.1' }), { status: 200 }))
    expect(await fetchPrecipNormal(44.06, -121.3, ok as unknown as typeof fetch)).toBe(11.1)
  })
})
