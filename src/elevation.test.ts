import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ASPECT_LEGEND,
  ASPECT_SOURCE_ID,
  ASPECT_TILES,
  CONTOUR_SOURCE_ID,
  CONTOUR_TILES,
  ELEVATION_TIMEOUT_MS,
  HILLSHADE_TILES,
  SLOPE_SOURCE_ID,
  SLOPE_TILES,
  aspectIdentifyUrl,
  aspectLine,
  compassFromDegrees,
  contourTiles,
  elevationLine,
  elevationQueryUrl,
  fetchAspectDegrees,
  fetchElevationFeet,
  handleMapError,
  isSlopeTileError,
  parseAspectDegrees,
  parseElevationFeet,
} from './elevation'

describe('USGS 3DEP elevation', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('asks the elevation point service for feet in WGS84', () => {
    const url = new URL(elevationQueryUrl(-114.3, 43.6))
    expect(url.origin + url.pathname).toBe('https://epqs.nationalmap.gov/v1/json')
    expect(url.searchParams.get('x')).toBe('-114.3')
    expect(url.searchParams.get('y')).toBe('43.6')
    expect(url.searchParams.get('units')).toBe('Feet')
    expect(url.searchParams.get('wkid')).toBe('4326')
  })

  it('rounds a point query to the nearest foot', () => {
    expect(parseElevationFeet({ value: 6082.213588915605, resolution: 1 })).toBe(6082)
    expect(parseElevationFeet({ value: '6082.6' })).toBe(6083)
    expect(parseElevationFeet({ value: -282.2 })).toBe(-282)
    expect(elevationLine(6082)).toBe('Elevation: 6082 ft (U.S. Geological Survey)')
  })

  it('omits missing and sentinel elevations', () => {
    expect(parseElevationFeet(null)).toBeNull()
    expect(parseElevationFeet({})).toBeNull()
    expect(parseElevationFeet({ value: null })).toBeNull()
    expect(parseElevationFeet({ value: '' })).toBeNull()
    expect(parseElevationFeet({ value: -1000000 })).toBeNull()
    expect(parseElevationFeet({ value: 'no data' })).toBeNull()
  })

  it('uses a timeout and returns null when the point service fails', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const fetchMock = vi.fn().mockRejectedValue(new Error('down'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchElevationFeet(-114.3, 43.6)).resolves.toBeNull()
    expect(timeout).toHaveBeenCalledWith(ELEVATION_TIMEOUT_MS)
    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ priority: 'high' }))
  })

  it('registers hillshade and slope off by default, under the other layers', () => {
    const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
      groups: Array<{ id: string; title: string; open?: boolean }>
      layers: Array<Record<string, unknown>>
    }
    expect(registry.groups.find(group => group.id === 'terrain')).toMatchObject({
      title: 'Elevation',
      open: false,
    })
    const hillshade = registry.layers.find(layer => layer.id === 'usgs-hillshade')
    const slope = registry.layers.find(layer => layer.id === 'usgs-slope')
    const aspect = registry.layers.find(layer => layer.id === 'usgs-aspect')
    const contours = registry.layers.find(layer => layer.id === 'usgs-contours')
    expect(hillshade).toMatchObject({
      group: 'terrain',
      state: 'US',
      defaultOn: false,
      attribution: 'U.S. Geological Survey 3D Elevation Program',
      service: { mode: 'raster', tiles: HILLSHADE_TILES, opacity: 0.62, stack: 'under' },
    })
    expect(slope).toMatchObject({
      group: 'terrain',
      state: 'US',
      defaultOn: false,
      service: { mode: 'raster', tiles: SLOPE_TILES, opacity: 0.42, stack: 'under' },
    })
    expect(aspect).toMatchObject({
      title: 'Slope aspect',
      group: 'terrain',
      state: 'US',
      defaultOn: false,
      service: { mode: 'raster', tiles: ASPECT_TILES, opacity: 0.42, stack: 'under' },
    })
    expect(contours).toMatchObject({
      title: 'Elevation contours',
      group: 'terrain',
      state: 'US',
      defaultOn: false,
      service: { mode: 'raster', tiles: CONTOUR_TILES, opacity: 0.88, stack: 'under' },
    })
    const about = `${hillshade?.license} ${hillshade?.disclaimer} ${slope?.disclaimer} ${aspect?.disclaimer} ${contours?.disclaimer}`
    expect(about).toContain('public domain')
    expect(about).toContain('3D Elevation Program')
    const legend = slope?.legend as Array<{ label: string }>
    expect(legend.map(item => item.label)).toEqual(['Low', 'Moderate', 'Steep'])
    const aspectLegend = aspect?.legend as Array<{ label: string }>
    expect(aspectLegend.map(item => item.label)).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'])
    expect(ASPECT_TILES).toBe('terrarium-aspect://{z}/{x}/{y}')
    expect(SLOPE_TILES).toBe('terrarium-slope://{z}/{x}/{y}')
    expect(CONTOUR_TILES).toContain('Contour%2025')
    expect(contourTiles('10ft')).toContain('Preset%2010ft%20Contour%20Interval')
  })

  it('reads aspect degrees and a compass direction from the 3DEP identify service', () => {
    const url = new URL(aspectIdentifyUrl(-110.695, 43.755))
    expect(url.origin + url.pathname).toBe('https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/identify')
    expect(url.searchParams.get('renderingRule')).toBe('{"rasterFunction":"Aspect Degrees"}')
    expect(parseAspectDegrees({ value: '262' })).toBe(262)
    expect(parseAspectDegrees({ value: 0 })).toBe(0)
    expect(parseAspectDegrees({ value: 'NoData' })).toBeNull()
    expect(parseAspectDegrees({ value: -1 })).toBeNull()
    expect(compassFromDegrees(262)).toBe('W')
    expect(compassFromDegrees(13)).toBe('N')
    expect(aspectLine(262)).toBe('Aspect: 262° W (U.S. Geological Survey)')
    expect(ASPECT_LEGEND.map(item => item.label)).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'])
  })

  it('returns null when the aspect identify service fails', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('down'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchAspectDegrees(-110.695, 43.755)).resolves.toBeNull()
  })

  it('skips a failed slope tile and still reports other map errors', () => {
    expect(isSlopeTileError({ sourceId: SLOPE_SOURCE_ID })).toBe(true)
    expect(isSlopeTileError({ error: { message: `Failed ${SLOPE_TILES}` } })).toBe(true)
    expect(isSlopeTileError({ sourceId: ASPECT_SOURCE_ID })).toBe(true)
    expect(isSlopeTileError({ sourceId: CONTOUR_SOURCE_ID })).toBe(true)
    expect(isSlopeTileError({ error: { message: `Failed ${ASPECT_TILES}` } })).toBe(true)
    expect(isSlopeTileError({ sourceId: 'src-usgs-hillshade', error: { message: 'tile failed' } })).toBe(false)
    const reported: unknown[] = []
    handleMapError({ sourceId: SLOPE_SOURCE_ID, error: { message: 'slope tile failed' } }, error => reported.push(error))
    handleMapError({ sourceId: 'satellite', error: { message: 'imagery failed' } }, error => reported.push(error))
    expect(reported).toEqual([{ message: 'imagery failed' }])
  })
})
