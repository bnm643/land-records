/** Bounded in-memory LRU for weather raster tiles. Callers always receive a detached copy. */

export const RADAR_TILE_CACHE_CAP = 800
export const GOES_TILE_CACHE_CAP = 400

/** Fresh ArrayBuffer so MapLibre can transfer the copy to its worker without emptying the cache. */
export function cloneArrayBuffer(data: ArrayBuffer): ArrayBuffer {
  return data.slice(0)
}

export function weatherTileCacheKey(frameOrBucket: string, z: number, x: number, y: number): string {
  return `${frameOrBucket}/${z}/${x}/${y}`
}

export class TileLruCache {
  private readonly map = new Map<string, ArrayBuffer>()
  readonly cap: number

  constructor(cap: number) {
    this.cap = Math.max(1, Math.floor(cap))
  }

  get size(): number {
    return this.map.size
  }

  has(key: string): boolean {
    return this.map.has(key)
  }

  /** Returns a clone of the cached bytes, or undefined on a miss. */
  get(key: string): ArrayBuffer | undefined {
    const hit = this.map.get(key)
    if (!hit) return undefined
    this.map.delete(key)
    this.map.set(key, hit)
    return cloneArrayBuffer(hit)
  }

  /** Stores a clone. Evicts the least recently used entry when over the cap. */
  set(key: string, data: ArrayBuffer): void {
    if (this.map.has(key)) this.map.delete(key)
    this.map.set(key, cloneArrayBuffer(data))
    while (this.map.size > this.cap) {
      const oldest = this.map.keys().next().value
      if (oldest == null) break
      this.map.delete(oldest)
    }
  }

  clear(): void {
    this.map.clear()
  }
}
