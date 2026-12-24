import { describe, expect, it } from 'vitest'
import {
  parseAsrTowers,
  parseBroadband,
  parseMineralLeases,
  parseNearestSubstation,
  parseNearestTransmission,
} from '../src/energyConnectivity'

const GALLATIN = { lon: -111.0429, lat: 45.6770 }

describe('energy and connectivity parsers', () => {
  it('picks the nearest named substation with voltage and miles', () => {
    const rows = parseNearestSubstation({
      features: [
        { attributes: { NAME: 'Far Substation', MAX_VOLT: 69 }, geometry: { x: -111.20, y: 45.80 } },
        { attributes: { NAME: 'Bozeman Substation', MAX_VOLT: 161 }, geometry: { x: -111.05, y: 45.68 } },
      ],
    }, GALLATIN.lon, GALLATIN.lat)
    expect(rows).toHaveLength(1)
    expect(rows[0].name).toBe('Bozeman Substation')
    expect(rows[0].voltageKv).toBe(161)
    expect(rows[0].distanceMiles).toBeGreaterThan(0)
    expect(rows[0].distanceMiles).toBeLessThan(2)
  })

  it('reads transmission voltage, owner, and distance from the published line', () => {
    const rows = parseNearestTransmission({
      features: [{
        attributes: { VOLTAGE: 115, OWNER: 'NorthWestern Energy' },
        geometry: { paths: [[[-111.05, 45.67], [-111.03, 45.68]]] },
      }],
    }, GALLATIN.lon, GALLATIN.lat)
    expect(rows[0]).toMatchObject({ voltageKv: 115, owner: 'NorthWestern Energy' })
    expect(rows[0].distanceMiles).toBeGreaterThanOrEqual(0)
  })

  it('keeps BLM lease serial and status', () => {
    expect(parseMineralLeases({
      features: [{ attributes: { CSE_NR: 'MTMT105454426', CSE_DISP: 'Authorized', BLM_PROD: 'O&G LEASE', RCRD_ACRS: 640 } }],
    })).toEqual([{ serial: 'MTMT105454426', status: 'Authorized', kind: 'O&G LEASE', acres: 640 }])
  })

  it('reads FCC ASR registration and height', () => {
    const rows = parseAsrTowers({
      features: [{ attributes: { ASR_NUM: 1032458, ASR_STRUCT_HEIGHT_M: 18.3 }, geometry: { x: -111.0356, y: 45.6792 } }],
    }, GALLATIN.lon, GALLATIN.lat)
    expect(rows[0]).toMatchObject({ registrationNumber: '1032458', heightMeters: 18.3 })
    expect(rows[0].distanceMiles).toBeGreaterThan(0)
  })

  it('summarizes broadband availability from the census block', () => {
    expect(parseBroadband({
      features: [{ attributes: { GEOID: '300310011022026', CountyName: 'Gallatin County', StateAbbr: 'MT', TotalBSLs: 12, ServedBSLs: 12, UnderservedBSLs: 0, UnservedBSLs: 0 } }],
    })[0]).toMatchObject({ geoid: '300310011022026', served: 12, unserved: 0, county: 'Gallatin County' })
  })
})
