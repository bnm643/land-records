import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { groupCheckDom, groupCheckState } from './groupToggle'
import { layerChecked } from './layerDefaults'
import { parseShare } from './share'
import { esriExceeded, hydroTileFeatures, hydroTileQueryUrl } from './serviceLayers'
import {
  TileMemory,
  featureSignature,
  mergeFeatures,
  quadrants,
  shouldLoadTiles,
  shouldPaint,
  waterRefreshPlan,
  type CachedFeature,
  type ViewBounds,
} from './viewportPersist'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: Array<{
    id: string
    group?: string
    defaultOn?: boolean
    service?: { minzoom?: number }
    styles?: Array<{ minzoom?: number }>
  }>
}

const line = (id: string): CachedFeature => ({
  type: 'Feature',
  id,
  properties: { gnis_name: id, kind: 'stream' },
  geometry: { type: 'LineString', coordinates: [[-114.2, 42.6], [-114.1, 42.7]] },
})

const view: ViewBounds = { west: -114.4, south: 42.4, east: -114.2, north: 42.6 }

describe('water layer defaults', () => {
  it('turns every water sublayer on so All matches the sublayers', () => {
    const water = registry.layers.filter(layer => (layer.group || 'water') === 'water')
    expect(water.map(layer => layer.id)).toEqual(expect.arrayContaining([
      'nhd-streams', 'nhd-waterbodies', 'nhd-canals', 'usgs-gauges', 'id-wells',
    ]))
    // Spring permits are not the statewide diversion layer, so they stay off.
    // Disputes and curtailment polygons stay off so they do not cover the map.
    const springs = water.find(layer => layer.id === 'wy-springs')
    expect(springs?.defaultOn).toBe(false)
    expect(water.find(layer => layer.id === 'water-disputes')?.defaultOn).toBe(false)
    expect(water.find(layer => layer.id === 'water-curtailment')?.defaultOn).toBe(false)
    const offByDefault = new Set(['wy-springs', 'water-disputes', 'water-curtailment'])
    const onByDefault = water.filter(layer => !offByDefault.has(layer.id))
    for (const layer of onByDefault) expect(layer.defaultOn, layer.id).toBe(true)
    expect(groupCheckState(onByDefault.map(layer => layer.defaultOn === true))).toBe('on')
    expect(groupCheckDom('on')).toEqual({ checked: true, indeterminate: false })
    const streams = water.find(layer => layer.id === 'nhd-streams')
    const canals = water.find(layer => layer.id === 'nhd-canals')
    const gauges = water.find(layer => layer.id === 'usgs-gauges')
    expect(streams?.service?.minzoom).toBe(9)
    expect(streams?.styles?.[0]?.minzoom).toBe(8)
    expect(canals?.service?.minzoom).toBe(11)
    expect(gauges?.styles?.[0]?.minzoom).toBe(7)
    for (const layer of registry.layers.filter(item => item.group === 'hunting')) {
      expect(layer.defaultOn, layer.id).toBe(false)
    }
  })

  it('lets a share hash override the water defaults', () => {
    expect(layerChecked(true, parseShare('').layers, 'nhd-streams')).toBe(true)
    expect(layerChecked(true, parseShare('#').layers, 'nhd-canals')).toBe(true)
    const saved = parseShare('#layers=id-pods,nhd-streams')
    expect(layerChecked(true, saved.layers, 'nhd-streams')).toBe(true)
    expect(layerChecked(true, saved.layers, 'nhd-waterbodies')).toBe(false)
    expect(layerChecked(true, saved.layers, 'usgs-gauges')).toBe(false)
    expect(layerChecked(true, parseShare('#layers=-').layers, 'nhd-canals')).toBe(false)
  })
})

describe('water features stay loaded across pan and zoom', () => {
  it('keeps a loaded tile on screen while the next tile is still missing', () => {
    const memory = new TileMemory()
    const first = waterRefreshPlan({
      zoom: 12,
      minZoom: 9,
      enabled: true,
      bounds: view,
      tileDegrees: 0.2,
      bufferTiles: 0,
      memory,
    })
    expect(first.fetch.length).toBeGreaterThan(1)
    expect(first.show).toEqual([])
    const loadedTile = first.fetch[0]
    memory.storeReady(loadedTile, [line('alder')])
    const again = waterRefreshPlan({
      zoom: 12,
      minZoom: 9,
      enabled: true,
      bounds: view,
      tileDegrees: 0.2,
      bufferTiles: 0,
      memory,
    })
    expect(again.show.map(feature => feature.id)).toEqual(['alder'])
    expect(again.fetch.map(tile => tile.key)).not.toContain(loadedTile.key)
    expect(again.fetch.length).toBe(first.fetch.length - 1)
    const panned = { ...view, west: view.west + 0.15, east: view.east + 0.15 }
    const second = waterRefreshPlan({
      zoom: 12,
      minZoom: 9,
      enabled: true,
      bounds: panned,
      tileDegrees: 0.2,
      bufferTiles: 0,
      memory,
    })
    expect(second.show.map(feature => feature.id)).toContain('alder')
    expect(second.fetch.every(tile => tile.key !== loadedTile.key)).toBe(true)
  })

  it('does not fetch below the layer min zoom and does not drop cached lines', () => {
    const memory = new TileMemory()
    const open = waterRefreshPlan({
      zoom: 11,
      minZoom: 9,
      enabled: true,
      bounds: view,
      tileDegrees: 0.2,
      bufferTiles: 0,
      memory,
    })
    for (const tile of open.fetch) memory.storeReady(tile, [line(tile.key)])
    const wide = waterRefreshPlan({
      zoom: 6,
      minZoom: 9,
      enabled: true,
      bounds: { west: -117, south: 42, east: -111, north: 49 },
      tileDegrees: 0.2,
      bufferTiles: 0,
      memory,
    })
    expect(shouldLoadTiles(6, 9, true)).toBe(false)
    expect(wide.fetch).toEqual([])
    expect(wide.show.length).toBe(open.fetch.length)
    expect(shouldPaint(featureSignature(wide.show), [])).toBe(false)
  })

  it('merges gauges and stream ids instead of replacing them', () => {
    const kept = mergeFeatures([
      line('a'),
      line('b'),
      { ...line('b'), properties: { gnis_name: 'B', kind: 'stream' } },
      line('c'),
    ])
    expect(kept.map(feature => feature.id)).toEqual(['a', 'b', 'c'])
    const tile = {
      key: '1:2',
      west: -114.4,
      south: 42.4,
      east: -114.2,
      north: 42.6,
    }
    const parts = quadrants(tile)
    expect(parts).toHaveLength(4)
    expect(new Set(parts.map(part => part.key)).size).toBe(4)
    const parsed = hydroTileFeatures({
      exceededTransferLimit: false,
      features: [
        {
          attributes: { permanent_identifier: 'alder', gnis_name: 'Alder Creek', fcode: 46000, ftype: 460 },
          geometry: { paths: [[[-114.2, 42.5], [-114.1, 42.6]]] },
        },
      ],
    })
    expect(parsed.exceeded).toBe(false)
    expect(parsed.features[0]?.id).toBe('alder')
    expect(parsed.features[0]?.properties).not.toHaveProperty('permanent_identifier')
    expect(parsed.features[0]?.properties).toMatchObject({ gnis_name: 'Alder Creek', kind: 'stream' })
    expect(esriExceeded({ exceededTransferLimit: true, features: [] })).toBe(true)
    expect(hydroTileQueryUrl(3, -114.4, 42.4, -114.2, 42.6)).toContain('resultRecordCount=2000')
    expect(hydroTileQueryUrl(9, -114.4, 42.4, -114.2, 42.6)).toContain('/9/query?')
  })
})
