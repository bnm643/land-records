/**
 * GOES infrared cloud tiles from Iowa Environmental Mesonet.
 *
 * Live frames composite GOES-West and GOES-East CONUS channel 13 so the Pacific,
 * West Coast, and the rest of CONUS are covered. Timestamped layer names are tried
 * for playback; IEM currently answers those with a placeholder, so an unavailable
 * archive frame falls back to the live composite.
 */
import { decodePngRgba, encodePngRgba } from './pngDecode'
import { transparentRadarTile } from './radarTiles'
import { GOES_TILE_CACHE_CAP, TileLruCache, cloneArrayBuffer, weatherTileCacheKey } from './tileLruCache'

export const GOES_PROTOCOL = 'goes'
export const GOES_PROTOCOL_TEMPLATE = GOES_PROTOCOL + '://{z}/{x}/{y}'
export const GOES_TILE_ROOT = 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0'
export const GOES_WEST_LAYER = 'goes_west_conus_ch13'
export const GOES_EAST_LAYER = 'goes_east_conus_ch13'
export const GOES_TILE_TIMEOUT_MS = 3500

export interface GoesAddress { z: number; x: number; y: number }

export function parseGoesUrl(url: string): GoesAddress | null {
  const match = /^goes:\/\/(\d+)\/(\d+)\/(\d+)(?:[?#].*)?$/.exec(url)
  if (!match) return null
  const [z, x, y] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const n = 2 ** z
  if (z > 24 || x >= n || y >= n) return null
  return { z, x, y }
}

export function parseGoesFrame(url: string): string | null {
  const match = /[?&]frame=(\d{12})(?:[&#]|$)/.exec(url)
  return match ? match[1] : null
}

export function goesLiveTileUrl(layer: string, { z, x, y }: GoesAddress, bucket?: string | null): string {
  const url = `${GOES_TILE_ROOT}/${layer}/${z}/${x}/${y}.png`
  return bucket ? `${url}?t=${encodeURIComponent(bucket)}` : url
}

/** Timestamped IEM name. Used only when the returned tile is a real archive frame. */
export function goesArchiveTileUrl(layer: string, stamp: string, { z, x, y }: GoesAddress): string {
  return `${GOES_TILE_ROOT}/${layer}_${stamp}/${z}/${x}/${y}.png`
}

export function goesPlaneTileUrl(tile: GoesAddress, bucket: number | string | null): string {
  const base = `${GOES_PROTOCOL}://${tile.z}/${tile.x}/${tile.y}`
  if (bucket == null) return base
  const text = String(bucket)
  if (text.startsWith('frame:')) return `${base}?frame=${encodeURIComponent(text.slice(6))}`
  return `${base}?t=${encodeURIComponent(text)}`
}

/** IEM answers unknown GOES archive names with an opaque red-channel placeholder. */
export function isGoesPlaceholder(image: { data: Uint8Array; width: number; height: number }): boolean {
  const pixels = image.width * image.height
  if (pixels <= 0 || image.data.length < pixels * 4) return false
  for (let i = 0; i < pixels; i++) {
    const o = i * 4
    if (image.data[o + 3] < 250) return false
    if (image.data[o + 1] !== 0 || image.data[o + 2] !== 0) return false
  }
  return true
}

export function compositeGoesTiles(
  west: { data: Uint8Array; width: number; height: number } | null,
  east: { data: Uint8Array; width: number; height: number } | null,
): ArrayBuffer {
  const base = west || east
  if (!base) return transparentRadarTile()
  const out = new Uint8Array(base.width * base.height * 4)
  if (west) out.set(west.data.subarray(0, out.length))
  if (east && east.width === base.width && east.height === base.height) {
    for (let i = 0; i < base.width * base.height; i++) {
      const o = i * 4
      if (east.data[o + 3] < 16) continue
      out[o] = east.data[o]
      out[o + 1] = east.data[o + 1]
      out[o + 2] = east.data[o + 2]
      out[o + 3] = east.data[o + 3]
    }
  } else if (!west && east) {
    out.set(east.data.subarray(0, out.length))
  }
  return encodePngRgba(out, base.width, base.height)
}

export interface GoesLoaderDeps {
  fetch: (url: string, init: { signal: AbortSignal }) => Promise<{ ok: boolean; headers: { get(name: string): string | null }; arrayBuffer(): Promise<ArrayBuffer> }>
  timeoutMs: number
}

export interface GoesLoader {
  load(url: string, signal?: AbortSignal): Promise<ArrayBuffer>
  abortAll(): number
  readonly inFlight: number
  readonly cacheSize: number
}

export function goesTileCacheKey(url: string): string | null {
  const address = parseGoesUrl(url)
  if (!address) return null
  const frame = parseGoesFrame(url)
  const bucket = /[?&]t=([^&#]*)/.exec(url)?.[1] ?? ''
  const stamp = frame ? `frame:${frame}` : `t:${bucket}`
  return weatherTileCacheKey(stamp, address.z, address.x, address.y)
}

function abortError(): Error {
  const err = new Error('GOES tile aborted')
  err.name = 'AbortError'
  return err
}

export function createGoesLoader(overrides: Partial<GoesLoaderDeps> = {}): GoesLoader {
  const deps: GoesLoaderDeps = {
    fetch: overrides.fetch ?? ((url, init) => fetch(url, { signal: init.signal, mode: 'cors', credentials: 'omit' })),
    timeoutMs: overrides.timeoutMs ?? GOES_TILE_TIMEOUT_MS,
  }
  const cache = new TileLruCache(GOES_TILE_CACHE_CAP)
  const active = new Set<AbortController>()
  const archiveMisses = new Set<string>()

  async function attempt(url: string, tile: AbortSignal): Promise<ArrayBuffer> {
    const own = new AbortController()
    const onTile = () => own.abort()
    if (tile.aborted) throw abortError()
    tile.addEventListener('abort', onTile, { once: true })
    let timer: ReturnType<typeof setTimeout> | undefined
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        own.abort()
        reject(new Error('GOES tile timed out'))
      }, deps.timeoutMs)
    })
    try {
      const work = (async () => {
        const res = await deps.fetch(url, { signal: own.signal })
        if (!res.ok) throw new Error('GOES tile HTTP error')
        const type = res.headers.get('content-type') || ''
        if (type && !/^image\//i.test(type)) throw new Error('GOES tile is not an image')
        const data = await res.arrayBuffer()
        if (!data.byteLength) throw new Error('GOES tile is empty')
        return data
      })()
      work.catch(() => {})
      return await Promise.race([work, deadline])
    } finally {
      clearTimeout(timer)
      tile.removeEventListener('abort', onTile)
    }
  }

  async function decodeBird(bytes: ArrayBuffer | null): Promise<{ data: Uint8Array; width: number; height: number } | null> {
    if (!bytes) return null
    try {
      const image = await decodePngRgba(bytes)
      if (isGoesPlaceholder(image)) return null
      let opaque = false
      for (let i = 3; i < image.data.length; i += 4) {
        if (image.data[i] > 8) { opaque = true; break }
      }
      return opaque ? image : null
    } catch {
      return null
    }
  }

  async function birdTile(layer: string, address: GoesAddress, stamp: string | null, bucket: string | null, signal: AbortSignal): Promise<ArrayBuffer | null> {
    const url = stamp ? goesArchiveTileUrl(layer, stamp, address) : goesLiveTileUrl(layer, address, bucket)
    try {
      return await attempt(url, signal)
    } catch (err) {
      if (signal.aborted) throw err
      return null
    }
  }

  async function compositeFrame(address: GoesAddress, stamp: string | null, bucket: string | null, signal: AbortSignal): Promise<ArrayBuffer | null> {
    const [westBytes, eastBytes] = await Promise.all([
      birdTile(GOES_WEST_LAYER, address, stamp, bucket, signal),
      birdTile(GOES_EAST_LAYER, address, stamp, bucket, signal),
    ])
    const west = await decodeBird(westBytes)
    const east = await decodeBird(eastBytes)
    if (!west && !east) return null
    return compositeGoesTiles(west, east)
  }

  async function load(url: string, signal?: AbortSignal): Promise<ArrayBuffer> {
    const address = parseGoesUrl(url)
    if (!address) throw new Error('Bad GOES tile url ' + url)
    if (signal?.aborted) throw abortError()
    const cacheKey = goesTileCacheKey(url)
    if (cacheKey) {
      const hit = cache.get(cacheKey)
      if (hit) return hit
    }
    const bucket = /[?&]t=([^&#]*)/.exec(url)?.[1] ?? null
    const frame = parseGoesFrame(url)
    const control = new AbortController()
    let byCaller = false
    const onCaller = () => { byCaller = true; control.abort() }
    signal?.addEventListener('abort', onCaller, { once: true })
    active.add(control)
    try {
      let data: ArrayBuffer | null = null
      if (frame && !archiveMisses.has(frame)) {
        data = await compositeFrame(address, frame, null, control.signal)
        if (!data) archiveMisses.add(frame)
      }
      if (!data) data = await compositeFrame(address, null, bucket, control.signal)
      const tile = data ?? transparentRadarTile()
      if (data && cacheKey) cache.set(cacheKey, data)
      return cloneArrayBuffer(tile)
    } catch (err) {
      if (byCaller) throw abortError()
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
    get inFlight() { return active.size },
    get cacheSize() { return cache.size },
  }
}

const shared = createGoesLoader()

export function abortGoesTiles(): number {
  return shared.abortAll()
}

export function goesLoader(): GoesLoader {
  return shared
}

export interface GoesProtocolHost {
  addProtocol(
    name: string,
    handler: (params: { url: string }, abort: AbortController) => Promise<{ data: ArrayBuffer }>,
  ): void
}

export function registerGoesProtocol(host: GoesProtocolHost, loader: GoesLoader = shared): void {
  host.addProtocol(GOES_PROTOCOL, async (params, abort) => ({ data: cloneArrayBuffer(await loader.load(params.url, abort.signal)) }))
}
