import { describe, expect, it } from 'vitest'
import {
  DOWNLOAD_HARD_CAP_BYTES,
  DOWNLOAD_WARN_BYTES,
  TOTAL_HARD_CAP_BYTES,
  decideQuota,
  readStorageEstimate,
} from './offlineQuota'

describe('offline quota guardrails', () => {
  it('allows a small download and reports free space', async () => {
    const snapshot = await readStorageEstimate(async () => ({ usage: 10_000_000, quota: 200_000_000 }))
    const decision = decideQuota({ estimateBytes: 4_000_000, savedBytes: 0, snapshot })
    expect(decision.ok).toBe(true)
    expect(decision.warn).toBe(false)
    expect(decision.estimateLabel).toMatch(/MB/)
  })

  it('warns on a large download and blocks one over the hard cap', () => {
    const snapshot = { usage: 0, quota: 500_000_000, remaining: 500_000_000 }
    const warn = decideQuota({ estimateBytes: DOWNLOAD_WARN_BYTES, savedBytes: 0, snapshot })
    expect(warn.ok).toBe(true)
    expect(warn.warn).toBe(true)
    const blocked = decideQuota({ estimateBytes: DOWNLOAD_HARD_CAP_BYTES + 1, savedBytes: 0, snapshot })
    expect(blocked.ok).toBe(false)
    expect(blocked.reason).toMatch(/limit/)
  })

  it('blocks when saved areas would pass the total cap or remaining quota', () => {
    const snapshot = { usage: 0, quota: 40_000_000, remaining: 40_000_000 }
    const quota = decideQuota({ estimateBytes: 36_000_000, savedBytes: 0, snapshot })
    expect(quota.ok).toBe(false)
    const total = decideQuota({
      estimateBytes: 20_000_000,
      savedBytes: TOTAL_HARD_CAP_BYTES - 10_000_000,
      snapshot: { usage: 0, quota: 800_000_000, remaining: 800_000_000 },
    })
    expect(total.ok).toBe(false)
    expect(total.reason).toMatch(/Delete/)
  })
})
