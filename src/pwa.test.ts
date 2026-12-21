import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OFFLINE_LAYER_NOTE, OFFLINE_OPENET_NOTE, isAppOffline } from './pwa'

describe('offline helpers', () => {
  it('reads navigator.onLine when it is present', () => {
    expect(typeof isAppOffline()).toBe('boolean')
  })

  it('keeps short inline notes for remote layers', () => {
    expect(OFFLINE_LAYER_NOTE).toMatch(/network/)
    expect(OFFLINE_OPENET_NOTE).toMatch(/water use/i)
  })
})

describe('service worker PMTiles range handling', () => {
  it('streams PMTiles Range misses directly without fetching full archives or calling arrayBuffer()', () => {
    const sw = readFileSync('public/sw.js', 'utf8')
    expect(sw).not.toContain('cached.arrayBuffer()')
    expect(sw).not.toContain('await fetch(request.url)')
    expect(sw).toContain('blob.slice(start, stop + 1)')
    expect(sw).toContain("const VERSION = 'lr-pwa-v3'")
  })
})
