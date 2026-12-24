import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  AIRPORT_LAYER_ID,
  AIRPORT_URL,
  ASR_LAYER_ID,
  ASR_URL,
  BROADBAND_LAYER_ID,
  BROADBAND_URL,
  CELL_LAYER_ID,
  CELL_URL,
  FIRE_STATION_LAYER_ID,
  FIRE_STATION_URL,
  HOSPITAL_LAYER_ID,
  HOSPITAL_URL,
  INFRA_LAYER_IDS,
  PIPELINE_LAYER_ID,
  PIPELINE_URL,
  RAIL_LAYER_ID,
  RAIL_URL,
  SUBSTATION_LAYER_ID,
  SUBSTATION_URL,
  TRANSMISSION_LAYER_ID,
  TRANSMISSION_URL,
  infraDetailRows,
  infraFeatures,
  infraOfficialHref,
  infraQueryUrl,
  infraSpotLabel,
  isInfraPointLayer,
  isInfraViewportDataset,
  stripInfraFields,
} from './infraLayers'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  groups: Array<{ id: string; title: string; open?: boolean }>
  layers: Array<{
    id: string
    group?: string
    defaultOn?: boolean
    state?: string
    sourceUrl?: string
    officialRecord?: string
    legend?: Array<{ label: string }>
    service?: { dataset?: string; mode?: string; minzoom?: number }
  }>
}

const box = { west: -114.50, south: 42.54, east: -114.44, north: 42.59 }

describe('infrastructure and utilities layers', () => {
  it('registers the pack off by default in one nationwide group', () => {
    expect(registry.groups.find(group => group.id === 'infrastructure')).toMatchObject({
      title: 'Infrastructure & Utilities',
      open: false,
    })
    for (const id of INFRA_LAYER_IDS) {
      const layer = registry.layers.find(item => item.id === id)
      expect(layer, id).toMatchObject({ group: 'infrastructure', defaultOn: false, state: 'US' })
      expect(layer?.service?.mode, id).toBe('viewport')
      expect(layer?.legend?.length, id).toBeGreaterThan(0)
      expect(isInfraViewportDataset(layer?.service?.dataset), id).toBe(true)
    }
    expect(registry.layers.find(layer => layer.id === TRANSMISSION_LAYER_ID)?.sourceUrl).toBe(TRANSMISSION_URL)
    expect(registry.layers.find(layer => layer.id === SUBSTATION_LAYER_ID)?.sourceUrl).toBe(SUBSTATION_URL)
    expect(registry.layers.find(layer => layer.id === PIPELINE_LAYER_ID)?.sourceUrl).toBe(PIPELINE_URL)
    expect(registry.layers.find(layer => layer.id === RAIL_LAYER_ID)?.sourceUrl).toBe(RAIL_URL)
    expect(registry.layers.find(layer => layer.id === CELL_LAYER_ID)?.sourceUrl).toBe(CELL_URL)
    expect(registry.layers.find(layer => layer.id === ASR_LAYER_ID)?.sourceUrl).toBe(ASR_URL)
    expect(registry.layers.find(layer => layer.id === BROADBAND_LAYER_ID)?.sourceUrl).toBe(BROADBAND_URL)
    expect(registry.layers.find(layer => layer.id === AIRPORT_LAYER_ID)?.sourceUrl).toBe(AIRPORT_URL)
    expect(registry.layers.find(layer => layer.id === FIRE_STATION_LAYER_ID)?.sourceUrl).toBe(FIRE_STATION_URL)
    expect(registry.layers.find(layer => layer.id === HOSPITAL_LAYER_ID)?.sourceUrl).toBe(HOSPITAL_URL)
  })

  it('queries the current viewport without a state filter', () => {
    const url = infraQueryUrl('transmission', box, 8)
    expect(url).toContain(TRANSMISSION_URL)
    expect(url).toContain('geometry=-114.5%2C42.54%2C-114.44%2C42.59')
    expect(url).toContain('inSR=4326')
    expect(url).not.toMatch(/STATE/i)
    expect(infraQueryUrl('substations', box, 10)).toContain('TYPE%3D%27SUBSTATION%27')
    expect(infraQueryUrl('fire-stations', box, 12)).toContain('/MapServer/51/query?')
    expect(infraQueryUrl('asr-towers', box, 10)).toContain('Registered+structure')
    expect(infraQueryUrl('broadband', box, 12)).toContain('FCC_Broadband_Data_Collection')
  })

  it('formats voltage, owner, and status in plain English and drops street addresses', () => {
    const features = infraFeatures('transmission', {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: {
          OBJECTID: 9,
          OWNER: 'IDAHO POWER CO',
          VOLTAGE: 138,
          STATUS: 'IN SERVICE',
          TYPE: 'AC; OVERHEAD',
          ADDRESS: '100 Hidden Street',
        },
        geometry: { type: 'LineString', coordinates: [[-114.47, 42.56], [-114.46, 42.57]] },
      }],
    })
    expect(features[0]?.properties).toMatchObject({
      owner: 'IDAHO POWER CO',
      voltage: '138 kV',
      status: 'IN SERVICE',
    })
    expect(JSON.stringify(features)).not.toContain('Hidden Street')
    expect(infraDetailRows(TRANSMISSION_LAYER_ID, features[0].properties)).toEqual([
      { label: 'Voltage', value: '138 kV' },
      { label: 'Owner', value: 'IDAHO POWER CO' },
      { label: 'Status', value: 'IN SERVICE' },
      { label: 'Type', value: 'AC; OVERHEAD' },
    ])
    expect(infraSpotLabel(TRANSMISSION_LAYER_ID, features[0].properties, 'Transmission').detail).toContain('138 kV')
    expect(infraOfficialHref(TRANSMISSION_LAYER_ID, features[0].properties)).toMatch(/^https:\/\//)
  })

  it('treats placeholder substation names as a generic facility and keeps max voltage', () => {
    const features = infraFeatures('substations', {
      features: [{
        attributes: { OBJECTID: 3, NAME: 'UNKNOWN201302', TYPE: 'SUBSTATION', STATUS: 'IN SERVICE', MAX_VOLT: 138, CITY: 'TWIN FALLS', STATE: 'ID' },
        geometry: { x: -114.47, y: 42.56 },
      }],
    })
    expect(features[0]?.properties.name).toBe('Substation')
    expect(features[0]?.properties.voltage).toBe('138 kV')
    expect(infraDetailRows(SUBSTATION_LAYER_ID, features[0].properties).map(row => row.label)).toEqual([
      'Facility', 'Max voltage', 'Status', 'City', 'State',
    ])
    expect(isInfraPointLayer('infra-substations--0')).toBe(true)
    expect(isInfraPointLayer('infra-transmission--0')).toBe(false)
  })

  it('strips cell-tower location addresses before the inspect panel', () => {
    const clean = stripInfraFields({ Callsign: 'KNKN401', LocAdd: '1.4 MI E INT OF ROAD', Licensee: 'CommNet Cellular Inc.' })
    expect(clean).toEqual({ Callsign: 'KNKN401', Licensee: 'CommNet Cellular Inc.' })
    const features = infraFeatures('cell-towers', {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: { OBJECTID: 1, Callsign: 'KNKN401', Licensee: 'CommNet Cellular Inc.', LocAdd: 'secret road', LocCity: 'TWIN FALLS', LocState: 'ID', TowReg: 1212834, AllStruc: 32.3 },
        geometry: { type: 'Point', coordinates: [-114.47, 42.56] },
      }],
    })
    expect(JSON.stringify(features)).not.toContain('secret road')
    expect(infraDetailRows(CELL_LAYER_ID, features[0].properties)[0]).toEqual({ label: 'Call sign', value: 'KNKN401' })
    expect(infraDetailRows(CELL_LAYER_ID, features[0].properties).map(row => row.label)).toEqual([
      'Call sign', 'Licensee', 'Registration', 'Height', 'City', 'State',
    ])
    expect(infraSpotLabel(CELL_LAYER_ID, features[0].properties, 'Cell tower').detail).toContain('1212834')
  })

  it('surfaces ASR registration, height, and broadband block counts', () => {
    const towers = infraFeatures('asr-towers', {
      features: [{
        attributes: {
          OBJECTID: 8, SITE_ID: 'ASR-1032458', ASR_NUM: 1032458, ASR_STATUS: 'Constructed',
          ASR_STRUCT_HEIGHT_M: 18.3, STRUCTURE_TYPE: 'BPOLE', CITY: 'BOZEMAN', STATE: 'MT',
          ASR_OWNER_PHONE: '555-0100', ASR_ADDRESS: '1 Hidden Road',
        },
        geometry: { x: -111.0356, y: 45.6792 },
      }],
    })
    expect(towers[0]?.properties).toMatchObject({ registration: '1032458', height: '18.3 m', status: 'Constructed' })
    expect(JSON.stringify(towers)).not.toMatch(/555-0100|Hidden Road/)
    expect(infraDetailRows(ASR_LAYER_ID, towers[0].properties).map(row => row.label)).toEqual([
      'Registration', 'Height', 'Status', 'Structure', 'City', 'State',
    ])

    const blocks = infraFeatures('broadband', {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: {
          OBJECTID: 41229, GEOID: '300310011022026', CountyName: 'Gallatin County', StateAbbr: 'MT',
          TotalBSLs: 12, ServedBSLs: 12, UnderservedBSLs: 0, UnservedBSLs: 0,
        },
        geometry: { type: 'Polygon', coordinates: [[[-111.04, 45.67], [-111.04, 45.668], [-111.041, 45.668], [-111.04, 45.67]]] },
      }],
    })
    expect(blocks[0]?.properties).toMatchObject({ geoid: '300310011022026', served: '12', total: '12' })
    expect(infraDetailRows(BROADBAND_LAYER_ID, blocks[0].properties).map(row => row.label)).toContain('Served locations')
    expect(isInfraPointLayer('infra-asr-towers--0')).toBe(true)
    expect(isInfraPointLayer('infra-broadband--0')).toBe(false)
  })
})
