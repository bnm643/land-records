import { describe, expect, it } from 'vitest'
import {
  acreFeetFromInches,
  completeOpenEt,
  formatEt,
  mmToInches,
  monthlyMillimeters,
  OPENET_BUSY,
  OPENET_CACHE_TTL_SECONDS,
  OPENET_DAILY_LIMIT_DEFAULT,
  openEtCacheKey,
  openEtDailyLimit,
  openEtMessage,
  parseOpenEtRequest,
  planOpenEt,
  recentEtYear,
  reserveOpenEtCall,
  resolveOpenEt,
  ringAcres,
  type KvLike,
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
    expect(formatEt(result)).toBe('2025 estimated water use by plants (2 months): 10.0 inches, 66.7 acre-feet, averaged over the field. Not the amount on the water right.')
    expect(formatEt({ available: false, reason: 'unconfigured' })).toBe('')
  })

  it('caches a place for a year, stops at the daily budget, and still works without KV', async () => {
    expect(openEtDailyLimit(undefined)).toBe(OPENET_DAILY_LIMIT_DEFAULT)
    expect(openEtDailyLimit('12')).toBe(12)
    expect(openEtCacheKey('id-pou:1-10093', 2025)).toBe('et:id-pou:1-10093:2025')
    expect(openEtCacheKey('has space', 2025)).toBeNull()
    expect(OPENET_CACHE_TTL_SECONDS).toBe(60 * 60 * 24 * 365)
    const store = new Map<string, string>()
    const kv: KvLike = {
      async get(key) { return store.get(key) ?? null },
      async put(key, value) { store.set(key, value) },
    }
    const saved = {
      available: true,
      year: 2025,
      inches: 12,
      acreFeet: 4,
      months: 12,
      method: 'field' as const,
      source: 'OpenET Ensemble',
    }
    store.set('et:id-pou:99:2025', JSON.stringify(saved))
    let calls = 0
    const cached = await resolveOpenEt({
      request: { lng: -112, lat: 43, placeId: 'id-pou:99' },
      key: 'secret-key',
      kv,
      dailyLimit: 50,
      day: '2026-12-06',
      ipHash: 'ip-a',
      now: new Date('2026-12-06T00:00:00Z'),
      fetchImpl: async () => { calls += 1; return new Response('{}', { status: 500 }) },
    })
    expect(calls).toBe(0)
    expect(cached.inches).toBe(12)
    expect(JSON.stringify([...store.values()])).not.toContain('secret-key')
    store.set('et:budget:2026-12-06', '50')
    const busy = await resolveOpenEt({
      request: { lng: -112, lat: 43, placeId: 'id-pou:new' },
      key: 'secret-key',
      kv,
      dailyLimit: 50,
      day: '2026-12-06',
      ipHash: 'ip-b',
      now: new Date('2026-12-06T00:00:00Z'),
      fetchImpl: async () => { calls += 1; return new Response('{}', { status: 200 }) },
    })
    expect(busy).toEqual({ available: false, reason: 'busy' })
    expect(calls).toBe(0)
    expect(openEtMessage(busy)).toBe(OPENET_BUSY)
    for (let i = 0; i < 10; i += 1) {
      expect(await reserveOpenEtCall(kv, '2026-12-07', 'same-ip', 50)).toBe('ok')
    }
    expect(await reserveOpenEtCall(kv, '2026-12-07', 'same-ip', 50)).toBe('busy')
    const live = await resolveOpenEt({
      request: { lng: -112, lat: 43 },
      key: 'secret-key',
      kv: null,
      dailyLimit: 50,
      day: '2026-12-06',
      ipHash: 'ip-c',
      now: new Date('2026-12-06T00:00:00Z'),
      fetchImpl: async () => new Response(JSON.stringify([{ time: '2025-01-01', et: 25.4 }]), { status: 200 }),
    })
    expect(live.available).toBe(true)
    expect(live.inches).toBeCloseTo(1)
    expect(JSON.stringify(live)).not.toContain('secret-key')
  })

  it('rejects a coordinate that is not a point', () => {
    expect(parseOpenEtRequest({ lng: -112, lat: 43 })).toMatchObject({ lng: -112, lat: 43 })
    expect(parseOpenEtRequest({ lng: 400, lat: 0 })).toBeNull()
    expect(parseOpenEtRequest({ lng: -112, lat: 43, ring: [[0, 0]] })).toBeNull()
  })
})
