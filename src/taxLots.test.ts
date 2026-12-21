import { describe, expect, it } from 'vitest'
import {
  parseTaxLot,
  taxLotCoverageNote,
  taxLotFromPayload,
  taxLotPointUrl,
  taxLotRows,
  taxLotSource,
  taxLotsToGeoJSON,
  taxLotViewUrl,
} from './taxLots'

describe('tax lots', () => {
  it('covers open statewide feeds and labels the gaps', () => {
    expect(taxLotSource('MT').coverage).toBe('attributes')
    expect(taxLotSource('UT').coverage).toBe('attributes')
    expect(taxLotSource('WA').coverage).toBe('attributes')
    expect(taxLotSource('WY').coverage).toBe('attributes')
    expect(taxLotSource('ID').coverage).toBe('county-gated')
    expect(taxLotSource('CO').coverage).toBe('county-gated')
    expect(taxLotSource('OR').coverage).toBe('county-gated')
    expect(taxLotSource('AZ').coverage).toBe('geometry')
    expect(taxLotSource('NV').coverage).toBe('attributes')
    expect(taxLotSource('NV').queryUrl).toContain('Statewide_Parcels')
    expect(taxLotSource('NM').queryUrl).toBeNull()
    expect(taxLotSource('CA').coverage).toBe('geometry')
    expect(taxLotSource('CA').queryUrl).toContain('i15_Parcels_Assessor_Lightbox')
    expect(taxLotSource('WI').coverage).toBe('attributes')
    expect(taxLotSource('WI').queryUrl).toContain('Wisconsin_Statewide_Parcels')
    expect(taxLotSource('NE').queryUrl).toContain('StatewideParcelsExternal')
    expect(taxLotSource('SD').coverage).toBe('none')
    expect(taxLotSource('MA').coverage).toBe('attributes')
    expect(taxLotSource('MA').queryUrl).toContain('Massachusetts_Property_Tax_Parcels')
    expect(taxLotSource('DE').coverage).toBe('geometry')
    expect(taxLotSource('ME').coverage).toBe('county-gated')
    expect(taxLotSource('RI').coverage).toBe('none')
    expect(taxLotCoverageNote('SD')).toContain('Federal layers active')
    expect(taxLotCoverageNote('OR')).toContain('MapTaxlot')
    expect(taxLotCoverageNote('NV')).toContain('Department of Transportation')
  })

  it('reads Montana assessor values and drops mailing fields', () => {
    const record = parseTaxLot('MT', {
      PARCELID: '0607981242170000',
      OwnerName: 'Example Ranch LLC',
      TotalAcres: 160.4,
      TotalLandValue: 42000,
      TotalBuildingValue: 18000,
      TotalValue: 60000,
      PropType: 'Agricultural',
      CountyName: 'Gallatin',
      AddressLine1: '100 Farm Rd',
      OwnerAddress1: 'PO Box 1',
      OwnerCity: 'Bozeman',
    })
    expect(record).toMatchObject({
      pid: '0607981242170000',
      owner: 'Example Ranch LLC',
      acres: '160.4',
      landValue: '$42,000',
      improvementValue: '$18,000',
      assessedValue: '$60,000',
      taxClass: 'Agricultural',
      situs: '100 Farm Rd',
    })
    expect(JSON.stringify(record)).not.toContain('PO Box')
    expect(taxLotRows(record!).map(row => row.label)).toEqual([
      'Parcel ID', 'Owner', 'Acres', 'Land value', 'Improvement value', 'Assessed value', 'Tax class', 'Situs', 'County',
    ])
  })

  it('keeps Oregon MapTaxlot and situs, and does not invent an owner or value', () => {
    const record = parseTaxLot('OR', {
      maptaxlot: '171203C000100',
      taxlot_acre: 12.5,
      county_name: 'Deschutes',
      site_address: '1 Canal Rd',
      owner_address: 'PO Box 9',
    })
    expect(record?.pid).toBe('171203C000100')
    expect(record?.owner).toBe('')
    expect(record?.assessedValue).toBe('')
    expect(record?.situs).toBe('1 Canal Rd')
    expect(JSON.stringify(record)).not.toContain('PO Box')
  })

  it('labels Arizona as geometry and parcel number', () => {
    const record = parseTaxLot('AZ', { AZ_APN: '12345678', AZ_Address: '10 Main', AZ_PlaceName: 'Phoenix' })
    expect(record?.pid).toBe('12345678')
    expect(record?.owner).toBe('')
    expect(record?.note).toContain('geometry and parcel number')
  })

  it('builds view and point queries only where a service exists', () => {
    expect(taxLotViewUrl('MT', -111.1, 45.6, -111.0, 45.7)).toContain('msdi_cadastral_map_v1')
    expect(taxLotPointUrl('WA', -120.5, 47.2)).toContain('Current_Parcels')
    expect(taxLotPointUrl('NV', -117, 39)).toContain('Statewide_Parcels')
    expect(taxLotPointUrl('CA', -121.5, 38.6)).toContain('i15_Parcels_Assessor_Lightbox')
  })

  it('turns an Esri payload into GeoJSON tax lots', () => {
    const collection = taxLotsToGeoJSON('WY', {
      features: [{
        attributes: { parcelnb: '123', ownername1: 'Public Owner', landgrossa: 40, assessedva: 9000, mailaddres: 'hidden' },
        geometry: { rings: [[[-104.8, 41.1], [-104.7, 41.1], [-104.7, 41.2], [-104.8, 41.1]]] },
      }],
    })
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0].properties).toMatchObject({ pid: '123', o: 'Public Owner' })
    expect(JSON.stringify(collection)).not.toContain('hidden')
    expect(taxLotFromPayload('WY', {
      features: [{ attributes: { parcelnb: '123', assessedva: 9000 } }],
    })?.pid).toBe('123')
  })
})
