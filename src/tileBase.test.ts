import { describe, expect, it } from 'vitest'
import { PUBLISHED_TILE_BASE, pmtilesArchiveUrl, resolveTileBase } from './tileBase'

describe('published tile origin', () => {
  it('uses the configured origin when a build sets VITE_TILE_BASE', () => {
    expect(resolveTileBase('https://tiles.example.test/')).toBe('https://tiles.example.test')
    expect(pmtilesArchiveUrl('/data/tiles/id-pou.pmtiles', 'https://tiles.example.test')).toBe(
      'pmtiles://https://tiles.example.test/data/tiles/id-pou.pmtiles',
    )
  })

  it('falls back to the published R2 bucket when the build omits VITE_TILE_BASE', () => {
    expect(resolveTileBase('')).toBe(PUBLISHED_TILE_BASE)
    expect(resolveTileBase(undefined)).toBe(PUBLISHED_TILE_BASE)
    expect(pmtilesArchiveUrl('/data/tiles/id-pou.pmtiles', '')).toBe(
      `pmtiles://${PUBLISHED_TILE_BASE}/data/tiles/id-pou.pmtiles`,
    )
    expect(pmtilesArchiveUrl('data/tiles/mt-pou.pmtiles')).toContain('/data/tiles/mt-pou.pmtiles')
  })
})
