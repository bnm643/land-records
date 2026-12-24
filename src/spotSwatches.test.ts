/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseGroups, type LayerGroupDef } from './layerGroups'
import { OTHER_SPOT_SECTION, groupSpotSwatchesBySection, spotSectionTitle } from './spotSwatches'
import { fillLayersAtSpot } from './whatsHerePanel'
import type { KeyLayer } from './featureKey'
import type { SpotFeature } from './spotReport'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: Array<KeyLayer & { group?: string }>
  groups: unknown
}
const groups = parseGroups(registry.groups)

describe('spot swatch sections', () => {
  it('resolves the exact user-facing sidebar section title for a layer', () => {
    expect(spotSectionTitle('mt-public-land', registry.layers, groups)).toBe('Ownership')
    expect(spotSectionTitle('mt-hunt', registry.layers, groups)).toBe('Hunting & Wildlife')
    expect(spotSectionTitle('mt-sage-grouse', registry.layers, groups)).toBe('Hunting & Wildlife')
    expect(spotSectionTitle('mt-pou', registry.layers, groups)).toBe('Water')
    expect(spotSectionTitle('ssurgo-soils', registry.layers, groups)).toBe('Terrain & Climate')
    expect(spotSectionTitle('nfhl-flood', registry.layers, groups)).toBe('Hazards')
    expect(spotSectionTitle('weather-nws-alerts', registry.layers, groups)).toBe('Weather')
    expect(spotSectionTitle('plss-grid', registry.layers, groups)).toBe('Land & reference')
    // Works without registry groups via the built-in sidebar order.
    expect(spotSectionTitle('mt-grazing', registry.layers)).toBe('Grazing & conservation')
  })

  it('treats a missing group as Water like the sidebar, and an unknown group as Other', () => {
    expect(spotSectionTitle('nogroup', [{ id: 'nogroup' }], groups)).toBe('Water')
    expect(spotSectionTitle('weird', [{ id: 'weird', group: 'not-a-section' }], groups)).toBe(OTHER_SPOT_SECTION)
    expect(spotSectionTitle('missing', registry.layers, groups)).toBe(OTHER_SPOT_SECTION)
  })

  it('collapses layers in the same section and orders sections like the sidebar', () => {
    const rows = [
      { layerId: 'mt-hunt', section: 'Hunting & Wildlife', item: 'hunt' },
      { layerId: 'mt-public-land', section: 'Ownership', item: 'usfs' },
      { layerId: 'mt-sage-grouse', section: 'Hunting & Wildlife', item: 'sage' },
      { layerId: 'mt-pou', section: 'Water', item: 'pou' },
      { layerId: 'x', section: OTHER_SPOT_SECTION, item: 'other' },
      { layerId: 'mt-public-land', section: 'Ownership', item: 'blm' },
    ]
    expect(groupSpotSwatchesBySection(rows, groups)).toEqual([
      { section: 'Water', items: ['pou'] },
      { section: 'Ownership', items: ['usfs', 'blm'] },
      { section: 'Hunting & Wildlife', items: ['hunt', 'sage'] },
      { section: OTHER_SPOT_SECTION, items: ['other'] },
    ])
    const titles = groups.map((g: LayerGroupDef) => g.title)
    expect(titles.indexOf('Water')).toBeLessThan(titles.indexOf('Ownership'))
    expect(titles.indexOf('Ownership')).toBeLessThan(titles.indexOf('Hunting & Wildlife'))
  })

  it('renders Layers at this spot under sidebar section subheadings', () => {
    const feature = (layerId: string, title: string, properties: Record<string, unknown>): SpotFeature =>
      ({ layerId, title, sourceLayer: null, properties })
    const host = document.createElement('div')
    fillLayersAtSpot(host, [
      feature('mt-sage-grouse', 'Sage-grouse habitat', { cls: 'phma', label: 'Priority habitat' }),
      feature('mt-public-land', 'Public land', { mgr: 'USFS', mname: 'Forest Service' }),
      feature('mt-hunt', 'Hunting districts', { unit: '309' }),
      feature('mt-public-land', 'Public land', { mgr: 'BLM', mname: 'Bureau of Land Management' }),
    ], registry.layers, groups)
    const sections = [...host.querySelectorAll<HTMLElement>('.layers-at-spot-section')]
    expect(sections.map(node => node.dataset.section)).toEqual(['Ownership', 'Hunting & Wildlife'])
    expect(sections.map(node => node.querySelector('.layers-at-spot-section-heading')?.textContent))
      .toEqual(['Ownership', 'Hunting & Wildlife'])
    const labels = (node: HTMLElement) =>
      [...node.querySelectorAll('.layers-at-spot-row > span:not(.legend-swatch)')].map(span => span.textContent)
    expect(labels(sections[0]!)).toEqual(['Forest Service', 'Bureau of Land Management'])
    expect(labels(sections[1]!)[0]).toBe('Sage-grouse habitat — Priority habitat')
    expect(labels(sections[1]!)).toHaveLength(2)
  })
})
