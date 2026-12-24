import { describe, expect, it } from 'vitest'
import {
  echoHasActiveViolations,
  echoRestQueryId,
  lookupEnvironmentalRisk,
  parseBrownfieldSites,
  parseEchoFacilities,
  parseEchoRestFacilities,
  parseSuperfundSites,
} from '../src/environmentalRisk'

const GALLATIN = { lat: 45.6770, lon: -111.0429 }

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('environmental risk parsers', () => {
  it('reads Superfund NPL features and prefers the SEMS program id', () => {
    const rows = parseSuperfundSites({
      features: [
        {
          attributes: {
            PRIMARY_NAME: 'Far Example Site',
            REGISTRY_ID: '110000000099',
            PGM_SYS_ID: 'MTD000000099',
            INTEREST_TYPE: 'SUPERFUND NPL',
            ACTIVE_STATUS: 'Currently on the Final NPL',
            LATITUDE83: 45.69,
            LONGITUDE83: -111.04,
          },
          geometry: { x: -111.04, y: 45.69 },
        },
        {
          attributes: {
            PRIMARY_NAME: 'Near Example Site',
            REGISTRY_ID: '110000000010',
            PGM_SYS_ID: '',
            INTEREST_TYPE: 'SUPERFUND NPL',
            ACTIVE_STATUS: 'Currently on the Final NPL',
          },
          geometry: { x: -111.043, y: 45.678 },
        },
      ],
    }, GALLATIN.lon, GALLATIN.lat)

    expect(rows).toHaveLength(2)
    expect(rows[0].name).toBe('Near Example Site')
    expect(rows[0].epaId).toBe('110000000010')
    expect(rows[1].epaId).toBe('MTD000000099')
    expect(rows[0].nplStatus).toContain('NPL')
    expect(rows[0].distanceMiles).toBeLessThan(rows[1].distanceMiles ?? 99)
  })

  it('reads brownfield ACRES features', () => {
    const rows = parseBrownfieldSites({
      features: [{
        attributes: { PRIMARY_NAME: 'Example Mill Yard', REGISTRY_ID: '110000000020', PGM_SYS_ID: 'BF20' },
        geometry: { x: -111.04, y: 45.68 },
      }],
    }, GALLATIN.lon, GALLATIN.lat)
    expect(rows[0]).toMatchObject({ name: 'Example Mill Yard', id: '110000000020' })
    expect(rows[0].distanceMiles).toBeGreaterThan(0)
  })

  it('marks ECHO facilities with current violations', () => {
    expect(echoHasActiveViolations({ FAC_CURR_SNC_FLG: 'Y', FAC_QTRS_IN_NC: 0, FAC_CURR_COMPLIANCE_STATUS: 'No Violation Identified' })).toBe(true)
    expect(echoHasActiveViolations({ FAC_CURR_SNC_FLG: 'N', FAC_QTRS_IN_NC: 3, FAC_CURR_COMPLIANCE_STATUS: 'No Violation Identified' })).toBe(true)
    expect(echoHasActiveViolations({ FAC_CURR_SNC_FLG: 'N', FAC_QTRS_IN_NC: 0, FAC_CURR_COMPLIANCE_STATUS: 'Violation Identified' })).toBe(true)
    expect(echoHasActiveViolations({ FAC_CURR_SNC_FLG: 'N', FAC_QTRS_IN_NC: 0, FAC_CURR_COMPLIANCE_STATUS: 'No Violation Identified' })).toBe(false)

    const rows = parseEchoFacilities({
      features: [{
        attributes: {
          FAC_NAME: 'Example Plant',
          REGISTRY_ID: '110000000030',
          FAC_QTRS_IN_NC: 4,
          FAC_CURR_SNC_FLG: 'Y',
          FAC_CURR_COMPLIANCE_STATUS: 'Significant Violation',
          FAC_LAT: 45.677,
          FAC_LONG: -111.043,
        },
        geometry: { x: -111.043, y: 45.677 },
      }],
    }, GALLATIN.lon, GALLATIN.lat)
    expect(rows[0]).toMatchObject({
      name: 'Example Plant',
      registryId: '110000000030',
      activeViolations: true,
      quartersInNoncompliance: 4,
    })
  })

  it('reads ECHO REST facility pages and query ids', () => {
    expect(echoRestQueryId({ Results: { QueryID: '4411' } })).toBe('4411')
    const rows = parseEchoRestFacilities({
      Results: {
        Facilities: [{
          FacName: 'Example REST Facility',
          RegistryID: '110000000040',
          FacQtrsWithNC: '1',
          FacSNCFlg: 'N',
          FacCurrComplianceStatus: 'Violation Identified',
          FacLat: '45.676',
          FacLong: '-111.041',
        }],
      },
    }, GALLATIN.lon, GALLATIN.lat)
    expect(rows[0]).toMatchObject({
      name: 'Example REST Facility',
      registryId: '110000000040',
      activeViolations: true,
      quartersInNoncompliance: 1,
    })
  })

  it('drops sites outside the due-diligence radius', () => {
    const rows = parseSuperfundSites({
      features: [{
        attributes: { PRIMARY_NAME: 'Distant Site', PGM_SYS_ID: 'COD999', INTEREST_TYPE: 'SUPERFUND NPL' },
        geometry: { x: -107.8762, y: 38.4783 },
      }],
    }, GALLATIN.lon, GALLATIN.lat)
    expect(rows).toEqual([])
  })
})

describe('lookupEnvironmentalRisk', () => {
  it('returns empty buckets when EPA sources have no nearby sites', async () => {
    const fetchImpl = (async () => jsonResponse({ features: [] })) as typeof fetch
    const section = await lookupEnvironmentalRisk(fetchImpl, GALLATIN.lon, GALLATIN.lat)
    expect(section.status).toBe('empty')
    expect(section.radiusMiles).toBe(2)
    expect(section.superfundSites).toEqual({ count: 0, nearest: [] })
    expect(section.brownfieldSites).toEqual({ count: 0, nearest: [] })
    expect(section.echoFacilities).toEqual({ count: 0, nearest: [] })
  })

  it('falls back to ECHO REST when GIS fails', async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('FRS_INTERESTS')) return jsonResponse({ features: [] })
      if (url.includes('ECHO/Facilities')) return new Response('nope', { status: 503 })
      if (url.includes('get_facilities')) return jsonResponse({ Results: { QueryID: '99', QueryRows: '1' } })
      if (url.includes('get_qid')) {
        return jsonResponse({
          Results: {
            Facilities: [{
              FacName: 'Example REST Facility',
              RegistryID: '110000000040',
              FacQtrsWithNC: '0',
              FacSNCFlg: 'N',
              FacCurrComplianceStatus: 'No Violation Identified',
              FacLat: '45.677',
              FacLong: '-111.043',
            }],
          },
        })
      }
      return new Response('not found', { status: 404 })
    }) as typeof fetch

    const section = await lookupEnvironmentalRisk(fetchImpl, GALLATIN.lon, GALLATIN.lat)
    expect(section.status).toBe('ok')
    expect(section.echoFacilities.nearest[0].name).toBe('Example REST Facility')
    expect(section.echoFacilities.nearest[0].activeViolations).toBe(false)
  })

  it('marks timeout when every EPA upstream times out', async () => {
    const fetchImpl = (async () => {
      const error = new Error('The operation was aborted due to timeout')
      error.name = 'TimeoutError'
      throw error
    }) as typeof fetch
    const section = await lookupEnvironmentalRisk(fetchImpl, GALLATIN.lon, GALLATIN.lat)
    expect(section.status).toBe('timeout')
    expect(section.error).toBeTruthy()
  })
})
