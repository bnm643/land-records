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
    expect(liveSourcesForStates(['TX']).map(source => source.id)).toEqual(['tx-wells'])
    expect(liveSourcesForStates(['KS']).map(source => source.id).sort()).toEqual(['ks-pods', 'ks-wells'])
    expect(liveSourcesForStates(['NV']).map(source => source.id)).toEqual(['nv-parcels'])
    expect(liveSourcesForStates(['AZ']).map(source => source.id)).toEqual(['az-parcels'])
    expect(liveSourcesForStates(['CA']).map(source => source.id)).toEqual(['ca-parcels'])
    expect(liveSourcesForStates(['SD']).map(source => source.id).sort()).toEqual(['sd-pods', 'sd-wells'])
    expect(liveSourcesForStates(['ID', 'CO'])).toEqual([])
    expect(liveSourcesForStates(['MI', 'FL'])).toEqual([])
    expect(liveParcelSource('WI')?.queryUrl).toContain('Wisconsin_Statewide_Parcels')
    expect(liveViewUrl(liveParcelSource('WI')!, -89.42, 43.06, -89.38, 43.09)).toContain('resultRecordCount=800')
    expect(liveViewUrl(LIVE_SOURCES.find(source => source.id === 'oh-parcels')!, -83.01, 39.95, -82.99, 39.97)).not.toContain('resultRecordCount')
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

    const nePods = LIVE_SOURCES.find(source => source.id === 'ne-pods')!
    expect(livePointsToGeoJSON(nePods, {
      features: [{
        attributes: { ApplicationNumber: 'A-1', RightId: '99', RightStatus: 'Active', SourceName: 'Platte River', CountyName: 'Lancaster', GallonsPerMinute: 200 },
        geometry: { x: -96.7, y: 40.81 },
      }],
    }).features[0]?.properties).toMatchObject({ wr: 'A-1', src: 'Platte River', cty: 'Lancaster' })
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
    expect(stateFeedNote('FL', registry.layers)).toBe(STATE_FEED_COMING_SOON)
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
