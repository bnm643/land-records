import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  NORTHEAST_LAYER_IDS,
  NORTHEAST_POINT_LAYER_IDS,
  isNortheastPointLayer,
  isNortheastViewportDataset,
  northeastDetailRows,
  northeastFeatures,
  northeastQueryUrl,
  northeastSourceUrl,
  normalizeNortheastProperties,
} from './northeastLayers'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: Array<{ id: string; state?: string; sourceUrl?: string; kind?: string; service?: { dataset?: string; mode?: string }; ready?: boolean }>
}

describe('northeast overlays', () => {
  it('registers every verified overlay on the matching state', () => {
    expect(NORTHEAST_LAYER_IDS).toHaveLength(11)
    for (const id of NORTHEAST_LAYER_IDS) {
      const layer = registry.layers.find(item => item.id === id)
      expect(layer, id).toBeTruthy()
      expect(layer?.kind).toBe('service')
      expect(layer?.service?.mode).toBe('viewport')
      expect(layer?.service?.dataset).toBe(id)
      expect(layer?.sourceUrl).toBe(northeastSourceUrl(id))
      expect(layer?.ready).not.toBe(false)
    }
    expect(isNortheastViewportDataset('pa-oil-gas')).toBe(true)
    expect(isNortheastPointLayer('pa-oil-gas--0')).toBe(true)
    expect(NORTHEAST_POINT_LAYER_IDS).toEqual(['pa-oil-gas', 'ny-oil-gas'])
    expect(northeastQueryUrl('pa-oil-gas', { west: -79.1, south: 40.4, east: -79.0, north: 40.5 })).toContain('OG_Layers_OG_Well_Data')
  })

  it('normalizes oil wells and conserved land without mailing fields', () => {
    expect(normalizeNortheastProperties('pa-oil-gas', {
      PERMIT_NUMBER: '123-22151',
      WELL_NAME: 'F W WOODWARD 16',
      OPERATOR: 'FL PENN FLO INC',
      WELL_TYPE: 'OIL',
      WELL_STATUS: 'Plugged OG Well',
      COUNTY: 'VENANGO',
      UNCONVENTIONAL_IND: 'N',
    })).toMatchObject({ id: '123-22151', o: 'FL PENN FLO INC', src: 'Conventional' })
    expect(normalizeNortheastProperties('me-conserved', {
      PROJECT: 'Middle Beach',
      HOLD1_NAME: 'Maine Minor Civil Division',
      CONS1_TYPE: 'Fee',
      CALC_AC: 12.5,
      ACQ_YEAR: '1998',
    })).toMatchObject({ name: 'Middle Beach', holder: 'Maine Minor Civil Division', ac: 12.5, y: 1998 })
    const wells = northeastFeatures('ny-oil-gas', {
      features: [{
        properties: { API_WELLNO: '31003002770000', WELL_NAME: 'Baham C 1', COMPANY_NAME: 'Belmont Quadrangle Drilling', WELL_TYPE: 'DW', GENERALWELLSTATUS: 'Plugged Well' },
        geometry: { type: 'Point', coordinates: [-78.1, 42.2] },
      }],
    })
    expect(wells).toHaveLength(1)
    expect(northeastDetailRows('ny-oil-gas', wells[0].properties).map(row => row.label)).toContain('Operator')
  })
})
