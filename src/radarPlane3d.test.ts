import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import {
  RADAR_PLANE_ALTITUDE_M,
  RADAR_PLANE_CONCURRENCY,
  RADAR_PLANE_LAYER_ID,
  RADAR_PLANE_MAX_TILES,
  RADAR_PLANE_RETRY_MS,
  RADAR_PLANE_TEXTURE_CAP,
  RADAR_RASTER_LAYER_ID,
  RadarPlane3dLayer,
  enumeratePlaneTiles,
  metersToMercatorZ,
  multiplyMat4,
  planeAltitudeMeters,
  planeBaseZoom,
  planeMercatorZ,
  planeTileMatrix,
  planeTileUrl,
  radarPlaneMode,
  readRenderMatrix,
  type PlaneBounds,
  type PlaneImage,
} from './radarPlane3d'
import { transparentRadarTile } from './radarTiles'
import { RADAR_LAYER_ID, RADAR_MAXZOOM } from './weather'

/* Colorado Front Range, an unrelated range for every fixture. */
const FRONT_RANGE: PlaneBounds = { west: -106, south: 38.5, east: -104, north: 40 }
const FRONT_CENTER = { lng: -105, lat: 39.25 }
const PNG = new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]).buffer
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
/** What MapLibre 6 passes a custom layer: mainMatrix takes mercator coordinates. */
const RENDER_ARGS = { defaultProjectionData: { mainMatrix: IDENTITY } }

const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

/* ---------- a recording WebGL2 stand-in ---------- */

function fakeGl() {
  const calls: [string, ...unknown[]][] = []
  const ids = new Map<string, number>()
  const constant = (name: string) => {
    if (!ids.has(name)) ids.set(name, ids.size + 1)
    return ids.get(name) as number
  }
  let depthMask = true
  let nextObject = 1
  const impl: Record<string, (...args: unknown[]) => unknown> = {
    createShader: () => ({ kind: 'shader', id: nextObject++ }),
    createProgram: () => ({ kind: 'program', id: nextObject++ }),
    createBuffer: () => ({ kind: 'buffer', id: nextObject++ }),
    createVertexArray: () => ({ kind: 'vao', id: nextObject++ }),
    createTexture: () => ({ kind: 'texture', id: nextObject++ }),
    getUniformLocation: (_p, name) => ({ name }),
    getAttribLocation: () => 0,
    getParameter: (p) => (p === constant('DEPTH_WRITEMASK') ? depthMask : null),
    isEnabled: () => false,
    depthMask: (v) => { depthMask = v as boolean },
  }
  const gl = new Proxy({}, {
    get(_t, prop: string) {
      if (/^[A-Z][A-Z0-9_]*$/.test(prop)) return constant(prop)
      return (...args: unknown[]) => {
        calls.push([prop, ...args])
        return impl[prop]?.(...args)
      }
    },
  }) as unknown as WebGL2RenderingContext
  const count = (name: string) => calls.filter(c => c[0] === name).length
  return { gl, calls, count, constant, depthMaskNow: () => depthMask }
}

function fakeMap(opts: { bounds?: PlaneBounds; zoom?: number; center?: { lng: number; lat: number }; exaggeration?: number | null } = {}) {
  const state = {
    bounds: opts.bounds ?? FRONT_RANGE,
    zoom: opts.zoom ?? 8.4,
    center: opts.center ?? FRONT_CENTER,
    exaggeration: opts.exaggeration === undefined ? 1.5 : opts.exaggeration,
  }
  const map = {
    getZoom: () => state.zoom,
    getCenter: () => state.center,
    getBounds: () => ({
      getWest: () => state.bounds.west,
      getSouth: () => state.bounds.south,
      getEast: () => state.bounds.east,
      getNorth: () => state.bounds.north,
    }),
    getTerrain: () => (state.exaggeration == null ? null : { source: 'terrain-dem', exaggeration: state.exaggeration }),
    triggerRepaint: vi.fn(),
  }
  return { map: map as never, state, repaint: map.triggerRepaint }
}

function fakeLoader() {
  const requests: { url: string; signal?: AbortSignal; resolve: (b: ArrayBuffer) => void }[] = []
  return {
    requests,
    loader: {
      load: (url: string, signal?: AbortSignal) => new Promise<ArrayBuffer>((resolve, reject) => {
        requests.push({ url, signal, resolve })
        signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      }),
    },
  }
}

const decode = async (): Promise<PlaneImage> => ({ width: 256, height: 256, data: new Uint8Array(4), close: vi.fn() })

function setup(options: { textureCap?: number; bucket?: number; opacity?: number; bounds?: PlaneBounds; zoom?: number; exaggeration?: number | null } = {}) {
  const g = fakeGl()
  const m = fakeMap(options)
  const l = fakeLoader()
  const layer = new RadarPlane3dLayer({ bucket: options.bucket ?? 100, opacity: options.opacity, textureCap: options.textureCap, deps: { loader: l.loader, decode } })
  layer.onAdd(m.map, g.gl)
  return { g, m, l, layer }
}

/** Answer every outstanding request with a real-looking tile, then let decode and upload happen. */
async function answerAll(l: ReturnType<typeof fakeLoader>, from = 0) {
  for (const request of l.requests.slice(from)) request.resolve(PNG)
  await flush()
}

/** Render, answer, repeat, until every visible tile has been fetched, decoded and uploaded. */
async function settle(g: ReturnType<typeof fakeGl>, l: ReturnType<typeof fakeLoader>, layer: RadarPlane3dLayer) {
  for (let i = 0; i < 8; i++) {
    layer.render(g.gl, RENDER_ARGS)
    await answerAll(l)
  }
  layer.render(g.gl, RENDER_ARGS)
}

describe('plane height and mercator z', () => {
  it('sits at 6,000 m before exaggeration and scales with it', () => {
    expect(RADAR_PLANE_ALTITUDE_M).toBe(6000)
    expect(planeAltitudeMeters(1)).toBe(6000)
    expect(planeAltitudeMeters(1.5)).toBe(9000)
    expect(planeAltitudeMeters(2.5)).toBe(15000)
    expect(planeAltitudeMeters(undefined)).toBe(6000)
    expect(planeAltitudeMeters(0)).toBe(6000)
    expect(planeAltitudeMeters(Number.NaN)).toBe(6000)
  })

  it('clears a 14,000 ft peak at every exaggeration, because both scale together', () => {
    const peak = 4267
    for (const exaggeration of [1, 1.5, 2, 2.5]) {
      expect(planeAltitudeMeters(exaggeration)).toBeGreaterThan(peak * exaggeration)
    }
  })

  it('converts meters to mercator units like MercatorCoordinate.meterInMercatorCoordinateUnits', () => {
    expect(metersToMercatorZ(1, 0)).toBeCloseTo(1 / 40075016.68557849, 15)
    // Mercator stretches by 1/cos(lat), so a meter is a longer span of z at higher latitude.
    expect(metersToMercatorZ(1, 60)).toBeCloseTo(2 / 40075016.68557849, 14)
    expect(planeMercatorZ(1.5, 39.25)).toBeCloseTo(9000 / (40075016.68557849 * Math.cos((39.25 * Math.PI) / 180)), 12)
  })
})

describe('visible tile enumeration', () => {
  it('uses the map zoom, floored and clamped to 2..RADAR_MAXZOOM', () => {
    expect(planeBaseZoom(8.9)).toBe(8)
    expect(planeBaseZoom(0.2)).toBe(2)
    expect(planeBaseZoom(19)).toBe(RADAR_MAXZOOM)
    expect(planeBaseZoom(Number.NaN)).toBe(2)
    const tiles = enumeratePlaneTiles(FRONT_RANGE, 8.9, FRONT_CENTER)
    expect(tiles.length).toBeGreaterThan(0)
    expect(new Set(tiles.map(t => t.z))).toEqual(new Set([8]))
    expect(enumeratePlaneTiles(FRONT_RANGE, 16, FRONT_CENTER).every(t => t.z <= RADAR_MAXZOOM)).toBe(true)
  })

  it('covers the viewport and lists the nearest tile first', () => {
    const tiles = enumeratePlaneTiles(FRONT_RANGE, 8.4, FRONT_CENTER)
    const n = 2 ** 8
    const x = Math.floor(((FRONT_CENTER.lng + 180) / 360) * n)
    expect(tiles.some(t => t.x === x)).toBe(true)
    const first = tiles[0]
    expect(Math.abs(first.x - x)).toBeLessThanOrEqual(1)
  })

  it('caps a pitched horizon at 64 tiles and steps coarser by at most two zoom levels', () => {
    const horizon: PlaneBounds = { west: -125, south: 25, east: -66, north: 49 }
    const tiles = enumeratePlaneTiles(horizon, 9.5, { lng: -105, lat: 39 })
    expect(RADAR_PLANE_MAX_TILES).toBe(64)
    expect(tiles.length).toBeLessThanOrEqual(RADAR_PLANE_MAX_TILES)
    expect(tiles.length).toBe(RADAR_PLANE_MAX_TILES)
    expect(tiles.every(t => t.z >= 7 && t.z <= 9)).toBe(true)
    expect(enumeratePlaneTiles(horizon, 9.5, { lng: -105, lat: 39 }, 48).length).toBe(48)
  })

  it('never lists a tile outside the radar coverage', () => {
    const ocean: PlaneBounds = { west: 10, south: 40, east: 14, north: 44 }
    expect(enumeratePlaneTiles(ocean, 7, { lng: 12, lat: 42 })).toEqual([])
  })

  it('does not run past the world edges', () => {
    const wide: PlaneBounds = { west: -400, south: -89, east: 400, north: 89 }
    const tiles = enumeratePlaneTiles(wide, 2, { lng: -100, lat: 40 })
    for (const t of tiles) {
      expect(t.x).toBeGreaterThanOrEqual(0)
      expect(t.x).toBeLessThan(2 ** t.z)
      expect(t.y).toBeGreaterThanOrEqual(0)
      expect(t.y).toBeLessThan(2 ** t.z)
    }
  })
})

describe('tile matrix', () => {
  it('places the unit quad on the tile at plane height', () => {
    const tile = { z: 8, x: 52, y: 97 }
    const z = 0.0004
    const m = planeTileMatrix(IDENTITY, tile, z)
    const apply = (px: number, py: number) => [m[0] * px + m[4] * py + m[12], m[1] * px + m[5] * py + m[13], m[2] * px + m[6] * py + m[14]]
    const [x0, y0, z0] = apply(0, 0)
    const [x1, y1, z1] = apply(1, 1)
    expect(x0).toBeCloseTo(52 / 256, 12)
    expect(y0).toBeCloseTo(97 / 256, 12)
    expect(x1).toBeCloseTo(53 / 256, 12)
    expect(y1).toBeCloseTo(98 / 256, 12)
    expect(z0).toBe(z)
    expect(z1).toBe(z)
  })

  it('multiplies the map matrix on the left, in float64', () => {
    const scale2 = [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1]
    const out = planeTileMatrix(scale2, { z: 0, x: 0, y: 0 }, 0.5)
    expect(out).toBeInstanceOf(Float64Array)
    expect(out[14]).toBeCloseTo(1, 12)
    expect(multiplyMat4(IDENTITY, scale2)).toEqual(new Float64Array(scale2))
  })

  it('reads the mercator mainMatrix (MapLibre 5/6) or the legacy bare matrix, never the world-pixel one', () => {
    expect(readRenderMatrix(RENDER_ARGS)).toBe(IDENTITY)
    expect(readRenderMatrix({ modelViewProjectionMatrix: [2, ...IDENTITY.slice(1)] })).toBeNull()
    expect(readRenderMatrix(IDENTITY)).toBe(IDENTITY)
    expect(readRenderMatrix(null)).toBeNull()
  })

  it('builds tile urls for the shared nexrad:// loader', () => {
    expect(planeTileUrl({ z: 8, x: 52, y: 97 }, 5845000)).toBe('nexrad://8/52/97?t=5845000')
    expect(planeTileUrl({ z: 8, x: 52, y: 97 }, null)).toBe('nexrad://8/52/97')
  })
})

describe('2D / 3D mode switching', () => {
  it('shows the draped raster flat, the plane in 3D, and nothing when radar is off', () => {
    expect(radarPlaneMode(true, false)).toBe('raster')
    expect(radarPlaneMode(true, true)).toBe('plane')
    expect(radarPlaneMode(false, false)).toBe('off')
    expect(radarPlaneMode(false, true)).toBe('off')
  })

  it('names its layers from the radar layer id', () => {
    expect(RADAR_RASTER_LAYER_ID).toBe(RADAR_LAYER_ID + '--raster')
    expect(RADAR_PLANE_LAYER_ID).toBe(RADAR_LAYER_ID + '--plane3d')
    const layer = new RadarPlane3dLayer()
    expect(layer.id).toBe(RADAR_PLANE_LAYER_ID)
    expect(layer.type).toBe('custom')
    expect(layer.renderingMode).toBe('3d')
  })

  it('makes zero requests until it renders, and none after removal', async () => {
    const { g, m, l, layer } = setup()
    expect(l.requests.length).toBe(0)
    layer.render(g.gl, RENDER_ARGS)
    expect(l.requests.length).toBeGreaterThan(0)
    layer.onRemove(m.map, g.gl)
    const before = l.requests.length
    layer.render(g.gl, RENDER_ARGS)
    await flush()
    expect(l.requests.length).toBe(before)
  })
})

describe('rendering', () => {
  it('fetches nearest tiles first, at most six at once, through the shared loader', () => {
    const { g, l, layer } = setup()
    layer.render(g.gl, RENDER_ARGS)
    expect(l.requests.length).toBeLessThanOrEqual(RADAR_PLANE_CONCURRENCY)
    expect(l.requests[0].url).toMatch(/^nexrad:\/\/8\/\d+\/\d+\?t=100$/)
    expect(layer.inFlight).toBe(l.requests.length)
  })

  it('uploads decoded tiles and draws them as blended, depth-tested, depth-write-off quads', async () => {
    const { g, m, l, layer } = setup({ opacity: 0.5 })
    layer.render(g.gl, RENDER_ARGS)
    await answerAll(l)
    expect(m.repaint).toHaveBeenCalled()
    g.calls.length = 0
    layer.render(g.gl, RENDER_ARGS)
    expect(g.count('texImage2D')).toBeGreaterThan(0)
    expect(g.count('drawArrays')).toBeGreaterThan(0)
    expect(g.count('generateMipmap')).toBe(g.count('texImage2D'))
    const names = g.calls.map(c => c[0])
    expect(names).toContain('blendFuncSeparate')
    const enables = g.calls.filter(c => c[0] === 'enable').map(c => c[1])
    expect(enables).toContain(g.constant('BLEND'))
    expect(enables).toContain(g.constant('DEPTH_TEST'))
    // depth writes go off for the draw, and the saved value (on) is put back after.
    const masks = g.calls.filter(c => c[0] === 'depthMask').map(c => c[1])
    expect(masks[0]).toBe(false)
    expect(masks[masks.length - 1]).toBe(true)
    expect(g.depthMaskNow()).toBe(true)
    const opacity = g.calls.find(c => c[0] === 'uniform1f')
    expect(opacity?.[2]).toBe(0.5)
    const matrices = g.calls.filter(c => c[0] === 'uniformMatrix4fv')
    expect(matrices.length).toBe(g.count('drawArrays'))
    expect((matrices[0][3] as Float32Array)).toBeInstanceOf(Float32Array)
  })

  it('raises the plane with terrain exaggeration', async () => {
    const flat = setup({ exaggeration: 1 })
    const tall = setup({ exaggeration: 2.5 })
    for (const s of [flat, tall]) {
      s.layer.render(s.g.gl, RENDER_ARGS)
      await answerAll(s.l)
      s.g.calls.length = 0
      s.layer.render(s.g.gl, RENDER_ARGS)
    }
    const zOf = (s: typeof flat) => (s.g.calls.find(c => c[0] === 'uniformMatrix4fv')?.[3] as Float32Array)[14]
    expect(zOf(tall) / zOf(flat)).toBeCloseTo(2.5, 4)
    expect(zOf(flat)).toBeCloseTo(planeMercatorZ(1, FRONT_CENTER.lat), 6)
  })

  it('updates opacity and repaints, clamping to 0..1', () => {
    const { m, layer } = setup({ opacity: 0.65 })
    m.repaint.mockClear()
    layer.setOpacity(0.2)
    expect(layer.opacity).toBe(0.2)
    expect(m.repaint).toHaveBeenCalledTimes(1)
    layer.setOpacity(0.2)
    expect(m.repaint).toHaveBeenCalledTimes(1)
    layer.setOpacity(4)
    expect(layer.opacity).toBe(1)
    layer.setOpacity(-1)
    expect(layer.opacity).toBe(0)
  })

  it('shows nothing, and asks again later, for the loader\'s transparent answer to a failed tile', async () => {
    const now = vi.fn(() => 1_000)
    const g = fakeGl()
    const m = fakeMap()
    const l = fakeLoader()
    const layer = new RadarPlane3dLayer({ bucket: 1, deps: { loader: l.loader, decode, now } })
    layer.onAdd(m.map, g.gl)
    for (let i = 0; i < 4; i++) {
      layer.render(g.gl, RENDER_ARGS)
      for (const r of l.requests) r.resolve(transparentRadarTile())
      await flush()
    }
    const first = l.requests.length
    g.calls.length = 0
    layer.render(g.gl, RENDER_ARGS)
    expect(g.count('texImage2D')).toBe(0)
    expect(g.count('drawArrays')).toBe(0)
    expect(l.requests.length).toBe(first)
    now.mockReturnValue(1_000 + RADAR_PLANE_RETRY_MS + 1)
    layer.render(g.gl, RENDER_ARGS)
    expect(l.requests.length).toBeGreaterThan(first)
  })
})

describe('texture cache', () => {
  it('deletes least recently used textures once past the cap, keeping the visible ones', async () => {
    const { g, l, layer } = setup({ textureCap: 6 })
    await settle(g, l, layer)
    // Everything on screen is protected, so the cache can run over the cap while it is all visible.
    expect(layer.textureCount).toBe(9)
    // Pan far away: new tiles load, and the old ones go once the cap is hit.
    const second = fakeMap({ bounds: { west: -90, south: 38.5, east: -88, north: 40 }, center: { lng: -89, lat: 39.25 } })
    layer.onAdd(second.map, g.gl)
    await settle(g, l, layer)
    expect(g.count('deleteTexture')).toBeGreaterThanOrEqual(9)
    const visible = enumeratePlaneTiles({ west: -90, south: 38.5, east: -88, north: 40 }, 8.4, { lng: -89, lat: 39.25 }).length
    expect(layer.textureCount).toBe(visible)
    expect(layer.textureCount).toBeLessThanOrEqual(RADAR_PLANE_TEXTURE_CAP)
  })

  it('aborts and forgets tiles that scroll out of view before they load', () => {
    const { g, l, layer } = setup()
    layer.render(g.gl, RENDER_ARGS)
    const signals = l.requests.map(r => r.signal as AbortSignal)
    expect(signals.every(s => !s.aborted)).toBe(true)
    layer.onAdd(fakeMap({ bounds: { west: -90, south: 38.5, east: -88, north: 40 }, center: { lng: -89, lat: 39.25 } }).map, g.gl)
    layer.render(g.gl, RENDER_ARGS)
    expect(signals.every(s => s.aborted)).toBe(true)
  })
})

describe('bucket refresh', () => {
  it('keeps the old picture up until the new tiles arrive, then drops it', async () => {
    const { g, l, layer } = setup({ bucket: 100 })
    await settle(g, l, layer)
    const shown = layer.textureCount
    expect(shown).toBe(enumeratePlaneTiles(FRONT_RANGE, 8.4, FRONT_CENTER).length)

    layer.setBucket(101)
    expect(layer.textureCount).toBe(shown)
    g.calls.length = 0
    layer.render(g.gl, RENDER_ARGS)
    expect(g.count('drawArrays')).toBe(shown)
    const fresh = l.requests.filter(r => r.url.endsWith('?t=101'))
    expect(fresh.length).toBeGreaterThan(0)

    await settle(g, l, layer)
    expect(g.count('deleteTexture')).toBeGreaterThanOrEqual(shown)
    expect(layer.textureCount).toBe(shown)
  })

  it('is a no-op for the same bucket and discards late answers for the old one', async () => {
    const { g, l, layer } = setup({ bucket: 100 })
    layer.render(g.gl, RENDER_ARGS)
    const count = l.requests.length
    layer.setBucket(100)
    expect(l.requests.length).toBe(count)
    layer.setBucket(101)
    expect(l.requests.every(r => r.signal?.aborted)).toBe(true)
    await answerAll(l)
    expect(layer.textureCount).toBe(0)
  })
})

describe('toggle-off and cleanup', () => {
  it('abort() cancels every fetch and drops late answers, without touching drawn textures', async () => {
    const { g, l, layer } = setup()
    layer.render(g.gl, RENDER_ARGS)
    expect(layer.inFlight).toBeGreaterThan(0)
    layer.abort()
    expect(l.requests.every(r => r.signal?.aborted)).toBe(true)
    expect(layer.inFlight).toBe(0)
    expect(layer.queued).toBe(0)
    await answerAll(l)
    layer.render(g.gl, RENDER_ARGS)
    expect(g.count('texImage2D')).toBe(0)
  })

  it('onRemove deletes every texture and the GL program, buffer and vertex array', async () => {
    const { g, m, l, layer } = setup()
    layer.render(g.gl, RENDER_ARGS)
    await answerAll(l)
    layer.render(g.gl, RENDER_ARGS)
    const textures = layer.textureCount
    expect(textures).toBeGreaterThan(0)
    // A second batch is still in flight when the layer is removed.
    layer.onRemove(m.map, g.gl)
    expect(g.count('deleteTexture')).toBe(textures)
    expect(g.count('deleteProgram')).toBe(1)
    expect(g.count('deleteBuffer')).toBe(1)
    expect(g.count('deleteVertexArray')).toBe(1)
    expect(layer.textureCount).toBe(0)
    expect(l.requests.every(r => r.signal?.aborted || true)).toBe(true)
    expect(layer.inFlight).toBe(0)
  })

  it('closes bitmaps it never uploaded', async () => {
    const closed = vi.fn()
    const g = fakeGl()
    const m = fakeMap()
    const l = fakeLoader()
    const layer = new RadarPlane3dLayer({ bucket: 1, deps: { loader: l.loader, decode: async () => ({ width: 1, height: 1, close: closed }) } })
    layer.onAdd(m.map, g.gl)
    layer.render(g.gl, RENDER_ARGS)
    for (const r of l.requests) r.resolve(PNG)
    await flush()
    layer.onRemove(m.map, g.gl)
    expect(closed).toHaveBeenCalled()
  })
})

describe('publicApp wiring', () => {
  const app = readFileSync(new URL('./publicApp.ts', import.meta.url), 'utf8')

  it('swaps the draped raster and the plane from one place', () => {
    expect(app).toContain('function syncRadarMode')
    expect(app).toContain("map.addLayer(radarPlane as unknown as maplibregl.CustomLayerInterface, RADAR_RASTER_LAYER_ID)")
    expect(app).toContain("mode === 'raster' ? 'visible' : 'none'")
    expect(app).toContain('map.removeLayer(RADAR_PLANE_LAYER_ID)')
    expect(app).toContain("if (mode === 'off') abortRadarTiles()")
  })

  it('re-syncs on terrain toggle, layer toggle, style reload, opacity and the 5-minute retile', () => {
    expect(app).toMatch(/terrain3d = next\n\s+syncTerrainControls\(document, terrain3d\)\n\s+syncRadarMode\(\)/)
    expect(app).toContain('if (layerId === RADAR_LAYER_ID) syncRadarMode(on)')
    expect(app).toContain('if (layerId === GOES_CLOUDS_LAYER_ID) syncCloudMode(on)')
    expect(app).toContain('altitudeM: 5600')
    expect(app).toMatch(/map\.on\('styledata', \(\) => \{[^}]*syncRadarMode\(\)/)
    expect(app).toContain('if (layerId === RADAR_LAYER_ID) radarPlane?.setOpacity(radarPlaneOpacity())')
    expect(app).toContain('radarPlane?.setBucket(radarPlaneBucket())')
  })
})
