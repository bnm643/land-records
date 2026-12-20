import { describe, expect, it } from 'vitest'
import {
  activePresetId,
  applyPresetLayers,
  layerMatchesPreset,
  presetIsActive,
  presetLayerIds,
  type ViewPresetLayer,
} from './viewPresets'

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
  { id: 'plss-grid', sourceLayer: 'plss', group: 'reference' },
  { id: 'id-gmu', sourceLayer: 'hunt', group: 'hunting' },
  { id: 'id-access', sourceLayer: 'access', group: 'hunting' },
  { id: 'id-easements', sourceLayer: 'easements', group: 'grazing' },
  { id: 'nfhl-flood', sourceLayer: 'flood', group: 'hazards' },
  { id: 'ssurgo-soils', sourceLayer: 'soils', group: 'hazards' },
  { id: 'nhd-streams', sourceLayer: 'streams', group: 'water' },
]

describe('view presets', () => {
  it('maps each preset to the layers named in the view', () => {
    expect(presetLayerIds(idaho, 'water')).toEqual([
      'id-pou', 'id-pods', 'id-wells', 'usgs-gauges', 'water-curtailment',
    ])
    expect(presetLayerIds(idaho, 'ownership')).toEqual(['id-parcels', 'tax-lots', 'blm-sma', 'plss-grid'])
    expect(presetLayerIds(idaho, 'hunting')).toEqual(['blm-sma', 'id-gmu', 'id-access', 'id-easements'])
    expect(presetLayerIds(idaho, 'diligence')).toEqual([
      'id-pou', 'id-pods', 'id-wells', 'water-curtailment', 'water-disputes', 'id-parcels', 'tax-lots', 'nfhl-flood', 'ssurgo-soils',
    ])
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
  })
})
