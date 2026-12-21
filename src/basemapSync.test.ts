import { describe, expect, it } from 'vitest'
import {
  MANAGER_LAYER_ID,
  basemapAfterPreset,
  checkedBasemapChoice,
  chooseBasemap,
  managersDrawn,
  renderedBasemap,
  setManagerLayer,
  type BasemapState,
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

const BASES: BasemapId[] = ['satellite', 'streets', 'terrain', 'managers']

/** The Map style radio and the drawn base agree, and no manager overlay covers another style. */
function inSync(state: BasemapState): boolean {
  const drawn = renderedBasemap(state)
  const shown = [drawn.satellite && 'satellite', drawn.streets && 'streets', drawn.terrain && 'terrain'].filter(Boolean)
  if (state.managerOverlay) return false
  if (state.base === 'managers') return shown.length === 0 && drawn.managers && drawn.managerOpacity === 1
  return shown.length === 1 && shown[0] === checkedBasemapChoice(state) && !drawn.managers
}

describe('view presets keep the map style, the Map style choice, and the drawn base in sync', () => {
  it('knows which presets include Land managers', () => {
    const withManagers = VIEW_PRESETS.filter(p => presetLayerIds(layers, p.id).includes(MANAGER_LAYER_ID)).map(p => p.id)
    expect(withManagers).toEqual(['ownership', 'hunting'])
    expect(layerMatchesPreset({ id: 'blm-sma' }, 'hunting')).toBe(true)
  })

  for (const preset of VIEW_PRESETS) {
    for (const base of BASES) {
      for (const managerOverlay of [false, true]) {
        const name = preset.label + ' from ' + base + (managerOverlay ? ' with manager overlay' : '')
        it(name, () => {
          const ids = presetLayerIds(layers, preset.id)
          const next = basemapAfterPreset({ base, managerOverlay }, ids)
          expect(inSync(next)).toBe(true)
          if (ids.includes(MANAGER_LAYER_ID)) {
            expect(next.base).toBe('managers')
            expect(checkedBasemapChoice(next)).toBe('managers')
            expect(renderedBasemap(next).managers).toBe(true)
            expect(renderedBasemap(next).satellite).toBe(false)
          } else {
            expect(managersDrawn(next)).toBe(false)
            expect(next.base).toBe(base === 'managers' ? 'satellite' : base)
          }
        })
      }
    }
  }

  it('goes back to plain Satellite in one click after Hunting & Wildlife', () => {
    const hunting = basemapAfterPreset({ base: 'satellite', managerOverlay: false }, presetLayerIds(layers, 'hunting'))
    expect(hunting.base).toBe('managers')
    const satellite = chooseBasemap('satellite')
    expect(checkedBasemapChoice(satellite)).toBe('satellite')
    expect(renderedBasemap(satellite)).toMatchObject({ satellite: true, managers: false })
    expect(inSync(satellite)).toBe(true)
  })
})

describe('picking a map style always shows that style', () => {
  for (const base of BASES) {
    it('clicking ' + base + ' while a Land managers overlay is on clears the overlay', () => {
      const overlay = setManagerLayer({ base: base === 'managers' ? 'satellite' : base, managerOverlay: false }, true)
      expect(overlay.managerOverlay).toBe(true)
      const picked = chooseBasemap(base)
      expect(picked).toEqual({ base, managerOverlay: false })
      expect(inSync(picked)).toBe(true)
    })
  }

  it('falls back to Satellite for an unknown style', () => {
    expect(chooseBasemap('nope')).toEqual({ base: 'satellite', managerOverlay: false })
  })
})
