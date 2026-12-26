import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  RADAR_BREAKER_COOLDOWN_MS,
  RADAR_BREAKER_FAILURES,
  RADAR_PROTOCOL,
  RADAR_TILE_TIMEOUT_MS,
  createRadarLoader,
  mesonetArchiveRadarUrl,
  mesonetRadarUrl,
  noaaRadarUrl,
  parseRadarFrame,
  parseRadarUrl,
  registerRadarProtocol,
  tileBounds3857,
  transparentRadarTile,
  type RadarLoaderDeps,
} from './radarTiles'
import { radarTileUrl, radarBucket, RADAR_TILE_BASE } from './weather'

const PNG = new Uint8Array([137, 80, 78, 71, 1, 2, 3]).buffer
const URL1 = 'nexrad://6/12/23'

function okResponse(data: ArrayBuffer = PNG, type = 'image/png') {
  return { ok: true, headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? type : null) }, arrayBuffer: async () => data }
}

type Fetch = RadarLoaderDeps['fetch']

/** A fetch that never answers, and rejects only when its signal aborts. */
const hanging: Fetch = (_url, init) => new Promise((_, reject) => {
  const fail = () => reject(new DOMException('aborted', 'AbortError'))
  if (init.signal.aborted) {
    fail()
    return
  }
  init.signal.addEventListener('abort', fail)
})
/** A fetch that ignores its signal entirely. */
const deaf: Fetch = () => new Promise(() => {})

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

function loaderWith(fetcher: Fetch) {
  return createRadarLoader({ fetch: fetcher, now: () => Date.now() })
}

describe('radar tile addressing', () => {
  it('parses nexrad:// urls and ignores the refresh bucket', () => {
    expect(parseRadarUrl('nexrad://6/12/23')).toEqual({ z: 6, x: 12, y: 23 })
    expect(parseRadarUrl('nexrad://6/12/23?t=5')).toEqual({ z: 6, x: 12, y: 23 })
    expect(parseRadarUrl('nexrad://6/12/23?frame=202612232030')).toEqual({ z: 6, x: 12, y: 23 })
    expect(parseRadarFrame('nexrad://6/12/23?frame=202612232030')).toBe('202612232030')
    expect(parseRadarFrame('nexrad://6/12/23?t=5')).toBeNull()
    expect(parseRadarUrl('https://example.com/6/12/23')).toBeNull()
    expect(parseRadarUrl('nexrad://2/9/1')).toBeNull()
  })

  it('computes Web Mercator bounds for WMS', () => {
    const [minX, minY, maxX, maxY] = tileBounds3857({ z: 0, x: 0, y: 0 })
    expect(minX).toBeCloseTo(-20037508.34, 1)
    expect(maxX).toBeCloseTo(20037508.34, 1)
    expect(minY).toBeCloseTo(-20037508.34, 1)
    expect(maxY).toBeCloseTo(20037508.34, 1)
    const [a, b, c, d] = tileBounds3857({ z: 1, x: 1, y: 0 })
    expect([a, b, c, d].map(n => Math.round(n))).toEqual([0, 0, 20037508, 20037508])
  })

  it('builds keyless NOAA WMS and Mesonet urls', () => {
    const noaa = noaaRadarUrl({ z: 6, x: 12, y: 23 }, '9')
    expect(noaa).toMatch(/^https:\/\/opengeo\.ncep\.noaa\.gov\/geoserver\/conus\/conus_bref_qcd\/ows\?/)
    expect(noaa).toContain('LAYERS=conus_bref_qcd')
    expect(noaa).toContain('TRANSPARENT=true')
    expect(noaa).toContain('WIDTH=256&HEIGHT=256')
    expect(noaa).toContain('_t=9')
    expect(noaa).not.toMatch(/key|token/i)
    expect(mesonetRadarUrl({ z: 6, x: 12, y: 23 }, '9')).toBe(
      'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/6/12/23.png?t=9',
    )
    expect(mesonetArchiveRadarUrl({ z: 6, x: 12, y: 23 }, '202612232030')).toBe(
      'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/ridge::USCOMP-N0Q-202612232030/6/12/23.png',
    )
  })

  it('wires the layer to the protocol and keeps the refresh bucket', () => {
    expect(RADAR_TILE_BASE).toBe('nexrad://{z}/{x}/{y}')
    expect(radarTileUrl(radarBucket(0))).toBe('nexrad://{z}/{x}/{y}?t=0')
  })

  it('has a valid transparent png fallback', () => {
    const png = new Uint8Array(transparentRadarTile())
    expect([...png.slice(0, 4)]).toEqual([137, 80, 78, 71])
    expect(transparentRadarTile()).not.toBe(transparentRadarTile())
  })
})

describe('radar loader', () => {
  it('returns NOAA tiles and never touches the fallback when NOAA answers', async () => {
    const calls: string[] = []
    const loader = loaderWith(async url => { calls.push(url); return okResponse() })
    const data = await loader.load(URL1)
    expect(new Uint8Array(data)).toEqual(new Uint8Array(PNG))
    expect(calls).toHaveLength(1)
    expect(calls[0]).toContain('opengeo.ncep.noaa.gov')
    expect(loader.inFlight).toBe(0)
  })

  it('loads archived frames from the IEM timestamped composite and skips NOAA', async () => {
    const calls: string[] = []
    const loader = loaderWith(async url => { calls.push(url); return okResponse() })
    const data = await loader.load('nexrad://6/12/23?frame=202612232030')
    expect(new Uint8Array(data)).toEqual(new Uint8Array(PNG))
    expect(calls).toEqual(['https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/ridge::USCOMP-N0Q-202612232030/6/12/23.png'])
  })

  it('falls back to Mesonet when NOAA errors', async () => {
    const calls: string[] = []
    const loader = loaderWith(async url => {
      calls.push(url)
      if (url.includes('noaa.gov')) throw new TypeError('network')
      return okResponse()
    })
    const data = await loader.load(URL1)
    expect(new Uint8Array(data)).toEqual(new Uint8Array(PNG))
    expect(calls.map(u => new URL(u).hostname)).toEqual(['opengeo.ncep.noaa.gov', 'mesonet.agron.iastate.edu'])
  })

  it('treats a non-image 200 (WMS exception XML) as a failure', async () => {
    const calls: string[] = []
    const loader = loaderWith(async url => {
      calls.push(url)
      return url.includes('noaa.gov') ? okResponse(PNG, 'application/vnd.ogc.se_xml') : okResponse()
    })
    await loader.load(URL1)
    expect(calls).toHaveLength(2)
  })

  it('answers transparent within the 3.5 s ceiling when every source hangs', async () => {
    const loader = loaderWith(hanging)
    const started = Date.now()
    const pending = loader.load(URL1)
    await vi.advanceTimersByTimeAsync(RADAR_TILE_TIMEOUT_MS + 10)
    const data = await pending
    expect(Date.now() - started).toBeLessThanOrEqual(RADAR_TILE_TIMEOUT_MS + 10)
    expect(new Uint8Array(data)).toEqual(new Uint8Array(transparentRadarTile()))
    expect(loader.inFlight).toBe(0)
  })

  it('still times out when the host ignores abort()', async () => {
    const loader = loaderWith(deaf)
    const pending = loader.load(URL1)
    await vi.advanceTimersByTimeAsync(RADAR_TILE_TIMEOUT_MS + 10)
    expect(new Uint8Array(await pending)).toEqual(new Uint8Array(transparentRadarTile()))
  })

  it('aborts every in-flight tile at once and frees MapLibre slots with transparent tiles', async () => {
    const loader = loaderWith(hanging)
    const pending = [1, 2, 3, 4, 5, 6].map(x => loader.load('nexrad://6/' + x + '/23'))
    await vi.advanceTimersByTimeAsync(50)
    expect(loader.inFlight).toBe(6)
    expect(loader.abortAll()).toBe(6)
    const results = await Promise.all(pending)
    expect(loader.inFlight).toBe(0)
    const blank = new Uint8Array(transparentRadarTile())
    for (const data of results) {
      const tile = new Uint8Array(data)
      expect(tile.byteLength).toBe(blank.byteLength)
      expect(tile[0]).toBe(blank[0])
      expect(tile[tile.length - 1]).toBe(blank[tile.length - 1])
      expect(Buffer.from(tile).equals(Buffer.from(blank))).toBe(true)
    }
    // An abort from the layer toggle is not a host failure.
    expect(loader.breakerOpen).toBe(false)
  })

  it('rejects with AbortError when MapLibre itself cancels the tile', async () => {
    const loader = loaderWith(hanging)
    const control = new AbortController()
    const pending = loader.load(URL1, control.signal)
    const caught = pending.catch(err => err)
    await vi.advanceTimersByTimeAsync(10)
    control.abort()
    const err = await caught
    expect(err).toMatchObject({ name: 'AbortError' })
    expect(loader.inFlight).toBe(0)
    expect(loader.breakerOpen).toBe(false)
  })
})

describe('radar circuit breaker', () => {
  async function failOnce(loader: ReturnType<typeof createRadarLoader>, n: number) {
    const pending = loader.load('nexrad://6/' + n + '/23')
    await vi.advanceTimersByTimeAsync(RADAR_TILE_TIMEOUT_MS + 10)
    await pending
  }

  it('opens after consecutive failures, then answers instantly with no network calls', async () => {
    const fetcher = vi.fn(hanging)
    const loader = loaderWith(fetcher)
    for (let i = 0; i < RADAR_BREAKER_FAILURES; i++) await failOnce(loader, i)
    expect(loader.breakerOpen).toBe(true)
    fetcher.mockClear()
    const started = performance.now()
    const data = await loader.load(URL1)
    expect(performance.now() - started).toBeLessThan(50)
    expect(fetcher).not.toHaveBeenCalled()
    expect(new Uint8Array(data)).toEqual(new Uint8Array(transparentRadarTile()))
  })

  it('does not open on scattered failures, because a success resets the count', async () => {
    let fail = true
    const loader = loaderWith((url, init) => (fail ? hanging(url, init) : Promise.resolve(okResponse())))
    for (let i = 0; i < RADAR_BREAKER_FAILURES - 1; i++) await failOnce(loader, i)
    fail = false
    await loader.load(URL1)
    fail = true
    for (let i = 0; i < RADAR_BREAKER_FAILURES - 1; i++) await failOnce(loader, 10 + i)
    expect(loader.breakerOpen).toBe(false)
  })

  it('closes after the 60 s cooldown and reopens on a single failure', async () => {
    const fetcher = vi.fn(hanging)
    const loader = loaderWith(fetcher)
    for (let i = 0; i < RADAR_BREAKER_FAILURES; i++) await failOnce(loader, i)
    expect(loader.breakerOpen).toBe(true)
    await vi.advanceTimersByTimeAsync(RADAR_BREAKER_COOLDOWN_MS + 1)
    expect(loader.breakerOpen).toBe(false)
    fetcher.mockClear()
    await failOnce(loader, 50)
    expect(fetcher).toHaveBeenCalled()
    expect(loader.breakerOpen).toBe(true)
  })

  it('resets when the layer is switched back on', async () => {
    const loader = loaderWith(hanging)
    for (let i = 0; i < RADAR_BREAKER_FAILURES; i++) await failOnce(loader, i)
    expect(loader.breakerOpen).toBe(true)
    loader.resetBreaker()
    expect(loader.breakerOpen).toBe(false)
  })
})

describe('radar protocol registration and wiring', () => {
  it('serves a cached tile on the second load without another network fetch', async () => {
    const fetcher = vi.fn(async () => okResponse())
    const loader = loaderWith(fetcher)
    const first = await loader.load(URL1)
    const second = await loader.load(URL1)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(loader.cacheSize).toBe(1)
    expect(first).not.toBe(second)
    expect(new Uint8Array(first)).toEqual(new Uint8Array(PNG))
    structuredClone(first, { transfer: [first] })
    expect(first.byteLength).toBe(0)
    const third = await loader.load(URL1)
    expect(third.byteLength).toBe(PNG.byteLength)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('evicts radar tiles after the LRU cap', async () => {
    const fetcher = vi.fn(async () => okResponse())
    const loader = createRadarLoader({ fetch: fetcher, now: () => Date.now(), cacheCap: 2 })
    await loader.load('nexrad://6/1/1')
    await loader.load('nexrad://6/1/2')
    await loader.load('nexrad://6/1/3')
    expect(loader.cacheSize).toBe(2)
    fetcher.mockClear()
    await loader.load('nexrad://6/1/1')
    expect(fetcher).toHaveBeenCalled()
  })

  it('registers nexrad:// and serves tiles through the loader', async () => {
    const handlers = new Map<string, (p: { url: string }, a: AbortController) => Promise<{ data: ArrayBuffer }>>()
    const loader = loaderWith(async () => okResponse())
    registerRadarProtocol({ addProtocol: (name, handler) => { handlers.set(name, handler) } }, loader)
    expect([...handlers.keys()]).toEqual([RADAR_PROTOCOL])
    const out = await handlers.get('nexrad')!({ url: URL1 }, new AbortController())
    expect(new Uint8Array(out.data)).toEqual(new Uint8Array(PNG))
  })

  it('the app aborts radar on toggle-off and retile, and resets the breaker on toggle-on', () => {
    const app = readFileSync('src/publicApp.ts', 'utf8')
    expect(app).toContain('registerRadarProtocol(maplibregl)')
    expect(app).toMatch(/if \(layerId === RADAR_LAYER_ID\) \{[^}]*resetRadarBreaker\(\)[^}]*abortRadarTiles\(\)/s)
    expect(app).toMatch(/function retileRadar\(abort = true\)(?:: Promise<void>)? \{[\s\S]*?abortRadarTiles\(\)[\s\S]*?setTiles/)
  })

  it('the service worker leaves the NOAA radar host alone and never blocks tiles on cache.put', () => {
    const sw = readFileSync('public/sw.js', 'utf8')
    expect(sw).toContain("'opengeo.ncep.noaa.gov'")
    expect(sw).toMatch(/void cache\.put\(request, res\.clone\(\)\)\.catch\(\(\) => \{\}\)/)
    expect(sw).not.toMatch(/await cache\.put\(request, res\.clone\(\)\)/)
  })

  it('ships the protocol url in layers.json and the ETL', () => {
    const layers = JSON.parse(readFileSync('public/data/layers.json', 'utf8'))
    const rows = (Array.isArray(layers) ? layers : layers.layers) as Array<{ id: string; service?: { tiles?: string } }>
    expect(rows.find(row => row.id === 'weather-nexrad-radar')?.service?.tiles).toBe('nexrad://{z}/{x}/{y}')
    expect(readFileSync('scripts/etl/context_layers.py', 'utf8')).toContain('RADAR_TILES = "nexrad://{z}/{x}/{y}"')
  })
})
