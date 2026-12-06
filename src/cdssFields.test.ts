import { describe, expect, it } from 'vitest'
import {
  decodeUses,
  diversionGroupKey,
  mapDiversionGroup,
  mapParcelProps,
  mapWell,
  parcelStructureIds,
  parcelWellIds,
} from '../scripts/etl/cdss_fields.mjs'

const ditch = {
  wdid: '0100500',
  structureName: 'SOUTH FORK DITCH',
  structureType: 'Ditch',
  waterSource: 'SOUTH FORK',
  division: 1,
  waterDistrict: 1,
  latitude: 40.4,
  longitude: -104.53,
  appropriationDate: '1884-02-21',
  adjudicationDate: '1895-11-21',
  adminNumber: 12470,
  associatedCaseNumbers: '16CW3196, 02CW0404',
  decreedUses: '134789ACR',
  netAbsolute: 23,
  netConditional: 0,
  decreedUnits: 'C',
  moreInformation: 'https://dwr.state.co.us/Tools/WaterRights/NetAmounts/1',
  waterRightNetAmtNum: 1,
}

describe('Colorado field mapping', () => {
  it('decodes CDSS use codes into the shared use label', () => {
    expect(decodeUses('1')).toBe('Irrigation')
    expect(decodeUses('0')).toBe('Storage')
    expect(decodeUses('134789ACR')).toBe(
      'Irrigation, Commercial, Industrial, Fire, Domestic, Stock, Augmentation, Change of use return flow, Recharge',
    )
    expect(decodeUses('')).toBe('')
  })

  it('keeps cfs and acre-feet together on one diversion and uses the structure name', () => {
    const volume = {
      ...ditch,
      decreedUnits: 'A',
      netAbsolute: 500.5,
      netConditional: 12,
      waterRightNetAmtNum: 2,
      moreInformation: 'https://dwr.state.co.us/Tools/WaterRights/NetAmounts/2',
    }
    expect(diversionGroupKey(ditch)).toBe(diversionGroupKey(volume))
    const feature = mapDiversionGroup([ditch, volume])
    expect(feature?.geometry.coordinates).toEqual([-104.53, 40.4])
    expect(feature?.properties).toMatchObject({
      wr: '16CW3196, 02CW0404',
      o: 'SOUTH FORK DITCH',
      pd: '1884-02-21',
      y: 1884,
      cfs: 23,
      af: 500.5,
      st: 'Absolute',
      src: 'SOUTH FORK',
      b: 1,
      div: 1,
      sid: '0100500',
      doc: 'https://dwr.state.co.us/Tools/WaterRights/NetAmounts/1',
    })
    expect(feature?.properties.u).toContain('Irrigation')
    expect(JSON.stringify(feature)).not.toMatch(/contact/i)
  })

  it('links a groundwater-only parcel to its well permit and leaves an empty parcel unmarked', () => {
    expect(parcelWellIds({
      GW_TYPE1: 'PERMIT',
      GW_ID1: '339016',
      GW_TYPE2: 'RECEIPT',
      GW_ID2: '000123',
      GW_TYPE3: 'WDID',
      GW_ID3: '6401234',
    })).toEqual(['339016'])
    expect(mapParcelProps({
      GW_TYPE1: 'PERMIT',
      GW_ID1: '339016-',
      ACRES: 4,
      CROP_TYPE: 'GRASS',
    })).toMatchObject({ wid: '339016', ac: 4, u: 'GRASS' })
    expect(mapParcelProps({ GW_TYPE1: 'PERMIT', GW_ID1: '339016' }).wrs).toBeUndefined()
    expect(mapParcelProps({
      SW_WDID1: '0100500',
      GW_TYPE1: 'PERMIT',
      GW_ID1: '339016',
    }).wid).toBeUndefined()
    const empty = mapParcelProps({ ACRES: 3, CROP_TYPE: 'CORN' })
    expect(empty.wrs).toBeUndefined()
    expect(empty.wid).toBeUndefined()
  })

  it('prefers the appropriation date and ignores a year-0001 adjudication', () => {
    const feature = mapDiversionGroup([{
      ...ditch,
      appropriationDate: '1884-02-21',
      adjudicationDate: '0001-01-01',
    }])
    expect(feature?.properties.pd).toBe('1884-02-21')
    expect(feature?.properties.y).toBe(1884)
  })

  it('marks a conditional rate and a groundwater structure', () => {
    const feature = mapDiversionGroup([{
      ...ditch,
      structureType: 'Well',
      waterSource: 'LOST CREEK',
      netAbsolute: 0,
      netConditional: 1.25,
      decreedUnits: 'C',
      associatedCaseNumbers: '',
      decreedUses: '8',
    }])
    expect(feature?.properties.cfs).toBe(1.25)
    expect(feature?.properties.af).toBeUndefined()
    expect(feature?.properties.st).toBe('Conditional')
    expect(feature?.properties.src).toBe('Groundwater — LOST CREEK')
    expect(feature?.properties.u).toBe('Domestic')
    expect(feature?.properties.wr).toBeUndefined()
  })

  it('drops a net amount that has no Colorado coordinate', () => {
    expect(mapDiversionGroup([{ ...ditch, latitude: null, longitude: null }])).toBeNull()
    expect(mapDiversionGroup([{ ...ditch, latitude: 45, longitude: -116 }])).toBeNull()
  })

  it('maps a well permit without copying a contact name', () => {
    const feature = mapWell({
      receipt: '00000008',
      permit: '339016-',
      permitCurrentStatusDescr: 'Permit issued',
      contactName: 'SHOULD NOT APPEAR',
      division: 1,
      waterDistrict: 6,
      county: 'BOULDER',
      latitude: 39.95,
      longitude: -105.57,
      associatedUses: 'Domestic',
      depthTotal: 320,
      staticWaterLevel: 40.5,
      pumpTestYield: 15,
      wdid: '0601234',
      moreInformation: 'https://dwr.state.co.us/Tools/WellPermits/00000008',
      datePermitIssued: '2025-05-21',
    })
    expect(feature?.properties).toMatchObject({
      id: '339016',
      y: 2025,
      st: 'Permit issued',
      use: 'Domestic',
      cty: 'BOULDER',
      dep: 320,
      swl: 40.5,
      gpm: 15,
      b: 6,
      div: 1,
      sid: '0601234',
      doc: 'https://dwr.state.co.us/Tools/WellPermits/00000008',
    })
    expect(feature?.properties.o).toBeUndefined()
    expect(JSON.stringify(feature)).not.toContain('SHOULD NOT APPEAR')
  })

  it('joins an irrigated parcel to surface and groundwater structure ids', () => {
    const ids = parcelStructureIds({
      SW_WDID1: '0100500',
      SW_WDID2: '0',
      GW_TYPE1: 'WDID',
      GW_ID1: '6401234',
      GW_TYPE2: 'RECEIPT',
      GW_ID2: '000123',
    })
    expect(ids).toEqual(['0100500', '6401234'])
    expect(mapParcelProps({
      SW_WDID1: '0100500',
      CROP_TYPE: 'GRASS',
      ACRES: 12.5,
      DIV: 1,
      DISTRICT: 1,
      _a: 0.051,
    })).toMatchObject({
      sid: '0100500',
      wrs: '0100500',
      u: 'GRASS',
      ac: 12.5,
      div: 1,
      b: 1,
      a: 0.051,
      doc: 'https://dwr.state.co.us/Tools/Structures/0100500',
    })
  })
})
