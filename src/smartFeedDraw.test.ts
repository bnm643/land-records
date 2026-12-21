import { describe, expect, it } from 'vitest'
import {
  closeRing,
  douglasPeucker,
  formatWatchArea,
  geometryAreaSqMeters,
  openRing,
  ringAreaSqMeters,
  simplifyLngLat,
  smartFeedPinSvg,
  SMART_FEED_FILL,
  SMART_FEED_LINE,
  SMART_FEED_PIN,
} from './smartFeedDraw'

describe('smart feed drawing helpers', () => {
  it('closes an open stroke and can reopen it', () => {
    const closed = closeRing([[-111.04, 45.68], [-111.02, 45.68], [-111.02, 45.66]])
    expect(closed[0]).toEqual(closed[closed.length - 1])
    expect(openRing(closed)).toHaveLength(3)
  })

  it('simplifies a noisy stroke with Douglas-Peucker', () => {
    const noisy = [
      { x: 0, y: 0 },
      { x: 1, y: 0.1 },
      { x: 2, y: -0.1 },
      { x: 3, y: 0 },
      { x: 4, y: 8 },
    ]
    const simple = douglasPeucker(noisy, 0.5)
    expect(simple[0]).toEqual(noisy[0])
    expect(simple[simple.length - 1]).toEqual(noisy[noisy.length - 1])
    expect(simple.length).toBeLessThan(noisy.length)
    const lngLat = simplifyLngLat(
      [[-111.05, 45.67], [-111.049, 45.6702], [-111.04, 45.67], [-111.04, 45.66]],
      ([lng, lat]) => ({ x: (lng + 111.05) * 10000, y: (lat - 45.66) * 10000 }),
      2,
    )
    expect(lngLat.length).toBeGreaterThanOrEqual(2)
  })

  it('measures a Bozeman-area ring and formats acres', () => {
    const ring = closeRing([
      [-111.06, 45.69],
      [-111.02, 45.69],
      [-111.02, 45.66],
      [-111.06, 45.66],
    ])
    const area = ringAreaSqMeters(ring)
    expect(area).toBeGreaterThan(1_000_000)
    expect(formatWatchArea(area)).toMatch(/acres|sq mi/)
    expect(geometryAreaSqMeters({ kind: 'radius', lat: 45.677, lng: -111.043, miles: 5 })).toBeGreaterThan(area)
  })

  it('uses indigo and amber overlay colors with a crisp pin', () => {
    expect(SMART_FEED_FILL).toBe('#4f46e5')
    expect(SMART_FEED_LINE).toBe('#f59e0b')
    expect(SMART_FEED_PIN).toBe('#d97706')
    expect(smartFeedPinSvg()).toContain(SMART_FEED_PIN)
    expect(smartFeedPinSvg()).toContain('<svg')
  })
})
