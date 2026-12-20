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
