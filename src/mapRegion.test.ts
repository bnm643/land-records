import { describe, expect, it } from 'vitest'
import {
  filterLayersForViewport,
  layerFitsViewportRegion,
  regionForState,
  regionsForStates,
} from './mapRegion'
import { layerMatchesViewport } from './viewportStates'
import { presetLayerIds, presetsForViewport, type ViewPresetLayer } from './viewPresets'

const layers: Array<ViewPresetLayer & { state?: string | null }> = [
  { id: 'usgs-gauges', sourceLayer: 'gauges', group: 'water', state: 'US' },
  { id: 'mt-pou', sourceLayer: 'pou', group: 'water', state: 'MT' },
  { id: 'mt-gmu', sourceLayer: 'hunt', group: 'hunting', state: 'MT' },
  { id: 'mt-grazing', sourceLayer: 'grazing', group: 'grazing', state: 'MT' },
  { id: 'mt-sage-grouse', sourceLayer: 'sagegrouse', group: 'hunting', state: 'MT' },
  { id: 'blm-sma', sourceLayer: 'manager', group: 'hunting', state: 'US' },
  { id: 'nwi-wetlands', sourceLayer: 'wetlands', group: 'hunting', state: 'US' },
  { id: 'usfws-critical-habitat', sourceLayer: 'habitat', group: 'hunting', state: 'US' },
  { id: 'fl-wma', sourceLayer: 'hunt', group: 'hunting', state: 'FL' },
  { id: 'plss-grid', sourceLayer: 'plss', group: 'reference', state: 'US' },
  { id: 'nfhl-flood', sourceLayer: 'flood', group: 'hazards', state: 'US' },
  { id: 'infra-transmission', sourceLayer: 'transmission', group: 'infrastructure', state: 'US' },
  { id: 'zoning', sourceLayer: 'zoning', group: 'reference', state: 'US' },
  { id: 'snotel-stations', sourceLayer: 'snotel', group: 'field', state: 'US' },
]

describe('viewport regions', () => {
  it('names Mountain West, Arid Southwest, Midwest, and Coastal regions', () => {
    expect(regionForState('MT')).toBe('mountain-west')
    expect(regionForState('CO')).toBe('mountain-west')
    expect(regionForState('AZ')).toBe('arid-southwest')
    expect(regionForState('NE')).toBe('midwest-plains')
    expect(regionForState('FL')).toBe('coastal-southeast')
    expect(regionForState('OR')).toBe('pacific')
    expect(regionsForStates(['MT', 'WY'])).toEqual(['mountain-west'])
  })

  it('keeps nationwide layers everywhere and hides west-only layers off the West', () => {
    expect(layerFitsViewportRegion({ id: 'nwi-wetlands', sourceLayer: 'wetlands' }, ['FL'])).toBe(true)
    expect(layerFitsViewportRegion({ id: 'usfws-critical-habitat', sourceLayer: 'habitat' }, ['GA'])).toBe(true)
    expect(layerFitsViewportRegion({ id: 'blm-sma', sourceLayer: 'manager' }, ['FL'])).toBe(true)
    expect(layerFitsViewportRegion({ id: 'mt-sage-grouse', sourceLayer: 'sagegrouse' }, ['MT'])).toBe(true)
    expect(layerFitsViewportRegion({ id: 'snotel-stations', sourceLayer: 'snotel' }, ['FL'])).toBe(false)
    expect(layerFitsViewportRegion({ id: 'plss-grid', sourceLayer: 'plss' }, ['MT'])).toBe(true)
    expect(layerFitsViewportRegion({ id: 'plss-grid', sourceLayer: 'plss' }, ['GA'])).toBe(false)
  })

  it('filters sidebar layers and view presets to the current viewport', () => {
    const montana = filterLayersForViewport(layers, ['MT'], state => layerMatchesViewport(state, ['MT']))
    expect(montana.map(layer => layer.id)).toEqual(expect.arrayContaining([
      'mt-pou', 'mt-gmu', 'mt-grazing', 'mt-sage-grouse', 'blm-sma', 'plss-grid', 'snotel-stations',
    ]))
    expect(montana.map(layer => layer.id)).not.toContain('fl-wma')

    const florida = filterLayersForViewport(layers, ['FL'], state => layerMatchesViewport(state, ['FL']))
    expect(florida.map(layer => layer.id)).toEqual(expect.arrayContaining([
      'usgs-gauges', 'fl-wma', 'nwi-wetlands', 'usfws-critical-habitat', 'nfhl-flood',
    ]))
    expect(florida.map(layer => layer.id)).not.toContain('mt-gmu')
    expect(florida.map(layer => layer.id)).not.toContain('snotel-stations')
    expect(florida.map(layer => layer.id)).toContain('plss-grid')
    const georgia = filterLayersForViewport(layers, ['GA'], state => layerMatchesViewport(state, ['GA']))
    expect(georgia.map(layer => layer.id)).not.toContain('plss-grid')
    expect(georgia.map(layer => layer.id)).toContain('nwi-wetlands')

    expect(presetsForViewport(montana).map(preset => preset.id)).toEqual([
      'water', 'ownership', 'hunting', 'diligence', 'infrastructure',
    ])
    expect(presetLayerIds(florida, 'hunting')).toEqual(expect.arrayContaining(['fl-wma', 'nwi-wetlands', 'usfws-critical-habitat', 'blm-sma']))
    expect(presetLayerIds(florida, 'hunting')).not.toContain('mt-gmu')
    expect(presetLayerIds(florida, 'water')).toContain('usgs-gauges')
    expect(presetLayerIds(florida, 'water')).not.toContain('mt-pou')
  })
})
