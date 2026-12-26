import { describe, expect, it } from 'vitest'
import { encodePngRgba, decodePngRgba } from './pngDecode'
import {
  GOES_EAST_LAYER,
  GOES_PROTOCOL,
  GOES_WEST_LAYER,
  compositeGoesTiles,
  createGoesLoader,
  goesArchiveTileUrl,
  goesLiveTileUrl,
  goesPlaneTileUrl,
  isGoesPlaceholder,
  parseGoesFrame,
  parseGoesUrl,
  registerGoesProtocol,
} from './goesTiles'

const address = { z: 4, x: 2, y: 6 }

function solid(r: number, g: number, b: number, a: number, width = 2, height = 2): ArrayBuffer {
  const data = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = r
    data[i * 4 + 1] = g
    data[i * 4 + 2] = b
    data[i * 4 + 3] = a
  }
  return encodePngRgba(data, width, height)
}

function response(data: ArrayBuffer, ok = true) {
  return {
    ok,
    headers: { get: (name: string) => name.toLowerCase() === 'content-type' ? 'image/png' : null },
    arrayBuffer: async () => data,
  }
}

describe('GOES tile urls', () => {
  it('builds live West and East CONUS infrared urls and a playback frame url', () => {
    expect(goesLiveTileUrl(GOES_WEST_LAYER, address)).toBe(
      'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/goes_west_conus_ch13/4/2/6.png',
    )
    expect(goesLiveTileUrl(GOES_EAST_LAYER, address, '9')).toBe(
      'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/goes_east_conus_ch13/4/2/6.png?t=9',
    )
    expect(goesArchiveTileUrl(GOES_WEST_LAYER, '202612232030', address)).toBe(
      'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/goes_west_conus_ch13_202612232030/4/2/6.png',
    )
    expect(goesPlaneTileUrl(address, 'frame:202612232030')).toBe('goes://4/2/6?frame=202612232030')
    expect(parseGoesUrl('goes://4/2/6?frame=202612232030')).toEqual(address)
    expect(parseGoesFrame('goes://4/2/6?frame=202612232030')).toBe('202612232030')
  })
})

describe('GOES composite and archive fallback', () => {
  it('keeps West pixels where East is transparent and East pixels where East has cloud', async () => {
    const west = await decodePngRgba(solid(10, 20, 30, 255))
    const eastData = new Uint8Array(2 * 2 * 4)
    eastData.set([40, 50, 60, 255], 0)
    const east = await decodePngRgba(encodePngRgba(eastData, 2, 2))
    const mixed = await decodePngRgba(compositeGoesTiles(west, east))
    expect([...mixed.data.slice(0, 4)]).toEqual([40, 50, 60, 255])
    expect([...mixed.data.slice(4, 8)]).toEqual([10, 20, 30, 255])
  })

  it('treats the IEM archive placeholder as unavailable', async () => {
    const placeholder = await decodePngRgba(solid(180, 0, 0, 255))
    const live = await decodePngRgba(solid(90, 100, 110, 255))
    expect(isGoesPlaceholder(placeholder)).toBe(true)
    expect(isGoesPlaceholder(live)).toBe(false)
  })

  it('falls back to the live composite when a timestamped frame is the placeholder', async () => {
    const liveWest = solid(11, 22, 33, 255)
    const liveEast = solid(0, 0, 0, 0)
    const placeholder = solid(200, 0, 0, 255)
    const calls: string[] = []
    const loader = createGoesLoader({
      fetch: async url => {
        calls.push(url)
        if (url.includes('_202612232030')) return response(placeholder)
        if (url.includes(GOES_WEST_LAYER)) return response(liveWest)
        return response(liveEast)
      },
    })
    const data = await loader.load('goes://4/2/6?frame=202612232030')
    const image = await decodePngRgba(data)
    expect([...image.data.slice(0, 4)]).toEqual([11, 22, 33, 255])
    expect(calls.some(url => url.includes('goes_west_conus_ch13_202612232030'))).toBe(true)
    expect(calls.some(url => url.includes('/goes_west_conus_ch13/4/2/6.png'))).toBe(true)
  })

  it('returns a cached composite on the second load and clones the buffer', async () => {
    const liveWest = solid(11, 22, 33, 255)
    const liveEast = solid(0, 0, 0, 0)
    let calls = 0
    const loader = createGoesLoader({
      fetch: async url => {
        calls += 1
        if (url.includes(GOES_WEST_LAYER)) return response(liveWest)
        return response(liveEast)
      },
    })
    const first = await loader.load('goes://4/2/6')
    const second = await loader.load('goes://4/2/6')
    expect(calls).toBe(2)
    expect(loader.cacheSize).toBe(1)
    expect(first).not.toBe(second)
    structuredClone(first, { transfer: [first] })
    expect(first.byteLength).toBe(0)
    const third = await loader.load('goes://4/2/6')
    expect(third.byteLength).toBeGreaterThan(0)
    expect(calls).toBe(2)
  })

  it('registers the goes protocol', async () => {
    const handlers = new Map<string, (p: { url: string }, a: AbortController) => Promise<{ data: ArrayBuffer }>>()
    const loader = createGoesLoader({
      fetch: async url => response(url.includes(GOES_WEST_LAYER) ? solid(1, 2, 3, 255) : solid(0, 0, 0, 0)),
    })
    registerGoesProtocol({ addProtocol: (name, handler) => { handlers.set(name, handler) } }, loader)
    expect([...handlers.keys()]).toEqual([GOES_PROTOCOL])
    const out = await handlers.get('goes')!({ url: 'goes://4/2/6' }, new AbortController())
    const image = await decodePngRgba(out.data)
    expect([...image.data.slice(0, 4)]).toEqual([1, 2, 3, 255])
  })
})
