import { describe, expect, it } from 'vitest'
import {
  esriToGeoJSON,
  femaIdentifyUrl,
  fetchSoilUnit,
  hydroQueryUrl,
  nearestHydro,
  parseFloodZones,
  parseSoilTable,
  parseSoilText,
  soilFeatureProperties,
  ssurgoPointQuery,
  ssurgoTabularBody,
  SSURGO_TABULAR,
} from './serviceLayers'

describe('runtime map services', () => {
  it('identifies a FEMA flood zone from the public MapServer', () => {
    expect(femaIdentifyUrl(-116.2, 43.6)).toContain('/MapServer/identify?')
    expect(femaIdentifyUrl(-116.2, 43.6)).toContain('layers=all%3A28')
    expect(parseFloodZones({
      results: [
        { attributes: { FLD_ZONE: 'AE', ZONE_SUBTY: 'FLOODWAY', FLD_AR_ID: '1' } },
        { attributes: { FLD_ZONE: 'AE', ZONE_SUBTY: 'FLOODWAY', FLD_AR_ID: '1' } },
        { attributes: { FLD_ZONE: 'X' } },
      ],
    })).toEqual([
      { id: '1', zone: 'AE', subtype: 'FLOODWAY' },
      { id: '', zone: 'X', subtype: '' },
    ])
  })

  it('reads an SSURGO map unit from GetFeatureInfo text', () => {
    expect(parseSoilText("muname = 'Power silt loam'\nmukey = '123456'\n")).toEqual({
      name: 'Power silt loam',
      key: '123456',
    })
    expect(parseSoilText('no soil')).toBeNull()
    expect(parseSoilText("muname = 'Beaverell loam, 0 to 2 percent slopes'\nmukey = '155467'\nniccdcd = '6'\n")).toEqual({
      name: 'Beaverell loam, 0 to 2 percent slopes',
      key: '155467',
      capability: '6',
    })
  })

  it('builds a Tabular point query for map unit, capability, and NCCPI', () => {
    const query = ssurgoPointQuery(-111.20, 45.72)
    expect(query).toContain("SDA_Get_Mukey_from_intersection_with_WktWgs84('point(-111.2 45.72)')")
    expect(query).toContain('muname')
    expect(query).toContain('nirrcapcl')
    expect(query).toContain("mrulename LIKE '%NCCPI%'")
    expect(ssurgoTabularBody(query)).toBe(JSON.stringify({ query, format: 'JSON+COLUMNNAME' }))
    expect(SSURGO_TABULAR).toContain('/Tabular/post.rest')
    expect(ssurgoPointQuery(Number.NaN, 45.72)).toBe('')
  })

  it('weights SSURGO capability class and NCCPI from Tabular rows', () => {
    const payload = {
      Table: [
        ['mukey', 'muname', 'niccdcd', 'iccdcd', 'cokey', 'comppct_r', 'nirrcapcl', 'irrcapcl', 'nirrcapscl', 'irrcapscl', 'interphr', 'interphrc', 'ruledepth'],
        ['155467', 'Beaverell loam, 0 to 2 percent slopes', '6', '4', '28824472', '5', '3', '3', 'e', 'e', '0.165', 'Low inherent productivity', '0'],
        ['155467', 'Beaverell loam, 0 to 2 percent slopes', '6', '4', '28824472', '5', '3', '3', 'e', 'e', '0.007', 'Corn', '1'],
        ['155467', 'Beaverell loam, 0 to 2 percent slopes', '6', '4', '28824472', '5', '3', '3', 'e', 'e', '0.165', 'Small grains', '1'],
        ['155467', 'Beaverell loam, 0 to 2 percent slopes', '6', '4', '28824473', '5', '6', '6', 's', 'e', '0.129', 'Low inherent productivity', '0'],
        ['155467', 'Beaverell loam, 0 to 2 percent slopes', '6', '4', '28824473', '5', '6', '6', 's', 'e', '0.006', 'Corn', '1'],
        ['155467', 'Beaverell loam, 0 to 2 percent slopes', '6', '4', '28824473', '5', '6', '6', 's', 'e', '0.129', 'Small grains', '1'],
        ['155467', 'Beaverell loam, 0 to 2 percent slopes', '6', '4', '28824474', '90', '6', '4', 's', 's', '0.139', 'Low inherent productivity', '0'],
        ['155467', 'Beaverell loam, 0 to 2 percent slopes', '6', '4', '28824474', '90', '6', '4', 's', 's', '0.006', 'Corn', '1'],
        ['155467', 'Beaverell loam, 0 to 2 percent slopes', '6', '4', '28824474', '90', '6', '4', 's', 's', '0.139', 'Small grains', '1'],
      ],
    }
    const unit = parseSoilTable(payload)
    expect(unit).toEqual({
      name: 'Beaverell loam, 0 to 2 percent slopes',
      key: '155467',
      capability: '6s',
      nccpi: 0.14,
      nccpiCorn: 0.006,
      nccpiSmallGrains: 0.14,
    })
    expect(soilFeatureProperties(unit!)).toMatchObject({
      muname: 'Beaverell loam, 0 to 2 percent slopes',
      mukey: '155467',
      capability: '6s',
      nccpi: 0.14,
    })
    expect(parseSoilTable({})).toBeNull()
    expect(parseSoilTable({
      Table: [
        ['mukey', 'muname', 'niccdcd', 'cokey', 'comppct_r', 'nirrcapcl', 'nirrcapscl', 'interphr', 'interphrc', 'ruledepth'],
        ['155784', 'Urban land', '8', '28825793', '100', '8', '', '', 'Not rated', '0'],
        ['155784', 'Urban land', '8', '28825793', '100', '8', '', '0', 'No limitation', '1'],
      ],
    })).toEqual({
      name: 'Urban land',
      key: '155784',
      capability: '8',
    })
  })

  it('falls back to WMS GetFeatureInfo when Tabular returns no map unit', async () => {
    const calls: string[] = []
    const unit = await fetchSoilUnit(-111.20, 45.72, async (input) => {
      calls.push(String(input))
      if (String(input).includes('/Tabular/post.rest')) {
        return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      return new Response("muname = 'Beaverell loam, 0 to 2 percent slopes'\nmukey = '155467'\nniccdcd = '6'\n", { status: 200 })
    })
    expect(calls[0]).toBe(SSURGO_TABULAR)
    expect(calls[1]).toContain('GetFeatureInfo')
    expect(unit).toEqual({
      name: 'Beaverell loam, 0 to 2 percent slopes',
      key: '155467',
      capability: '6',
    })
  })

  it('keeps the nearest named flowline from an envelope query', () => {
    const payload = {
      features: [
        { attributes: { gnis_name: 'Far Creek' }, geometry: { paths: [[[-100, 40], [-100.1, 40]]] } },
        { attributes: { gnis_name: 'Alder Creek' }, geometry: { paths: [[[-116.21, 43.6], [-116.19, 43.62]]] } },
      ],
    }
    expect(nearestHydro(payload, -116.2, 43.61, 'stream')?.name).toBe('Alder Creek')
    expect(hydroQueryUrl(3, -116.3, 43.5, -116.1, 43.7)).toContain('/3/query?')
    const geo = esriToGeoJSON(payload)
    expect(geo.features[0].geometry).toMatchObject({ type: 'MultiLineString' })
  })
})
