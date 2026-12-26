/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SUBSTATION_LAYER_ID, infraDetailRows, infraFeatures, infraQueryUrl } from './infraLayers'
import { SUBSTATION_CARD_HEADING, clickedFeatureCards, fillClickedFeatureCards } from './clickedFeatures'
import { clickTarget } from './clickRoute'
import { featureKey, type KeyLayer } from './featureKey'
import { isPointLayer } from './map/hitPriority'
import type { SpotFeature } from './spotReport'

interface RegistryLayer extends KeyLayer {
  legend?: Array<{ label: string; color: string; stroke?: string }>
  styles?: Array<{ type: string; paint?: Record<string, unknown> }>
}

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as { layers: RegistryLayer[] }
const substations = registry.layers.find(layer => layer.id === SUBSTATION_LAYER_ID)!

const benewah: SpotFeature = (() => {
  const [feature] = infraFeatures('substations', {
    features: [{
      attributes: { OBJECTID: 55499, ID: '200859', NAME: 'BENEWAH', CITY: 'NOT AVAILABLE', STATE: 'ID', TYPE: 'SUBSTATION', STATUS: 'IN SERVICE', COUNTY: 'BENEWAH CO', LINES: 6, MAX_VOLT: 230, MIN_VOLT: 115 },
      geometry: { x: -117.03, y: 47.35 },
    }],
  })
  return { layerId: SUBSTATION_LAYER_ID, title: 'Electric substations', sourceLayer: 'substations', properties: feature.properties }
})()

describe('electric substation styling', () => {
  it('draws substations in electric yellow with a dark outline', () => {
    const paint = substations.styles![0].paint!
    expect(substations.styles![0].type).toBe('circle')
    expect(paint['circle-color']).toBe('#facc15')
    expect(paint['circle-stroke-color']).toBe('#1e293b')
    expect(Number(paint['circle-stroke-width'])).toBeGreaterThanOrEqual(2)
  })

  it('is distinct from every groundwater diversion swatch and style', () => {
    const ground = registry.layers.flatMap(layer => (layer.legend || []).filter(entry => entry.label === 'Groundwater diversion (well)'))
    expect(ground.length).toBeGreaterThan(0)
    for (const entry of ground) expect(entry.color.toLowerCase()).not.toBe('#facc15')
    for (const layer of registry.layers.filter(item => item.id.endsWith('-pods'))) {
      expect(JSON.stringify(layer.styles || []).toLowerCase()).not.toContain('#facc15')
    }
  })

  it('uses the same yellow in the sidebar Key and Layers at this spot swatch', () => {
    expect(substations.legend![0]).toMatchObject({ label: 'Electric substation', color: '#facc15', stroke: '#1e293b' })
    expect(featureKey(substations, benewah.properties)).toMatchObject({ color: '#facc15', stroke: '#1e293b' })
  })
})

describe('clicking an electric substation', () => {
  it('treats substation dots as clickable points with the point hit box', () => {
    expect(isPointLayer('infra-substations--0')).toBe(true)
    const app = readFileSync('src/publicApp.ts', 'utf8')
    const start = app.indexOf('function activePointLayerIds()')
    const body = app.slice(start, app.indexOf('\n}\n', start))
    expect(body).toContain('INFRA_POINT_LAYER_IDS')
    expect(clickTarget({ hitLayerId: 'infra-substations--0', layerId: SUBSTATION_LAYER_ID })).toBe('details')
  })

  it('keeps diversions and linked diversion markers on the detail panel', () => {
    expect(clickTarget({ hitLayerId: 'id-pods--0', layerId: 'id-pods' })).toBe('details')
    expect(clickTarget({ hitLayerId: 'link-points', layerId: null })).toBe('details')
  })

  it('requests the published transmission-line count', () => {
    expect(infraQueryUrl('substations', { west: -117, south: 47, east: -116, north: 48 }, 10)).toContain('LINES')
  })

  it('shows a clear Electric substation readout with the published properties', () => {
    expect(infraDetailRows(SUBSTATION_LAYER_ID, benewah.properties)).toEqual([
      { label: 'Facility', value: 'BENEWAH' },
      { label: 'Max voltage', value: '230 kV' },
      { label: 'Min voltage', value: '115 kV' },
      { label: 'Transmission lines', value: '6' },
      { label: 'Status', value: 'IN SERVICE' },
      { label: 'County', value: 'BENEWAH CO' },
      { label: 'State', value: 'ID' },
    ])
    const [card] = clickedFeatureCards([benewah])
    expect(card.title).toBe(SUBSTATION_CARD_HEADING)
    expect(card.rows[0]).toEqual({ label: 'Facility', value: 'BENEWAH' })
    expect(card.rows.map(row => row.label)).toEqual(['Facility', 'Max voltage', 'Min voltage', 'Transmission lines', 'Status', 'County', 'State'])

    const host = document.createElement('div')
    fillClickedFeatureCards(host, [benewah])
    expect(host.querySelector('.clicked-feature-title')?.textContent).toBe('Electric substation')
    expect(host.textContent).toContain('230 kV')
    expect(host.textContent).toContain('115 kV')
    expect(host.textContent).not.toContain('NOT AVAILABLE')
  })

  it('still names an unnamed substation as an electric substation', () => {
    const [feature] = infraFeatures('substations', {
      features: [{ attributes: { OBJECTID: 3, NAME: 'UNKNOWN201302', STATUS: 'IN SERVICE', MAX_VOLT: 138 }, geometry: { x: -114.47, y: 42.56 } }],
    })
    const [card] = clickedFeatureCards([{ layerId: SUBSTATION_LAYER_ID, title: 'Electric substations', properties: feature.properties }])
    expect(card.title).toBe('Electric substation')
    expect(card.rows.some(row => row.label === 'Facility')).toBe(false)
    expect(card.rows).toContainEqual({ label: 'Max voltage', value: '138 kV' })
  })
})
