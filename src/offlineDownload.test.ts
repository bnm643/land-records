import { describe, expect, it } from 'vitest'
import { planEstimateBytes, recordUrlsForState } from './offlineDownload'

describe('offline download plan', () => {
  it('collects same-origin record files for the selected state', () => {
    const urls = recordUrlsForState({
      stateId: 'ID',
      areasPath: '/data/basins.json',
      layers: [
        { id: 'id-basins', state: 'ID', dataPath: '/data/id-basins.geojson' },
        { id: 'id-pou', state: 'ID', tilePath: '/data/tiles/id-pou.pmtiles' },
        { id: 'co-pou', state: 'CO', tilePath: '/data/tiles/co-pou.pmtiles' },
        { id: 'skip', state: 'ID', dataPath: '/data/skip.json', ready: false },
      ],
    })
    expect(urls).toContain('/data/layers.json')
    expect(urls).toContain('/data/id-basins.geojson')
    expect(urls).toContain('/data/tiles/id-pou.pmtiles')
    expect(urls).not.toContain('/data/tiles/co-pou.pmtiles')
    expect(urls).not.toContain('/data/skip.json')
  })

  it('adds record-file overhead to the tile estimate', () => {
    const bytes = planEstimateBytes({
      box: { west: -116.22, south: 43.60, east: -116.18, north: 43.63 },
      minZoom: 12,
      maxZoom: 12,
      basemaps: ['satellite'],
      dataUrls: ['/data/layers.json', '/data/states.json'],
      label: 'Test',
    })
    expect(bytes).toBeGreaterThan(280_000)
  })
})
