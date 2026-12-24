import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEM_1M_DATASET,
  LIDAR_BUTTON,
  LIDAR_DOWNLOADS_HEADING,
  LIDAR_EMPTY,
  LIDAR_HIDE_OVERLAY,
  LIDAR_LOOKUP_FAILED,
  LIDAR_OVERLAY_DEFAULT_OPACITY,
  LIDAR_OVERLAY_LABEL,
  LIDAR_OVERLAY_SLOPE_OPACITY,
  LIDAR_SHOW_OVERLAY,
  LIDAR_TIMEOUT_MS,
  LPC_DATASET,
  TNM_PRODUCTS,
  defaultLidarOverlayState,
  demQueryUrl,
  fetchLidarProducts,
  formatBytes,
  lidarBbox,
  lidarOverlayAfterFetch,
  lidarOverlayPaintOpacity,
  lidarOverlaySetActive,
  lidarOverlaySetOpacity,
  lidarOverlaySetStyle,
  lidarOverlayTiles,
  lidarOverlayToggleLabel,
  lidarOverlayToggleVisible,
  lidarProductStatus,
  lidarSummaryLine,
  lpcQueryUrl,
  officialDownloadUrl,
  parseLidarProducts,
  productYear,
} from './lidar'

const DEM_ITEM = {
  title: 'USGS 1 Meter 12 x52y485 WY_GrandTetonNP_D22',
  publicationDate: '2025-01-23',
  format: 'GeoTIFF',
  sizeInBytes: 236865227,
  downloadURL: 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/WY_GrandTetonNP_D22/TIFF/USGS_1M_12_x52y485_WY_GrandTetonNP_D22.tif',
}

const LPC_ITEM = {
  title: 'USGS Lidar Point Cloud WY_Grand_Teton_and_National_Elk_Refuge_LiDAR_15 12TWP235435',
  publicationDate: '2016-01-03',
  format: 'LAZ',
  sizeInBytes: 128040471,
  downloadURL: 'https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/WY_Grand_Teton_and_National_Elk_Refuge_LiDAR_15/WY_GrandTetonElkRefuge_2014/LAZ/USGS_LPC_WY_Grand_Teton_and_National_Elk_Refuge_LiDAR_15_12TWP235435.laz',
  downloadLazURL: 'https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/WY_Grand_Teton_and_National_Elk_Refuge_LiDAR_15/WY_GrandTetonElkRefuge_2014/LAZ/USGS_LPC_WY_Grand_Teton_and_National_Elk_Refuge_LiDAR_15_12TWP235435.laz',
}

describe('USGS TNM LiDAR lookup', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('queries The National Map for 1 m DEM GeoTIFF and LAZ products around a point', () => {
    expect(lidarBbox(-110.695, 43.755)).toBe('-110.69650,43.75350,-110.69350,43.75650')
    const dem = new URL(demQueryUrl(-110.695, 43.755))
    expect(dem.origin + dem.pathname).toBe(TNM_PRODUCTS)
    expect(dem.searchParams.get('datasets')).toBe(DEM_1M_DATASET)
    expect(dem.searchParams.get('prodFormats')).toBe('GeoTIFF')
    expect(dem.searchParams.get('outputFormat')).toBe('JSON')
    const lpc = new URL(lpcQueryUrl(-110.695, 43.755))
    expect(lpc.searchParams.get('datasets')).toBe(LPC_DATASET)
    expect(lpc.searchParams.get('prodFormats')).toBe('LAZ,LAS')
  })

  it('reads title, year, resolution, size, and official download links', () => {
    const dem = parseLidarProducts({ items: [DEM_ITEM] }, 'dem')
    expect(dem).toEqual([{
      kind: 'dem',
      title: DEM_ITEM.title,
      year: '2025',
      resolution: '1 m',
      format: 'GeoTIFF',
      size: '226 MB',
      href: DEM_ITEM.downloadURL,
    }])
    const lpc = parseLidarProducts({ items: [LPC_ITEM] }, 'lpc')
    expect(lpc[0]).toMatchObject({
      kind: 'lpc',
      year: '2016',
      resolution: 'Point cloud',
      format: 'LAZ',
      href: LPC_ITEM.downloadLazURL,
    })
    expect(lidarSummaryLine(dem[0])).toBe('2025 · 1 m · GeoTIFF · 226 MB')
    expect(formatBytes(128040471)).toBe('122 MB')
    expect(productYear({ title: 'Project 2018 tile' })).toBe('2018')
  })

  it('keeps official USGS hosts and drops other download links', () => {
    expect(officialDownloadUrl(DEM_ITEM)).toBe(DEM_ITEM.downloadURL)
    expect(officialDownloadUrl({ downloadURL: 'https://example.com/file.tif' })).toBe('')
    expect(officialDownloadUrl({ downloadURL: 'http://prd-tnm.s3.amazonaws.com/file.tif' })).toBe('')
    expect(parseLidarProducts({ items: [{ title: 'Nope', downloadURL: 'https://example.com/x.tif' }] }, 'dem')).toEqual([])
    expect(parseLidarProducts(null, 'dem')).toEqual([])
    expect(LIDAR_EMPTY).toBe('No 1m LiDAR published here yet')
  })

  it('returns published products and null when both TNM queries fail', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ items: [DEM_ITEM] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ items: [LPC_ITEM] }) })
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchLidarProducts(-110.695, 43.755)).resolves.toMatchObject({
      dem: [{ title: DEM_ITEM.title }],
      lpc: [{ title: LPC_ITEM.title }],
    })
    expect(timeout).toHaveBeenCalledWith(LIDAR_TIMEOUT_MS)

    fetchMock.mockReset()
    fetchMock.mockRejectedValue(new Error('down'))
    await expect(fetchLidarProducts(-110.695, 43.755)).resolves.toBeNull()
  })

  it('keeps point LiDAR downloads in What\'s here and the live overlay in Map & imagery', () => {
    const app = readFileSync('src/publicApp.ts', 'utf8')
    const controls = readFileSync('src/mapPlaceControls.ts', 'utf8')
    const mapControl = readFileSync('src/mapControl.ts', 'utf8')
    const css = readFileSync('src/style.css', 'utf8')
    expect(controls).not.toContain('lidar-toggle')
    expect(controls).not.toContain('LIDAR_BUTTON')
    expect(app).not.toContain('wireLidarToggle()')
    expect(app).toContain('fetchLidarProducts(lng, lat)')
    expect(app).toContain('appendLidarLookup(host, lat, lng)')
    expect(app).toContain('appendLidarLookup(host, lidarAnchor.lat, lidarAnchor.lon)')
    expect(app).toContain('LIDAR_DOWNLOADS_HEADING')
    expect(app).toContain('wireLidarMenu()')
    expect(app).toContain('lidarOverlaySetActive')
    expect(app).not.toContain('lidarOverlayToggleLabel(lidarOverlay.visible)')
    expect(mapControl).toContain('LIDAR_OVERLAY_LABEL')
    expect(mapControl).toContain('lidar-overlay-check')
    expect(mapControl).toContain('lidar-overlay-opacity')
    expect(css).toContain('.lidar-overlay')
    expect(css).not.toContain('.lidar-toggle')
    expect(LIDAR_BUTTON).toBe('Fetch LiDAR files')
    expect(LIDAR_DOWNLOADS_HEADING).toBe('1m LiDAR downloads here')
    expect(LIDAR_OVERLAY_LABEL).toBe('1m LiDAR (USGS 3DEP)')
  })
})

describe('USGS 3DEP LiDAR overlay', () => {
  it('builds Web Mercator ImageServer tiles for hillshade and slope', () => {
    const hillshade = lidarOverlayTiles('hillshade')
    const slope = lidarOverlayTiles('slope')
    for (const tiles of [hillshade, slope]) {
      expect(tiles).toContain('https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?')
      expect(tiles).toContain('bbox={bbox-epsg-3857}')
      expect(tiles).toContain('bboxSR=3857')
      expect(tiles).toContain('imageSR=3857')
      expect(tiles).toContain('format=png32')
      expect(tiles).toContain('transparent=true')
      expect(tiles).toContain('f=image')
    }
    expect(decodeURIComponent(hillshade)).toContain('"rasterFunction":"Hillshade Multidirectional"')
    expect(decodeURIComponent(slope)).toContain('"rasterFunction":"Slope Degrees"')
    expect(hillshade).not.toContain('{rasterFunction}')
    expect(lidarOverlayTiles()).toBe(hillshade)
  })

  it('drives the live overlay from Map & imagery with hillshade, slope, and opacity defaults', () => {
    const idle = defaultLidarOverlayState()
    expect(idle).toEqual({ active: false, visible: true, style: 'hillshade', opacity: 70 })
    expect(LIDAR_OVERLAY_DEFAULT_OPACITY).toBe(70)
    expect(LIDAR_OVERLAY_SLOPE_OPACITY).toBe(48)
    const on = lidarOverlaySetActive(idle, true)
    expect(on).toEqual({ active: true, visible: true, style: 'hillshade', opacity: 70 })
    expect(lidarOverlayAfterFetch(idle)).toEqual(on)
    expect(lidarOverlaySetStyle(idle, 'slope')).toEqual(idle)
    const slope = lidarOverlaySetStyle(on, 'slope')
    expect(slope.style).toBe('slope')
    expect(slope.opacity).toBe(48)
    expect(slope.visible).toBe(true)
    const faded = lidarOverlaySetOpacity(slope, '42.4')
    expect(faded.opacity).toBe(42)
    expect(lidarOverlayPaintOpacity(faded.opacity)).toBeCloseTo(0.42)
    expect(lidarOverlaySetOpacity(faded, 140).opacity).toBe(100)
    expect(lidarOverlaySetOpacity(faded, -8).opacity).toBe(0)
    const hillshade = lidarOverlaySetStyle(faded, 'hillshade')
    expect(hillshade.opacity).toBe(42)
    const hidden = lidarOverlayToggleVisible(faded)
    expect(hidden.visible).toBe(false)
    expect(lidarOverlayToggleLabel(hidden.visible)).toBe(LIDAR_SHOW_OVERLAY)
    const shown = lidarOverlayToggleVisible(hidden)
    expect(shown.visible).toBe(true)
    expect(lidarOverlayToggleLabel(shown.visible)).toBe(LIDAR_HIDE_OVERLAY)
    expect(lidarOverlayToggleVisible(idle)).toEqual(idle)
    expect(lidarOverlaySetActive(slope, false).active).toBe(false)
  })

  it('keeps overlay messaging when TNM has no products or does not answer', () => {
    expect(lidarProductStatus(null)).toBe(LIDAR_LOOKUP_FAILED)
    expect(lidarProductStatus({ dem: [], lpc: [] })).toBe(LIDAR_EMPTY)
    expect(lidarProductStatus({
      dem: [{
        kind: 'dem',
        title: DEM_ITEM.title,
        year: '2025',
        resolution: '1 m',
        format: 'GeoTIFF',
        size: '226 MB',
        href: DEM_ITEM.downloadURL,
      }],
      lpc: [],
    })).toBe('')
  })
})
