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
    expect(liveSourcesForStates(['NE']).map(source => source.id).sort()).toEqual(['ne-parcels', 'ne-wells'])
    expect(liveSourcesForStates(['TX']).map(source => source.id)).toEqual(['tx-wells'])
    expect(liveSourcesForStates(['KS']).map(source => source.id)).toEqual(['ks-pods'])
    expect(liveSourcesForStates(['ID', 'CO'])).toEqual([])
    expect(liveSourcesForStates(['SD', 'MI', 'FL'])).toEqual([])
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
    expect(stateFeedNote('SD', registry.layers)).toBe(STATE_FEED_COMING_SOON)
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
