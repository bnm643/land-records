import { describe, expect, it } from 'vitest'
import { flatFootprint, queryBounds } from './viewBounds'

const center = { lng: -112, lat: 44 }

describe('viewport query bounds', () => {
  it('keeps the reported bounds on a flat map', () => {
    const reported = { west: -112.1, east: -111.9, south: 43.9, north: 44.1 }
    expect(queryBounds({ center, zoom: 12.46, width: 1200, height: 800, pitch: 0, reported })).toEqual(reported)
  })

  it('caps a pitched map at a flat footprint instead of the horizon', () => {
    const horizon = { west: -118, east: -106, south: 40, north: 49 }
    const box = queryBounds({ center, zoom: 12.46, width: 1200, height: 800, pitch: 60, reported: horizon })
    expect(box.east - box.west).toBeLessThan(0.5)
    expect(box.north - box.south).toBeLessThan(0.5)
    expect(box.west).toBeLessThan(center.lng)
    expect(box.east).toBeGreaterThan(center.lng)
  })

  it('never grows past the reported bounds', () => {
    const tight = { west: -112.001, east: -111.999, south: 43.999, north: 44.001 }
    const box = queryBounds({ center, zoom: 12.46, width: 1200, height: 800, pitch: 45, reported: tight })
    expect(box).toEqual(tight)
  })

  it('holds the canvas at any bearing', () => {
    const flat = flatFootprint({ center, zoom: 12, width: 1000, height: 600 })!
    const metersPerPixel = (40075016.686 * Math.cos((44 * Math.PI) / 180)) / (512 * 2 ** 12)
    const halfWidthDeg = (500 * metersPerPixel) / (111320 * Math.cos((44 * Math.PI) / 180))
    expect(center.lng - flat.west).toBeGreaterThan(halfWidthDeg)
  })

  it('rejects bad input', () => {
    expect(flatFootprint({ center, zoom: NaN, width: 100, height: 100 })).toBeNull()
    expect(flatFootprint({ center, zoom: 10, width: 0, height: 100 })).toBeNull()
  })
})
