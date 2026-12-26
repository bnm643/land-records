import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { clickTarget } from './clickRoute'
import { epaDetailRows, epaFeatures, epaOfficialHref, ECHO_LAYER_ID } from './epaOverlays'
import { chooseHit, collectActivePointLayerIds, isPointLayer } from './map/hitPriority'

interface RegistryLayer {
  id: string
  title?: string
  state?: string
  ready?: boolean
}

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as { layers: RegistryLayer[] }
const app = readFileSync('src/publicApp.ts', 'utf8')

function published(layer: RegistryLayer): boolean {
  return layer.ready !== false
}

describe('point layers win clicks over polygons', () => {
  it('queries every published point layer in the registry, including viewport EPA and infrastructure pins', () => {
    const ids = collectActivePointLayerIds({
      layers: registry.layers,
      alwaysIds: ['id-pods', 'id-wells', 'usgs-gauges', 'snotel-stations', 'nifc-fires'],
      viewportSpecialIds: ['water-disputes', 'water-curtailment', 'infra-substations', 'infra-fire-stations', 'infra-hospitals', 'infra-airports', 'infra-cell-towers', 'infra-asr-towers'],
      inViewport: () => true,
      published,
    })
    const pointLayers = registry.layers.filter(layer => isPointLayer(layer.id) && published(layer))
    expect(pointLayers.length).toBeGreaterThan(10)
    for (const layer of pointLayers) {
      expect(ids, layer.id).toContain(layer.id)
    }
    for (const id of [
      'epa-echo',
      'epa-superfund',
      'epa-brownfields',
      'nid-dams',
      'infra-cell-towers',
      'infra-asr-towers',
      'infra-airports',
      'infra-fire-stations',
      'infra-hospitals',
      'id-fish',
      'pa-oil-gas',
      'ny-oil-gas',
    ]) {
      expect(isPointLayer(id), id).toBe(true)
      expect(ids, id).toContain(id)
    }
    expect(ids).toEqual(expect.arrayContaining(['id-pods', 'id-wells', 'usgs-gauges', 'snotel-stations', 'nifc-fires', 'water-disputes', 'water-curtailment', 'infra-substations', 'infra-fire-stations', 'infra-hospitals', 'infra-airports', 'infra-cell-towers', 'infra-asr-towers']))
  })

  it('keeps a point hit ahead of county, parcel, public land, and mining-claim polygons', () => {
    const echo = { id: 'epa-echo' }
    for (const polygon of [
      { id: 'county', area: 800 },
      { id: 'parcel', area: 12 },
      { id: 'pou', area: 4 },
      { id: 'public-land', area: 400 },
      { id: 'mining-claim', area: 20 },
    ]) {
      expect(chooseHit(echo, [polygon], [])).toBe(echo)
    }
  })

  it('opens an EPA ECHO facility readout from the clicked point', () => {
    const [feature] = epaFeatures('epa-echo', {
      features: [{
        properties: {
          FAC_NAME: 'ELKO MOTORS SHOP',
          REGISTRY_ID: '110000111222',
          FAC_CITY: 'ELKO',
          FAC_STATE: 'NV',
          FAC_COUNTY: 'ELKO',
          FAC_CURR_SNC_FLG: 'Y',
          FAC_CURR_COMPLIANCE_STATUS: 'Significant Violation',
          DFR_URL: 'https://echo.epa.gov/detailed-facility-report?fid=110000111222',
        },
        geometry: { type: 'Point', coordinates: [-115.76, 40.83] },
      }],
    })
    expect(feature.properties).toMatchObject({
      name: 'ELKO MOTORS SHOP',
      id: '110000111222',
      compliance: 'Significant Violation',
    })
    expect(feature.properties.violation).toBe('snc')
    expect(epaDetailRows(ECHO_LAYER_ID, feature.properties).map(row => row.label)).toEqual(
      expect.arrayContaining(['Status', 'Why this color', 'Registry ID', 'Compliance', 'Significant violation']),
    )
    expect(epaDetailRows(ECHO_LAYER_ID, feature.properties).find(row => row.label === 'Why this color')?.value)
      .toContain('This pin is red')
    expect(epaOfficialHref(feature.properties)).toBe('https://echo.epa.gov/detailed-facility-report?fid=110000111222')
    expect(clickTarget({ hitLayerId: 'epa-echo--0', layerId: ECHO_LAYER_ID })).toBe('details')
  })

  it('asks the map click picker to use every active point layer before polygons', () => {
    const start = app.indexOf('function activePointLayerIds()')
    const body = app.slice(start, app.indexOf('\n}\n', start))
    expect(body).toContain('collectActivePointLayerIds')
    expect(body).toContain('GAUGE_LAYER_ID')
    expect(body).toContain('SNOTEL_LAYER_ID')
    expect(body).toContain('FIRE_LAYER_ID')
    expect(body).toContain('DISPUTE_LAYER_ID')
    expect(body).toContain('CURTAILMENT_LAYER_ID')
    expect(body).toContain('INFRA_POINT_LAYER_IDS')
    expect(app).toContain('const pointHit = topPoint(point)')
    expect(app).toContain('if (pointHit) return pointHit')
  })
})
