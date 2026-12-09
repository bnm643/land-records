import { describe, expect, it } from 'vitest'
import { isLandSource, landRecordRows, layerAsOf } from './landRecords'

describe('landRecordRows', () => {
  it('shows easement holder, purpose, acres, and year when present', () => {
    expect(landRecordRows('easements', {
      name: 'Valley farm',
      holder: 'State land agency',
      purpose: 'Open Space - Farm',
      ac: 1234.56,
      y: 1998,
    })).toEqual([
      { label: 'Name', value: 'Valley farm' },
      { label: 'Holder', value: 'State land agency' },
      { label: 'Purpose', value: 'Open Space - Farm' },
      { label: 'Acres', value: '1,234.6' },
      { label: 'Year', value: '1998' },
    ])
  })

  it('omits unknown or empty easement fields', () => {
    expect(landRecordRows('easements', {
      holder: 'State land agency',
      purpose: 'Unknown',
      ac: 0,
      y: '',
      name: ' ',
    })).toEqual([{ label: 'Holder', value: 'State land agency' }])
  })

  it('shows public-land manager name and type', () => {
    expect(landRecordRows('publicland', {
      unit: 'Example field office',
      mname: 'Bureau of Land Management',
      mtype: 'Federal',
      oname: 'Bureau of Land Management',
      ac: 50000,
    })).toEqual([
      { label: 'Unit', value: 'Example field office' },
      { label: 'Manager', value: 'Bureau of Land Management' },
      { label: 'Manager type', value: 'Federal' },
      { label: 'Owner', value: 'Bureau of Land Management' },
      { label: 'Acres', value: '50,000' },
    ])
  })

  it('shows grazing allotment name and number', () => {
    expect(landRecordRows('grazing', {
      name: 'Example allotment',
      num: 'ID01234',
      ac: 640,
    })).toEqual([
      { label: 'Allotment', value: 'Example allotment' },
      { label: 'Number', value: 'ID01234' },
      { label: 'Acres', value: '640' },
    ])
  })

  it('shows a parcel the way a property popup does', () => {
    expect(landRecordRows('parcels', {
      o: 'Example Owner',
      ac: 12.4,
      pid: '00-00-000-001',
      cty: 'Salt Lake',
      phone: '801-555-0100',
      email: 'person@example.com',
    })).toEqual([
      { label: 'Owner', value: 'Example Owner' },
      { label: 'Acres', value: '12.4' },
      { label: 'Parcel ID', value: '00-00-000-001' },
      { label: 'County', value: 'Salt Lake' },
    ])
  })

  it('shows a parcel source when the tile has one, and still drops contact fields', () => {
    expect(landRecordRows('parcels', {
      o: 'Example Owner',
      pid: 'RP001',
      ac: 40.2,
      cty: 'Jefferson',
      src: 'Jefferson County',
      mail: '1 Main St',
      phone: '208-555-0100',
      email: 'person@example.com',
    })).toEqual([
      { label: 'Owner', value: 'Example Owner' },
      { label: 'Acres', value: '40.2' },
      { label: 'Parcel ID', value: 'RP001' },
      { label: 'County', value: 'Jefferson' },
      { label: 'Source', value: 'Jefferson County' },
    ])
  })

  it('omits a parcel owner when the source has none', () => {
    expect(landRecordRows('parcels', { pid: '00-00-000-001', cty: 'Salt Lake', ac: 0 })).toEqual([
      { label: 'Parcel ID', value: '00-00-000-001' },
      { label: 'County', value: 'Salt Lake' },
    ])
  })

  it('ignores layers that are not land records', () => {
    expect(landRecordRows('pou', { holder: 'State land agency' })).toEqual([])
    expect(isLandSource('easements')).toBe(true)
    expect(isLandSource('pods')).toBe(false)
  })
})

describe('layerAsOf', () => {
  it('pairs the attribution with the dataset date', () => {
    expect(layerAsOf({
      attribution: 'National Conservation Easement Database',
      fetched: '2022-05-31',
    })).toBe('National Conservation Easement Database, as of 2022-05-31.')
    expect(layerAsOf({ attribution: 'Bureau of Land Management' })).toBe('Bureau of Land Management.')
  })
})
