import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  MINING_CLAIMS_LAYER_ID,
  MINING_CLAIMS_URL,
  NATURAL_RESOURCE_FEATURE_CAP,
  OIL_GAS_LEASES_LAYER_ID,
  OIL_GAS_LEASES_URL,
  TIMBER_HARVEST_LAYER_ID,
  TIMBER_HARVEST_URL,
  isNaturalResourceLayer,
  isNaturalResourceViewportDataset,
  naturalResourceDetailRows,
  naturalResourceFeatures,
  naturalResourceOfficialHref,
  naturalResourceQueryUrl,
  naturalResourceSpotLabel,
  naturalResourceTruncated,
  timberActivityLabel,
} from './naturalResourceLayers'
import { spotGroup } from './spotReport'

const box = { west: -114.4, south: 46.7, east: -113.7, north: 47.1 }

interface RegistryRow {
  id: string
  title?: string
  group?: string
  state?: string
  service?: { mode?: string; dataset?: string; minzoom?: number }
  ready?: boolean
  defaultOn?: boolean
}
const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as { layers: RegistryRow[]; groups: Array<{ id: string; title: string; open?: boolean }> }

const OIL_GAS = [
  'la-ogwells', 'ar-ogwells', 'ky-ogwells', 'al-ogwells', 'ms-ogwells',
  'tx-oilgas', 'ok-oilgas', 'ks-oilgas', 'nd-oilgas', 'sd-oilgas',
  'oh-oilgas', 'mi-oilgas', 'il-oilgas',
  'pa-oil-gas', 'ny-oil-gas',
]

describe('natural resources group', () => {
  it('is a closed group between grazing and hazards', () => {
    const ids = registry.groups.map(group => group.id)
    const group = registry.groups.find(item => item.id === 'natural_resources')
    expect(group).toEqual({ id: 'natural_resources', title: 'Natural resources', open: false })
    expect(ids.indexOf('natural_resources')).toBe(ids.indexOf('grazing') + 1)
  })

  it('holds all fifteen oil and gas well layers', () => {
    for (const id of OIL_GAS) {
      const layer = registry.layers.find(item => item.id === id)
      expect(layer, id).toBeTruthy()
      expect(layer?.group, id).toBe('natural_resources')
    }
  })

  it('leaves no oil and gas well layer in another group', () => {
    const stray = registry.layers.filter(layer => /oil.?gas|ogwells/.test(layer.id) && layer.group !== 'natural_resources')
    expect(stray.map(layer => layer.id)).toEqual([])
    for (const group of ['water', 'ownership', 'infrastructure', 'hazards']) {
      const wells = registry.layers.filter(layer => layer.group === group && /oil.?gas|ogwells/.test(layer.id))
      expect(wells, group).toEqual([])
    }
  })

  it('registers mining claims and timber harvest as viewport layers', () => {
    const mining = registry.layers.find(layer => layer.id === MINING_CLAIMS_LAYER_ID)
    const timber = registry.layers.find(layer => layer.id === TIMBER_HARVEST_LAYER_ID)
    expect(mining?.group).toBe('natural_resources')
    expect(timber?.group).toBe('natural_resources')
    expect(mining?.service).toMatchObject({ mode: 'viewport', dataset: 'mining-claims', minzoom: 9 })
    expect(timber?.service).toMatchObject({ mode: 'viewport', dataset: 'timber-harvest', minzoom: 9 })
    expect(mining?.state?.split(',')).toEqual(expect.arrayContaining(['MT', 'OR', 'WA', 'ID', 'NV']))
    expect(timber?.state).toBe('US')
    expect(mining?.defaultOn).toBe(false)
    expect(timber?.defaultOn).toBe(false)
  })

  it('registers BLM oil and gas leases as a viewport layer', () => {
    const leases = registry.layers.find(layer => layer.id === OIL_GAS_LEASES_LAYER_ID)
    expect(leases?.group).toBe('natural_resources')
    expect(leases?.service).toMatchObject({ mode: 'viewport', dataset: 'oil-gas-leases', minzoom: 9 })
    expect(leases?.sourceUrl).toBe(OIL_GAS_LEASES_URL)
    expect(leases?.state).toBe('US')
    expect(leases?.defaultOn).toBe(false)
  })
})

describe('natural resource queries', () => {
  it('asks the agency for the view only, capped and simplified', () => {
    const leases = new URL(naturalResourceQueryUrl('oil-gas-leases', box, 9.4) || '')
    expect(leases.origin + leases.pathname).toBe(`${OIL_GAS_LEASES_URL}/query`)
    expect(leases.searchParams.get('where')).toBe("CSE_DISP<>'Closed'")
    const url = new URL(naturalResourceQueryUrl('mining-claims', box, 9.4) || '')
    expect(url.origin + url.pathname).toBe(MINING_CLAIMS_URL + '/query')
    expect(url.searchParams.get('geometry')).toBe('-114.4,46.7,-113.7,47.1')
    expect(url.searchParams.get('inSR')).toBe('4326')
    expect(url.searchParams.get('f')).toBe('geojson')
    expect(url.searchParams.get('resultRecordCount')).toBe(String(NATURAL_RESOURCE_FEATURE_CAP))
    expect(Number(url.searchParams.get('maxAllowableOffset'))).toBeGreaterThan(0.001)
    expect(url.searchParams.get('outFields')).not.toMatch(/CUST|OWNER|MAIL|ADDR/i)
  })

  it('leaves administrative records out of the harvest query', () => {
    const url = new URL(naturalResourceQueryUrl('timber-harvest', box, 12) || '')
    expect(url.origin + url.pathname).toBe(TIMBER_HARVEST_URL + '/query')
    expect(url.searchParams.get('where')).toContain('Administrative Changes')
    expect(Number(url.searchParams.get('maxAllowableOffset'))).toBeLessThan(0.001)
  })

  it('knows its datasets and layers', () => {
    expect(naturalResourceQueryUrl('nope', box, 10)).toBeNull()
    expect(isNaturalResourceViewportDataset('mining-claims')).toBe(true)
    expect(isNaturalResourceViewportDataset('oil-gas-leases')).toBe(true)
    expect(isNaturalResourceViewportDataset('pipelines')).toBe(false)
    expect(isNaturalResourceLayer(TIMBER_HARVEST_LAYER_ID)).toBe(true)
    expect(isNaturalResourceLayer('tx-oilgas')).toBe(false)
  })

  it('reports a cut-off answer', () => {
    expect(naturalResourceTruncated({ type: 'FeatureCollection', features: [], exceededTransferLimit: true })).toBe(true)
    expect(naturalResourceTruncated({ type: 'FeatureCollection', features: [] })).toBe(false)
  })
})

const ring = [[[-112.1, 46.6], [-112.1, 46.61], [-112.09, 46.61], [-112.1, 46.6]]]

describe('mining claim records', () => {
  const payload = {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: ring },
      properties: {
        OBJECTID: 2112, CSE_NAME: 'Triple H', BLM_PROD: 'Lode Claim', CSE_NR: 'MT105224859', LEG_CSE_NR: '',
        CSE_DISP: 'Active', RCRD_ACRS: 20.66, CUST_NM_SEC: 'Someone Private', MAIL_ADDRESS: '1 Main St',
      },
    }],
  }

  it('keeps public record fields and drops anything personal', () => {
    const [feature] = naturalResourceFeatures('mining-claims', payload)
    expect(feature.id).toBe('2112')
    expect(feature.properties).toMatchObject({
      name: 'Triple H', serial: 'MT105224859', kind: 'Lode Claim', status: 'Active', acres: '20.7', state: 'MT',
    })
    expect(JSON.stringify(feature)).not.toMatch(/Someone Private|Main St/)
  })

  it('writes clean popup rows with an official link', () => {
    const [feature] = naturalResourceFeatures('mining-claims', payload)
    const rows = naturalResourceDetailRows(MINING_CLAIMS_LAYER_ID, feature.properties)
    expect(rows.map(row => row.label)).toEqual(['Claim name', 'Serial number', 'Claim type', 'Status', 'Acres', 'State'])
    expect(naturalResourceOfficialHref(MINING_CLAIMS_LAYER_ID, feature.properties)).toMatch(/^https:\/\/www\.blm\.gov\//)
    expect(naturalResourceSpotLabel(MINING_CLAIMS_LAYER_ID, feature.properties, 'Mining claims').label).toBe('Triple H')
  })

  it('skips rows with no polygon', () => {
    expect(naturalResourceFeatures('mining-claims', { features: [{ properties: { CSE_NAME: 'x' }, geometry: null }] })).toEqual([])
  })
})

describe('oil and gas lease records', () => {
  const payload = {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: ring },
      properties: {
        OBJECTID: 257284, CSE_NAME: '', BLM_PROD: 'O&G NONCOMPETITIVE PUBLIC DOMAIN LEASE PRE 1987',
        CSE_NR: 'MTMT105454426', LEG_CSE_NR: '', CSE_DISP: 'Authorized', RCRD_ACRS: 640, ADMIN_STATE: 'MT',
        CUST_NM: 'Hidden Lessee LLC', MAIL_ADDRESS: '9 Private Lane',
      },
    }],
  }

  it('keeps the lease serial and drops lessee names', () => {
    const [feature] = naturalResourceFeatures('oil-gas-leases', payload)
    expect(feature.properties).toMatchObject({
      serial: 'MTMT105454426', status: 'Authorized', acres: '640', state: 'MT',
    })
    expect(JSON.stringify(feature)).not.toMatch(/Hidden Lessee|Private Lane/)
    const rows = naturalResourceDetailRows(OIL_GAS_LEASES_LAYER_ID, feature.properties)
    expect(rows.map(row => row.label)).toEqual(['Serial number', 'Lease type', 'Status', 'Acres', 'State'])
    expect(naturalResourceSpotLabel(OIL_GAS_LEASES_LAYER_ID, feature.properties, 'Oil and gas leases').label).toBe('MTMT105454426')
  })
})

describe('timber harvest records', () => {
  const payload = {
    features: [{
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: ring },
      properties: {
        objectid: 53266, admin_forest_name: 'Lolo National Forest', admin_district_name: 'Missoula Ranger District',
        sale_name: 'MARSHALL WOODS', activity_name: 'Stand Clearcut (EA/RH/FH)', method_desc: 'Tractor Logging',
        fy_completed: '2022', fy_awarded: '2020', gis_acres: 63.018, state_abbr: 'MT',
      },
    }],
  }

  it('turns agency codes into readable rows', () => {
    const [feature] = naturalResourceFeatures('timber-harvest', payload)
    expect(feature.properties).toMatchObject({ sale: 'Marshall Woods', activity: 'Stand clearcut', forest: 'Lolo National Forest' })
    const rows = naturalResourceDetailRows(TIMBER_HARVEST_LAYER_ID, feature.properties)
    expect(rows.find(row => row.label === 'Completed')?.value).toBe('FY 2022')
    expect(rows.find(row => row.label === 'Harvest method')?.value).toBe('Tractor Logging')
    expect(rows.find(row => row.label === 'Acres')?.value).toBe('63')
    expect(naturalResourceOfficialHref(TIMBER_HARVEST_LAYER_ID, feature.properties)).toMatch(/^https:\/\/data\.fs\.usda\.gov\//)
  })

  it('shortens activity names', () => {
    expect(timberActivityLabel('Commercial Thin')).toBe('Commercial thin')
    expect(timberActivityLabel('Seed-tree Seed Cut (with and without leave trees) (EA/NRH/FH)')).toBe('Seed-tree seed cut')
    expect(timberActivityLabel(null)).toBe('')
  })
})

describe('spot report', () => {
  it('lists mining claims and timber under Natural resources', () => {
    expect(spotGroup({ layerId: MINING_CLAIMS_LAYER_ID, sourceLayer: 'mining-claims', properties: {} } as never)).toBe('natural')
    expect(spotGroup({ layerId: OIL_GAS_LEASES_LAYER_ID, sourceLayer: 'oil-gas-leases', properties: {} } as never)).toBe('natural')
    expect(spotGroup({ layerId: TIMBER_HARVEST_LAYER_ID, sourceLayer: 'timber-harvest', properties: {} } as never)).toBe('natural')
  })
})
