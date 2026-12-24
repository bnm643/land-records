/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { featureKey, type KeyLayer } from './featureKey'
import { layerMenuTitle, mapLegendSections } from './mapLegend'
import { clickedFeatureCards } from './clickedFeatures'
import { fillLayersAtSpot } from './whatsHerePanel'

interface Layer extends KeyLayer { styles?: Array<{ type: string }>; group?: string }
const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as { layers: Layer[] }
const byId = (id: string) => registry.layers.find(layer => layer.id === id)!
const LINE_LAYERS = ['blm-access', 'blm-gtlf', 'infra-pipelines', 'infra-rail', 'infra-transmission', 'nhd-canals', 'nhd-streams', 'usfs-mvum', 'wy-migration']

describe('Key swatch geometry', () => {
  it('gives every line layer a line swatch in the sidebar Key', () => {
    for (const id of LINE_LAYERS) {
      for (const entry of byId(id).legend || []) expect(entry.shape, id).toBe('line')
    }
  })

  it('keeps polygon outline swatches as boxes and point layers as circles', () => {
    expect(byId('id-basins').legend![0].shape).toBe('outline')
    expect(byId('infra-substations').legend![0].shape).toBe('circle')
    expect(byId('id-wells').legend![0].shape).toBe('circle')
  })

  it('draws rail as a dashed line in the Key and the right-panel swatches', () => {
    const rail = byId('infra-rail')
    expect(rail.legend![0]).toMatchObject({ shape: 'line', mark: 'dashed', color: '#334155' })
    const sections = mapLegendSections(registry.layers as never, new Set(['infra-rail']))
    expect(sections[0].entries[0].swatch.shape).toBe('line')
    const key = featureKey(rail, { name: 'BNSF' })!
    expect(key).toMatchObject({ shape: 'line', mark: 'dashed' })
    const host = document.createElement('div')
    fillLayersAtSpot(host, [{ layerId: 'infra-rail', title: 'Rail lines', sourceLayer: 'rail', properties: { name: 'BNSF' } }], registry.layers)
    const swatch = host.querySelector('.layers-at-spot .legend-swatch')!
    expect(swatch.classList.contains('line')).toBe(true)
    expect(swatch.classList.contains('dashed')).toBe(true)
    expect(swatch.classList.contains('outline')).toBe(false)
  })

  it('styles line swatches as horizontal lines, not hollow boxes', () => {
    const css = readFileSync('src/style.css', 'utf8')
    expect(css).toContain('body.public-viewer .legend-swatch.line {')
    expect(css).toContain('body.public-viewer .legend-swatch.line.dashed {')
  })

  it('keeps canal dash and pipeline dot marks on line swatches', () => {
    expect(byId('nhd-canals').legend!.map(entry => [entry.shape, entry.mark])).toEqual([['line', 'dashed'], ['line', 'dotted']])
  })
})

describe('well and groundwater diversion labels', () => {
  it('calls the Wells layer Domestic wells in the sidebar and Domestic well in the Key', () => {
    for (const layer of registry.layers.filter(item => item.id.endsWith('-wells'))) {
      expect(layerMenuTitle(layer as never)).toBe('Domestic wells')
      expect(layer.legend![0].label).toBe('Domestic well')
      expect(featureKey(layer, {})?.label).toBe('Domestic well')
    }
    const [card] = clickedFeatureCards([{ layerId: 'id-wells', title: 'Wells', sourceLayer: 'wells', properties: { wr: '12-345' } }])
    expect(card.layerTitle).toBe('Domestic wells')
  })

  it('labels groundwater diversions as Groundwater diversion (well)', () => {
    const pods = registry.layers.filter(layer => (layer.legend || []).some(entry => entry.label.startsWith('Groundwater diversion')))
    expect(pods.length).toBeGreaterThan(10)
    for (const layer of pods) {
      expect(layer.legend!.some(entry => entry.label === 'Groundwater diversion (well)')).toBe(true)
      expect(layer.legend!.some(entry => entry.label === 'Groundwater diversion')).toBe(false)
    }
  })

  it('picks the groundwater swatch for a groundwater diversion click, like the map paint', () => {
    const pods = byId('id-pods')
    for (const props of [{ dv: 'Groundwater' }, { src: 'GROUND WATER' }, { dv: 'Well' }]) {
      const key = featureKey(pods, props)!
      expect(key.label).toBe('Points of diversion — Groundwater diversion (well)')
      expect(key.color).toBe('#b5651d')
    }
    expect(featureKey(pods, { src: 'SNAKE RIVER' })!.label).toBe('Points of diversion — Surface diversion')
  })
})
