import { describe, expect, it } from 'vitest'
import {
  acreFeetFromInches,
  completeOpenEt,
  formatEt,
  mmToInches,
  monthlyMillimeters,
  parseOpenEtRequest,
  planOpenEt,
  recentEtYear,
  ringAcres,
} from './openet'

const square = [
  [-112, 43],
  [-111.9802, 43],
  [-111.9802, 43.01449],
  [-112, 43.01449],
  [-112, 43],
]

describe('OpenET annual evapotranspiration', () => {
  it('uses the latest complete calendar year and converts depth to acre-feet', () => {
    expect(recentEtYear(new Date('2026-12-06T00:00:00Z'))).toBe(2025)
    expect(mmToInches(25.4)).toBeCloseTo(1)
    expect(acreFeetFromInches(12, 10)).toBeCloseTo(10)
    expect(ringAcres(square)).toBeGreaterThan(600)
    expect(ringAcres(square)).toBeLessThan(700)
  })

  it('plans a field polygon when the ring is small and skips the call when the key is unset', () => {
    expect(planOpenEt({ lng: -112, lat: 43, ring: square, acres: 80 }, undefined)).toEqual({
      kind: 'result',
      result: { available: false, reason: 'unconfigured' },
    })
    const planned = planOpenEt({ lng: -112, lat: 43, ring: square, acres: 80 }, 'test-key', new Date('2026-06-01T00:00:00Z'))
    expect(planned.kind).toBe('fetch')
    if (planned.kind !== 'fetch') return
    expect(planned.plan.url).toContain('/raster/timeseries/polygon')
    expect(planned.plan.method).toBe('field')
    expect(planned.plan.body.reducer).toBe('mean')
    expect(planned.plan.body.variable).toBe('ET')
    expect(planned.plan.body.units).toBe('mm')
    expect(JSON.stringify(planned.plan.body)).not.toContain('test-key')
    expect(planned.plan.acres).toBe(80)
  })

  it('uses a point sample for a large place and still reports inches', () => {
    const planned = planOpenEt({ lng: -112, lat: 43, acres: 50_000 }, 'test-key', new Date('2026-06-01T00:00:00Z'))
    if (planned.kind !== 'fetch') throw new Error('expected a fetch')
    expect(planned.plan.url).toContain('/raster/timeseries/point')
    expect(planned.plan.method).toBe('point')
    expect(planned.plan.acres).toBeNull()
    expect(planned.plan.body.geometry).toEqual([-112, 43])
  })

  it('sums monthly millimeters from the documented JSON shapes', () => {
    expect(monthlyMillimeters([
      { time: '2025-01-01', et: 10 },
      { time: '2025-02-01', et: 15.4 },
    ])).toEqual([10, 15.4])
    expect(monthlyMillimeters({ data: [{ date: '2025-01-01', ET: 25.4 }] })).toEqual([25.4])
    expect(monthlyMillimeters({ '2025-01-01': 12.7, '2025-02-01': 12.7 })).toEqual([12.7, 12.7])
    expect(monthlyMillimeters({ detail: 'Not authenticated' })).toEqual([])
  })

  it('formats inches and acre-feet with the source', () => {
    const planned = planOpenEt(
      { lng: -112, lat: 43, ring: square, acres: 80 },
      'test-key',
      new Date('2026-06-01T00:00:00Z'),
    )
    if (planned.kind !== 'fetch') throw new Error('expected a fetch')
    const result = completeOpenEt([
      { time: '2025-01-01', et: 254 },
      { time: '2025-02-01', et: 0 },
    ], planned.plan)
    expect(result.inches).toBeCloseTo(10)
    expect(result.acreFeet).toBeCloseTo(80 * 10 / 12)
    expect(formatEt(result)).toBe('2025 evapotranspiration (2 months): 10.0 inches, 66.7 acre-feet. Field mean from OpenET Ensemble.')
    expect(formatEt({ available: false, reason: 'unconfigured' })).toBe('')
  })

  it('rejects a coordinate that is not a point', () => {
    expect(parseOpenEtRequest({ lng: -112, lat: 43 })).toMatchObject({ lng: -112, lat: 43 })
    expect(parseOpenEtRequest({ lng: 400, lat: 0 })).toBeNull()
    expect(parseOpenEtRequest({ lng: -112, lat: 43, ring: [[0, 0]] })).toBeNull()
  })
})
