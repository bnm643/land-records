import { describe, expect, it } from 'vitest'
import {
  bboxLabel,
  clampZoom,
  defaultZoomRange,
  estimateTileBytes,
  formatMegabytes,
  latToTileY,
  lngToTileX,
  normalizeBBox,
  tileUrl,
  tileUrlsForArea,
  tilesForBounds,
} from './offlineTiles'

const BOISE = { west: -116.22, south: 43.60, east: -116.18, north: 43.63 }

describe('offline tile math', () => {
  it('maps a known lon/lat to web-mercator tiles', () => {
    expect(lngToTileX(-116.2, 12)).toBe(725)
    expect(latToTileY(43.615, 12)).toBe(1495)
  })

  it('lists every tile in a small box and zoom range', () => {
    const tiles = tilesForBounds(BOISE, 12, 12)
    expect(tiles.length).toBeGreaterThan(0)
    expect(tiles.every(tile => tile.z === 12)).toBe(true)
    const urls = tileUrlsForArea(BOISE, 12, 12, ['satellite', 'terrain'])
    expect(urls).toHaveLength(tiles.length * 2)
    expect(urls[0]).toContain('/tile/12/')
    expect(urls.some(url => url.includes('World_Topo_Map'))).toBe(true)
  })

  it('rejects an inverted box and clamps zoom', () => {
    expect(normalizeBBox({ west: -116, south: 43, east: -117, north: 44 })).toBeNull()
    expect(tilesForBounds({ west: -116, south: 44, east: -115, north: 43 }, 10, 12)).toEqual([])
    expect(clampZoom(3)).toBe(8)
    expect(clampZoom(22)).toBe(16)
    expect(defaultZoomRange(12)).toEqual({ minZoom: 11, maxZoom: 13 })
  })

  it('estimates bytes and formats megabytes', () => {
    expect(estimateTileBytes(10, ['satellite'])).toBe(280_000)
    expect(formatMegabytes(0)).toBe('0 MB')
    expect(formatMegabytes(2.4 * 1024 * 1024)).toBe('2.4 MB')
    expect(formatMegabytes(2.5 * 1024 * 1024 * 1024)).toBe('2.5 GB')
    expect(tileUrl(OFFLINE_TEMPLATE, 4, 1, 2)).toBe('https://example.test/4/2/1')
    expect(bboxLabel(BOISE)).toContain('43.600')
  })
})

const OFFLINE_TEMPLATE = 'https://example.test/{z}/{y}/{x}'
