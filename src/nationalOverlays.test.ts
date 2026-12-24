import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  DAM_LAYER_ID,
  DAM_MIN_ZOOM,
  HUBZONE_LAYER_ID,
  HUBZONE_OFFICIAL,
  IRA_LAYER_ID,
  NID_PROXY,
  NID_SOURCE,
  OZ_LAYER_ID,
  OZ_URL,
  nationalDetailRows,
  nationalFeatures,
  nationalQueryUrls,
  isNationalOverlayDataset,
} from './nationalOverlays'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: Array<{
    id: string
    group?: string
    defaultOn?: boolean
    sourceUrl?: string
    legend?: Array<{ label: string; color: string }>
    service?: { dataset?: string; mode?: string; minzoom?: number }
  }>
}

const box = { west: -111.12, south: 45.64, east: -111.02, north: 45.72 }

describe('national dam and incentive overlays', () => {
  it('registers dams in hazards and incentive tracts in ownership, off by default', () => {
    expect(registry.layers.find(layer => layer.id === DAM_LAYER_ID)).toMatchObject({
      group: 'hazards',
      defaultOn: false,
      sourceUrl: NID_SOURCE,
    })
    expect(registry.layers.find(layer => layer.id === DAM_LAYER_ID)?.service).toMatchObject({
      mode: 'viewport',
      dataset: 'dams',
      minzoom: DAM_MIN_ZOOM,
    })
    for (const id of [OZ_LAYER_ID, IRA_LAYER_ID, HUBZONE_LAYER_ID]) {
      const layer = registry.layers.find(item => item.id === id)
      expect(layer, id).toMatchObject({ group: 'ownership', defaultOn: false })
      expect(layer?.legend?.length, id).toBeGreaterThan(0)
      expect(isNationalOverlayDataset(layer?.service?.dataset), id).toBe(true)
    }
    expect(registry.layers.find(layer => layer.id === OZ_LAYER_ID)?.sourceUrl).toBe(OZ_URL)
    expect(registry.layers.find(layer => layer.id === 'nwi-wetlands')?.legend?.length).toBeGreaterThan(0)
  })

  it('queries the current view from official publishers', () => {
    expect(nationalQueryUrls('dams', box)[0]).toContain(NID_PROXY)
    expect(nationalQueryUrls('opportunity-zones', box)[0]).toContain(OZ_URL)
    expect(nationalQueryUrls('energy-communities', box)).toHaveLength(2)
    expect(nationalQueryUrls('hubzones', box).every(url => url.includes('maps.certify.sba.gov'))).toBe(true)
    expect(nationalQueryUrls('hubzones', box)[0]).toContain('bbox=-111.12%2C45.64%2C-111.02%2C45.72')
  })

  it('normalizes click readouts and drops empty dam names', () => {
    const dams = nationalFeatures('dams', {
      features: [{
        properties: { NIDID: 'MT03946', NAME: 'Example Dam', HAZARD_POTENTIAL: 'Low', DAM_HEIGHT: '18', PRIMARY_DAM_TYPE: 'Earth' },
        geometry: { type: 'Point', coordinates: [-111.16, 45.79] },
      }],
    })
    expect(dams[0].properties).toMatchObject({ name: 'Example Dam', id: 'MT03946', hazard: 'Low' })
    expect(nationalDetailRows(DAM_LAYER_ID, dams[0].properties).map(row => row.label)).toEqual(
      expect.arrayContaining(['NID ID', 'Hazard potential', 'Height (ft)']),
    )

    const zones = nationalFeatures('opportunity-zones', {
      features: [{
        properties: { GEOID10: '30031001000', STATE_NAME: 'Montana', COUNTY: 'Gallatin', TRACT: '001000' },
        geometry: { type: 'Polygon', coordinates: [[[-111.1, 45.6], [-111.0, 45.6], [-111.0, 45.7], [-111.1, 45.6]]] },
      }],
    })
    expect(zones[0].properties.program).toBe('Opportunity Zone')
    expect(nationalDetailRows(OZ_LAYER_ID, zones[0].properties).some(row => row.label === 'Program')).toBe(true)

    const hubs = nationalFeatures('hubzones', {
      features: [{
        properties: { tract_fips: '30031001000', county: 'Gallatin', state: 'MT', current_status: 'Qualified' },
        geometry: { type: 'Polygon', coordinates: [[[-111.1, 45.6], [-111.0, 45.6], [-111.0, 45.7], [-111.1, 45.6]]] },
      }],
    })
    expect(hubs[0].properties.href).toBe(HUBZONE_OFFICIAL)
  })
})
