import { describe, expect, it } from 'vitest'
import {
  MANAGER_LAYER_ID,
  MANAGER_OVERLAY_DEFAULT_PERCENT,
  basemapAfterPreset,
  checkedBasemapChoice,
  chooseBasemap,
  managersDrawn,
  overlayFromShare,
  renderedBasemap,
  setManagerLayer,
} from './basemapSync'
import { VIEW_PRESETS, layerMatchesPreset, presetLayerIds, type ViewPresetLayer } from './viewPresets'
import type { BasemapId } from './share'

const layers: ViewPresetLayer[] = [
  { id: 'mt-pou', sourceLayer: 'pou' },
  { id: 'mt-parcels', sourceLayer: 'parcels' },
  { id: 'mt-gmu', sourceLayer: 'hunt' },
  { id: 'blm-sma', sourceLayer: 'manager', group: 'hunting' },
  { id: 'zoning', sourceLayer: 'zoning', group: 'infrastructure' },
]

const BASES: BasemapId[] = ['satellite', 'streets', 'terrain']

describe('view presets keep the map style and turn Land managers into a translucent overlay', () => {
  it('knows which presets include Land managers', () => {
    const withManagers = VIEW_PRESETS.filter(p => presetLayerIds(layers, p.id).includes(MANAGER_LAYER_ID)).map(p => p.id)
    expect(withManagers).toEqual(['ownership', 'hunting'])
    expect(layerMatchesPreset({ id: 'blm-sma' }, 'hunting')).toBe(true)
  })

  for (const preset of VIEW_PRESETS) {
    for (const base of BASES) {
      it(preset.label + ' from ' + base + ' keeps that style', () => {
        const ids = presetLayerIds(layers, preset.id)
        const next = basemapAfterPreset({ base, managerOverlay: false }, ids)
        expect(next.base).toBe(base)
        expect(checkedBasemapChoice(next)).toBe(base)
        expect(renderedBasemap(next)[base === 'terrain' ? 'terrain' : base]).toBe(true)
        if (ids.includes(MANAGER_LAYER_ID)) {
          expect(next.managerOverlay).toBe(true)
          expect(managersDrawn(next)).toBe(true)
          expect(renderedBasemap(next).managers).toBe(true)
          expect(renderedBasemap(next).managerOpacity).toBe(MANAGER_OVERLAY_DEFAULT_PERCENT / 100)
          expect(renderedBasemap(next).satellite).toBe(base === 'satellite')
        } else {
          expect(next.managerOverlay).toBe(false)
          expect(managersDrawn(next)).toBe(false)
        }
      })
    }
  }

  it('keeps Satellite when Hunting & Wildlife turns the Land managers overlay on', () => {
    const hunting = basemapAfterPreset({ base: 'satellite', managerOverlay: false }, presetLayerIds(layers, 'hunting'))
    expect(hunting).toEqual({ base: 'satellite', managerOverlay: true })
    expect(checkedBasemapChoice(hunting)).toBe('satellite')
    expect(renderedBasemap(hunting)).toMatchObject({ satellite: true, managers: true, managerOpacity: 0.4 })
  })

  it('opens an older Land managers share link as Satellite with the overlay', () => {
    expect(overlayFromShare('managers', undefined)).toBe(true)
    expect(overlayFromShare('satellite', ['blm-sma'])).toBe(true)
    expect(chooseBasemap('managers')).toEqual({ base: 'satellite', managerOverlay: false })
    const restored = setManagerLayer(chooseBasemap('managers'), overlayFromShare('managers', ['blm-sma']))
    expect(restored).toEqual({ base: 'satellite', managerOverlay: true })
    expect(renderedBasemap(restored).satellite).toBe(true)
  })
})

describe('picking a map style keeps the Land managers overlay', () => {
  for (const base of BASES) {
    it('clicking ' + base + ' while the overlay is on keeps the overlay', () => {
      const overlay = setManagerLayer({ base: 'satellite', managerOverlay: false }, true)
      expect(overlay.managerOverlay).toBe(true)
      const picked = chooseBasemap(base, overlay.managerOverlay)
      expect(picked).toEqual({ base, managerOverlay: true })
      expect(renderedBasemap(picked).managers).toBe(true)
    })
  }

  it('falls back to Satellite for an unknown style', () => {
    expect(chooseBasemap('nope')).toEqual({ base: 'satellite', managerOverlay: false })
  })
})
