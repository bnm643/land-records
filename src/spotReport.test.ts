import { describe, expect, it } from 'vitest'
import { featuresAt, formatSpot, parseSpot, spotGroup, spotRows, type SpotFeature } from './spotReport'

const box = {
  type: 'Polygon' as const,
  coordinates: [[[-116.22, 43.6], [-116.18, 43.6], [-116.18, 43.63], [-116.22, 43.63], [-116.22, 43.6]]],
}

describe('spot report', () => {
  it('groups a point into water, parcel, flood, soil, and the nearest stream', () => {
    const features = [
      { properties: { layer: 'id-pou', sourceLayer: 'pou', wr: '34-600', src: 'Alder Creek' }, geometry: box },
      { properties: { layer: 'nfhl-flood', sourceLayer: 'flood', FLD_ZONE: 'AE', ZONE_SUBTY: 'FLOODWAY' }, geometry: box },
      { properties: { layer: 'ssurgo-soils', sourceLayer: 'soils', muname: 'Power silt loam', mukey: '123456' }, geometry: box },
      { properties: { layer: 'nhd-streams', sourceLayer: 'streams', gnis_name: 'Alder Creek', kind: 'stream' }, geometry: { type: 'LineString' as const, coordinates: [[-116.21, 43.6], [-116.19, 43.63]] } },
      { properties: { layer: 'far', sourceLayer: 'streams', gnis_name: 'Other Creek' }, geometry: { type: 'LineString' as const, coordinates: [[-100, 40], [-100.1, 40.1]] } },
    ]
    const at = featuresAt(features, -116.2, 43.615)
    expect(at.map(feature => feature.properties?.gnis_name || feature.properties?.FLD_ZONE || feature.properties?.wr || feature.properties?.muname)).toEqual([
      '34-600', 'AE', 'Power silt loam', 'Alder Creek',
    ])
    const rows = spotRows(at.map(feature => ({
      layerId: String(feature.properties?.layer),
      title: 'Layer',
      sourceLayer: String(feature.properties?.sourceLayer),
      properties: feature.properties || {},
    })))
    expect(rows.map(row => row.heading)).toEqual(['Water', 'Flood zone', 'Soils', 'Nearest stream'])
    expect(rows[0].label).toBe('34-600')
    expect(rows[3].label).toBe('Alder Creek')
  })

  it('round-trips a shareable spot', () => {
    expect(parseSpot(formatSpot(43.615, -116.202))).toEqual({ lat: 43.615, lng: -116.202 })
    expect(parseSpot('nope')).toBeNull()
  })

  it('sends each painted kind to one group', () => {
    const sample = (layerId: string, sourceLayer: string): SpotFeature => ({
      layerId, title: layerId, sourceLayer, properties: {},
    })
    expect(spotGroup(sample('mt-parcels', 'parcels'))).toBe('parcel')
    expect(spotGroup(sample('co-public-land', 'publicland'))).toBe('public')
    expect(spotGroup(sample('nfhl-flood', 'flood'))).toBe('flood')
    expect(spotGroup(sample('nhd-waterbodies', 'waterbodies'))).toBe('stream')
    expect(spotGroup(sample('plss-grid', 'plss'))).toBe('survey')
  })

  it('includes the section line in the spot report', () => {
    const rows = spotRows([{
      layerId: 'plss-grid',
      title: 'PLSS sections',
      sourceLayer: 'plss',
      properties: { plss: 'T3N R37E Sec 14, Boise Meridian' },
    }])
    expect(rows).toEqual([{
      group: 'survey',
      heading: 'Public land survey',
      label: 'T3N R37E Sec 14, Boise Meridian',
      detail: 'BLM CadNSDI',
    }])
  })
})
