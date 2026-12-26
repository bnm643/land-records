/**
 * NEXRAD radar on its own cloud plane in 3D terrain mode.
 *
 * In 3D, MapLibre drapes every raster layer over the terrain mesh, so radar folds over the mountains.
 * This custom layer draws the same radar tiles as textured quads on one flat horizontal plane well above
 * the peaks instead. The flat map keeps the ordinary draped raster layer; publicApp swaps between the two
 * (see radarPlaneMode), so radar never draws twice and the plane makes no requests in 2D.
 *
 * Tiles come through the shared radarLoader(), so the plane has the same NOAA NCEP primary, Mesonet
 * fallback, 3.5 s deadline, abort and circuit-breaker protection as the draped layer.
 *
 * Plane height: RADAR_PLANE_ALTITUDE_M (6,000 m, about 19,700 ft) times the terrain exaggeration. The map
 * scales terrain heights by the exaggeration, so scaling the plane the same way keeps the same clearance
 * over a 14,000 ft peak (4,267 m) at every slider position.
 */
import type { CustomLayerInterface, Map as MapLibreMap } from 'maplibre-gl'
import { radarLoader, RADAR_PROTOCOL, transparentRadarTile as transparentTile, type RadarLoader } from './radarTiles'
import { decodePngRgba } from './pngDecode'
import { RADAR_LAYER_ID, RADAR_MAXZOOM, RADAR_OPACITY } from './weather'

export const RADAR_PLANE_LAYER_ID = RADAR_LAYER_ID + '--plane3d'
export const RADAR_RASTER_LAYER_ID = RADAR_LAYER_ID + '--raster'
/** Radar deck height above sea level, before the terrain exaggeration. */
export const RADAR_PLANE_ALTITUDE_M = 6000
/** Most tiles drawn or requested for one view, so a pitched horizon cannot flood the loader. */
export const RADAR_PLANE_MAX_TILES = 64
/** Most radar textures kept on the GPU. Least recently used ones are deleted first. */
export const RADAR_PLANE_TEXTURE_CAP = 96
/** Tiles fetched at once. */
export const RADAR_PLANE_CONCURRENCY = 6
/** Decoded tiles uploaded to the GPU per frame. */
export const RADAR_PLANE_UPLOADS_PER_FRAME = 4
/** A tile that came back empty (host down, breaker open) is asked for again after this long. */
export const RADAR_PLANE_RETRY_MS = 30_000
/** The plane never goes coarser than this many zoom levels below the map's own zoom. */
const MAX_ZOOM_STEP_DOWN = 2
const MIN_ZOOM = 2
/** The mosaic covers the lower 48 and a margin. Tiles wholly outside it are never requested. */
export const RADAR_COVERAGE = { west: -135, south: 15, east: -60, north: 58 }
const EARTH_CIRCUMFERENCE_M = 40075016.68557849

export type RadarPlaneMode = 'off' | 'raster' | 'plane'

/** Which radar renderer is on: none, the draped raster (flat map), or the cloud plane (3D terrain). */
export function radarPlaneMode(radarOn: boolean, terrainOn: boolean): RadarPlaneMode {
  if (!radarOn) return 'off'
  return terrainOn ? 'plane' : 'raster'
}

/** Plane height in meters for a terrain exaggeration. */
export function planeAltitudeMeters(exaggeration: number | null | undefined): number {
  const scale = typeof exaggeration === 'number' && Number.isFinite(exaggeration) && exaggeration > 0 ? exaggeration : 1
  return RADAR_PLANE_ALTITUDE_M * scale
}

/** Meters to Web Mercator z units (the 0..1 world) at a latitude. Same value as MercatorCoordinate.meterInMercatorCoordinateUnits(). */
export function metersToMercatorZ(meters: number, latitude: number): number {
  const lat = Math.max(-85.0511, Math.min(85.0511, latitude))
  return meters / (EARTH_CIRCUMFERENCE_M * Math.cos((lat * Math.PI) / 180))
}

/** Mercator z of the radar plane. One value for the whole plane, from the view center latitude, so the plane stays flat. */
export function planeMercatorZ(exaggeration: number | null | undefined, centerLatitude: number): number {
  return metersToMercatorZ(planeAltitudeMeters(exaggeration), centerLatitude)
}

/** Tile zoom for a map zoom. */
export function planeBaseZoom(mapZoom: number, maxZoom: number = RADAR_MAXZOOM): number {
  if (!Number.isFinite(mapZoom)) return MIN_ZOOM
  return Math.min(maxZoom, Math.max(MIN_ZOOM, Math.floor(mapZoom)))
}

export interface PlaneBounds { west: number; south: number; east: number; north: number }
export interface PlaneTile { z: number; x: number; y: number }

function lngToTileX(lng: number, n: number): number {
  return Math.floor(((lng + 180) / 360) * n)
}

function latToTileY(lat: number, n: number): number {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat))
  const rad = (clamped * Math.PI) / 180
  return Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n)
}

function tileCenter({ z, x, y }: PlaneTile): { lng: number; lat: number } {
  const n = 2 ** z
  const lng = ((x + 0.5) / n) * 360 - 180
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n))) * 180) / Math.PI
  return { lng, lat }
}

function tileOutsideCoverage(tile: PlaneTile, coverage: PlaneBounds = RADAR_COVERAGE): boolean {
  const n = 2 ** tile.z
  const west = (tile.x / n) * 360 - 180
  const east = ((tile.x + 1) / n) * 360 - 180
  const northRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * tile.y) / n)))
  const southRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * (tile.y + 1)) / n)))
  const north = (northRad * 180) / Math.PI
  const south = (southRad * 180) / Math.PI
  return east < coverage.west || west > coverage.east || north < coverage.south || south > coverage.north
}

function tilesAt(bounds: PlaneBounds, z: number, coverage: PlaneBounds = RADAR_COVERAGE): PlaneTile[] {
  const n = 2 ** z
  const x0 = Math.max(0, lngToTileX(Math.max(-180, bounds.west), n))
  const x1 = Math.min(n - 1, lngToTileX(Math.min(179.999999, bounds.east), n))
  const y0 = Math.max(0, latToTileY(bounds.north, n))
  const y1 = Math.min(n - 1, latToTileY(bounds.south, n))
  const out: PlaneTile[] = []
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      const tile = { z, x, y }
      if (!tileOutsideCoverage(tile, coverage)) out.push(tile)
    }
  }
  return out
}

/**
 * The tiles the plane draws for a view: the map's zoom, stepped down (at most 2 levels) until the count fits
 * the cap, then the nearest ones to the view center if it still does not. Sorted nearest first.
 */
export function enumeratePlaneTiles(
  bounds: PlaneBounds,
  mapZoom: number,
  center: { lng: number; lat: number },
  cap: number = RADAR_PLANE_MAX_TILES,
  coverage: PlaneBounds = RADAR_COVERAGE,
  maxZoom: number = RADAR_MAXZOOM,
): PlaneTile[] {
  const base = planeBaseZoom(mapZoom, maxZoom)
  let z = base
  let tiles = tilesAt(bounds, z, coverage)
  while (tiles.length > cap && z > Math.max(MIN_ZOOM, base - MAX_ZOOM_STEP_DOWN)) {
    z -= 1
    tiles = tilesAt(bounds, z, coverage)
  }
  const distance = (tile: PlaneTile) => {
    const c = tileCenter(tile)
    return (c.lng - center.lng) ** 2 + (c.lat - center.lat) ** 2
  }
  const keyed = tiles.map(tile => ({ tile, d: distance(tile) })).sort((a, b) => a.d - b.d)
  return keyed.slice(0, cap).map(item => item.tile)
}

export type Mat4 = ArrayLike<number>

/** Column-major 4x4 product a * b in float64. */
export function multiplyMat4(a: Mat4, b: Mat4): Float64Array {
  const out = new Float64Array(16)
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k]
      out[col * 4 + row] = sum
    }
  }
  return out
}

/**
 * Matrix for one tile quad. The quad is a unit square, so the tile is placed here in float64
 * (mercator origin of the tile, scaled to its size, raised to the plane) and only the finished
 * matrix is rounded to float32, which keeps the plane steady at high zoom.
 */
export function planeTileMatrix(mvp: Mat4, tile: PlaneTile, mercatorZ: number): Float64Array {
  const n = 2 ** tile.z
  const model = new Float64Array([
    1 / n, 0, 0, 0,
    0, 1 / n, 0, 0,
    0, 0, 1, 0,
    tile.x / n, tile.y / n, mercatorZ, 1,
  ])
  return multiplyMat4(mvp, model)
}

export function planeTileUrl(tile: PlaneTile, bucket: number | string | null): string {
  const base = RADAR_PROTOCOL + '://' + tile.z + '/' + tile.x + '/' + tile.y
  if (bucket == null) return base
  const text = String(bucket)
  if (text.startsWith('frame:')) return base + '?frame=' + encodeURIComponent(text.slice(6))
  return base + '?t=' + encodeURIComponent(text)
}

const tileKey = (bucket: number | string | null, tile: PlaneTile) => String(bucket) + '/' + tile.z + '/' + tile.x + '/' + tile.y

/** Pixels ready to upload: a decoded browser bitmap, or raw RGBA from the JS PNG decoder. */
export type PlaneImage = { width: number; height: number; data?: Uint8Array; close?: () => void }

async function defaultDecode(bytes: ArrayBuffer): Promise<PlaneImage> {
  if (typeof createImageBitmap === 'function' && typeof Blob === 'function') {
    try {
      return await createImageBitmap(new Blob([bytes], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) as PlaneImage
    } catch {
      /* fall through to the JS decoder */
    }
  }
  return decodePngRgba(bytes)
}

type Entry = {
  key: string
  bucket: number | string | null
  tile: PlaneTile
  state: 'queued' | 'loading' | 'decoded' | 'ready' | 'empty'
  image?: PlaneImage
  texture?: WebGLTexture
  retryAt: number
  control?: AbortController
}

export interface RadarPlaneDeps {
  loader: Pick<RadarLoader, 'load'>
  decode: (bytes: ArrayBuffer) => Promise<PlaneImage>
  now: () => number
}

export interface RadarPlaneOptions {
  id?: string
  bucket?: number | string | null
  opacity?: number
  textureCap?: number
  maxTiles?: number
  maxZoom?: number
  coverage?: PlaneBounds
  altitudeM?: number
  tileUrl?: (tile: PlaneTile, bucket: number | string | null) => string
  deps?: Partial<RadarPlaneDeps>
}

/** What the layer needs from the map. */
export type PlaneMap = Pick<MapLibreMap, 'getZoom' | 'getCenter' | 'getBounds' | 'getTerrain' | 'triggerRepaint'>

type RenderArgs = unknown

const VERTEX = '#version 300 es\n'
  + 'in vec2 a_pos;\n'
  + 'uniform mat4 u_matrix;\n'
  + 'out vec2 v_uv;\n'
  + 'void main() {\n'
  + '  v_uv = a_pos;\n'
  + '  gl_Position = u_matrix * vec4(a_pos, 0.0, 1.0);\n'
  + '}\n'

const FRAGMENT = '#version 300 es\n'
  + 'precision mediump float;\n'
  + 'in vec2 v_uv;\n'
  + 'uniform sampler2D u_tex;\n'
  + 'uniform float u_opacity;\n'
  + 'out vec4 outColor;\n'
  + 'void main() {\n'
  + '  vec4 c = texture(u_tex, v_uv);\n'
  + '  outColor = vec4(c.rgb, c.a * u_opacity);\n'
  + '}\n'

/**
 * The matrix MapLibre hands a custom layer that takes mercator coordinates (x, y in 0..1, z in mercator units,
 * like MercatorCoordinate) to clip space: defaultProjectionData.mainMatrix in MapLibre 5 and 6, or the bare matrix
 * argument older versions pass. (MapLibre 6's modelViewProjectionMatrix is a different space, world pixels with z
 * in meters, so it is not used.)
 */
export function readRenderMatrix(args: RenderArgs): Mat4 | null {
  if (!args) return null
  if (Array.isArray(args) || ArrayBuffer.isView(args)) return args as unknown as Mat4
  const input = args as { defaultProjectionData?: { mainMatrix?: Mat4 }; matrix?: Mat4 }
  return input.defaultProjectionData?.mainMatrix ?? input.matrix ?? null
}

export class RadarPlane3dLayer implements CustomLayerInterface {
  readonly id: string
  readonly type = 'custom' as const
  readonly renderingMode = '3d' as const

  private deps: RadarPlaneDeps
  private map: PlaneMap | null = null
  private gl: WebGL2RenderingContext | null = null
  private program: WebGLProgram | null = null
  private vao: WebGLVertexArrayObject | null = null
  private buffer: WebGLBuffer | null = null
  private uMatrix: WebGLUniformLocation | null = null
  private uOpacity: WebGLUniformLocation | null = null
  private uTex: WebGLUniformLocation | null = null
  private entries = new Map<string, Entry>()
  private queue: Entry[] = []
  private wanted = new Set<string>()
  private bucket: number | string | null
  private prevBucket: number | string | null = null
  private opacityValue: number
  private generation = 0
  private readonly textureCap: number
  private readonly maxTiles: number
  private readonly maxZoom: number
  private readonly coverage: PlaneBounds
  private readonly altitudeM: number
  private readonly tileUrl: (tile: PlaneTile, bucket: number | string | null) => string

  constructor(options: RadarPlaneOptions = {}) {
    this.id = options.id ?? RADAR_PLANE_LAYER_ID
    this.bucket = options.bucket ?? null
    this.opacityValue = clamp01(options.opacity ?? RADAR_OPACITY)
    this.textureCap = options.textureCap ?? RADAR_PLANE_TEXTURE_CAP
    this.maxTiles = options.maxTiles ?? RADAR_PLANE_MAX_TILES
    this.maxZoom = options.maxZoom ?? RADAR_MAXZOOM
    this.coverage = options.coverage ?? RADAR_COVERAGE
    this.altitudeM = options.altitudeM ?? RADAR_PLANE_ALTITUDE_M
    this.tileUrl = options.tileUrl ?? planeTileUrl
    this.deps = {
      loader: options.deps?.loader ?? radarLoader(),
      decode: options.deps?.decode ?? defaultDecode,
      now: options.deps?.now ?? (() => Date.now()),
    }
  }

  /* ---------- controls ---------- */

  get opacity(): number { return this.opacityValue }

  setOpacity(value: number): void {
    const next = clamp01(value)
    if (next === this.opacityValue) return
    this.opacityValue = next
    this.map?.triggerRepaint()
  }

  /** Refresh bucket changed (every 5 minutes). Old tiles stay on screen until their replacements arrive. */
  setBucket(bucket: number | string | null): void {
    if (bucket === this.bucket) return
    this.generation += 1
    this.cancelPending()
    // Anything older than the bucket on screen is dropped; the one on screen is the stand-in.
    for (const entry of [...this.entries.values()]) {
      if (entry.bucket !== this.bucket) this.dropEntry(entry)
    }
    this.prevBucket = this.bucket
    this.bucket = bucket
    this.map?.triggerRepaint()
  }

  /** Cancel every fetch this layer has in flight or queued. Cached textures stay. */
  abort(): void {
    this.generation += 1
    this.cancelPending()
  }

  /** Delete every texture and cancel every fetch. */
  clear(): void {
    this.abort()
    for (const entry of [...this.entries.values()]) this.dropEntry(entry)
    this.entries.clear()
    this.queue = []
  }

  get textureCount(): number {
    let n = 0
    for (const entry of this.entries.values()) if (entry.texture) n += 1
    return n
  }

  /** True when every wanted tile for the current bucket has a texture or a recorded miss. */
  currentReady(): boolean {
    if (!this.wanted.size) return false
    for (const key of this.wanted) {
      const entry = this.entries.get(key)
      if (!entry) return false
      if (entry.texture || entry.state === 'ready' || entry.state === 'empty') continue
      return false
    }
    return true
  }

  /** Resolves when the current bucket is on screen, or when the ceiling elapses. */
  whenReady(timeoutMs: number = 3000, isCancelled?: () => boolean): Promise<void> {
    const started = this.deps.now()
    return new Promise(resolve => {
      const tick = () => {
        this.map?.triggerRepaint()
        if (isCancelled?.() || this.currentReady() || this.deps.now() - started >= timeoutMs) {
          resolve()
          return
        }
        setTimeout(tick, 32)
      }
      tick()
    })
  }

  get inFlight(): number {
    let n = 0
    for (const entry of this.entries.values()) if (entry.state === 'loading') n += 1
    return n
  }

  get queued(): number { return this.queue.length }

  /* ---------- MapLibre lifecycle ---------- */

  onAdd(map: MapLibreMap, gl: WebGL2RenderingContext): void {
    this.map = map
    this.gl = gl
    this.initGl(gl)
  }

  onRemove(_map: MapLibreMap, gl: WebGL2RenderingContext): void {
    this.clear()
    const ctx = this.gl ?? gl
    if (this.program) ctx.deleteProgram(this.program)
    if (this.buffer) ctx.deleteBuffer(this.buffer)
    if (this.vao) ctx.deleteVertexArray(this.vao)
    this.program = null
    this.buffer = null
    this.vao = null
    this.map = null
    this.gl = null
  }

  private initGl(gl: WebGL2RenderingContext): void {
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)
      if (!shader) throw new Error('Radar plane: no shader')
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      return shader
    }
    const vs = compile(gl.VERTEX_SHADER, VERTEX)
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT)
    const program = gl.createProgram()
    if (!program) throw new Error('Radar plane: no program')
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    this.program = program
    this.uMatrix = gl.getUniformLocation(program, 'u_matrix')
    this.uOpacity = gl.getUniformLocation(program, 'u_opacity')
    this.uTex = gl.getUniformLocation(program, 'u_tex')
    const aPos = gl.getAttribLocation(program, 'a_pos')
    const previousVao = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null
    const previousBuffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null
    this.vao = gl.createVertexArray()
    this.buffer = gl.createBuffer()
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(previousVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, previousBuffer)
  }

  /* ---------- drawing ---------- */

  render(gl: WebGL2RenderingContext, args: RenderArgs): void {
    const map = this.map
    const mvp = readRenderMatrix(args)
    if (!map || !mvp || !this.program || !this.vao) return

    const bounds = map.getBounds()
    const center = map.getCenter()
    const exaggeration = (map.getTerrain() as { exaggeration?: number } | null | undefined)?.exaggeration
    const z = metersToMercatorZ(this.altitudeM * (typeof exaggeration === 'number' && exaggeration > 0 ? exaggeration : 1), center.lat)
    const tiles = enumeratePlaneTiles(
      { west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth() },
      map.getZoom(),
      center,
      this.maxTiles,
      this.coverage,
      this.maxZoom,
    )
    this.want(tiles)
    this.upload(gl)

    const draws: { texture: WebGLTexture; tile: PlaneTile }[] = []
    let allCurrent = tiles.length > 0
    for (const tile of tiles) {
      const current = this.entries.get(tileKey(this.bucket, tile))
      const stand = this.prevBucket == null ? undefined : this.entries.get(tileKey(this.prevBucket, tile))
      const pick = current?.texture ? current : stand?.texture ? stand : null
      if (!current?.texture && current?.state !== 'empty') allCurrent = false
      if (pick?.texture) {
        this.touch(pick)
        draws.push({ texture: pick.texture, tile })
      }
    }
    if (allCurrent && this.prevBucket != null) this.dropBucket(this.prevBucket)

    if (draws.length) this.draw(gl, mvp, z, draws)
    this.pump()
  }

  private draw(gl: WebGL2RenderingContext, mvp: Mat4, z: number, draws: { texture: WebGLTexture; tile: PlaneTile }[]): void {
    const saved = {
      blend: gl.isEnabled(gl.BLEND),
      depthTest: gl.isEnabled(gl.DEPTH_TEST),
      cull: gl.isEnabled(gl.CULL_FACE),
      depthMask: gl.getParameter(gl.DEPTH_WRITEMASK) as boolean,
      depthFunc: gl.getParameter(gl.DEPTH_FUNC) as number,
      srcRgb: gl.getParameter(gl.BLEND_SRC_RGB) as number,
      dstRgb: gl.getParameter(gl.BLEND_DST_RGB) as number,
      srcA: gl.getParameter(gl.BLEND_SRC_ALPHA) as number,
      dstA: gl.getParameter(gl.BLEND_DST_ALPHA) as number,
      program: gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null,
      vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null,
      activeTexture: gl.getParameter(gl.ACTIVE_TEXTURE) as number,
    }
    gl.activeTexture(gl.TEXTURE0)
    const savedTexture = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null

    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    // Transparent: test against terrain, but never write depth, so labels and terrain behind it are not clipped.
    gl.depthMask(false)
    gl.disable(gl.CULL_FACE)
    gl.useProgram(this.program)
    gl.bindVertexArray(this.vao)
    gl.uniform1i(this.uTex, 0)
    gl.uniform1f(this.uOpacity, this.opacityValue)
    for (const { texture, tile } of draws) {
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.uniformMatrix4fv(this.uMatrix, false, new Float32Array(planeTileMatrix(mvp, tile, z)))
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    gl.bindTexture(gl.TEXTURE_2D, savedTexture)
    gl.activeTexture(saved.activeTexture)
    gl.bindVertexArray(saved.vao)
    gl.useProgram(saved.program)
    gl.blendFuncSeparate(saved.srcRgb, saved.dstRgb, saved.srcA, saved.dstA)
    gl.depthFunc(saved.depthFunc)
    gl.depthMask(saved.depthMask)
    if (saved.cull) gl.enable(gl.CULL_FACE)
    if (!saved.depthTest) gl.disable(gl.DEPTH_TEST)
    if (!saved.blend) gl.disable(gl.BLEND)
  }

  /* ---------- tile bookkeeping ---------- */

  private want(tiles: PlaneTile[]): void {
    const keys = new Set<string>()
    const now = this.deps.now()
    for (const tile of tiles) {
      const key = tileKey(this.bucket, tile)
      keys.add(key)
      const entry = this.entries.get(key)
      if (!entry) {
        const fresh: Entry = { key, bucket: this.bucket, tile, state: 'queued', retryAt: 0 }
        this.entries.set(key, fresh)
        this.queue.push(fresh)
      } else if (entry.state === 'empty' && entry.retryAt <= now) {
        entry.state = 'queued'
        this.queue.push(entry)
      }
    }
    this.wanted = keys
    // Tiles that scrolled out of view: drop the queued ones, and abort the ones in flight.
    this.queue = this.queue.filter(entry => {
      if (this.wanted.has(entry.key)) return true
      this.entries.delete(entry.key)
      return false
    })
    for (const entry of this.entries.values()) {
      if (entry.state === 'loading' && !this.wanted.has(entry.key)) {
        entry.control?.abort()
        this.entries.delete(entry.key)
      }
    }
  }

  private pump(): void {
    while (this.inFlight < RADAR_PLANE_CONCURRENCY && this.queue.length) {
      const entry = this.queue.shift()
      if (!entry || this.entries.get(entry.key) !== entry) continue
      void this.fetchTile(entry)
    }
  }

  private async fetchTile(entry: Entry): Promise<void> {
    const generation = this.generation
    const control = new AbortController()
    entry.control = control
    entry.state = 'loading'
    const stale = () => generation !== this.generation || this.entries.get(entry.key) !== entry
    try {
      const bytes = await this.deps.loader.load(this.tileUrl(entry.tile, entry.bucket), control.signal)
      if (stale()) return
      if (isTransparentTile(bytes)) {
        // The loader's answer for a failed tile or an open breaker. Show nothing and ask again later.
        entry.state = 'empty'
        entry.retryAt = this.deps.now() + RADAR_PLANE_RETRY_MS
        this.map?.triggerRepaint()
        return
      }
      const image = await this.deps.decode(bytes)
      if (stale()) {
        image.close?.()
        return
      }
      entry.image = image
      entry.state = 'decoded'
    } catch {
      if (stale()) return
      entry.state = 'empty'
      entry.retryAt = this.deps.now() + RADAR_PLANE_RETRY_MS
    } finally {
      entry.control = undefined
    }
    this.map?.triggerRepaint()
  }

  private upload(gl: WebGL2RenderingContext): void {
    let uploads = 0
    let more = false
    for (const entry of this.entries.values()) {
      if (entry.state !== 'decoded' || !entry.image) continue
      if (uploads >= RADAR_PLANE_UPLOADS_PER_FRAME) { more = true; break }
      const texture = gl.createTexture()
      if (!texture) break
      const savedActive = gl.getParameter(gl.ACTIVE_TEXTURE) as number
      gl.activeTexture(gl.TEXTURE0)
      const saved = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      const image = entry.image
      if (image.data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, image.width, image.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, image.data)
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image as unknown as ImageBitmap)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.bindTexture(gl.TEXTURE_2D, saved)
      gl.activeTexture(savedActive)
      image.close?.()
      entry.image = undefined
      entry.texture = texture
      entry.state = 'ready'
      uploads += 1
    }
    this.evict(gl)
    if (more) this.map?.triggerRepaint()
  }

  /** Over the cap: delete the least recently used textures that are not on screen. */
  private evict(gl: WebGL2RenderingContext): void {
    if (this.textureCount <= this.textureCap) return
    for (const entry of [...this.entries.values()]) {
      if (this.textureCount <= this.textureCap) break
      if (!entry.texture) continue
      if (this.wanted.has(entry.key) || (this.prevBucket != null && entry.bucket === this.prevBucket && this.wanted.has(tileKey(this.bucket, entry.tile)))) continue
      this.dropEntry(entry, gl)
    }
  }

  /** Map order is recency order: a used entry moves to the end. */
  private touch(entry: Entry): void {
    this.entries.delete(entry.key)
    this.entries.set(entry.key, entry)
  }

  private dropBucket(bucket: number | string | null): void {
    for (const entry of [...this.entries.values()]) if (entry.bucket === bucket) this.dropEntry(entry)
    if (this.prevBucket === bucket) this.prevBucket = null
  }

  private dropEntry(entry: Entry, gl: WebGL2RenderingContext | null = this.gl): void {
    entry.control?.abort()
    entry.image?.close?.()
    entry.image = undefined
    if (entry.texture && gl) gl.deleteTexture(entry.texture)
    entry.texture = undefined
    this.entries.delete(entry.key)
    this.queue = this.queue.filter(item => item !== entry)
  }

  private cancelPending(): void {
    this.queue = []
    for (const entry of [...this.entries.values()]) {
      if (entry.state === 'loading' || entry.state === 'queued') this.dropEntry(entry)
      else if (entry.state === 'decoded') this.dropEntry(entry)
    }
  }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

let transparentBytes: Uint8Array | null = null
function isTransparentTile(bytes: ArrayBuffer): boolean {
  if (!transparentBytes) transparentBytes = new Uint8Array(transparentTile())
  if (bytes.byteLength !== transparentBytes.byteLength) return false
  const view = new Uint8Array(bytes)
  for (let i = 0; i < view.length; i++) if (view[i] !== transparentBytes[i]) return false
  return true
}

