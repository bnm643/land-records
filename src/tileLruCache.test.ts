import { describe, expect, it } from 'vitest'
import { TileLruCache, cloneArrayBuffer, weatherTileCacheKey } from './tileLruCache'

function bytes(values: number[]): ArrayBuffer {
  return new Uint8Array(values).buffer
}

describe('tile LRU cache', () => {
  it('returns a clone so transferring the result cannot detach the cached buffer', () => {
    const cache = new TileLruCache(4)
    const original = bytes([1, 2, 3, 4])
    cache.set('a', original)
    const first = cache.get('a')!
    const second = cache.get('a')!
    expect(first).not.toBe(second)
    expect(first).not.toBe(original)
    expect(new Uint8Array(first)).toEqual(new Uint8Array([1, 2, 3, 4]))
    // Simulate MapLibre transferring the protocol result to its worker.
    structuredClone(first, { transfer: [first] })
    expect(first.byteLength).toBe(0)
    const third = cache.get('a')!
    expect(third.byteLength).toBe(4)
    expect(new Uint8Array(third)).toEqual(new Uint8Array([1, 2, 3, 4]))
    expect(cloneArrayBuffer(original)).not.toBe(original)
  })

  it('evicts the least recently used tile when over the cap', () => {
    const cache = new TileLruCache(2)
    cache.set('a', bytes([1]))
    cache.set('b', bytes([2]))
    expect(cache.get('a')).toBeDefined()
    cache.set('c', bytes([3]))
    expect(cache.has('a')).toBe(true)
    expect(cache.has('b')).toBe(false)
    expect(cache.has('c')).toBe(true)
    expect(cache.size).toBe(2)
  })

  it('keys tiles by frame or bucket plus z/x/y', () => {
    expect(weatherTileCacheKey('frame:202612232030', 6, 12, 23)).toBe('frame:202612232030/6/12/23')
    expect(weatherTileCacheKey('t:9', 6, 12, 23)).toBe('t:9/6/12/23')
  })
})
