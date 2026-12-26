import { describe, expect, it } from 'vitest'
import { epaUpstreamQuery, onRequestGet } from '../functions/api/epa'

describe('EPA Pages proxy', () => {
  it('rejects a missing envelope', async () => {
    const response = await onRequestGet({ request: new Request('https://openlandrecords.org/api/epa?layer=superfund') })
    expect(response.status).toBe(400)
  })

  it('rejects an unknown layer', async () => {
    const response = await onRequestGet({
      request: new Request('https://openlandrecords.org/api/epa?west=-105&south=39.7&east=-104.9&north=39.8'),
    })
    expect(response.status).toBe(400)
  })

  it('builds official envelope query URLs for each layer', () => {
    const superfund = epaUpstreamQuery('superfund', -105.05, 39.70, -104.90, 39.80)
    expect(superfund).toContain('https://geodata.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/22/query?')
    expect(superfund).toContain('geometry=-105.05%2C39.7%2C-104.9%2C39.8')
    expect(superfund).toContain('PRIMARY_NAME')
    expect(superfund).toContain('f=geojson')

    const brownfields = epaUpstreamQuery('brownfields', -111.12, 45.64, -111.02, 45.72)
    expect(brownfields).toContain('https://geodata.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/0/query?')
    expect(brownfields).toContain('REGISTRY_ID')

    const echo = epaUpstreamQuery('echo', -105.05, 39.70, -104.90, 39.80)
    expect(echo).toContain('https://echogeo.epa.gov/arcgis/rest/services/ECHO/Facilities/MapServer/0/query?')
    expect(echo).toContain('FAC_NAME')
    expect(echo).toContain('FAC_CURR_SNC_FLG')
    expect(echo).toContain('FAC_CURR_COMPLIANCE_STATUS')
    expect(echo).toContain('FAC_QTRS_IN_NC')
    expect(echo).toContain('FAC_PROGRAMS_IN_SNC')
    expect(echo).toContain('CAA_CURR_COMPLIANCE_STATUS')
    expect(echo).toContain('CWA_CURR_COMPLIANCE_STATUS')
    expect(echo).toContain('RCRA_CURR_COMPLIANCE_STATUS')
    expect(echo).toContain('SDWA_CURR_COMPLIANCE_STATUS')
    expect(echo).toContain('FAC_INSPECTION_COUNT')
    expect(echo).toContain('FAC_INFORMAL_COUNT')
    expect(echo).toContain('DFR_URL')
    expect(echo).toContain('resultRecordCount=1000')

    const fallback = epaUpstreamQuery('superfund', -105.05, 39.70, -104.90, 39.80, 1)
    expect(fallback).toContain('https://gispub.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/22/query?')
  })
})
