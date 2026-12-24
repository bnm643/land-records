import { describe, expect, it } from 'vitest'
import { selectLayersForPoint } from '../src/catalog'
import { isLiveQueryable, normalizeLiveProperties, queryLiveLayer } from '../src/live'
import { findLayer } from '../src/catalog'

describe('live state services', () => {
  it('selects live parcel and water layers for Great Plains and western points', () => {
    const texas = selectLayersForPoint({ lon: -97.74, lat: 30.27, layers: ['tx-wells', 'tx-basins'] })
    expect(texas.queried.map(layer => layer.id).sort()).toEqual(['tx-basins', 'tx-wells'])

    const reno = selectLayersForPoint({ lon: -119.81, lat: 39.53, layers: ['nv-parcels'] })
    expect(reno.queried.map(layer => layer.id)).toEqual(['nv-parcels'])

    const helena = selectLayersForPoint({ lon: -112.02, lat: 46.59, layers: ['mt-parcels'] })
    expect(helena.queried.map(layer => layer.id)).toEqual(['mt-parcels'])
    const provo = selectLayersForPoint({ lon: -111.66, lat: 40.23, layers: ['ut-parcels'] })
    expect(provo.queried.map(layer => layer.id)).toEqual(['ut-parcels'])
    const casper = selectLayersForPoint({ lon: -106.32, lat: 42.85, layers: ['wy-parcels'] })
    expect(casper.queried.map(layer => layer.id)).toEqual(['wy-parcels'])

    const pierre = selectLayersForPoint({ lon: -100.35, lat: 44.37, layers: ['sd-pods', 'sd-wells'] })
    expect(pierre.queried.map(layer => layer.id).sort()).toEqual(['sd-pods', 'sd-wells'])

    const desMoines = selectLayersForPoint({ lon: -93.62, lat: 41.59, layers: ['ia-wells', 'ia-afo', 'mn-districts'] })
    expect(desMoines.queried.map(layer => layer.id).sort()).toEqual(['ia-afo', 'ia-wells'])

    const canton = selectLayersForPoint({ lon: -81.38, lat: 40.8, layers: ['oh-oilgas', 'oh-parcels'] })
    expect(canton.queried.map(layer => layer.id).sort()).toEqual(['oh-oilgas', 'oh-parcels'])
  })

  it('normalizes live attributes and drops mailing fields', () => {
    expect(normalizeLiveProperties('nv-parcels', {
      APN: '1309202',
      OwnerName: 'Example Owner',
      Acres: 0.13,
      County: 'Washoe',
      MailAddress: 'PO Box 9',
    })).toMatchObject({ pid: '1309202', o: 'Example Owner', cty: 'Washoe' })
    expect(JSON.stringify(normalizeLiveProperties('nv-parcels', { APN: '1', MailAddress: 'PO Box 9' }))).not.toContain('PO Box')
    expect(normalizeLiveProperties('sd-pods', {
      permit: '135-3',
      name: 'CITY OF PIERRE',
      status: 'LICENSE',
      use_: 'MUNICIPAL',
      priority: '1955-11-22',
      source: 'GROUNDWATER',
      cfs: 1.28,
    })).toMatchObject({ wr: '135-3', o: 'CITY OF PIERRE', src: 'GROUNDWATER', pd: '1955-11-22' })
    expect(isLiveQueryable(findLayer('sd-pods')!)).toBe(true)
    expect(isLiveQueryable(findLayer('ia-wells')!)).toBe(true)
    expect(isLiveQueryable(findLayer('mn-feedlots')!)).toBe(true)
    expect(isLiveQueryable(findLayer('oh-oilgas')!)).toBe(true)
    expect(isLiveQueryable(findLayer('ia-hunt')!)).toBe(false)
    expect(isLiveQueryable(findLayer('tx-oilgas')!)).toBe(true)
    expect(normalizeLiveProperties('ks-oilgas', {
      API_NUMBER: '15-007-21448',
      WELL_NAME: '1',
      LEASE_NAME: 'Rucker',
      OPERATOR_NAME: 'Example Operator',
      STATUS2: 'Oil',
      COUNTY: 'Barber',
    })).toMatchObject({ api: '15-007-21448', op: 'Example Operator', cty: 'Barber' })
    expect(isLiveQueryable(findLayer('us-public-land')!)).toBe(false)
    expect(normalizeLiveProperties('ia-afo', {
      progid: 'AFO-1',
      facName: 'Example Farm',
      countyName: 'Story',
      AnimalUnit: 800,
      LocAddress: '1 Main',
    })).toMatchObject({ id: 'AFO-1', name: 'Example Farm', au: '800' })
    expect(JSON.stringify(normalizeLiveProperties('ia-afo', { progid: 'AFO-1', LocAddress: '1 Main' }))).not.toContain('1 Main')
    expect(isLiveQueryable(findLayer('fl-parcels')!)).toBe(true)
    expect(isLiveQueryable(findLayer('la-ogwells')!)).toBe(true)
    expect(isLiveQueryable(findLayer('fl-springs')!)).toBe(true)
    expect(isLiveQueryable(findLayer('us-public-land')!)).toBe(false)
    expect(normalizeLiveProperties('fl-parcels', {
      PARCEL_ID: '07702-000-000',
      OWN_NAME: 'Example Owner',
      OWN_ADDR1: 'PO Box 9',
    })).toMatchObject({ pid: '07702-000-000', o: 'Example Owner' })
    expect(JSON.stringify(normalizeLiveProperties('fl-parcels', { PARCEL_ID: '1', OWN_ADDR1: 'PO Box 9' }))).not.toContain('PO Box')
    expect(normalizeLiveProperties('la-ogwells', {
      API_NUM: '17017884600000',
      WELL_NAME: 'Example Well',
      PARISH_NAME: 'CADDO',
      WELL_STATUS_CODE: '09',
    })).toMatchObject({ id: '17017884600000', name: 'Example Well', cty: 'CADDO' })
  })

  it('queries a live service and keeps features inside the radius', async () => {
    const layer = findLayer('sd-pods')!
    const result = await queryLiveLayer(layer, -100.35, 44.37, 400, async () => new Response(JSON.stringify({
      features: [{
        attributes: { permit: '135-3', name: 'CITY OF PIERRE', status: 'LICENSE', source: 'GROUNDWATER', priority: '1955-11-22' },
        geometry: { x: -100.35, y: 44.37 },
      }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    expect(result.error).toBeUndefined()
    expect(result.features[0]?.properties).toMatchObject({ wr: '135-3', o: 'CITY OF PIERRE' })
  })
})
