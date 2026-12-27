import { describe, expect, it } from 'vitest'
import { hydroOutFields, hydroQueryUrl, hydroTileQueryUrl } from './serviceLayers'
import { springQueryUrl, springsFromEsri } from './springs'

// Unrelated western bbox (central Colorado), not a home or farm location.
const BOX = [-105.6, 39.2, -105.4, 39.4] as const

function fields(url: string): string[] {
  return (new URL(url).searchParams.get('outFields') ?? '').split(',')
}

describe('NHD outFields regression (c2aa464)', () => {
  it('streams omit elevation in tile and click queries', () => {
    for (const url of [hydroTileQueryUrl(3, ...BOX), hydroQueryUrl(3, ...BOX)]) {
      const f = fields(url)
      expect(f).not.toContain('elevation')
      expect(f).toEqual(expect.arrayContaining(['gnis_name', 'fcode', 'ftype', 'streamorde', 'reachcode', 'hwtype', 'areasqkm']))
    }
    expect(fields(hydroTileQueryUrl(3, ...BOX))).toContain('permanent_identifier')
    expect(hydroOutFields(3, true)).toBe('permanent_identifier,gnis_name,fcode,ftype,streamorde,reachcode,hwtype,areasqkm')
  })

  it('waterbodies omit streamorde and hwtype but keep areasqkm and elevation', () => {
    for (const url of [hydroTileQueryUrl(9, ...BOX), hydroQueryUrl(9, ...BOX)]) {
      const f = fields(url)
      expect(f).not.toContain('streamorde')
      expect(f).not.toContain('hwtype')
      expect(f).toEqual(expect.arrayContaining(['gnis_name', 'fcode', 'ftype', 'areasqkm', 'elevation']))
      expect(url).toContain('/9/query?')
    }
    expect(fields(hydroTileQueryUrl(9, ...BOX))).toContain('permanent_identifier')
  })
})

describe('springs ftype filter regression (c2aa464)', () => {
  it('sends where=ftype=458 instead of a bare ftype param', () => {
    const url = new URL(springQueryUrl(...BOX))
    expect(url.searchParams.get('where')).toBe('ftype=458')
    expect(url.searchParams.has('ftype')).toBe(false)
    expect(springQueryUrl(...BOX)).toContain('where=ftype%3D458')
  })

  it('drops non-spring points client-side and keeps springs or points without ftype', () => {
    const pt = (id: string, ftype?: unknown) => ({
      attributes: { permanent_identifier: id, gnis_name: null, ...(ftype === undefined ? {} : { ftype }) },
      geometry: { x: -105.5, y: 39.3 },
    })
    const result = springsFromEsri({
      features: [pt('spring', 458), pt('spring-str', '458'), pt('well', 703), pt('falls', 487), pt('gage', 367), pt('unknown')],
    })
    expect(result.features.map(f => f.id)).toEqual(['spring', 'spring-str', 'unknown'])
  })
})
