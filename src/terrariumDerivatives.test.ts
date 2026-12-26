import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { ASPECT_LEGEND, ASPECT_TILES, DERIVED_TERRAIN_MAXZOOM, SLOPE_TILES } from './elevation'
import {
  ASPECT_FLAT_DEGREES,
  ASPECT_FULL_DEGREES,
  ASPECT_PROTOCOL,
  DERIVATIVE_MAX_ZOOM,
  EQUATOR_METERS_PER_PIXEL,
  LruCache,
  SLOPE_FLAT_DEGREES,
  SLOPE_ANGLE_PROTOCOL,
  SLOPE_PROTOCOL,
  TILE_SIZE,
  aspectColor,
  aspectOctant,
  computeSlopeAspect,
  createDerivativeLoader,
  decodeTerrarium,
  groundResolution,
  parseDerivativeUrl,
  registerTerrariumProtocols,
  renderDerivativeRgba,
  smoothElevation,
  rowResolutions,
  slopeColor,
  terrariumElevation,
  terrariumTileUrl,
  tileYToLat,
  type DerivativeDeps,
} from './terrariumDerivatives'

const Z = 14
const TILE_Y = 5900 // roughly 44 degrees north
const N = TILE_SIZE

function hex(rgba: ArrayLike<number>): string {
  return '#' + [0, 1, 2].map(i => Number(rgba[i]).toString(16).padStart(2, '0')).join('')
}

/** Terrain whose gradient is the given rise per meter of ground, in meters, east and south. */
function plane(riseEast: number, riseSouth: number): Float32Array {
  const res = rowResolutions(Z, TILE_Y)
  const mid = res[N >> 1]
  const out = new Float32Array(N * N)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) out[y * N + x] = 3000 + riseEast * mid * x + riseSouth * mid * y
  }
  return out
}

function centerAspect(elevation: Float32Array) {
  const grid = computeSlopeAspect(elevation, Z, TILE_Y)
  const i = (N >> 1) * N + (N >> 1)
  return { slope: grid.slope[i], aspect: grid.aspect[i], grid }
}

describe('Terrarium decoding', () => {
  it('decodes (R * 256 + G + B / 256) - 32768', () => {
    expect(terrariumElevation(128, 0, 0)).toBe(0)
    expect(terrariumElevation(128, 1, 128)).toBeCloseTo(1.5, 6)
    expect(terrariumElevation(0, 0, 0)).toBe(-32768)
    expect(terrariumElevation(129, 255, 255)).toBeCloseTo(511.996, 3)
    // Mount Whitney is about 4421 m
    expect(terrariumElevation(145, 69, 0)).toBe(4421)
  })

  it('decodes a whole RGBA buffer into meters', () => {
    const rgba = new Uint8ClampedArray(2 * 2 * 4)
    rgba.set([128, 0, 0, 255, 128, 10, 0, 255, 127, 255, 0, 255, 130, 0, 128, 255])
    const out = decodeTerrarium(rgba, 2)
    expect(Array.from(out)).toEqual([0, 10, -1, 512.5])
  })
})

describe('ground resolution', () => {
  it('matches the Web Mercator formula at the equator and at latitude', () => {
    expect(groundResolution(0, 0)).toBeCloseTo(EQUATOR_METERS_PER_PIXEL, 6)
    expect(groundResolution(14, 0)).toBeCloseTo(EQUATOR_METERS_PER_PIXEL / 2 ** 14, 9)
    expect(groundResolution(10, 60)).toBeCloseTo((EQUATOR_METERS_PER_PIXEL * 0.5) / 1024, 6)
  })

  it('gives every pixel row its own latitude, shrinking toward the poles', () => {
    const res = rowResolutions(Z, TILE_Y)
    expect(res).toHaveLength(N)
    const lat = tileYToLat(TILE_Y + 0.5 / N, Z)
    expect(res[0]).toBeCloseTo(groundResolution(Z, lat), 9)
    // Northern hemisphere: higher rows (smaller y) are farther north, so shorter ground pixels.
    expect(res[0]).toBeLessThan(res[N - 1])
  })

  it('maps tile rows to latitude', () => {
    expect(tileYToLat(2 ** 13, 14)).toBeCloseTo(0, 9)
    expect(tileYToLat(0, 0)).toBeCloseTo(85.0511287798, 6)
  })
})

describe('slope', () => {
  it('is 0 degrees on a flat plane', () => {
    const { slope, aspect, grid } = centerAspect(plane(0, 0))
    expect(slope).toBe(0)
    expect(Number.isNaN(aspect)).toBe(true)
    expect(Math.max(...grid.slope)).toBe(0)
  })

  it('is 45 degrees on a 45 degree ramp, edges included', () => {
    for (const [east, south] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const { grid } = centerAspect(plane(east, south))
      for (const i of [0, N - 1, (N - 1) * N, N * N - 1, (N >> 1) * N, (N >> 1) * N + N - 1, N >> 1]) {
        expect(grid.slope[i]).toBeCloseTo(45, 1)
      }
    }
  })

  it('is about 26.57 degrees on a 1 in 2 grade and handles diagonals', () => {
    expect(centerAspect(plane(0.5, 0)).slope).toBeCloseTo(26.565, 2)
    expect(centerAspect(plane(1, 1)).slope).toBeCloseTo((Math.atan(Math.SQRT2) * 180) / Math.PI, 2)
  })
})

describe('slope colors', () => {
  const legend = (JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
    layers: Array<{ id: string; legend?: Array<{ label: string; color: string }> }>
  }).layers.find(layer => layer.id === 'usgs-slope')!.legend!

  it('is clear when near flat and fades in just above', () => {
    expect(slopeColor(0)[3]).toBe(0)
    expect(slopeColor(SLOPE_FLAT_DEGREES)[3]).toBe(0)
    expect(slopeColor(Number.NaN)[3]).toBe(0)
    const fading = slopeColor(SLOPE_FLAT_DEGREES + 1)
    expect(fading[3]).toBeGreaterThan(0)
    expect(fading[3]).toBeLessThan(255)
    expect(slopeColor(4)[3]).toBe(255)
  })

  it('walks the existing legend: pale yellow, orange, dark red', () => {
    const [low, moderate, steep] = legend.map(entry => entry.color)
    expect([low, moderate, steep]).toEqual(['#f0f0c0', '#f07000', '#a04010'])
    expect(hex(slopeColor(SLOPE_FLAT_DEGREES + 0.0001))).toBe(low)
    expect(hex(slopeColor(20))).toBe(moderate)
    expect(hex(slopeColor(45))).toBe(steep)
    expect(hex(slopeColor(80))).toBe(steep)
  })

  it('blends between stops', () => {
    const mid = slopeColor(32)
    expect(mid[0]).toBeLessThan(0xf0)
    expect(mid[0]).toBeGreaterThan(0xa0)
    expect(mid[3]).toBe(255)
  })
})

describe('aspect', () => {
  it('keeps the legend colors exactly', () => {
    expect(ASPECT_LEGEND.map(entry => entry.color)).toEqual([
      '#84d800', '#00aa41', '#0068be', '#6900a0', '#c8009c', '#ff5064', '#ffaa46', '#fafa00',
    ])
  })

  it('bins azimuth into eight octants centered on the compass points', () => {
    expect([0, 22.4, 22.6, 45, 90, 135, 180, 225, 270, 315, 337.4, 337.6, 359.9, 360, -45].map(aspectOctant))
      .toEqual([0, 0, 1, 1, 2, 3, 4, 5, 6, 7, 7, 0, 0, 0, 7])
  })

  it('colors each octant from ASPECT_LEGEND', () => {
    ASPECT_LEGEND.forEach((entry, i) => {
      expect(hex(aspectColor(20, i * 45))).toBe(entry.color)
      expect(aspectColor(20, i * 45)[3]).toBe(255)
    })
  })

  it('leaves flat ground transparent', () => {
    expect(aspectColor(0, 123)[3]).toBe(0)
    expect(aspectColor(ASPECT_FLAT_DEGREES - 0.01, 123)[3]).toBe(0)
    expect(aspectColor(10, Number.NaN)[3]).toBe(0)
    expect(aspectColor(ASPECT_FLAT_DEGREES, 123)[3]).toBe(0)
  })

  it('fades aspect in between 3 and 6 degrees instead of a hard cutoff', () => {
    expect(ASPECT_FLAT_DEGREES).toBe(3)
    expect(ASPECT_FULL_DEGREES).toBe(6)
    expect(aspectColor(2.5, 90)[3]).toBe(0)
    expect(aspectColor(3, 90)[3]).toBe(0)
    expect(aspectColor(4.5, 90)[3]).toBe(128)
    expect(aspectColor(4.5, 90)[3]).toBeGreaterThan(0)
    expect(aspectColor(5.9, 90)[3]).toBeLessThan(255)
    expect(aspectColor(5.9, 90)[3]).toBeGreaterThan(128)
    expect(aspectColor(6, 90)[3]).toBe(255)
    expect(aspectColor(30, 90)[3]).toBe(255)
  })

  it('points downhill: north-facing -> N, east-facing -> E, south-facing -> S, west-facing -> W', () => {
    // A north-facing slope drops toward the north, so it rises toward the south.
    const north = centerAspect(plane(0, 0.5))
    expect(north.aspect).toBeCloseTo(0, 3)
    expect(hex(aspectColor(north.slope, north.aspect))).toBe('#84d800')

    const south = centerAspect(plane(0, -0.5))
    expect(south.aspect).toBeCloseTo(180, 3)
    expect(hex(aspectColor(south.slope, south.aspect))).toBe('#c8009c')

    const east = centerAspect(plane(-0.5, 0))
    expect(east.aspect).toBeCloseTo(90, 3)
    expect(hex(aspectColor(east.slope, east.aspect))).toBe('#0068be')

    const west = centerAspect(plane(0.5, 0))
    expect(west.aspect).toBeCloseTo(270, 3)
    expect(hex(aspectColor(west.slope, west.aspect))).toBe('#ffaa46')
  })

  it('reads the diagonals', () => {
    expect(centerAspect(plane(-0.5, 0.5)).aspect).toBeCloseTo(45, 2) // drops to the north-east
    expect(centerAspect(plane(-0.5, -0.5)).aspect).toBeCloseTo(135, 2)
    expect(centerAspect(plane(0.5, -0.5)).aspect).toBeCloseTo(225, 2)
    expect(centerAspect(plane(0.5, 0.5)).aspect).toBeCloseTo(315, 2)
  })
})

describe('confetti noise filtering', () => {
  const at = (x: number, y: number) => (y * N + x) * 4

  it('smooths with the 3x3 Gaussian [1 2 1; 2 4 2; 1 2 1] / 16', () => {
    const e = new Float32Array(N * N).fill(1000)
    e[50 * N + 50] += 16
    const s = smoothElevation(e)
    expect(s[50 * N + 50]).toBeCloseTo(1004, 4)
    expect(s[50 * N + 51]).toBeCloseTo(1002, 4)
    expect(s[49 * N + 50]).toBeCloseTo(1002, 4)
    expect(s[51 * N + 51]).toBeCloseTo(1001, 4)
    expect(s[50 * N + 52]).toBeCloseTo(1000, 4)
  })

  it('keeps planar ramps exact, tile borders and corners included', () => {
    const e = plane(0.7, -0.3)
    const s = smoothElevation(e)
    for (let i = 0; i < e.length; i++) expect(s[i]).toBeCloseTo(e[i], 2)
  })

  it('leaves a flat plane with a single-pixel 0.4 m noise bump fully transparent in Aspect', () => {
    const e = plane(0, 0)
    e[128 * N + 128] += 0.4
    const out = renderDerivativeRgba('aspect', e, Z, TILE_Y)
    let visible = 0
    for (let i = 3; i < out.length; i += 4) if (out[i] !== 0) visible++
    expect(visible).toBe(0)
  })

  it('still removes the confetti halo a larger 1.5 m single-pixel bump would paint', () => {
    const e = plane(0, 0)
    e[128 * N + 128] += 1.5
    const raw = computeSlopeAspect(e, Z, TILE_Y)
    expect(Array.from(raw.slope).filter(v => v >= 2).length).toBeGreaterThan(0)
    const out = renderDerivativeRgba('aspect', e, Z, TILE_Y)
    let visible = 0
    for (let i = 3; i < out.length; i += 4) if (out[i] !== 0) visible++
    expect(visible).toBe(0)
  })

  it('keeps 45 degree north, south, east, and west ramps on the exact legend colors at full opacity', () => {
    const cases: Array<[number, number, string]> = [
      [0, 1, '#84d800'], // rises south, faces north
      [0, -1, '#c8009c'], // faces south
      [-1, 0, '#0068be'], // faces east
      [1, 0, '#ffaa46'], // faces west
    ]
    for (const [east, south, color] of cases) {
      const out = renderDerivativeRgba('aspect', plane(east, south), Z, TILE_Y)
      for (const [x, y] of [[128, 128], [0, 0], [N - 1, 0], [0, N - 1], [N - 1, N - 1], [0, 128], [N - 1, 128], [128, 0], [128, N - 1]]) {
        const o = at(x, y)
        expect(hex(out.subarray(o, o + 4))).toBe(color)
        expect(out[o + 3]).toBe(255)
      }
    }
  })

  it('feathers a gentle ~4.5 degree ramp to partial alpha', () => {
    const rise = Math.tan((4.5 * Math.PI) / 180)
    for (const [east, south] of [[rise, 0], [-rise, 0], [0, rise], [0, -rise]]) {
      const out = renderDerivativeRgba('aspect', plane(east, south), Z, TILE_Y)
      const o = at(128, 128)
      expect(out[o + 3]).toBeGreaterThan(100)
      expect(out[o + 3]).toBeLessThan(160)
    }
  })
})

describe('tile rendering', () => {
  it('renders 256 x 256 RGBA with a transparent flat tile for both layers', () => {
    for (const kind of ['slope', 'aspect'] as const) {
      const out = renderDerivativeRgba(kind, plane(0, 0), Z, TILE_Y)
      expect(out).toHaveLength(N * N * 4)
      expect(out.every((v, i) => i % 4 !== 3 || v === 0)).toBe(true)
    }
  })

  it('paints a west-facing slope in the W color on every pixel', () => {
    const rgba = renderDerivativeRgba('aspect', plane(0.5, 0), Z, TILE_Y)
    for (const px of [0, 1000, N * N - 1]) expect(hex(rgba.subarray(px * 4, px * 4 + 4))).toBe('#ffaa46')
    const slopeRgba = renderDerivativeRgba('slope', plane(0.5, 0), Z, TILE_Y)
    expect(slopeRgba[3]).toBe(255)
    expect(slopeRgba[0]).toBeGreaterThan(slopeRgba[2])
  })
})

describe('protocol urls', () => {
  it('parses slope and aspect tile urls', () => {
    expect(parseDerivativeUrl('terrarium-slope://12/345/678')).toEqual({ kind: 'slope', z: 12, x: 345, y: 678 })
    expect(parseDerivativeUrl('terrarium-aspect://0/0/0')).toEqual({ kind: 'aspect', z: 0, x: 0, y: 0 })
    expect(parseDerivativeUrl('terrarium-slope-angle://12/345/678')).toEqual({ kind: 'slope-angle', z: 12, x: 345, y: 678 })
    expect(parseDerivativeUrl('terrarium-slope://3/8/0')).toBeNull()
    expect(parseDerivativeUrl('terrarium-other://1/0/0')).toBeNull()
    expect(parseDerivativeUrl('https://example.com/1/0/0')).toBeNull()
  })

  it('builds the AWS Terrarium url', () => {
    expect(terrariumTileUrl(14, 3, 9)).toBe('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/3/9.png')
  })
})

describe('LRU cache', () => {
  it('evicts the least recently used entry past its limit', () => {
    const cache = new LruCache<number>(2)
    cache.set('a', 1)
    cache.set('b', 2)
    expect(cache.get('a')).toBe(1)
    cache.set('c', 3)
    expect(cache.get('b')).toBeUndefined()
    expect(cache.get('a')).toBe(1)
    expect(cache.get('c')).toBe(3)
    expect(cache.size).toBe(2)
  })
})

function terrariumPixels(elevation: Float32Array): { data: Uint8ClampedArray; size: number } {
  const data = new Uint8ClampedArray(N * N * 4)
  for (let i = 0; i < elevation.length; i++) {
    const v = Math.round((elevation[i] + 32768) * 256)
    data[i * 4] = Math.floor(v / 65536)
    data[i * 4 + 1] = Math.floor(v / 256) % 256
    data[i * 4 + 2] = v % 256
    data[i * 4 + 3] = 255
  }
  return { data, size: N }
}

function fakeDeps(overrides: Partial<DerivativeDeps> = {}): DerivativeDeps & { loadPixels: ReturnType<typeof vi.fn> } {
  const loadPixels = vi.fn(async () => terrariumPixels(plane(0.5, 0)))
  const encodePng = vi.fn(async (rgba: Uint8ClampedArray) => rgba.slice().buffer as ArrayBuffer)
  return { loadPixels, encodePng, ...overrides } as DerivativeDeps & { loadPixels: ReturnType<typeof vi.fn> }
}

describe('tile loader', () => {
  it('round trips Terrarium bytes into the aspect color', async () => {
    const loader = createDerivativeLoader(fakeDeps())
    const png = await loader.load({ kind: 'aspect', z: Z, x: 3000, y: TILE_Y }, new AbortController().signal)
    const bytes = new Uint8Array(png)
    expect(hex(bytes.subarray((N * 128 + 128) * 4))).toBe('#ffaa46')
  })

  it('downloads a DEM tile once for Slope, Aspect, and repeat requests', async () => {
    const deps = fakeDeps()
    const loader = createDerivativeLoader(deps)
    const signal = new AbortController().signal
    await loader.load({ kind: 'slope', z: Z, x: 1, y: TILE_Y }, signal)
    await loader.load({ kind: 'aspect', z: Z, x: 1, y: TILE_Y }, signal)
    await loader.load({ kind: 'slope', z: Z, x: 1, y: TILE_Y }, signal)
    expect(deps.loadPixels).toHaveBeenCalledTimes(1)
    expect(deps.loadPixels).toHaveBeenCalledWith('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/1/' + TILE_Y + '.png', signal)
    await loader.load({ kind: 'slope', z: Z, x: 2, y: TILE_Y }, signal)
    expect(deps.loadPixels).toHaveBeenCalledTimes(2)
  })

  it('shares one download between simultaneous requests', async () => {
    const deps = fakeDeps()
    const loader = createDerivativeLoader(deps)
    const a = new AbortController()
    const b = new AbortController()
    await Promise.all([
      loader.load({ kind: 'slope', z: Z, x: 7, y: TILE_Y }, a.signal),
      loader.load({ kind: 'aspect', z: Z, x: 7, y: TILE_Y }, b.signal),
    ])
    expect(deps.loadPixels).toHaveBeenCalledTimes(1)
  })

  it('bounds the DEM cache', async () => {
    const deps = fakeDeps({ cacheLimit: 3 })
    const loader = createDerivativeLoader(deps)
    for (let x = 0; x < 6; x++) await loader.load({ kind: 'slope', z: Z, x, y: TILE_Y }, new AbortController().signal)
    expect(loader.cacheSize()).toBe(3)
  })

  it('answers a missing DEM tile with a transparent PNG', async () => {
    const deps = fakeDeps({ loadPixels: vi.fn(async () => null) })
    const loader = createDerivativeLoader(deps)
    const png = await loader.load({ kind: 'slope', z: Z, x: 9, y: TILE_Y }, new AbortController().signal)
    expect(new Uint8Array(png).every(v => v === 0)).toBe(true)
  })

  it('rejects with AbortError when canceled, and caches nothing', async () => {
    const controller = new AbortController()
    const deps = fakeDeps({
      loadPixels: vi.fn((_url: string, signal: AbortSignal) => new Promise<never>((_, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      })),
    })
    const loader = createDerivativeLoader(deps)
    const pending = loader.load({ kind: 'slope', z: Z, x: 4, y: TILE_Y }, controller.signal)
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(loader.cacheSize()).toBe(0)
  })

  it('lets a live request retry when the starter of a shared download cancels', async () => {
    const starter = new AbortController()
    let calls = 0
    const deps = fakeDeps({
      loadPixels: vi.fn((_url: string, signal: AbortSignal) => {
        calls++
        if (calls === 1) {
          return new Promise<never>((_, reject) => {
            signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
          })
        }
        return Promise.resolve(terrariumPixels(plane(0, 0.5)))
      }),
    })
    const loader = createDerivativeLoader(deps)
    const first = loader.load({ kind: 'slope', z: Z, x: 5, y: TILE_Y }, starter.signal)
    const second = loader.load({ kind: 'aspect', z: Z, x: 5, y: TILE_Y }, new AbortController().signal)
    starter.abort()
    await expect(first).rejects.toMatchObject({ name: 'AbortError' })
    const png = new Uint8Array(await second)
    expect(hex(png.subarray((N * 128 + 128) * 4))).toBe('#84d800')
    expect(calls).toBe(2)
  })

  it('does not hide real network errors', async () => {
    const deps = fakeDeps({ loadPixels: vi.fn(async () => { throw new Error('boom') }) })
    const loader = createDerivativeLoader(deps)
    await expect(loader.load({ kind: 'slope', z: Z, x: 6, y: TILE_Y }, new AbortController().signal)).rejects.toThrow('boom')
  })
})

describe('MapLibre registration', () => {
  it('registers both protocols and answers with PNG bytes', async () => {
    const handlers = new Map<string, (params: { url: string }, abort: AbortController) => Promise<{ data: ArrayBuffer }>>()
    registerTerrariumProtocols({ addProtocol: (name, handler) => void handlers.set(name, handler) }, fakeDeps())
    expect([...handlers.keys()].sort()).toEqual([ASPECT_PROTOCOL, SLOPE_ANGLE_PROTOCOL, SLOPE_PROTOCOL].sort())
    const res = await handlers.get(SLOPE_PROTOCOL)!({ url: 'terrarium-slope://14/2/' + TILE_Y }, new AbortController())
    expect(res.data.byteLength).toBe(N * N * 4)
    await expect(handlers.get(ASPECT_PROTOCOL)!({ url: 'terrarium-aspect://bad' }, new AbortController())).rejects.toThrow()
  })
})

describe('layer registry wiring', () => {
  const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
    layers: Array<{ id: string; attribution: string; disclaimer: string; service?: Record<string, unknown> }>
  }
  const find = (id: string) => registry.layers.find(layer => layer.id === id)!

  it('serves Slope and Aspect from the custom protocols with a z14 source cap', () => {
    expect(DERIVATIVE_MAX_ZOOM).toBe(14)
    expect(DERIVED_TERRAIN_MAXZOOM).toBe(DERIVATIVE_MAX_ZOOM)
    expect(find('usgs-slope').service).toMatchObject({ mode: 'raster', tiles: SLOPE_TILES, maxzoom: 14, opacity: 0.42, stack: 'under' })
    expect(find('usgs-aspect').service).toMatchObject({ mode: 'raster', tiles: ASPECT_TILES, maxzoom: 14, opacity: 0.42, stack: 'under' })
    expect(SLOPE_TILES).toBe('terrarium-slope://{z}/{x}/{y}')
    expect(ASPECT_TILES).toBe('terrarium-aspect://{z}/{x}/{y}')
  })

  it('credits USGS 3DEP and AWS Open Data Terrain Tiles and says it computes in the browser', () => {
    for (const id of ['usgs-slope', 'usgs-aspect']) {
      expect(find(id).attribution).toBe('U.S. Geological Survey 3D Elevation Program; AWS Open Data Terrain Tiles')
      expect(find(id).disclaimer).toContain('computed in your browser')
    }
  })

  it('leaves contours and hillshade on their original services', () => {
    expect(find('usgs-hillshade').service?.tiles).toContain('basemap.nationalmap.gov')
    expect(String(find('usgs-contours').service?.tiles)).toContain('elevation.nationalmap.gov')
  })
})

describe('concurrency limiting and abort cleanup', () => {
  it('caps concurrent DEM downloads and immediately drops aborted queued tiles', async () => {
    let active = 0
    let maxActive = 0
    const started: string[] = []
    const releases: Array<() => void> = []
    const flatRgba = new Uint8ClampedArray(N * N * 4)
    for (let i = 0; i < N * N; i++) {
      flatRgba[i * 4] = 128
      flatRgba[i * 4 + 3] = 255
    }

    const deps: DerivativeDeps = {
      maxConcurrent: 2,
      async loadPixels(url, signal) {
        if (signal.aborted) throw new DOMException('aborted', 'AbortError')
        started.push(url)
        active++
        if (active > maxActive) maxActive = active
        await new Promise<void>(resolve => releases.push(resolve))
        active--
        return { data: flatRgba, size: N }
      },
      async encodePng(rgba) {
        return rgba.buffer.slice(0) as ArrayBuffer
      },
    }

    const loader = createDerivativeLoader(deps)
    const controllers = Array.from({ length: 6 }, () => new AbortController())
    const jobs = controllers.map((ac, idx) =>
      loader.load({ kind: 'slope', z: Z, x: idx + 10, y: TILE_Y }, ac.signal),
    )

    // Let first 2 acquire slots; remaining 4 wait in queue.
    await Promise.resolve()
    await Promise.resolve()
    expect(maxActive).toBe(2)
    expect(started).toHaveLength(2)

    // Abort two queued tiles (indices 2 and 3) before they ever start.
    controllers[2].abort()
    controllers[3].abort()
    await expect(jobs[2]).rejects.toMatchObject({ name: 'AbortError' })
    await expect(jobs[3]).rejects.toMatchObject({ name: 'AbortError' })

    // Drain remaining active + queued tiles.
    while (releases.length > 0 || active > 0) {
      const next = releases.shift()
      if (next) next()
      await new Promise(r => setTimeout(r, 0))
    }

    const settled = await Promise.all([jobs[0], jobs[1], jobs[4], jobs[5]])
    expect(settled).toHaveLength(4)
    expect(maxActive).toBe(2)
    // Aborted queued tiles (x=12, x=13) never even called loadPixels.
    expect(started).toHaveLength(4)
    expect(started.some(u => u.includes('/12/'))).toBe(false)
    expect(started.some(u => u.includes('/13/'))).toBe(false)
  })
})
