/**
 * Slope and slope aspect computed in the browser from the free AWS Open Data
 * Terrain Tiles (Terrarium PNGs, built from USGS 3DEP and other public DEMs).
 * Nothing is hosted here and no server renders these tiles. MapLibre asks for
 * terrarium-slope://z/x/y or terrarium-aspect://z/x/y, this module fetches the
 * matching DEM tile, derives the layer per pixel, and answers with a PNG.
 */
import { ASPECT_LEGEND } from './elevation'
import { decodePngRgba, encodePngRgba } from './pngDecode'
import { slopeAngleColor } from './slopeAngle'

export const TERRARIUM_TILE_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
export const SLOPE_PROTOCOL = 'terrarium-slope'
export const ASPECT_PROTOCOL = 'terrarium-aspect'
export const SLOPE_ANGLE_PROTOCOL = 'terrarium-slope-angle'
export const SLOPE_TILE_TEMPLATE = SLOPE_PROTOCOL + '://{z}/{x}/{y}'
export const ASPECT_TILE_TEMPLATE = ASPECT_PROTOCOL + '://{z}/{x}/{y}'
export const SLOPE_ANGLE_TILE_TEMPLATE = SLOPE_ANGLE_PROTOCOL + '://{z}/{x}/{y}'
/** Terrarium is published to z15. Stopping at 14 lets MapLibre overzoom z15-16 smoothly. */
export const DERIVATIVE_MAX_ZOOM = 14
export const TILE_SIZE = 256
/** Web Mercator meters per pixel at the equator, z0, 256 px tiles. */
export const EQUATOR_METERS_PER_PIXEL = 156543.03392804097
/** Below this slope the ground reads as flat and stays transparent on the slope layer. */
export const SLOPE_FLAT_DEGREES = 1
/** Below this slope the downhill direction is not meaningful and aspect stays transparent. */
export const ASPECT_FLAT_DEGREES = 3
/** At and above this slope aspect is fully opaque; between ASPECT_FLAT_DEGREES and here it fades in. */
export const ASPECT_FULL_DEGREES = 6
/** Decoded DEM tiles kept in memory (256 KB each; 48 tiles ≈ 12 MB). */
export const DEM_CACHE_LIMIT = 48
/** Maximum concurrent DEM fetches/decodes so 3D pitched views cannot flood memory or main thread. */
export const MAX_CONCURRENT_TILES = 4

export type Rgba = readonly [number, number, number, number]
export type DerivativeKind = 'slope' | 'aspect' | 'slope-angle'

/** Terrarium elevation in meters from one pixel's red, green, and blue bytes. */
export function terrariumElevation(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768
}

/** Decode a Terrarium RGBA pixel buffer into meters, one float per pixel. */
export function decodeTerrarium(rgba: ArrayLike<number>, size: number = TILE_SIZE): Float32Array {
  const out = new Float32Array(size * size)
  for (let i = 0; i < out.length; i++) {
    out[i] = terrariumElevation(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2])
  }
  return out
}

/** Web Mercator ground meters per pixel at a latitude and zoom (256 px tiles). */
export function groundResolution(zoom: number, latDeg: number): number {
  return (EQUATOR_METERS_PER_PIXEL * Math.cos((latDeg * Math.PI) / 180)) / 2 ** zoom
}

/** Latitude of a fractional tile y at a zoom (0 = top edge of tile row 0). */
export function tileYToLat(y: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** zoom
  return (180 / Math.PI) * Math.atan(Math.sinh(n))
}

/** Ground resolution for each pixel row of a tile, taken at the row center. */
export function rowResolutions(zoom: number, tileY: number, size: number = TILE_SIZE): Float64Array {
  const out = new Float64Array(size)
  for (let row = 0; row < size; row++) {
    const lat = tileYToLat(tileY + (row + 0.5) / size, zoom)
    // Keep the divisor positive even at the poles, where Web Mercator tiles end anyway.
    out[row] = Math.max(groundResolution(zoom, lat), 1e-6)
  }
  return out
}

export interface SlopeAspectGrid {
  /** Slope angle in degrees, 0 on flat ground. */
  slope: Float32Array
  /** Compass azimuth of the downhill direction in degrees, 0 = N, 90 = E. NaN when flat. */
  aspect: Float32Array
}

/**
 * Light 3x3 Gaussian blur, [1 2 1; 2 4 2; 1 2 1] / 16, over a decoded DEM tile.
 * Removes single-pixel DEM noise bumps that otherwise paint tiny aspect "confetti"
 * halos on flat valley floors, while leaving real ridges and hillsides intact.
 * Outside the tile, samples are extrapolated linearly from the two edge pixels,
 * so a planar ramp keeps its exact values right up to the border (plain clamping
 * would flatten the border gradient and draw seams along tile edges).
 */
export function smoothElevation(elevation: Float32Array, size: number = TILE_SIZE): Float32Array {
  const cols = new Float32Array(size * size)
  // Horizontal pass.
  for (let y = 0; y < size; y++) {
    const row = y * size
    for (let x = 0; x < size; x++) {
      const c = elevation[row + x]
      const l = x > 0 ? elevation[row + x - 1] : 2 * c - elevation[row + Math.min(1, size - 1)]
      const r = x < size - 1 ? elevation[row + x + 1] : 2 * c - elevation[row + Math.max(size - 2, 0)]
      cols[row + x] = (l + 2 * c + r) / 4
    }
  }
  const out = new Float32Array(size * size)
  // Vertical pass.
  for (let y = 0; y < size; y++) {
    const yt = y > 0 ? y - 1 : Math.min(1, size - 1)
    const yb = y < size - 1 ? y + 1 : Math.max(size - 2, 0)
    for (let x = 0; x < size; x++) {
      const c = cols[y * size + x]
      const t = y > 0 ? cols[yt * size + x] : 2 * c - cols[yt * size + x]
      const b = y < size - 1 ? cols[yb * size + x] : 2 * c - cols[yb * size + x]
      out[y * size + x] = (t + 2 * c + b) / 4
    }
  }
  return out
}

/**
 * Horn's 3x3 gradient over a decoded DEM tile. Edge pixels clamp to the tile
 * and divide by the real pixel span, so the border keeps its true gradient
 * instead of reading half as steep.
 */
export function computeSlopeAspect(
  elevation: Float32Array,
  zoom: number,
  tileY: number,
  size: number = TILE_SIZE,
): SlopeAspectGrid {
  const slope = new Float32Array(size * size)
  const aspect = new Float32Array(size * size)
  const res = rowResolutions(zoom, tileY, size)
  for (let y = 0; y < size; y++) {
    const yt = Math.max(y - 1, 0)
    const yb = Math.min(y + 1, size - 1)
    const spanY = yb - yt
    const cell = res[y]
    for (let x = 0; x < size; x++) {
      const xl = Math.max(x - 1, 0)
      const xr = Math.min(x + 1, size - 1)
      const spanX = xr - xl
      const tl = elevation[yt * size + xl]
      const tc = elevation[yt * size + x]
      const tr = elevation[yt * size + xr]
      const ml = elevation[y * size + xl]
      const mr = elevation[y * size + xr]
      const bl = elevation[yb * size + xl]
      const bc = elevation[yb * size + x]
      const br = elevation[yb * size + xr]
      // Positive dzdx rises to the east. Positive dzdy rises toward the south (image rows grow southward).
      const dzdx = spanX ? (tr + 2 * mr + br - (tl + 2 * ml + bl)) / (4 * spanX * cell) : 0
      const dzdy = spanY ? (bl + 2 * bc + br - (tl + 2 * tc + tr)) / (4 * spanY * cell) : 0
      const i = y * size + x
      const magnitude = Math.sqrt(dzdx * dzdx + dzdy * dzdy)
      slope[i] = (Math.atan(magnitude) * 180) / Math.PI
      if (magnitude < 1e-9) {
        aspect[i] = NaN
        continue
      }
      // Downhill vector in (east, north) is (-dzdx, +dzdy) because north is -y in the image.
      let azimuth = (Math.atan2(-dzdx, dzdy) * 180) / Math.PI
      if (azimuth < 0) azimuth += 360
      if (azimuth >= 360) azimuth -= 360
      aspect[i] = azimuth
    }
  }
  return { slope, aspect }
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** The eight compass octants in ASPECT_LEGEND order, N first, clockwise. */
export const ASPECT_RGB: ReadonlyArray<readonly [number, number, number]> = ASPECT_LEGEND.map(entry => hexToRgb(entry.color))

/** 0 = N ... 7 = NW for an azimuth in degrees. */
export function aspectOctant(azimuth: number): number {
  const wrapped = ((azimuth % 360) + 360) % 360
  return Math.floor((wrapped + 22.5) / 45) % 8
}

/** Slope ramp stops. Colors match the Slope legend in public/data/layers.json. */
export const SLOPE_STOPS: ReadonlyArray<{ degrees: number; rgb: readonly [number, number, number] }> = [
  { degrees: SLOPE_FLAT_DEGREES, rgb: hexToRgb('#f0f0c0') },
  { degrees: 20, rgb: hexToRgb('#f07000') },
  { degrees: 45, rgb: hexToRgb('#a04010') },
]
/** Slope fades in from transparent at SLOPE_FLAT_DEGREES to opaque this many degrees later. */
export const SLOPE_FADE_DEGREES = 2

export function slopeColor(degrees: number): Rgba {
  if (!(degrees > SLOPE_FLAT_DEGREES)) return [0, 0, 0, 0]
  const alpha = Math.round(255 * Math.min(1, (degrees - SLOPE_FLAT_DEGREES) / SLOPE_FADE_DEGREES))
  const first = SLOPE_STOPS[0]
  const last = SLOPE_STOPS[SLOPE_STOPS.length - 1]
  if (degrees >= last.degrees) return [last.rgb[0], last.rgb[1], last.rgb[2], alpha]
  for (let s = 1; s < SLOPE_STOPS.length; s++) {
    const lo = SLOPE_STOPS[s - 1]
    const hi = SLOPE_STOPS[s]
    if (degrees <= hi.degrees) {
      const t = (degrees - lo.degrees) / (hi.degrees - lo.degrees)
      return [
        Math.round(lo.rgb[0] + (hi.rgb[0] - lo.rgb[0]) * t),
        Math.round(lo.rgb[1] + (hi.rgb[1] - lo.rgb[1]) * t),
        Math.round(lo.rgb[2] + (hi.rgb[2] - lo.rgb[2]) * t),
        alpha,
      ]
    }
  }
  return [first.rgb[0], first.rgb[1], first.rgb[2], alpha]
}

export function aspectColor(slopeDegrees: number, azimuth: number): Rgba {
  if (!(slopeDegrees > ASPECT_FLAT_DEGREES) || Number.isNaN(azimuth)) return [0, 0, 0, 0]
  const rgb = ASPECT_RGB[aspectOctant(azimuth)]
  const alpha = Math.round(255 * Math.min(1, (slopeDegrees - ASPECT_FLAT_DEGREES) / (ASPECT_FULL_DEGREES - ASPECT_FLAT_DEGREES)))
  return [rgb[0], rgb[1], rgb[2], alpha]
}

/** 256x256 RGBA bytes for a decoded DEM tile. */
export function renderDerivativeRgba(
  kind: DerivativeKind,
  elevation: Float32Array,
  zoom: number,
  tileY: number,
  size: number = TILE_SIZE,
): Uint8ClampedArray {
  const { slope, aspect } = computeSlopeAspect(smoothElevation(elevation, size), zoom, tileY, size)
  const out = new Uint8ClampedArray(size * size * 4)
  for (let i = 0; i < slope.length; i++) {
    const color = kind === 'slope'
      ? slopeColor(slope[i])
      : kind === 'slope-angle'
        ? slopeAngleColor(slope[i])
        : aspectColor(slope[i], aspect[i])
    out[i * 4] = color[0]
    out[i * 4 + 1] = color[1]
    out[i * 4 + 2] = color[2]
    out[i * 4 + 3] = color[3]
  }
  return out
}

export interface TileAddress {
  kind: DerivativeKind
  z: number
  x: number
  y: number
}

/** Parse terrarium-slope://, terrarium-aspect://, and terrarium-slope-angle:// tile urls. */
export function parseDerivativeUrl(url: string): TileAddress | null {
  const match = /^terrarium-(slope-angle|slope|aspect):\/\/(\d+)\/(\d+)\/(\d+)(?:[/?#].*)?$/.exec(url)
  if (!match) return null
  const z = Number(match[2])
  const x = Number(match[3])
  const y = Number(match[4])
  const count = 2 ** z
  if (z > 24 || x >= count || y >= count) return null
  return { kind: match[1] as DerivativeKind, z, x, y }
}

export function terrariumTileUrl(z: number, x: number, y: number): string {
  return TERRARIUM_TILE_URL.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
}

/** Small bounded least-recently-used map. */
export class LruCache<V> {
  private readonly items = new Map<string, V>()
  private readonly limit: number

  constructor(limit: number) {
    this.limit = limit
  }

  get(key: string): V | undefined {
    const value = this.items.get(key)
    if (value === undefined) return undefined
    this.items.delete(key)
    this.items.set(key, value)
    return value
  }

  set(key: string, value: V): void {
    this.items.delete(key)
    this.items.set(key, value)
    while (this.items.size > this.limit) {
      const oldest = this.items.keys().next().value
      if (oldest === undefined) break
      this.items.delete(oldest)
    }
  }

  delete(key: string): void {
    this.items.delete(key)
  }

  get size(): number {
    return this.items.size
  }
}

export interface DerivativeDeps {
  /** Fetch one Terrarium PNG and return its RGBA pixels. Resolves null when the tile does not exist. */
  loadPixels(url: string, signal: AbortSignal): Promise<{ data: ArrayLike<number>; size: number } | null>
  /** Encode RGBA pixels as PNG bytes. */
  encodePng(rgba: Uint8ClampedArray, size: number): Promise<ArrayBuffer>
  cacheLimit?: number
  maxConcurrent?: number
}

/** AbortSignal-aware concurrency limiter so queued tiles drop immediately when MapLibre cancels them. */
function createSemaphore(limit: number) {
  let active = 0
  const queue: Array<{ resolve: () => void; reject: (err: Error) => void; signal: AbortSignal; onAbort: () => void }> = []

  function releaseSlot() {
    active--
    while (queue.length > 0) {
      const next = queue.shift()!
      next.signal.removeEventListener('abort', next.onAbort)
      if (next.signal.aborted) {
        next.reject(abortError())
        continue
      }
      active++
      next.resolve()
      break
    }
  }

  function makeReleaser(): () => void {
    let released = false
    return () => {
      if (released) return
      released = true
      releaseSlot()
    }
  }

  return {
    tryAcquire(): (() => void) | null {
      if (active >= limit) return null
      active++
      return makeReleaser()
    },
    async acquire(signal: AbortSignal): Promise<() => void> {
      if (signal.aborted) throw abortError()
      if (active < limit) {
        active++
        return makeReleaser()
      }
      await new Promise<void>((resolve, reject) => {
        const entry = {
          resolve,
          reject,
          signal,
          onAbort: () => {
            const idx = queue.indexOf(entry)
            if (idx !== -1) queue.splice(idx, 1)
            reject(abortError())
          },
        }
        signal.addEventListener('abort', entry.onAbort, { once: true })
        queue.push(entry)
      })
      return makeReleaser()
    },
  }
}

function abortError(): Error {
  return new DOMException('The operation was aborted.', 'AbortError')
}

export interface DerivativeTileLoader {
  load(address: TileAddress, signal: AbortSignal): Promise<ArrayBuffer>
  cacheSize(): number
}

/**
 * Builds the tile loader. Decoded DEM tiles live in a bounded LRU keyed by
 * tile, so flipping between Slope and Aspect or zooming back reuses them.
 * Concurrent requests for one tile share a single download.
 */
export function createDerivativeLoader(deps: DerivativeDeps): DerivativeTileLoader {
  const cache = new LruCache<Float32Array | null>(deps.cacheLimit ?? DEM_CACHE_LIMIT)
  const inflight = new Map<string, Promise<Float32Array | null>>()
  const sem = createSemaphore(Math.max(1, deps.maxConcurrent ?? MAX_CONCURRENT_TILES))
  let empty: ArrayBuffer | null = null

  async function dem(z: number, x: number, y: number, signal: AbortSignal): Promise<Float32Array | null> {
    const key = z + '/' + x + '/' + y
    const hit = cache.get(key)
    if (hit !== undefined) return hit
    for (;;) {
      if (signal.aborted) throw abortError()
      let pending = inflight.get(key)
      if (!pending) {
        // The shared download is not tied to one caller. It aborts only if its starter does.
        pending = (async () => {
          const release = sem.tryAcquire() ?? (await sem.acquire(signal))
          try {
            if (signal.aborted) throw abortError()
            const pixels = await deps.loadPixels(terrariumTileUrl(z, x, y), signal)
            if (signal.aborted) throw abortError()
            const decoded = pixels ? decodeTerrarium(pixels.data, pixels.size) : null
            cache.set(key, decoded)
            return decoded
          } finally {
            release()
          }
        })()
        inflight.set(key, pending)
        const clear = () => {
          if (inflight.get(key) === pending) inflight.delete(key)
        }
        pending.then(clear, clear)
      }
      try {
        const result = await pending
        if (signal.aborted) throw abortError()
        return result
      } catch (err) {
        // Another caller's cancellation killed the shared download. Ours is still live, so try again.
        if (!signal.aborted && err instanceof DOMException && err.name === 'AbortError') continue
        throw err
      }
    }
  }

  return {
    cacheSize: () => cache.size,
    async load(address, signal) {
      if (signal.aborted) throw abortError()
      const elevation = await dem(address.z, address.x, address.y, signal)
      if (signal.aborted) throw abortError()
      if (!elevation) {
        if (!empty) empty = await deps.encodePng(new Uint8ClampedArray(TILE_SIZE * TILE_SIZE * 4), TILE_SIZE)
        return empty.slice(0)
      }
      const rgba = renderDerivativeRgba(address.kind, elevation, address.z, address.y)
      if (signal.aborted) throw abortError()
      return deps.encodePng(rgba, TILE_SIZE)
    },
  }
}

/** Browser pixel access: fetch, decode, and encode PNGs purely in JS with zero canvas allocations. */
export function browserDeps(): DerivativeDeps {
  return {
    async loadPixels(url, signal) {
      if (signal.aborted) throw abortError()
      const res = await fetch(url, { signal })
      if (signal.aborted) throw abortError()
      if (res.status === 404 || res.status === 403) return null
      if (!res.ok) throw new Error('Terrarium tile ' + res.status + ' ' + url)
      const buf = await res.arrayBuffer()
      if (signal.aborted) throw abortError()
      // Decode the raw bytes, not a canvas: canvas anti-fingerprinting noise would turn a +/-1
      // Red byte into a 256 m elevation spike.
      const png = await decodePngRgba(buf, signal)
      if (png.width !== png.height) throw new Error('Terrarium tile is not square')
      return { data: png.data, size: png.width }
    },
    async encodePng(rgba, size) {
      // Pure-JS PNG encoding avoids allocating GPU-backed OffscreenCanvas surfaces while 3D terrain
      // is allocating WebGL framebuffers.
      return encodePngRgba(rgba, size, size)
    },
  }
}

export interface ProtocolHost {
  addProtocol(
    name: string,
    handler: (params: { url: string }, abort: AbortController) => Promise<{ data: ArrayBuffer }>,
  ): void
}

/** Register terrarium-slope://, terrarium-aspect://, and terrarium-slope-angle:// on MapLibre. */
export function registerTerrariumProtocols(host: ProtocolHost, deps: DerivativeDeps = browserDeps()): DerivativeTileLoader {
  const loader = createDerivativeLoader(deps)
  const handler = async (params: { url: string }, abort: AbortController) => {
    const address = parseDerivativeUrl(params.url)
    if (!address) throw new Error('Bad terrarium tile url ' + params.url)
    return { data: await loader.load(address, abort.signal) }
  }
  host.addProtocol(SLOPE_PROTOCOL, handler)
  host.addProtocol(ASPECT_PROTOCOL, handler)
  host.addProtocol(SLOPE_ANGLE_PROTOCOL, handler)
  return loader
}
