/**
 * NEXRAD radar tiles behind a custom MapLibre protocol.
 *
 * MapLibre shares one parallel image-request pool across every raster layer. When a weather host
 * hangs, a dozen stuck radar requests fill that pool and the satellite basemap goes white, and
 * hiding the layer does not free the slots. This module keeps radar from ever doing that:
 * - every tile gets a hard 3.5 s deadline (and the first source a shorter one so the fallback can run),
 * - abortRadarTiles() cancels every in-flight radar fetch at once when the layer is switched off or retiled,
 * - a circuit breaker answers with a transparent tile, with no network call, after repeated failures.
 *
 * MapLibre asks for nexrad://z/x/y. The tile comes from the NOAA NCEP NEXRAD mosaic (keyless, CORS open),
 * with the Iowa Environmental Mesonet cached tiles as a fallback.
 */
import { encodePngRgba } from './pngDecode'
import { iemFrameTileUrl } from './radarTimeline'
import { RADAR_TILE_CACHE_CAP, TileLruCache, cloneArrayBuffer, weatherTileCacheKey } from './tileLruCache'

export const RADAR_PROTOCOL = 'nexrad'
export const RADAR_PROTOCOL_TEMPLATE = RADAR_PROTOCOL + '://{z}/{x}/{y}'
export const RADAR_NOAA_WMS = 'https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows'
export const RADAR_MESONET_TILES = 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png'
export const RADAR_MESONET_ARCHIVE = 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/ridge::USCOMP-N0Q-'
/** Hard ceiling for one radar tile, fallback included. */
export const RADAR_TILE_TIMEOUT_MS = 3500
/** The first source gets this long before the fallback runs in the remaining time. */
export const RADAR_PRIMARY_TIMEOUT_MS = 2000
/** Consecutive failed tiles that open the breaker. */
export const RADAR_BREAKER_FAILURES = 4
/** While open, radar answers with transparent tiles and makes no network calls. */
export const RADAR_BREAKER_COOLDOWN_MS = 60_000

const WEB_MERCATOR_HALF = 20037508.342789244

export interface RadarAddress { z: number; x: number; y: number }

export function parseRadarUrl(url: string): RadarAddress | null {
  const match = /^nexrad:\/\/(\d+)\/(\d+)\/(\d+)(?:[?#].*)?$/.exec(url)
  if (!match) return null
  const [z, x, y] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const n = 2 ** z
  if (z > 24 || x >= n || y >= n) return null
  return { z, x, y }
}

/** EPSG:3857 bounds of an XYZ tile: [minX, minY, maxX, maxY]. */
export function tileBounds3857({ z, x, y }: RadarAddress): [number, number, number, number] {
  const size = (WEB_MERCATOR_HALF * 2) / 2 ** z
  const minX = -WEB_MERCATOR_HALF + x * size
  const maxY = WEB_MERCATOR_HALF - y * size
  return [minX, maxY - size, minX + size, maxY]
}

export function noaaRadarUrl(address: RadarAddress, bucket?: string | null): string {
  const bbox = tileBounds3857(address).map(n => n.toFixed(3)).join(',')
  const params = 'SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=conus_bref_qcd&STYLES=&FORMAT=image%2Fpng&TRANSPARENT=true'
    + '&SRS=EPSG%3A3857&WIDTH=256&HEIGHT=256&BBOX=' + bbox
  return RADAR_NOAA_WMS + '?' + params + (bucket ? '&_t=' + encodeURIComponent(bucket) : '')
}

export function mesonetRadarUrl({ z, x, y }: RadarAddress, bucket?: string | null, frame?: string | null): string {
  const url = frame && frame !== 'live'
    ? iemFrameTileUrl(frame, z, x, y)
    : RADAR_MESONET_TILES.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
  return bucket ? url + '?t=' + encodeURIComponent(bucket) : url
}

/** Timestamped IEM composite used for 3h / 24h / 7d playback. */
export function mesonetArchiveRadarUrl({ z, x, y }: RadarAddress, stamp: string): string {
  return `${RADAR_MESONET_ARCHIVE}${stamp}/${z}/${x}/${y}.png`
}

export function parseRadarFrame(url: string): string | null {
  const match = /[?&]frame=(\d{12})(?:[&#]|$)/.exec(url)
  return match ? match[1] : null
}

let transparent: ArrayBuffer | null = null
/** A valid 256x256 fully transparent PNG, built once. */
export function transparentRadarTile(): ArrayBuffer {
  if (!transparent) transparent = encodePngRgba(new Uint8Array(256 * 256 * 4), 256, 256)
  return transparent.slice(0)
}

export interface RadarLoaderDeps {
  fetch: (url: string, init: { signal: AbortSignal }) => Promise<{ ok: boolean; headers: { get(name: string): string | null }; arrayBuffer(): Promise<ArrayBuffer> }>
  now: () => number
  timeoutMs: number
  primaryTimeoutMs: number
  failureThreshold: number
  cooldownMs: number
}

export interface RadarLoader {
  load(url: string, signal?: AbortSignal): Promise<ArrayBuffer>
  /** Abort every in-flight radar fetch. Their tiles resolve transparent so MapLibre frees the slots. */
  abortAll(): number
  resetBreaker(): void
  readonly inFlight: number
  readonly breakerOpen: boolean
  readonly cacheSize: number
}

export function radarTileCacheKey(url: string): string | null {
  const address = parseRadarUrl(url)
  if (!address) return null
  const frame = parseRadarFrame(url)
  const bucket = /[?&]t=([^&#]*)/.exec(url)?.[1] ?? ''
  const stamp = frame ? `frame:${frame}` : `t:${bucket}`
  return weatherTileCacheKey(stamp, address.z, address.x, address.y)
}

function isTransparentBytes(data: ArrayBuffer): boolean {
  const blank = transparentRadarTile()
  if (data.byteLength !== blank.byteLength) return false
  const a = new Uint8Array(data)
  const b = new Uint8Array(blank)
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

function abortError(): Error {
  const err = new Error('Radar tile aborted')
  err.name = 'AbortError'
  return err
}

function browserDeps(): RadarLoaderDeps {
  return {
    fetch: (url, init) => fetch(url, { signal: init.signal, mode: 'cors', credentials: 'omit' }),
    now: () => Date.now(),
    timeoutMs: RADAR_TILE_TIMEOUT_MS,
    primaryTimeoutMs: RADAR_PRIMARY_TIMEOUT_MS,
    failureThreshold: RADAR_BREAKER_FAILURES,
    cooldownMs: RADAR_BREAKER_COOLDOWN_MS,
  }
}

export function createRadarLoader(overrides: Partial<RadarLoaderDeps> & { cacheCap?: number } = {}): RadarLoader {
  const deps = { ...browserDeps(), ...overrides }
  const cache = new TileLruCache(overrides.cacheCap ?? RADAR_TILE_CACHE_CAP)
  const active = new Set<AbortController>()
  let failures = 0
  let openUntil = 0

  const breakerOpen = () => openUntil > deps.now()

  function noteFailure() {
    failures += 1
    if (failures >= deps.failureThreshold) openUntil = deps.now() + deps.cooldownMs
  }

  /** One source, bounded by its own deadline and the tile's overall signal. */
  async function attempt(url: string, tile: AbortSignal, ms: number): Promise<ArrayBuffer> {
    const own = new AbortController()
    const onTile = () => own.abort()
    if (tile.aborted) throw abortError()
    tile.addEventListener('abort', onTile, { once: true })
    let timer: ReturnType<typeof setTimeout> | undefined
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        own.abort()
        reject(new Error('Radar tile timed out'))
      }, ms)
    })
    try {
      const work = (async () => {
        const res = await deps.fetch(url, { signal: own.signal })
        if (!res.ok) throw new Error('Radar tile HTTP error')
        const type = res.headers.get('content-type') || ''
        if (type && !/^image\//i.test(type)) throw new Error('Radar tile is not an image')
        const data = await res.arrayBuffer()
        if (!data.byteLength) throw new Error('Radar tile is empty')
        return data
      })()
      work.catch(() => {})
      // Racing the deadline means a host that ignores abort() still cannot hold the tile.
      return await Promise.race([work, deadline])
    } finally {
      clearTimeout(timer)
      tile.removeEventListener('abort', onTile)
    }
  }

  async function load(url: string, signal?: AbortSignal): Promise<ArrayBuffer> {
    const address = parseRadarUrl(url)
    if (!address) throw new Error('Bad radar tile url ' + url)
    if (signal?.aborted) throw abortError()
    const cacheKey = radarTileCacheKey(url)
    if (cacheKey) {
      const hit = cache.get(cacheKey)
      if (hit) return hit
    }
    if (breakerOpen()) return transparentRadarTile()
    const bucket = /[?&]t=([^&#]*)/.exec(url)?.[1] ?? null
    const frame = parseRadarFrame(url)

    const control = new AbortController()
    let byCaller = false
    const onCaller = () => { byCaller = true; control.abort() }
    signal?.addEventListener('abort', onCaller, { once: true })
    active.add(control)
    const started = deps.now()
    try {
      let data: ArrayBuffer | null = null
      if (frame) {
        try {
          data = await attempt(mesonetArchiveRadarUrl(address, frame), control.signal, deps.timeoutMs)
        } catch (err) {
          if (control.signal.aborted) throw err
        }
      } else {
        try {
          data = await attempt(noaaRadarUrl(address, bucket), control.signal, deps.primaryTimeoutMs)
        } catch (err) {
          if (control.signal.aborted) throw err
          const left = deps.timeoutMs - (deps.now() - started)
          if (left > 0) {
            try {
              data = await attempt(mesonetRadarUrl(address, bucket), control.signal, left)
            } catch (second) {
              if (control.signal.aborted) throw second
            }
          }
        }
      }
      if (!data) {
        noteFailure()
        return transparentRadarTile()
      }
      failures = 0
      if (cacheKey && !isTransparentBytes(data)) cache.set(cacheKey, data)
      return cloneArrayBuffer(data)
    } catch (err) {
      if (byCaller) throw abortError()
      // abortAll(): answer with an empty tile so MapLibre releases its request slot right now.
      return transparentRadarTile()
    } finally {
      signal?.removeEventListener('abort', onCaller)
      active.delete(control)
    }
  }

  return {
    load,
    abortAll() {
      const count = active.size
      for (const control of [...active]) control.abort()
      return count
    },
    resetBreaker() {
      failures = 0
      openUntil = 0
    },
    get inFlight() { return active.size },
    get breakerOpen() { return breakerOpen() },
    get cacheSize() { return cache.size },
  }
}

const shared = createRadarLoader()

/** Abort every in-flight radar tile fetch. Call when the radar layer is switched off or retiled. */
export function abortRadarTiles(): number {
  return shared.abortAll()
}

/** Close the breaker and start fresh. Call when the radar layer is switched on. */
export function resetRadarBreaker(): void {
  shared.resetBreaker()
}

export function radarLoader(): RadarLoader {
  return shared
}

export interface RadarProtocolHost {
  addProtocol(
    name: string,
    handler: (params: { url: string }, abort: AbortController) => Promise<{ data: ArrayBuffer }>,
  ): void
}

/** Register nexrad:// on MapLibre. Safe to call once at startup. */
export function registerRadarProtocol(host: RadarProtocolHost, loader: RadarLoader = shared): void {
  host.addProtocol(RADAR_PROTOCOL, async (params, abort) => ({ data: cloneArrayBuffer(await loader.load(params.url, abort.signal)) }))
}
