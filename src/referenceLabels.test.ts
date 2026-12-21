import { describe, expect, it, vi } from 'vitest'
import {
  LABELS_PLACES_LAYER,
  LABELS_ROADS_LAYER,
  LABELS_ROADS_MINZOOM,
  LABELS_SOURCES,
  basemapNeedsLabels,
  labelsOn,
  mountLabelLayers,
  parseLabelsPref,
  raiseLabels,
  setLabelsVisible,
  withLabelsChoice,
  type LabelsMap,
} from './referenceLabels'

function fakeMap(order: string[]) {
  const layers = order.map(id => ({ id }))
  const sources = new Set<string>()
  const map = {
    getSource: (id: string) => (sources.has(id) ? {} : undefined),
    getLayer: (id: string) => layers.find(layer => layer.id === id),
    addSource: (id: string) => { sources.add(id) },
    addLayer: vi.fn((layer: { id: string }) => { layers.push({ id: layer.id }) }),
    moveLayer: vi.fn((id: string) => {
      const at = layers.findIndex(layer => layer.id === id)
      layers.push(...layers.splice(at, 1))
    }),
    setLayoutProperty: vi.fn(),
    getStyle: () => ({ layers }),
  }
  return { map: map as unknown as LabelsMap & typeof map, layers }
}

describe('label tile sources', () => {
  it('uses keyless Esri reference tiles, capped at the map max zoom', () => {
    for (const source of Object.values(LABELS_SOURCES)) {
      expect(source.tiles[0]).toMatch(/^https:\/\/services\.arcgisonline\.com\/ArcGIS\/rest\/services\/Reference\//)
      expect(source.tiles[0]).not.toMatch(/key|token/i)
      expect(source.maxzoom).toBe(16)
    }
  })
})

describe('Labels defaults and preference', () => {
  it('defaults on for satellite and land managers, off where the basemap prints names', () => {
    expect(labelsOn('satellite', {})).toBe(true)
    expect(labelsOn('managers', {})).toBe(true)
    expect(labelsOn('streets', {})).toBe(false)
    expect(labelsOn('terrain', {})).toBe(false)
    expect(basemapNeedsLabels('terrain')).toBe(false)
  })
  it('keeps a choice per kind of basemap, so hiding them on satellite does not hide them on Topo', () => {
    const off = withLabelsChoice('satellite', {}, false)
    expect(labelsOn('satellite', off)).toBe(false)
    expect(labelsOn('terrain', off)).toBe(false)
    const topoOn = withLabelsChoice('terrain', off, true)
    expect(labelsOn('terrain', topoOn)).toBe(true)
    expect(labelsOn('satellite', topoOn)).toBe(false)
  })
  it('ignores a corrupt saved value', () => {
    expect(parseLabelsPref('not json')).toEqual({})
    expect(parseLabelsPref('{"bare":"yes","baked":true}')).toEqual({ baked: true })
    expect(parseLabelsPref(null)).toEqual({})
  })
})

describe('label layers', () => {
  it('mounts both hidden, roads from zoom 8, and only once', () => {
    const { map } = fakeMap(['basemap-satellite'])
    mountLabelLayers(map)
    mountLabelLayers(map)
    expect(map.addLayer).toHaveBeenCalledTimes(2)
    const specs = map.addLayer.mock.calls.map(call => call[0] as unknown as Record<string, unknown>)
    expect(specs.every(spec => spec.type === 'raster')).toBe(true)
    expect(specs.every(spec => (spec.layout as { visibility: string }).visibility === 'none')).toBe(true)
    expect(specs.find(spec => spec.id === LABELS_ROADS_LAYER)?.minzoom).toBe(LABELS_ROADS_MINZOOM)
  })
  it('shows and hides both', () => {
    const { map } = fakeMap([LABELS_PLACES_LAYER, LABELS_ROADS_LAYER])
    setLabelsVisible(map, true)
    expect(map.setLayoutProperty).toHaveBeenCalledWith(LABELS_PLACES_LAYER, 'visibility', 'visible')
    setLabelsVisible(map, false)
    expect(map.setLayoutProperty).toHaveBeenCalledWith(LABELS_ROADS_LAYER, 'visibility', 'none')
  })
  it('raises the labels above data layers added later, then leaves them alone', () => {
    const { map, layers } = fakeMap(['basemap-satellite', LABELS_PLACES_LAYER, LABELS_ROADS_LAYER, 'wells', 'plss'])
    expect(raiseLabels(map)).toBe(true)
    expect(layers.map(layer => layer.id).slice(-2)).toEqual([LABELS_PLACES_LAYER, LABELS_ROADS_LAYER])
    expect(raiseLabels(map)).toBe(false)
    expect(map.moveLayer).toHaveBeenCalledTimes(2)
  })
})
