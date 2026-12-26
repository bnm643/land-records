/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fillFeatureKey, fillLayersAtSpot, fillMiningClaimPicker, fillOverlapStack } from './whatsHerePanel'
import type { KeyLayer } from './featureKey'
import type { SpotFeature } from './spotReport'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as { layers: KeyLayer[] }

const habitat: SpotFeature = {
  layerId: 'co-sage-grouse',
  title: 'Sage-grouse habitat',
  sourceLayer: 'sagegrouse',
  properties: { cls: 'phma', label: 'Priority habitat' },
}

const forest: SpotFeature = {
  layerId: 'co-public-land',
  title: 'Public land',
  sourceLayer: 'publicland',
  properties: { mgr: 'USFS', unit: 'Grand Mesa National Forest', mname: 'Forest Service' },
}

describe('what\'s here panel keys and stack', () => {
  it('paints a color swatch and Key label on the opened record', () => {
    const host = document.createElement('div')
    fillFeatureKey(host, registry.layers.find(item => item.id === 'co-sage-grouse'), habitat.properties)
    expect(host.querySelector('.feature-key-label')?.textContent).toBe('Sage-grouse habitat — Priority habitat')
    expect(host.querySelector('.feature-key-swatch')).toBeTruthy()
  })

  it('paints the opened EPA ECHO record with the clicked pin color', () => {
    const host = document.createElement('div')
    fillFeatureKey(host, registry.layers.find(item => item.id === 'epa-echo'), {
      name: 'AMERICAN ROCKY MOUNTAINEER 36 ST YARD',
      violation: 'snc',
    })
    expect(host.querySelector('.feature-key-label')?.textContent)
      .toBe('ECHO facility with significant violation — AMERICAN ROCKY MOUNTAINEER 36 ST YARD')
    expect(host.querySelector('.feature-key-swatch')?.getAttribute('style') || '').toContain('#b91c1c')
    const orange = document.createElement('div')
    fillFeatureKey(orange, registry.layers.find(item => item.id === 'epa-echo'), {
      name: 'DENVER INDUSTRIAL SALES & SERVICES CO',
      violation: 'nc',
    })
    expect(orange.querySelector('.feature-key-swatch')?.getAttribute('style') || '').toContain('#d97706')
  })

  it('lists every overlapping polygon with its key', () => {
    const host = document.createElement('div')
    fillOverlapStack(host, [habitat, forest], registry.layers)
    expect(host.querySelector('.overlap-stack-heading')?.textContent).toBe('Overlapping features')
    expect(host.querySelectorAll('.clicked-feature')).toHaveLength(2)
    expect(host.textContent).toContain('Sage-grouse habitat — Priority habitat')
    expect(host.textContent).toContain('Forest Service')
  })

  it('paints a compact Layers at this spot mini-Key for every overlapping polygon', () => {
    const host = document.createElement('div')
    const blm: SpotFeature = {
      layerId: 'co-public-land',
      title: 'Public land',
      sourceLayer: 'publicland',
      properties: { mgr: 'BLM', mname: 'Bureau of Land Management' },
    }
    fillLayersAtSpot(host, [habitat, blm], registry.layers)
    expect(host.querySelector('.layers-at-spot-heading')?.textContent).toBe('Layers at this spot')
    // Grouped by sidebar section: Ownership (public land) before Hunting & Wildlife (sage-grouse).
    expect([...host.querySelectorAll('.layers-at-spot-row > span:not(.legend-swatch)')].map(node => node.textContent)).toEqual([
      'Bureau of Land Management',
      'Sage-grouse habitat — Priority habitat',
    ])
    expect([...host.querySelectorAll('.layers-at-spot-section-heading')].map(node => node.textContent)).toEqual([
      'Ownership',
      'Hunting & Wildlife',
    ])
    expect(host.querySelectorAll('.layers-at-spot .legend-swatch')).toHaveLength(2)
  })

  it('renders the actual hunt unit in Layers at this spot, not the program name', () => {
    const host = document.createElement('div')
    fillLayersAtSpot(host, [{
      layerId: 'id-gmu',
      title: 'Game management units',
      sourceLayer: 'hunt',
      properties: { unit: '50', label: '50', program: 'Game management unit' },
    }], registry.layers)
    const labels = [...host.querySelectorAll('.layers-at-spot-row > span:not(.legend-swatch)')].map(node => node.textContent)
    expect(labels).toEqual(['Game management units — Unit 50'])
    expect(labels[0]).not.toContain('Game management units — Game management unit')
  })

  it('lists the soil map unit name in Layers at this spot', () => {
    const host = document.createElement('div')
    fillLayersAtSpot(host, [{
      layerId: 'ssurgo-soils',
      title: 'Soils',
      sourceLayer: 'soils',
      properties: {
        muname: 'Beaverell loam, 0 to 2 percent slopes',
        mukey: '155467',
        capability: '6s',
        nccpi: 0.139,
      },
    }], registry.layers)
    const labels = [...host.querySelectorAll('.layers-at-spot-row > span:not(.legend-swatch)')].map(node => node.textContent)
    expect(labels).toEqual(['Soils — Beaverell loam, 0 to 2 percent slopes · 6s · NCCPI 0.139'])
    expect(labels[0]).not.toContain('Soil map unit')
  })

  it('lets a click on a stacked mining-claim square pick each individual claim', () => {
    const host = document.createElement('div')
    fillMiningClaimPicker(host, [
      {
        name: 'Ruby Lode',
        serial: 'UT101111111',
        legacy: '',
        kind: 'Lode Claim',
        status: 'Active',
        acres: '20.7',
        state: 'UT',
        href: 'https://www.blm.gov/programs/energy-and-minerals/mining-and-minerals/locatable-minerals/mining-claims',
      },
      {
        name: 'Sage Placer',
        serial: 'UT102222222',
        legacy: '',
        kind: 'Placer Claim',
        status: 'Active',
        acres: '20',
        state: 'UT',
        href: 'https://www.blm.gov/programs/energy-and-minerals/mining-and-minerals/locatable-minerals/mining-claims',
      },
    ])
    expect(host.querySelector('.mining-claim-picker-heading')?.textContent)
      .toBe('2 unpatented mining claims in this grid block')
    expect(host.querySelectorAll('.mining-claim-option')).toHaveLength(2)
    expect(host.querySelector('[data-field="mining-claim-selected"]')?.textContent).toContain('Ruby Lode')
    expect(host.querySelector('[data-field="mining-claim-selected"]')?.textContent).toContain('UT101111111')
    const second = host.querySelectorAll<HTMLButtonElement>('.mining-claim-option')[1]
    second.click()
    const selected = host.querySelector('[data-field="mining-claim-selected"]')
    expect(selected?.textContent).toContain('Sage Placer')
    expect(selected?.textContent).toContain('UT102222222')
    expect(selected?.textContent).toContain('Placer Claim')
    expect(selected?.textContent).toContain('Active')
    expect(selected?.textContent).toContain('20')
    expect(selected?.querySelector('a')?.textContent).toBe('BLM record')
    expect(selected?.querySelector('a')?.getAttribute('href')).toMatch(/^https:\/\/www\.blm\.gov\//)
  })
})
