import { describe, expect, it } from 'vitest'
import {
  VIEW_PRESETS,
  activePresetId,
  applyPresetLayers,
  layerMatchesPreset,
  presetIsActive,
  presetLayerIds,
  presetsForViewport,
  type ViewPresetLayer,
} from './viewPresets'
import { basemapAfterPreset, renderedBasemap } from './basemapSync'

const idaho: ViewPresetLayer[] = [
  { id: 'id-basins', group: 'water' },
  { id: 'id-pou', sourceLayer: 'pou', group: 'water' },
  { id: 'id-pods', sourceLayer: 'pods', group: 'water' },
  { id: 'id-wells', sourceLayer: 'wells', group: 'water' },
  { id: 'usgs-gauges', group: 'water' },
  { id: 'water-curtailment', group: 'water' },
  { id: 'water-disputes', group: 'water' },
  { id: 'id-parcels', sourceLayer: 'parcels', group: 'ownership' },
  { id: 'tax-lots', sourceLayer: 'taxlots', group: 'ownership' },
  { id: 'blm-sma', sourceLayer: 'manager', group: 'hunting' },
  { id: 'id-public-land', sourceLayer: 'publicland', group: 'hunting' },
  { id: 'plss-grid', sourceLayer: 'plss', group: 'reference' },
  { id: 'id-gmu', sourceLayer: 'hunt', group: 'hunting' },
  { id: 'id-access', sourceLayer: 'access', group: 'hunting' },
  { id: 'id-easements', sourceLayer: 'easements', group: 'grazing' },
  { id: 'id-sage-grouse', sourceLayer: 'sagegrouse', group: 'hunting' },
  { id: 'id-winter-elk', sourceLayer: 'winter', group: 'hunting' },
  { id: 'nifc-fires', sourceLayer: 'fires', group: 'hunting' },
  { id: 'usfs-mvum', sourceLayer: 'mvum', group: 'hunting' },
  { id: 'nwi-wetlands', sourceLayer: 'wetlands', group: 'hunting' },
  { id: 'usfws-critical-habitat', sourceLayer: 'habitat', group: 'hunting' },
  { id: 'id-migration', sourceLayer: 'migration', group: 'hunting' },
  { id: 'nfhl-flood', sourceLayer: 'flood', group: 'hazards' },
  { id: 'ssurgo-soils', sourceLayer: 'soils', group: 'hazards' },
  { id: 'nhd-streams', sourceLayer: 'streams', group: 'water' },
  { id: 'infra-transmission', sourceLayer: 'transmission', group: 'infrastructure' },
  { id: 'zoning', sourceLayer: 'zoning', group: 'reference' },
]

describe('view presets', () => {
  it('maps each preset to the layers named in the view', () => {
    expect(presetLayerIds(idaho, 'water')).toEqual([
      'id-pou', 'id-pods', 'id-wells', 'usgs-gauges', 'water-curtailment',
    ])
    expect(presetLayerIds(idaho, 'ownership')).toEqual(['id-parcels', 'tax-lots', 'blm-sma', 'plss-grid'])
    expect(VIEW_PRESETS.find(preset => preset.id === 'hunting')?.label).toBe('Hunting & Wildlife')
    expect(presetLayerIds(idaho, 'hunting')).toEqual([
      'blm-sma', 'id-public-land', 'id-gmu', 'id-access', 'id-easements', 'id-sage-grouse', 'id-winter-elk',
      'nifc-fires', 'usfs-mvum', 'nwi-wetlands', 'usfws-critical-habitat', 'id-migration',
    ])
    expect(presetLayerIds(idaho, 'diligence')).toEqual([
      'id-pou', 'id-pods', 'id-wells', 'water-curtailment', 'water-disputes', 'id-parcels', 'tax-lots', 'nwi-wetlands', 'nfhl-flood', 'ssurgo-soils',
    ])
    expect(VIEW_PRESETS.find(preset => preset.id === 'infrastructure')?.label).toBe('Infrastructure')
    expect(presetLayerIds(idaho, 'infrastructure')).toEqual(['infra-transmission', 'zoning'])
  })

  it('turns matching layers on and other overlays off', () => {
    const available = idaho.map(layer => layer.id)
    const next = applyPresetLayers(available, ['id-basins', 'nhd-streams', 'id-parcels'], presetLayerIds(idaho, 'water'))
    expect(next).toEqual(['id-pou', 'id-pods', 'id-wells', 'usgs-gauges', 'water-curtailment'])
    expect(presetIsActive(available, next, presetLayerIds(idaho, 'water'))).toBe(true)
    expect(activePresetId(available, next, idaho)).toBe('water')
  })

  it('leaves a manual extra layer unmatched so permalink state can keep it', () => {
    const available = idaho.map(layer => layer.id)
    const water = presetLayerIds(idaho, 'water')
    const afterManual = [...water, 'id-parcels']
    expect(presetIsActive(available, afterManual, water)).toBe(false)
    expect(activePresetId(available, afterManual, idaho)).toBeNull()
    expect(layerMatchesPreset({ id: 'co-gmu', sourceLayer: 'hunt' }, 'hunting')).toBe(true)
    expect(layerMatchesPreset({ id: 'mt-sage-grouse', sourceLayer: 'sagegrouse' }, 'hunting')).toBe(true)
    expect(layerMatchesPreset({ id: 'mt-winter-elk', sourceLayer: 'winter' }, 'hunting')).toBe(true)
    expect(layerMatchesPreset({ id: 'mt-public-land', sourceLayer: 'publicland' }, 'hunting')).toBe(true)
    expect(layerMatchesPreset({ id: 'nifc-fires', sourceLayer: 'fires' }, 'hunting')).toBe(true)
    expect(layerMatchesPreset({ id: 'co-swa', sourceLayer: 'access' }, 'hunting')).toBe(true)
    expect(layerMatchesPreset({ id: 'wy-migration', sourceLayer: 'migration' }, 'hunting')).toBe(true)
  })

  it('keeps Satellite and turns the Land managers overlay on for every preset that includes it', () => {
    for (const preset of VIEW_PRESETS) {
      const ids = presetLayerIds(idaho, preset.id)
      const next = basemapAfterPreset({ base: 'satellite', managerOverlay: false }, ids)
      expect(next.base, preset.id).toBe('satellite')
      expect(renderedBasemap(next).satellite, preset.id).toBe(true)
      if (ids.includes('blm-sma')) {
        expect(next.managerOverlay, preset.id).toBe(true)
        expect(renderedBasemap(next).managers, preset.id).toBe(true)
        expect(renderedBasemap(next).managerOpacity, preset.id).toBe(0.4)
      }
    }
    const hunting = basemapAfterPreset({ base: 'satellite', managerOverlay: false }, presetLayerIds(idaho, 'hunting'))
    expect(hunting).toEqual({ base: 'satellite', managerOverlay: true })
  })

  it('lists only presets that have coverage in the current viewport layers', () => {
    expect(presetsForViewport(idaho).map(preset => preset.id)).toEqual([
      'water', 'ownership', 'hunting', 'diligence', 'infrastructure',
    ])
    expect(presetsForViewport([{ id: 'infra-transmission', group: 'infrastructure' }]).map(preset => preset.id)).toEqual([
      'infrastructure',
    ])
  })
})
