import { describe, expect, it } from 'vitest'
import { RADAR_PREFETCH_CONCURRENCY, runPrefetchPool } from './radarPrefetch'

describe('radar prefetch pool', () => {
  it('never runs more than the concurrency cap at once', async () => {
    let inFlight = 0
    let peak = 0
    const jobs = Array.from({ length: 12 }, () => async () => {
      inFlight += 1
      peak = Math.max(peak, inFlight)
      await Promise.resolve()
      inFlight -= 1
    })
    await runPrefetchPool(jobs, RADAR_PREFETCH_CONCURRENCY, new AbortController().signal)
    expect(peak).toBeLessThanOrEqual(RADAR_PREFETCH_CONCURRENCY)
    expect(peak).toBeGreaterThan(0)
  })

  it('stops starting jobs after abort so a scrub can take the connection pool', async () => {
    const control = new AbortController()
    let started = 0
    const jobs = Array.from({ length: 8 }, () => async () => {
      started += 1
      if (started === 1) control.abort()
    })
    await runPrefetchPool(jobs, 1, control.signal)
    expect(started).toBe(1)
  })
})
