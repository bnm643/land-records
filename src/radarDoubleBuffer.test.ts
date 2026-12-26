import { describe, expect, it } from 'vitest'
import {
  RasterDoubleBuffer,
  frameCacheKey,
  isWeatherRasterPaintId,
  otherRasterSlot,
  rasterSlotLayerId,
  rasterSlotOpacities,
  rasterSlotSourceId,
} from './radarDoubleBuffer'

describe('double-buffer layer swap', () => {
  it('keeps slot A visible until the hidden slot is ready, then flips', () => {
    const buf = new RasterDoubleBuffer()
    expect(buf.visible).toBe('a')
    expect(rasterSlotOpacities(buf.visible, 0.65)).toEqual({ a: 0.65, b: 0 })
    buf.showOnVisible('frame:1')
    expect(buf.shown).toBe('frame:1')
    buf.markHiddenReady('frame:2')
    expect(buf.canSwapTo('frame:2')).toBe(true)
    expect(buf.swapTo('frame:2')).toBe('b')
    expect(buf.visible).toBe('b')
    expect(buf.shown).toBe('frame:2')
    expect(rasterSlotOpacities(buf.visible, 0.65)).toEqual({ a: 0, b: 0.65 })
    buf.markHiddenReady('frame:3')
    expect(buf.swapTo('frame:3')).toBe('a')
    expect(rasterSlotOpacities(buf.visible, 0.48)).toEqual({ a: 0.48, b: 0 })
  })

  it('names the A/B sources and layers without colliding with the catalog ids', () => {
    expect(rasterSlotSourceId('weather-nexrad-radar', 'a')).toBe('src-weather-nexrad-radar')
    expect(rasterSlotSourceId('weather-nexrad-radar', 'b')).toBe('src-weather-nexrad-radar-b')
    expect(rasterSlotLayerId('weather-goes-clouds', 'a')).toBe('weather-goes-clouds--raster')
    expect(rasterSlotLayerId('weather-goes-clouds', 'b')).toBe('weather-goes-clouds--raster-b')
    expect(otherRasterSlot('a')).toBe('b')
    expect(isWeatherRasterPaintId('weather-nexrad-radar--raster')).toBe(true)
    expect(isWeatherRasterPaintId('weather-nexrad-radar--raster-b')).toBe(true)
    expect(isWeatherRasterPaintId('weather-nexrad-radar--0')).toBe(false)
  })

  it('keys live frames by refresh bucket and archive frames by stamp', () => {
    expect(frameCacheKey('live', true, 9)).toBe('t:9')
    expect(frameCacheKey('202612232030', false, 9)).toBe('frame:202612232030')
  })
})
