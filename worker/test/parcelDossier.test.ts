import { describe, expect, it } from 'vitest'
import { handleRequest } from '../src/index'
import {
  parseDams,
  parseFloodZones,
  parseHubzones,
  parseIraCoal,
  parseOpportunityZones,
  parseSoilText,
  parseSsurgoRecords,
  parseWetlands,
  ssurgoMapUnitQuery,
} from '../src/national'
import { parseParcelDossierParams, runParcelDossier } from '../src/parcelDossier'
import { encodePayment, mockFacilitator, TEST_ENV } from './helpers'

const MONTROSE = { lat: 38.4783, lon: -107.8762 }

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function dossierFetch(options?: { timeoutHost?: string; failHost?: string }): typeof fetch {
  const facilitator = mockFacilitator()
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.includes('facilitator.test')) return facilitator(input, init)
    if (options?.timeoutHost && url.includes(options.timeoutHost)) {
      const error = new Error('The operation was aborted due to timeout')
      error.name = 'TimeoutError'
      throw error
    }
    if (options?.failHost && url.includes(options.failHost)) {
      return new Response('nope', { status: 503 })
    }
    if (url.includes('NFHL/MapServer/identify')) {
      return jsonResponse({ results: [{ attributes: { FLD_ZONE: 'AE', ZONE_SUBTY: 'FLOODWAY', FLD_AR_ID: '08001C_1' } }] })
    }
    if (url.includes('Tabular/post.rest')) {
      const payload = JSON.parse(String(init?.body || '{}')) as { query?: string }
      const query = payload.query || ''
      if (/cointerp/i.test(query)) {
        return jsonResponse({
          Table: [
            ['cokey', 'mukey', 'comppct_r', 'mrulename', 'interphr', 'interphrc'],
            ['9001', '123456', '100', 'NCCPI - National Commodity Crop Productivity Index (Ver 3.0)', '0.42', 'High inherent productivity'],
            ['9001', '123456', '100', 'NCCPI - National Commodity Crop Productivity Index (Ver 3.0)', '0.38', 'Corn'],
            ['9001', '123456', '100', 'NCCPI - National Commodity Crop Productivity Index (Ver 3.0)', '0.45', 'Small grains'],
          ],
        })
      }
      if (/FROM component/i.test(query)) {
        return jsonResponse({
          Table: [
            ['cokey', 'mukey', 'comppct_r', 'nirrcapcl', 'irrcapcl', 'nirrcapscl', 'irrcapscl', 'drainagecl', 'hydgrp'],
            ['9001', '123456', '100', '3', '3', 'e', 'e', 'Well drained', 'B'],
          ],
        })
      }
      return jsonResponse({
        Table: [
          ['mukey', 'musym', 'muname', 'farmlndcl', 'drclassdcd', 'hydgrpdcd', 'hydclprs', 'niccdcd', 'iccdcd'],
          ['123456', 'ExA', 'Example loam', 'Farmland of statewide importance', 'Well drained', 'B', '0', '3', '3'],
        ],
      })
    }
    if (url.includes('Wetlands/MapServer/identify')) {
      return jsonResponse({ results: [{ attributes: { WETLAND_TYPE: 'Freshwater Emergent Wetland', ATTRIBUTE: 'PEM1A', ACRES: 2.4 } }] })
    }
    if (url.includes('National_Inventory_of_Dams')) {
      return jsonResponse({
        features: [{ attributes: { NIDID: 'CO01234', NAME: 'Example Dam', STATE: 'Colorado', HAZARD_POTENTIAL: 'High', DAM_HEIGHT: '40', PRIMARY_DAM_TYPE: 'Earth', PRIMARY_OWNER_TYPE: 'Local Government', RIVER_OR_STREAM: 'Example Creek' } }],
      })
    }
    if (url.includes('Opportunity_Zones')) {
      return jsonResponse({ features: [{ attributes: { GEOID10: '08085964800', STATE_NAME: 'Colorado', COUNTY: 'Montrose County', TRACT: '964800', Rural: 'Yes' } }] })
    }
    if (url.includes('Coal_Closure_Energy_Communities')) {
      return jsonResponse({ features: [] })
    }
    if (url.includes('MSAs_NonMSAs_that_are_Energy_Communities')) {
      return jsonResponse({ features: [{ attributes: { geoid_cty_2020: '08085', county_name_2020: 'Montrose County', state_name: 'Colorado', ec_qual_status: 'Yes', msa_nmsa_label: 'Montrose County', label_ec: 'is an energy community' } }] })
    }
    if (url.includes('hubzone')) {
      return jsonResponse({ features: [{ properties: { tract_fips: '08085964800', county: 'Montrose', state: 'CO', current_status: 'Qualified' } }] })
    }
    if (url.includes('Electric_Substations')) {
      return jsonResponse({ features: [{ attributes: { NAME: 'Example Substation', MAX_VOLT: 115, STATUS: 'IN SERVICE', COUNTY: 'Montrose', STATE: 'CO', TYPE: 'SUBSTATION' }, geometry: { x: -107.87, y: 38.48 } }] })
    }
    if (url.includes('Transmission_Lines')) {
      return jsonResponse({ features: [{ attributes: { SUB_1: 'A', SUB_2: 'B', VOLTAGE: 115, OWNER: 'Example Utility', STATUS: 'IN SERVICE' } }] })
    }
    if (url.includes('Natural_Gas_Pipelines')) {
      return jsonResponse({ features: [{ attributes: { operator: 'Example Pipeline', status: 'Operating', typepipe: 'Interstate' } }] })
    }
    if (url.includes('Oil_and_Gas_Leases')) {
      return jsonResponse({ features: [{ attributes: { CSE_NR: 'COC012345', CSE_DISP: 'Authorized', BLM_PROD: 'O&G LEASE', RCRD_ACRS: 160 }, geometry: { rings: [[[-107.88, 38.47], [-107.87, 38.47], [-107.87, 38.48], [-107.88, 38.47]]] } }] })
    }
    if (url.includes('Mining_Claims_Not_Closed')) {
      return jsonResponse({ features: [] })
    }
    if (url.includes('Communication_Tower_Sites')) {
      return jsonResponse({ features: [{ attributes: { ASR_NUM: 1032458, ASR_STRUCT_HEIGHT_M: 18.3, SITE_TYPE: 'Registered structure (ASR)' }, geometry: { x: -107.87, y: 38.48 } }] })
    }
    if (url.includes('Cellular_Towers')) {
      return jsonResponse({ features: [{ attributes: { TowReg: 1032458, Callsign: 'KTEST', AllStruc: 18.3 }, geometry: { x: -107.871, y: 38.481 } }] })
    }
    if (url.includes('FCC_Broadband_Data_Collection')) {
      return jsonResponse({ features: [{ attributes: { GEOID: '080859648001000', CountyName: 'Montrose County', StateAbbr: 'CO', TotalBSLs: 12, ServedBSLs: 10, UnderservedBSLs: 1, UnservedBSLs: 1 } }] })
    }
    if (url.includes('FRS_INTERESTS/MapServer/22')) {
      return jsonResponse({
        features: [{
          attributes: {
            PRIMARY_NAME: 'Example Superfund Site',
            REGISTRY_ID: '110000000001',
            PGM_SYS_ID: 'COD000000001',
            INTEREST_TYPE: 'SUPERFUND NPL',
            ACTIVE_STATUS: 'Currently on the Final NPL',
            LATITUDE83: 38.49,
            LONGITUDE83: -107.87,
          },
          geometry: { x: -107.87, y: 38.49 },
        }],
      })
    }
    if (url.includes('FRS_INTERESTS/MapServer/0')) {
      return jsonResponse({
        features: [{
          attributes: {
            PRIMARY_NAME: 'Example Brownfield',
            REGISTRY_ID: '110000000002',
            PGM_SYS_ID: '110000000002',
            LATITUDE83: 38.476,
            LONGITUDE83: -107.872,
          },
          geometry: { x: -107.872, y: 38.476 },
        }],
      })
    }
    if (url.includes('ECHO/Facilities')) {
      return jsonResponse({
        features: [{
          attributes: {
            FAC_NAME: 'Example Facility',
            REGISTRY_ID: '110000000003',
            FAC_QTRS_IN_NC: 2,
            FAC_CURR_SNC_FLG: 'N',
            FAC_CURR_COMPLIANCE_STATUS: 'Violation Identified',
            FAC_LAT: 38.478,
            FAC_LONG: -107.878,
          },
          geometry: { x: -107.878, y: 38.478 },
        }],
      })
    }
    return new Response('not found', { status: 404 })
  }) as typeof fetch
}

describe('parcel dossier parsers', () => {
  it('reads flood, soil, wetland, dam, and incentive fixtures', () => {
    expect(parseFloodZones({ results: [{ attributes: { FLD_ZONE: 'X', ZONE_SUBTY: 'AREA OF MINIMAL FLOOD HAZARD', FLD_AR_ID: '1' } }] })[0].zone).toBe('X')
    expect(parseSoilText("muname = 'Urban land'\nmukey = '155784'")[0]).toMatchObject({ name: 'Urban land', key: '155784', mapUnitName: 'Urban land', mapUnitKey: '155784' })
    expect(ssurgoMapUnitQuery(-111.2, 45.72)).toContain("point(-111.2 45.72)")
    expect(parseSsurgoRecords(
      { Table: [['mukey', 'musym', 'muname', 'farmlndcl', 'drclassdcd', 'hydgrpdcd', 'hydclprs', 'niccdcd', 'iccdcd'], ['155467', '41A', 'Beaverell loam, 0 to 2 percent slopes', 'Farmland of local importance', 'Well drained', 'B', '0', '6', '4']] },
      { Table: [['cokey', 'mukey', 'comppct_r', 'nirrcapcl', 'irrcapcl', 'nirrcapscl', 'irrcapscl', 'drainagecl', 'hydgrp'], ['28824474', '155467', '90', '6', '4', 's', 's', 'Well drained', 'B'], ['28824472', '155467', '10', '3', '3', 'e', 'e', 'Well drained', 'B']] },
      { Table: [
        ['cokey', 'mukey', 'comppct_r', 'mrulename', 'interphr', 'interphrc'],
        ['28824474', '155467', '90', 'NCCPI - National Commodity Crop Productivity Index (Ver 3.0)', '0.139', 'Low inherent productivity'],
        ['28824474', '155467', '90', 'NCCPI - National Commodity Crop Productivity Index (Ver 3.0)', '0.006', 'Corn'],
        ['28824474', '155467', '90', 'NCCPI - National Commodity Crop Productivity Index (Ver 3.0)', '0.139', 'Small grains'],
        ['28824472', '155467', '10', 'NCCPI - National Commodity Crop Productivity Index (Ver 3.0)', '0.165', 'Low inherent productivity'],
        ['28824472', '155467', '10', 'NCCPI - National Commodity Crop Productivity Index (Ver 3.0)', '0.007', 'Corn'],
        ['28824472', '155467', '10', 'NCCPI - National Commodity Crop Productivity Index (Ver 3.0)', '0.165', 'Small grains'],
      ] },
    )[0]).toMatchObject({
      mapUnitKey: '155467',
      mapUnitSymbol: '41A',
      mapUnitName: 'Beaverell loam, 0 to 2 percent slopes',
      farmlandClass: 'Farmland of local importance',
      capabilityClass: '6s',
      nccpiOverall: 0.142,
      nccpiCorn: 0.006,
      nccpiSmallGrains: 0.142,
      drainageClass: 'Well drained',
      hydricRating: '0% hydric · group B',
      name: 'Beaverell loam, 0 to 2 percent slopes',
      key: '155467',
    })
    expect(parseSsurgoRecords({})).toEqual([])
    expect(parseWetlands({ results: [{ attributes: { WETLAND_TYPE: 'Riverine', ATTRIBUTE: 'R2UBH', ACRES: 1 } }] })[0].wetlandType).toBe('Riverine')
    expect(parseDams({ features: [{ attributes: { NIDID: 'MT03946', NAME: 'Example Dam', HAZARD_POTENTIAL: 'Low' } }] })[0].id).toBe('MT03946')
    expect(parseOpportunityZones({ features: [{ attributes: { GEOID10: '30031000100', STATE_NAME: 'Montana', TRACT: '000100' } }] })[0].program).toBe('opportunity-zone')
    expect(parseIraCoal({ features: [{ attributes: { geoid_tract_2020: '01003010100', county_name: 'Baldwin County', state_name: 'Alabama', label: 'adjoins a closure' } }] })[0].program).toBe('energy-community')
    expect(parseHubzones({ features: [{ properties: { tract_fips: '30031000100', county: 'Gallatin', state: 'MT' } }] }, 'Qualified census tract')[0].program).toBe('hubzone')
  })
})

describe('GET /v1/parcel-dossier', () => {
  it('validates coordinates and challenges unpaid probes', async () => {
    expect(parseParcelDossierParams(new URL('https://api.example/v1/parcel-dossier')).ok).toBe(false)
    expect(parseParcelDossierParams(new URL('https://api.example/v1/parcel-dossier?lat=99&lon=-107.8762')).ok).toBe(false)
    expect(parseParcelDossierParams(new URL('https://api.example/v1/parcel-dossier?lat=38.4783&lon=-107.8762')).ok).toBe(true)

    const unpaid = await handleRequest(new Request('https://api.example/v1/parcel-dossier'), TEST_ENV)
    expect(unpaid.status).toBe(402)
    const challenge = await unpaid.json() as { accepts: Array<{ maxAmountRequired: string }> }
    expect(challenge.accepts[0].maxAmountRequired).toBe('50000')

    let facilitatorCalled = false
    const paidInvalid = await handleRequest(
      new Request('https://api.example/v1/parcel-dossier?lat=38.4783', { headers: { 'X-PAYMENT': encodePayment() } }),
      TEST_ENV,
      { fetchImpl: (async () => { facilitatorCalled = true; return new Response('{}') }) as typeof fetch },
    )
    expect(paidInvalid.status).toBe(400)
    expect(facilitatorCalled).toBe(false)
  })

  it('returns a structured dossier from mocked tiles and official fixtures', async () => {
    const body = await runParcelDossier(
      TEST_ENV,
      MONTROSE,
      {
        fetchImpl: dossierFetch(),
        queryLayer: async layer => ({
          layerId: layer.id,
          tiles: [],
          features: layer.id === 'co-parcels'
            ? [{
                layerId: layer.id,
                title: layer.title,
                group: layer.group,
                geometryType: 'Polygon',
                distanceM: 0,
                properties: { pid: 'R001', o: 'Example Owner', ac: '12.4', cty: 'Montrose' },
                attribution: layer.attribution,
                officialRecord: layer.officialRecord,
              }]
            : layer.id === 'co-public-land'
              ? [{
                  layerId: layer.id,
                  title: layer.title,
                  group: layer.group,
                  geometryType: 'Polygon',
                  distanceM: 0,
                  properties: { unit: 'Example National Forest', mtype: 'USFS' },
                  attribution: layer.attribution,
                  officialRecord: layer.officialRecord,
                }]
              : layer.id === 'co-wells'
                ? [{
                    layerId: layer.id,
                    title: layer.title,
                    group: layer.group,
                    geometryType: 'Point',
                    distanceM: 12,
                    properties: { wr: '4100545', o: 'Example Well Owner' },
                    attribution: layer.attribution,
                    officialRecord: layer.officialRecord,
                  }]
                : [],
        }),
      },
    )

    expect(body.coordinates).toEqual(MONTROSE)
    expect(body.states).toContain('CO')
    const parcel = body.parcel as { status: string; source: string; records: Array<{ parcelId: string; owner: string; acres: string }> }
    expect(parcel.status).toBe('ok')
    expect(parcel.source).toBeTruthy()
    expect(parcel.records[0]).toMatchObject({ parcelId: 'R001', owner: 'Example Owner', acres: '12.4' })
    expect((body.publicLand as { records: Array<{ name: string }> }).records[0].name).toBe('Example National Forest')
    expect((body.water as { records: Array<{ id: string; kind: string }> }).records[0]).toMatchObject({ id: '4100545', kind: 'well' })
    expect((body.flood as { source: string; records: Array<{ zone: string }> }).records[0].zone).toBe('AE')
    expect((body.soils as { records: Array<{ name: string; mapUnitName: string; capabilityClass: string; nccpiOverall: number | null; hydricRating: string }> }).records[0]).toMatchObject({
      name: 'Example loam',
      key: '123456',
      mapUnitName: 'Example loam',
      mapUnitKey: '123456',
      mapUnitSymbol: 'ExA',
      farmlandClass: 'Farmland of statewide importance',
      capabilityClass: '3e',
      nccpiOverall: 0.42,
      nccpiCorn: 0.38,
      nccpiSmallGrains: 0.45,
      drainageClass: 'Well drained',
      hydricRating: '0% hydric · group B',
    })
    expect((body.wetlands as { records: Array<{ wetlandType: string }> }).records[0].wetlandType).toContain('Emergent')
    expect((body.dams as { records: Array<{ name: string }> }).records[0].name).toBe('Example Dam')
    expect((body.incentives as { records: Array<{ program: string }> }).records.some(row => row.program === 'opportunity-zone')).toBe(true)
    expect((body.infrastructure as { records: Array<{ kind: string }> }).records.some(row => row.kind === 'substation')).toBe(true)
    const energy = body.energyAndConnectivity as {
      nearestSubstation: { records: Array<{ name: string; voltageKv: number | null }> }
      nearestTransmissionLine: { records: Array<{ owner: string; voltageKv: number | null }> }
      blmMineralLeases: { count: number; records: Array<{ serial: string; status: string }> }
      cellTowers: { count: number; nearest: { registrationNumber: string; heightMeters: number | null } | null }
      broadband: { records: Array<{ geoid: string; served: number | null }> }
    }
    expect(energy.nearestSubstation.records[0]).toMatchObject({ name: 'Example Substation', voltageKv: 115 })
    expect(energy.nearestTransmissionLine.records[0]).toMatchObject({ owner: 'Example Utility', voltageKv: 115 })
    expect(energy.blmMineralLeases.count).toBeGreaterThan(0)
    expect(energy.blmMineralLeases.records[0]).toMatchObject({ serial: 'COC012345', status: 'Authorized' })
    expect(energy.cellTowers.nearest).toMatchObject({ registrationNumber: '1032458', heightMeters: 18.3 })
    expect(energy.broadband.records[0]).toMatchObject({ geoid: '080859648001000', served: 10 })
    const environmentalRisk = body.environmentalRisk as {
      status: string
      source: string
      officialRecord: string
      radiusMiles: number
      superfundSites: { count: number; nearest: Array<{ name: string; epaId: string; nplStatus: string; distanceMiles: number | null }> }
      brownfieldSites: { count: number; nearest: Array<{ name: string; id: string; distanceMiles: number | null }> }
      echoFacilities: { count: number; nearest: Array<{ name: string; registryId: string; activeViolations: boolean; quartersInNoncompliance: number; distanceMiles: number | null }> }
    }
    expect(environmentalRisk.status).toBe('ok')
    expect(environmentalRisk.source).toContain('Environmental Protection Agency')
    expect(environmentalRisk.officialRecord).toBeTruthy()
    expect(environmentalRisk.radiusMiles).toBe(2)
    expect(environmentalRisk.superfundSites.count).toBe(1)
    expect(environmentalRisk.superfundSites.nearest[0]).toMatchObject({ name: 'Example Superfund Site', epaId: 'COD000000001' })
    expect(environmentalRisk.superfundSites.nearest[0].nplStatus).toContain('NPL')
    expect(environmentalRisk.brownfieldSites.nearest[0]).toMatchObject({ name: 'Example Brownfield', id: '110000000002' })
    expect(environmentalRisk.echoFacilities.nearest[0]).toMatchObject({
      name: 'Example Facility',
      registryId: '110000000003',
      activeViolations: true,
      quartersInNoncompliance: 2,
    })
    expect(environmentalRisk.echoFacilities.nearest[0].distanceMiles).toBeGreaterThanOrEqual(0)
    expect(body.partial).toBe(false)
    expect(body.disclaimer).toBeTruthy()
    for (const key of ['parcel', 'publicLand', 'water', 'flood', 'soils', 'wetlands', 'dams', 'incentives', 'infrastructure', 'environmentalRisk']) {
      expect((body[key] as { source: string }).source).toBeTruthy()
    }
    expect(energy.nearestSubstation.source).toBeTruthy()
    expect(energy.broadband.source).toBeTruthy()
  })

  it('keeps the rest of the dossier when one upstream lookup times out', async () => {
    const body = await runParcelDossier(
      TEST_ENV,
      MONTROSE,
      {
        fetchImpl: dossierFetch({ timeoutHost: 'NFHL' }),
        queryLayer: async layer => ({ layerId: layer.id, tiles: [], features: [] }),
      },
    )
    expect((body.flood as { status: string }).status).toBe('timeout')
    expect((body.soils as { status: string }).status).toBe('ok')
    expect(body.partial).toBe(true)
  })

  it('marks soils unavailable on Tabular timeout and still returns the rest of the dossier', async () => {
    const body = await runParcelDossier(
      TEST_ENV,
      MONTROSE,
      {
        fetchImpl: dossierFetch({ timeoutHost: 'Tabular/post.rest' }),
        queryLayer: async layer => ({ layerId: layer.id, tiles: [], features: [] }),
      },
    )
    expect((body.soils as { status: string; records: unknown[] }).status).toBe('unavailable')
    expect((body.soils as { records: unknown[] }).records).toEqual([])
    expect((body.flood as { status: string }).status).toBe('ok')
    expect((body.wetlands as { status: string }).status).toBe('ok')
    expect(body.partial).toBe(true)
  })

  it('keeps the rest of the dossier when one EPA host times out', async () => {
    const body = await runParcelDossier(
      TEST_ENV,
      MONTROSE,
      {
        fetchImpl: dossierFetch({ timeoutHost: 'FRS_INTERESTS/MapServer/22' }),
        queryLayer: async layer => ({ layerId: layer.id, tiles: [], features: [] }),
      },
    )
    const environmentalRisk = body.environmentalRisk as {
      status: string
      error?: string
      superfundSites: { count: number }
      brownfieldSites: { count: number; nearest: Array<{ name: string }> }
      echoFacilities: { count: number; nearest: Array<{ name: string }> }
    }
    expect(environmentalRisk.status).toBe('ok')
    expect(environmentalRisk.error).toMatch(/timeout|aborted/i)
    expect(environmentalRisk.superfundSites.count).toBe(0)
    expect(environmentalRisk.brownfieldSites.nearest[0].name).toBe('Example Brownfield')
    expect(environmentalRisk.echoFacilities.nearest[0].name).toBe('Example Facility')
    expect((body.flood as { status: string }).status).toBe('ok')
    expect((body.soils as { status: string }).status).toBe('ok')
    expect(body.partial).toBe(true)
  })

  it('serves a paid dossier after settlement', async () => {
    const response = await handleRequest(
      new Request('https://api.example/v1/parcel-dossier?lat=38.4783&lon=-107.8762', {
        headers: { 'X-PAYMENT': encodePayment() },
      }),
      TEST_ENV,
      {
        fetchImpl: dossierFetch(),
        queryLayer: async layer => ({
          layerId: layer.id,
          tiles: [],
          features: layer.id.endsWith('-parcels')
            ? [{
                layerId: layer.id,
                title: layer.title,
                group: layer.group,
                geometryType: 'Polygon',
                distanceM: 0,
                properties: { pid: 'R001' },
                attribution: layer.attribution,
                officialRecord: layer.officialRecord,
              }]
            : [],
        }),
      },
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('X-PAYMENT-RESPONSE')).toBeTruthy()
    const body = await response.json() as { parcel: { records: Array<{ parcelId: string }> }; flood: { records: unknown[] } }
    expect(body.parcel.records[0].parcelId).toBe('R001')
    expect(body.flood.records.length).toBe(1)
  })
})
