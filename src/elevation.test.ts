import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ELEVATION_TIMEOUT_MS,
  HILLSHADE_TILES,
  SLOPE_SOURCE_ID,
  SLOPE_TILES,
  elevationLine,
  elevationQueryUrl,
  fetchElevationFeet,
  handleMapError,
  isSlopeTileError,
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
    const about = `${hillshade?.license} ${hillshade?.disclaimer} ${slope?.disclaimer}`
    expect(about).toContain('public domain')
    expect(about).toContain('3D Elevation Program')
    const legend = slope?.legend as Array<{ label: string }>
    expect(legend.map(item => item.label)).toEqual(['Low', 'Moderate', 'Steep'])
  })

  it('skips a failed slope tile and still reports other map errors', () => {
    expect(isSlopeTileError({ sourceId: SLOPE_SOURCE_ID })).toBe(true)
    expect(isSlopeTileError({ error: { message: `Failed ${SLOPE_TILES}` } })).toBe(true)
    expect(isSlopeTileError({ sourceId: 'src-usgs-hillshade', error: { message: 'tile failed' } })).toBe(false)
    const reported: unknown[] = []
    handleMapError({ sourceId: SLOPE_SOURCE_ID, error: { message: 'slope tile failed' } }, error => reported.push(error))
    handleMapError({ sourceId: 'satellite', error: { message: 'imagery failed' } }, error => reported.push(error))
    expect(reported).toEqual([{ message: 'imagery failed' }])
  })
})
