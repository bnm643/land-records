import { describe, expect, it } from 'vitest'
import { springQueryUrl, springDetailRows, springsFromEsri } from './springs'

describe('springQueryUrl', () => {
  it('includes the NHDPlus HR MapServer 2 query and filter params', () => {
    const url = springQueryUrl(-110.5, 40.2, -110.2, 40.5)
    expect(url).toContain('NHDPlus_HR/MapServer/2/query?')
    expect(url).toContain('NHDPlus_HR/MapServer/2/query?where=ftype%3D458&')
    expect(url).toContain('geometry=-110.5%2C40.2%2C-110.2%2C40.5&geometryType=esriGeometryEnvelope')
    expect(url).toContain('inSR=4326')
    expect(url).toContain('spatialRel=esriSpatialRelIntersects')
    expect(url).toContain('outFields=permanent_identifier%2Cgnis_name%2Cfcode%2Cftype')
    expect(url).toContain('returnGeometry=true')
    expect(url).toContain('outSR=4326')
    expect(url).toContain('resultRecordCount=2000')
    expect(url).toContain('f=json')
  })
})

describe('springsFromEsri', () => {
  it('returns one feature with id and Point geometry', () => {
    const payload = {
      features: [
        {
          attributes: { permanent_identifier: 'p1', gnis_name: 'Example Spring', fcode: 45800, ftype: 458 },
          geometry: { x: -110.5, y: 40.2 },
        },
      ],
    }
    const result = springsFromEsri(payload)
    expect(result.features).toHaveLength(1)
    expect(result.features[0]?.id).toBe('p1')
    expect(result.features[0]?.geometry).toEqual({ type: 'Point', coordinates: [-110.5, 40.2] })
    expect(result.features[0]?.properties).toMatchObject({ gnis_name: 'Example Spring', fcode: 45800, ftype: 458 })
    expect(result.exceeded).toBe(false)
  })
})

describe('springDetailRows', () => {
  it('labels a named spring', () => {
    const rows = springDetailRows({ gnis_name: ' Example Spring ' })
    expect(rows).toEqual([
      { label: 'Name', value: 'Example Spring' },
      { label: 'Type', value: 'Spring or seep' },
      { label: 'Source', value: 'USGS NHDPlus HR' },
    ])
  })
  it('labels an unnamed spring or seep', () => {
    const rows = springDetailRows({ gnis_name: null })
    expect(rows[0].value).toBe('Unnamed spring or seep')
  })
})
