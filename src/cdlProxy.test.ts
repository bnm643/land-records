import { describe, expect, it } from 'vitest'
import {
  CDL_LAYER,
  CDL_WMS,
  cdlUpstreamUrl,
  onRequestGet,
  parseCdlTileParams,
  tileBox4326,
} from '../functions/api/cdl-tile'

describe('CDL tile proxy', () => {
  it('rejects a missing tile index', async () => {
    const response = await onRequestGet({ request: new Request('https://openlandrecords.org/api/cdl-tile') })
    expect(response.status).toBe(400)
  })

  it('rejects open-proxy and SSRF parameters', async () => {
    const url = await onRequestGet({
      request: new Request('https://openlandrecords.org/api/cdl-tile?z=6&x=12&y=24&url=https://example.invalid/secret'),
    })
    expect(url.status).toBe(400)
    const host = parseCdlTileParams(new URL('https://openlandrecords.org/api/cdl-tile?z=6&x=12&y=24&host=nassgeodata.gmu.edu'))
    expect(host).toEqual({ error: 'only z, x, and y are accepted' })
    const bbox = parseCdlTileParams(new URL('https://openlandrecords.org/api/cdl-tile?bbox=-105,39,-104,40'))
    expect(bbox).toEqual({ error: 'only z, x, and y are accepted' })
  })

  it('rejects out-of-range tiles and builds a fixed CropScape GetMap', () => {
    expect(parseCdlTileParams(new URL('https://openlandrecords.org/api/cdl-tile?z=2&x=1&y=1'))).toEqual({ error: 'z is out of range' })
    expect(parseCdlTileParams(new URL('https://openlandrecords.org/api/cdl-tile?z=6&x=99&y=1'))).toEqual({ error: 'x or y is out of range' })
    const tile = parseCdlTileParams(new URL('https://openlandrecords.org/api/cdl-tile?z=6&x=13&y=24'))
    expect(tile).toEqual({ z: 6, x: 13, y: 24 })
    if ('error' in tile) throw new Error('expected a tile')
    const box = tileBox4326(tile)
    expect(box.west).toBeLessThan(box.east)
    expect(box.south).toBeLessThan(box.north)
    const upstream = cdlUpstreamUrl(tile)
    expect(upstream.startsWith(`${CDL_WMS}?`)).toBe(true)
    expect(upstream).toContain(`LAYERS=${CDL_LAYER}`)
    expect(upstream).toContain('SRS=EPSG%3A4326')
    expect(upstream).not.toContain('example.invalid')
  })
})
