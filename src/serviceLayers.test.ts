import { describe, expect, it } from 'vitest'
import {
  esriToGeoJSON,
  femaIdentifyUrl,
  hydroQueryUrl,
  nearestHydro,
  parseFloodZones,
  parseSoilText,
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
