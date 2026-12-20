import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BLM_ROUTES_LAYER_ID,
  DROUGHT_BANDS,
  DROUGHT_GEOJSON,
  DROUGHT_LAYER_ID,
  FIRE_BANDS,
  FIRE_CURRENT_INCIDENTS,
  FIRE_HISTORY,
  FIRE_LAYER_ID,
  MVUM_LAYER_ID,
  RANGE_LAYER_ID,
  SNOTEL_LAYER_ID,
  WETLANDS_LAYER_ID,
  currentIncidentFeatures,
  currentIncidentQueryUrl,
  droughtCollection,
  fieldDetailRows,
  fireAgeBand,
  historicFireFeatures,
  historicFireQueryUrl,
  parseRangeIdentify,
  parseSnotelReadings,
  parseSnotelStations,
  rangeIdentifyUrl,
  snotelCollection,
  snotelDataUrl,
  snotelInView,
  snotelStationsUrl,
  stripPrivateFields,
} from './fieldOverlays'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  groups: Array<{ id: string; title: string; open?: boolean }>
  layers: Array<{
    id: string
    group?: string
    defaultOn?: boolean
    state?: string
    sourceUrl?: string
    legend?: Array<{ label: string }>
    service?: { dataset?: string; mode?: string }
  }>
}

const box = { west: -116.5, south: 43.4, east: -114.5, north: 44.6 }

describe('western field overlays', () => {
  it('registers the pack off by default in one field group', () => {
    expect(registry.groups.find(group => group.id === 'field')).toMatchObject({
      title: 'Field overlays',
      open: false,
    })
    expect(registry.groups.find(group => group.id === 'hunting')).toMatchObject({
      title: 'Hunting & Wildlife',
      open: false,
    })
    const fieldIds = [
      SNOTEL_LAYER_ID,
      DROUGHT_LAYER_ID,
      RANGE_LAYER_ID,
    ]
    const huntingIds = [
      FIRE_LAYER_ID,
      MVUM_LAYER_ID,
      BLM_ROUTES_LAYER_ID,
      WETLANDS_LAYER_ID,
    ]
    for (const id of fieldIds) {
      const layer = registry.layers.find(item => item.id === id)
      expect(layer, id).toMatchObject({ group: 'field', defaultOn: false, state: 'US' })
      expect(layer?.legend?.length, id).toBeGreaterThan(0)
    }
    for (const id of huntingIds) {
      const layer = registry.layers.find(item => item.id === id)
      expect(layer, id).toMatchObject({ group: 'hunting', defaultOn: false, state: 'US' })
      expect(layer?.legend?.length, id).toBeGreaterThan(0)
    }
    expect(registry.layers.find(layer => layer.id === FIRE_LAYER_ID)?.sourceUrl).toBe(FIRE_HISTORY)
    expect(registry.layers.find(layer => layer.id === DROUGHT_LAYER_ID)?.sourceUrl).toBe(DROUGHT_GEOJSON)
    expect(registry.layers.find(layer => layer.id === FIRE_LAYER_ID)?.legend?.map(item => item.label)).toEqual(
      FIRE_BANDS.map(band => band.label),
    )
    expect(registry.layers.find(layer => layer.id === DROUGHT_LAYER_ID)?.legend?.map(item => item.label)).toEqual(
      DROUGHT_BANDS.map(band => band.label),
    )
  })

  it('colors historic burns by age and keeps current fires separate', () => {
    expect(fireAgeBand(2026, 2026)).toBe('current')
    expect(fireAgeBand(2025, 2026)).toBe('current')
    expect(fireAgeBand(2024, 2026)).toBe('recent')
    expect(fireAgeBand(2023, 2026)).toBe('recent')
    expect(fireAgeBand(2022, 2026)).toBe('mid')
    expect(fireAgeBand(2019, 2026)).toBe('mid')
    expect(fireAgeBand(2018, 2026)).toBe('old')
    const historic = historicFireFeatures({
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: { OBJECTID: 9, INCIDENT: 'PIONEER', FIRE_YEAR_INT: 2024, GIS_ACRES: 1200 },
        geometry: { type: 'Polygon', coordinates: [[[-115, 44], [-114.9, 44], [-114.9, 44.1], [-115, 44]]] },
      }],
    }, 2026)
    expect(historic[0]?.properties).toMatchObject({ incident: 'PIONEER', year: 2024, ageBand: 'recent' })
    expect(historicFireQueryUrl(box, 5, 2026)).toContain('FIRE_YEAR_INT%3E%3D2016')
    expect(historicFireQueryUrl(box, 9, 2026)).toContain('where=1%3D1')
    expect(historicFireQueryUrl(box, 9, 2026)).not.toContain('FIRE_YEAR_INT%3E%3D')
  })

  it('drops commander names from current incidents', () => {
    const url = currentIncidentQueryUrl(box)
    expect(url).toContain(FIRE_CURRENT_INCIDENTS)
    expect(url).not.toMatch(/Commander/i)
    const features = currentIncidentFeatures({
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: {
          OBJECTID: 3,
          IncidentName: 'RIDGE',
          IncidentCommanderName: 'Hidden Person',
          IncidentSize: 40,
          PercentContained: 10,
        },
        geometry: { type: 'Point', coordinates: [-115.2, 44.1] },
      }],
    })
    expect(features[0]?.properties).toMatchObject({ incident: 'RIDGE', kind: 'incident', ageBand: 'active' })
    expect(JSON.stringify(features)).not.toContain('Hidden Person')
    expect(JSON.stringify(features)).not.toMatch(/Commander/i)
  })

  it('filters SNOTEL stations to the view and reads snow water and depth', () => {
    expect(snotelStationsUrl()).toContain('%3AID%3ASNTL')
    expect(snotelDataUrl('306:ID:SNTL', '2026-12-13', '2026-12-20')).toContain('elements=WTEQ%2CSNWD')
    const stations = parseSnotelStations([
      { stationTriplet: '306:ID:SNTL', networkCode: 'SNTL', name: 'Atlanta Summit', stateCode: 'ID', elevation: 7570, latitude: 43.7569, longitude: -115.23907 },
      { stationTriplet: '999:ID:SNTL', networkCode: 'SNTL', name: 'Far', stateCode: 'ID', elevation: 1, latitude: 10, longitude: -100 },
    ])
    expect(snotelInView(stations, box).map(station => station.name)).toEqual(['Atlanta Summit'])
    expect(snotelCollection(stations).features[0]?.geometry).toEqual({
      type: 'Point',
      coordinates: [-115.23907, 43.7569],
    })
    const readings = parseSnotelReadings([{
      data: [
        { stationElement: { elementCode: 'SNWD' }, values: [{ date: '2026-12-19', value: 31 }] },
        { stationElement: { elementCode: 'WTEQ' }, values: [{ date: '2026-12-19', value: 5.8 }] },
      ],
    }])
    expect(readings).toEqual([{ date: '2026-12-19', snowWaterEq: 5.8, snowDepth: 31 }])
  })

  it('keeps drought classes D0 through D4', () => {
    const collection = droughtCollection({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { DM: 2, OBJECTID: 1 }, geometry: { type: 'Polygon', coordinates: [[[-115, 44], [-114, 44], [-114, 45], [-115, 44]]] } },
        { type: 'Feature', properties: { DM: 9 }, geometry: { type: 'Polygon', coordinates: [[[-115, 44], [-114, 44], [-114, 45], [-115, 44]]] } },
      ],
    })
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0]?.properties).toEqual({ DM: 2 })
  })

  it('strips permittee fields from range popups and keeps physical attributes', () => {
    expect(rangeIdentifyUrl(-115.5, 44)).toContain('EDW_RangeManagement_01')
    const hits = parseRangeIdentify({
      results: [{
        layerId: 2,
        layerName: 'Range_RangeImprovementPoint',
        attributes: {
          ALLOT_NAME: 'NORTH FORK',
          PASTURE_NAME: 'UPPER',
          FEATURE_TYPE: 'Fence',
          FEA_COND_RATING: 'Good',
          DATE_LAST_INSPECTED: '2024-06-01',
          PERMITTEE_ID: 'secret-holder',
          PERMITTEE_CN: 'secret-cn',
          PERMIT_ID: 'secret-permit',
        },
      }],
    })
    expect(hits[0]?.properties).toEqual({
      allot_name: 'NORTH FORK',
      pasture_name: 'UPPER',
      feature_type: 'Fence',
      fea_cond_rating: 'Good',
      date_last_inspected: '2024-06-01',
    })
    const rows = fieldDetailRows(RANGE_LAYER_ID, {
      ...hits[0]?.properties,
      permittee_id: 'secret-holder',
    })
    expect(rows.map(row => row.label)).toEqual(['Allotment', 'Pasture', 'Feature', 'Condition', 'Last inspected'])
    expect(JSON.stringify(rows)).not.toContain('secret-holder')
    expect(stripPrivateFields({ permittee_id: 'x', allot_name: 'NORTH FORK' })).toEqual({ allot_name: 'NORTH FORK' })
  })
})
