import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import catalogJson from '../public/data/states.json'
import { parseCatalog, statesInRegion } from './states'
import {
  LIVE_SOURCES,
  PADUS_TILE_STATES,
  STATE_FEED_COMING_SOON,
  liveParcelSource,
  liveSourcesForStates,
  liveJsonpUrl,
  liveViewUrl,
  padusLiveStates,
  padusToGeoJSON,
  padusViewUrl,
  livePointsToGeoJSON,
  parseLiveParcel,
  parsePadus,
  stateFeedNote,
  stateHasParcelOrWaterFeed,
} from './liveLayers'
import { parseStateQuery } from './viewportStates'

const catalog = parseCatalog(catalogJson)
const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: Array<{ id: string; state?: string; sourceLayer?: string | null; ready?: boolean; kind?: string; service?: { dataset?: string } }>
}

describe('live state feeds', () => {
  it('lists only verified public ArcGIS endpoints and keeps them viewport-scoped by state', () => {
    expect(LIVE_SOURCES.every(source => source.queryUrl.startsWith('https://'))).toBe(true)
    expect(liveSourcesForStates(['NE']).map(source => source.id).sort()).toEqual(['ne-parcels', 'ne-pods', 'ne-wells'])
    expect(liveSourcesForStates(['TX']).map(source => source.id)).toEqual(['tx-wells', 'tx-oilgas'])
    expect(liveSourcesForStates(['KS']).map(source => source.id).sort()).toEqual(['ks-oilgas', 'ks-pods', 'ks-wells'])
    expect(liveSourcesForStates(['OK']).map(source => source.id).sort()).toEqual(['ok-oilgas', 'ok-wells'])
    expect(liveSourcesForStates(['ND']).map(source => source.id).sort()).toEqual(['nd-oilgas', 'nd-parcels'])
    expect(liveSourcesForStates(['NV']).map(source => source.id)).toEqual(['nv-parcels'])
    expect(liveSourcesForStates(['AZ']).map(source => source.id)).toEqual(['az-parcels'])
    expect(liveSourcesForStates(['CA']).map(source => source.id)).toEqual(['ca-parcels'])
    expect(liveSourcesForStates(['SD']).map(source => source.id).sort()).toEqual(['sd-oilgas', 'sd-pods', 'sd-wells'])
    expect(liveSourcesForStates(['ID', 'CO'])).toEqual([])
    expect(liveSourcesForStates(['RI'])).toEqual([])
    expect(liveSourcesForStates(['NJ']).map(source => source.id)).toEqual(['nj-parcels'])
    expect(liveSourcesForStates(['MA']).map(source => source.id)).toEqual(['ma-parcels'])
    expect(liveParcelSource('CT')?.queryUrl).toContain('Connecticut_CAMA_and_Parcel_Layer')
    expect(liveSourcesForStates(['MI']).map(source => source.id)).toEqual(['mi-oilgas'])
    expect(liveSourcesForStates(['IA']).map(source => source.id).sort()).toEqual(['ia-afo', 'ia-wells'])
    expect(liveSourcesForStates(['MN']).map(source => source.id).sort()).toEqual(['mn-feedlots', 'mn-parcels', 'mn-wells'])
    expect(liveSourcesForStates(['OH']).map(source => source.id).sort()).toEqual(['oh-oilgas', 'oh-parcels'])
    expect(liveSourcesForStates(['IL']).map(source => source.id)).toEqual(['il-oilgas'])
    expect(liveSourcesForStates(['PA']).map(source => source.id).sort()).toEqual(['pa-oilgas', 'pa-parcels'])
    expect(liveSourcesForStates(['FL']).map(source => source.id).sort()).toEqual(['fl-parcels', 'fl-springs'])
    expect(liveSourcesForStates(['AR']).map(source => source.id).sort()).toEqual(['ar-ogwells', 'ar-parcels'])
    expect(liveSourcesForStates(['LA']).map(source => source.id)).toEqual(['la-ogwells'])
    expect(liveParcelSource('WI')?.queryUrl).toContain('Wisconsin_Statewide_Parcels')
    expect(liveViewUrl(liveParcelSource('WI')!, -89.42, 43.06, -89.38, 43.09)).toContain('resultRecordCount=800')
    expect(liveViewUrl(LIVE_SOURCES.find(source => source.id === 'oh-parcels')!, -83.01, 39.95, -82.99, 39.97)).not.toContain('resultRecordCount')
    expect(liveViewUrl(liveParcelSource('FL')!, -81.66, 30.32, -81.65, 30.33)).not.toContain('resultRecordCount')
    expect(liveViewUrl(LIVE_SOURCES.find(source => source.id === 'ms-ogwells')!, -89.4, 31.5, -89.2, 31.7)).not.toContain('resultRecordCount')
    expect(LIVE_SOURCES.find(source => source.id === 'la-ogwells')?.jsonp).toBe(true)
    expect(liveJsonpUrl('https://sonris-gis.dnr.la.gov/arcgis/rest/services/DNRSvc/OC/MapServer/0/query?where=1%3D1', 'olrJsonp1')).toContain('callback=olrJsonp1')
  })

  it('reads Wisconsin and Nebraska parcel attributes and drops mailing fields', () => {
    expect(parseLiveParcel('WI', {
      PARCELID: '123',
      OWNERNME1: 'Example Owner',
      GISACRES: 12.5,
      SITEADRESS: '1 Main',
      CONAME: 'DANE',
      PSTLADRESS: 'PO Box 9',
    })).toMatchObject({ pid: '123', owner: 'Example Owner', acres: '12.5', county: 'DANE' })
    expect(JSON.stringify(parseLiveParcel('WI', { PARCELID: '123', PSTLADRESS: 'PO Box 9' }))).not.toContain('PO Box')
    expect(parseLiveParcel('NE', { Parcel_ID: '170123', GIS_Acres: 40, County_ID: 'Lancaster' })).toMatchObject({
      pid: '170123',
      acres: '40',
      county: 'Lancaster',
      owner: '',
    })
    expect(parseLiveParcel('NV', { APN: '1309202', OwnerName: 'Example Owner', Acres: 0.13, County: 'Washoe', SiteAddress: '1 Main' })).toMatchObject({
      pid: '1309202',
      owner: 'Example Owner',
      county: 'Washoe',
    })
    expect(parseLiveParcel('AZ', { AZ_APN: '11132020', AZ_Address: '1 Main' })).toMatchObject({ pid: '11132020', situs: '1 Main', owner: '' })
    expect(parseLiveParcel('CA', { PARCEL_APN: '00101510050000', COUNTYNAME: 'SACRAMENTO', SITE_ADDR: '1 Main' })).toMatchObject({
      pid: '00101510050000',
      county: 'SACRAMENTO',
    })
    expect(parseLiveParcel('MA', { MAP_PAR_ID: '39-00000073', OWNER1: 'Example Owner', SITE_ADDR: '10 NOLIN ST', CITY: 'NATICK', LOT_SIZE: 0.43 })).toMatchObject({
      pid: '39-00000073',
      owner: 'Example Owner',
      county: 'NATICK',
    })
    expect(parseLiveParcel('NJ', { PAMS_PIN: '2001_1205_6', COUNTY: 'UNION', PROP_LOC: '453 PLAINFIELD AVENUE', CALC_ACRE: 0.37, OWNER_NAME: '' })).toMatchObject({
      pid: '2001_1205_6',
      owner: '',
      county: 'UNION',
    })
    expect(parseLiveParcel('WV', { GISPID: '01-01-0001-0001-0000', FullOwnerName: 'Example Owner', CALC_ACRE: 4.68, FullPhysicalAddress: 'MIDWAY RD' })).toMatchObject({
      pid: '01-01-0001-0001-0000',
      owner: 'Example Owner',
    })
  })

  it('normalizes Midwest well, feedlot, and oil and gas attributes', () => {
    const iaWells = LIVE_SOURCES.find(source => source.id === 'ia-wells')!
    expect(livePointsToGeoJSON(iaWells, {
      features: [{
        attributes: { WELLID: '12345', OWNER_NAME: 'Example Owner', COUNTY: 'Story', DEPTH: 80, WELL_TYPE: 'Private' },
        geometry: { x: -93.62, y: 42.03 },
      }],
    }).features[0]?.properties).toMatchObject({ id: '12345', o: 'Example Owner', cty: 'Story', dep: '80' })

    const feedlots = LIVE_SOURCES.find(source => source.id === 'mn-feedlots')!
    expect(livePointsToGeoJSON(feedlots, {
      features: [{
        attributes: { num_reg: 'MN-1', name: 'Example Feedlot', county_name: 'Stearns', status_fdlt: 'Active', au_count: 400, phone_feedlot: '555-0100' },
        geometry: { x: -94.16, y: 45.56 },
      }],
    }).features[0]?.properties).toMatchObject({ id: 'MN-1', name: 'Example Feedlot', au: '400' })
    expect(JSON.stringify(livePointsToGeoJSON(feedlots, {
      features: [{ attributes: { num_reg: 'MN-1', name: 'Example Feedlot', phone_feedlot: '555-0100' }, geometry: { x: -94.16, y: 45.56 } }],
    }))).not.toContain('555-0100')

    const ohio = LIVE_SOURCES.find(source => source.id === 'oh-oilgas')!
    expect(livePointsToGeoJSON(ohio, {
      features: [{
        attributes: { API_WELLNO: '3400123456', WELL_NM: 'Example 1', CO_NAME: 'Example Energy', WL_CNTY: 'Carroll', WL_STATUS_DESC: 'Producing' },
        geometry: { x: -81.09, y: 40.57 },
      }],
    }).features[0]?.properties).toMatchObject({ id: '3400123456', name: 'Example 1', o: 'Example Energy', st: 'Producing' })
    const paGas = LIVE_SOURCES.find(source => source.id === 'pa-oilgas')!
    expect(livePointsToGeoJSON(paGas, {
      features: [{
        attributes: { WELL_API: '37-000-00001', OPERATOR: 'Example Energy', COUNTY: 'Example', FARM_NAME: 'Example Farm', WELL_TYPE: 'GAS', PF_STATUS: 'ACTIVE' },
        geometry: { x: -80.0, y: 41.0 },
      }],
    }).features[0]?.properties).toMatchObject({ id: '37-000-00001', o: 'Example Energy', st: 'ACTIVE' })
    expect(liveSourcesForStates(['PA']).map(s => s.id).sort()).toEqual(['pa-oilgas', 'pa-parcels'])
    expect(parseLiveParcel('FL', {
      PARCEL_ID: '07702-000-000',
      OWN_NAME: 'Example Owner',
      PHY_ADDR1: '1 Main',
      PHY_CITY: 'Gainesville',
      CO_NO: 1,
      OWN_ADDR1: 'PO Box 9',
    })).toMatchObject({ pid: '07702-000-000', owner: 'Example Owner', situs: '1 Main, Gainesville', county: '1' })
    expect(JSON.stringify(parseLiveParcel('FL', { PARCEL_ID: '1', OWN_ADDR1: 'PO Box 9' }))).not.toContain('PO Box')
    expect(parseLiveParcel('AR', { parcelid: '33N-1', ownername: 'Example Owner', adrlabel: '1 Main' })).toMatchObject({
      pid: '33N-1',
      owner: 'Example Owner',
    })
    expect(parseLiveParcel('TN', { PARCELID: '057 001', OWNER: 'Example Owner', DEEDAC: 12, COUNTY_NAME: 'Madison' })).toMatchObject({
      pid: '057 001',
      county: 'Madison',
      acres: '12',
    })
  })

  it('normalizes West Virginia oil and gas attributes for the detail card', () => {
    const wvGas = LIVE_SOURCES.find(source => source.id === 'wv-oilgas')!
    expect(livePointsToGeoJSON(wvGas, {
      features: [{
        attributes: { api: '47-000-00001', respparty: 'Example Energy', county: 'Example', farmname: 'Example Farm', welltype: 'Gas', wellstatus: 'Active', welldepth: 5000 },
        geometry: { x: -80.5, y: 39.2 },
      }],
    }).features[0]?.properties).toMatchObject({ id: '47-000-00001', o: 'Example Energy', st: 'Active', dep: '5000' })
    expect(liveSourcesForStates(['WV']).map(s => s.id).sort()).toEqual(['wv-oilgas', 'wv-parcels'])
  })

  it('normalizes Great Plains well and diversion attributes for the detail card', () => {
    const ksWells = LIVE_SOURCES.find(source => source.id === 'ks-wells')!
    expect(livePointsToGeoJSON(ksWells, {
      features: [{
        attributes: { WELL_KID: '123', OWNER_NAME: 'Example Owner', COUNTY: 'SG', DEPTH_OF_COMPLETED_WELL: 80, STATIC_WATER_LEVEL: 20, ESTIMETED_YIELD: 15, USE_DESC: 'Irrigation' },
        geometry: { x: -97.33, y: 37.69 },
      }],
    }).features[0]?.properties).toMatchObject({ id: '123', o: 'Example Owner', dep: '80', gpm: '15', use: 'Irrigation' })

    const sdPods = LIVE_SOURCES.find(source => source.id === 'sd-pods')!
    expect(livePointsToGeoJSON(sdPods, {
      features: [{
        attributes: { permit: '135-3', name: 'CITY OF PIERRE', status: 'LICENSE', use_: 'MUNICIPAL', priority: '1955-11-22', source: 'GROUNDWATER', cfs: 1.28 },
        geometry: { x: -100.35, y: 44.37 },
      }],
    }).features[0]?.properties).toMatchObject({ wr: '135-3', o: 'CITY OF PIERRE', src: 'GROUNDWATER', pd: '1955-11-22' })

    const flSprings = LIVE_SOURCES.find(source => source.id === 'fl-springs')!
    expect(livePointsToGeoJSON(flSprings, {
      features: [{
        attributes: { SPRING_NAME: 'Example Spring', COUNTY: 'Alachua', MAGNITUDE: '2' },
        geometry: { x: -82.3, y: 29.6 },
      }],
    }).features[0]?.properties).toMatchObject({ id: 'Example Spring', name: 'Example Spring', cty: 'Alachua', st: '2' })
    const laWells = LIVE_SOURCES.find(source => source.id === 'la-ogwells')!
    expect(livePointsToGeoJSON(laWells, {
      features: [{
        attributes: { API_NUM: '17017884600000', WELL_NAME: 'Example Well', PARISH_NAME: 'CADDO', WELL_STATUS_CODE: '09' },
        geometry: { x: -93.7, y: 32.5 },
      }],
    }).features[0]?.properties).toMatchObject({ id: '17017884600000', name: 'Example Well', cty: 'CADDO' })

    const nePods = LIVE_SOURCES.find(source => source.id === 'ne-pods')!
    expect(livePointsToGeoJSON(nePods, {
      features: [{
        attributes: { ApplicationNumber: 'A-1', RightId: '99', RightStatus: 'Active', SourceName: 'Platte River', CountyName: 'Lancaster', GallonsPerMinute: 200 },
        geometry: { x: -96.7, y: 40.81 },
      }],
    }).features[0]?.properties).toMatchObject({ wr: 'A-1', src: 'Platte River', cty: 'Lancaster' })

    const txOil = LIVE_SOURCES.find(source => source.id === 'tx-oilgas')!
    expect(livePointsToGeoJSON(txOil, {
      features: [{
        attributes: { UNIQID: 114, API: '32943124', GIS_WELL_NUMBER: '1', GIS_SYMBOL_DESCRIPTION: 'Oil Well' },
        geometry: { x: -102.0039, y: 31.972 },
      }],
    }).features[0]?.properties).toMatchObject({ api: '32943124', name: '1', use: 'Oil Well' })
  })

  it('maps PAD-US fee fields and skips tiled western states', () => {
    expect(PADUS_TILE_STATES).toEqual(['ID', 'CO', 'UT', 'MT', 'WY', 'OR', 'NV'])
    expect(padusLiveStates(['ID', 'NE', 'TX'])).toEqual(['NE', 'TX'])
    expect(parsePadus({ Mang_Name: 'NPS', Mang_Type: 'FED', Unit_Nm: 'Homestead', GIS_Acres: 12 })).toMatchObject({
      mgr: 'NPS',
      unit: 'Homestead',
    })
    const url = padusViewUrl(-96.8, 40.75, -96.6, 40.9, ['NE'])
    expect(url).toContain('Fee_Managers_PADUS')
    expect(url).toContain('State_Nm')
    const collection = padusToGeoJSON({
      features: [{
        attributes: { Mang_Name: 'FWS', Mang_Type: 'FED', Unit_Nm: 'Refuge', GIS_Acres: 8 },
        geometry: { rings: [[[-96.7, 40.8], [-96.69, 40.8], [-96.69, 40.81], [-96.7, 40.8]]] },
      }],
    })
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0].properties).toMatchObject({ mgr: 'FWS', unit: 'Refuge' })
  })

  it('notes states that still have federal layers and no parcel or water feed', () => {
    expect(stateHasParcelOrWaterFeed('NE', registry.layers)).toBe(true)
    expect(stateHasParcelOrWaterFeed('TX', registry.layers)).toBe(true)
    expect(stateHasParcelOrWaterFeed('WI', registry.layers)).toBe(true)
    expect(stateHasParcelOrWaterFeed('ID', registry.layers)).toBe(true)
    expect(stateFeedNote('SD', registry.layers)).toBeNull()
    expect(stateHasParcelOrWaterFeed('KS', registry.layers)).toBe(true)
    expect(stateHasParcelOrWaterFeed('NV', registry.layers)).toBe(true)
    expect(stateFeedNote('MI', registry.layers)).toBe(STATE_FEED_COMING_SOON)
    expect(stateFeedNote('RI', registry.layers)).toBe(STATE_FEED_COMING_SOON)
    expect(stateHasParcelOrWaterFeed('NJ', registry.layers)).toBe(true)
    expect(stateHasParcelOrWaterFeed('MA', registry.layers)).toBe(true)
    expect(stateHasParcelOrWaterFeed('CT', registry.layers)).toBe(true)
    expect(stateFeedNote('FL', registry.layers)).toBeNull()
    expect(stateHasParcelOrWaterFeed('LA', registry.layers)).toBe(true)
    expect(stateHasParcelOrWaterFeed('KY', registry.layers)).toBe(true)
    expect(stateFeedNote('NE', registry.layers)).toBeNull()
  })

  it('registers live layers on the matching state with viewport service mode', () => {
    for (const source of LIVE_SOURCES) {
      const layer = registry.layers.find(item => item.id === source.id)
      expect(layer, source.id).toBeTruthy()
      expect(layer?.state).toBe(source.state)
      expect(layer?.kind).toBe('service')
      expect(layer?.service?.dataset).toBe(source.kind)
      expect(layer?.ready).not.toBe(false)
    }
    const padus = registry.layers.find(item => item.id === 'us-public-land')
    expect(padus?.service?.dataset).toBe('padus')
    expect(padus?.state).toContain('NE')
    expect(padus?.state).toContain('AZ')
    expect(padus?.state?.split(',')).not.toContain('ID')
  })
})

describe('fifty-state catalog', () => {
  it('publishes all 50 states in the US region and keeps deep links two-letter', () => {
    expect(catalog.states).toHaveLength(50)
    expect(statesInRegion(catalog, 'US')).toHaveLength(50)
    expect(catalog.states.every(state => state.ready && state.region === 'US')).toBe(true)
    expect(parseStateQuery('?state=ne')).toBe('NE')
    expect(parseStateQuery('?state=tx')).toBe('TX')
    expect(parseStateQuery('?state=wi')).toBe('WI')
    expect(catalog.states.find(state => state.id === 'NE')?.name).toBe('Nebraska')
    expect(catalog.states.find(state => state.id === 'TX')?.name).toBe('Texas')
    expect(catalog.states.find(state => state.id === 'WI')?.name).toBe('Wisconsin')
  })
})
