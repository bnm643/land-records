/** Storage quota guardrails for offline area downloads. */

import { formatMegabytes } from './offlineTiles'

/** Stay well under typical mobile Cache Storage budgets. */
export const DOWNLOAD_WARN_BYTES = 36 * 1024 * 1024
export const DOWNLOAD_HARD_CAP_BYTES = 80 * 1024 * 1024
export const TOTAL_HARD_CAP_BYTES = 160 * 1024 * 1024
/** Leave a slice of remaining quota unused so the browser can keep working. */
export const QUOTA_RESERVE_RATIO = 0.2

export interface StorageSnapshot {
  usage: number
  quota: number
  remaining: number
}

export interface QuotaDecision {
  ok: boolean
  warn: boolean
  reason: string
  estimateLabel: string
  remainingLabel: string
}

export async function readStorageEstimate(
  estimate: () => Promise<{ usage?: number; quota?: number }> = defaultEstimate,
): Promise<StorageSnapshot> {
  try {
    const body = await estimate()
    const usage = Number(body.usage) || 0
    const quota = Number(body.quota) || 0
    return { usage, quota, remaining: Math.max(0, quota - usage) }
  } catch {
    return { usage: 0, quota: 0, remaining: 0 }
  }
}

async function defaultEstimate(): Promise<{ usage?: number; quota?: number }> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return {}
  return navigator.storage.estimate()
}

export function decideQuota(input: {
  estimateBytes: number
  savedBytes: number
  snapshot: StorageSnapshot
}): QuotaDecision {
  const estimateBytes = Math.max(0, input.estimateBytes)
  const savedBytes = Math.max(0, input.savedBytes)
  const estimateLabel = formatMegabytes(estimateBytes)
  const remainingLabel = input.snapshot.quota
    ? formatMegabytes(input.snapshot.remaining)
    : 'unknown'
  if (estimateBytes <= 0) {
    return { ok: false, warn: false, reason: 'Nothing to download for this area.', estimateLabel, remainingLabel }
  }
  if (estimateBytes > DOWNLOAD_HARD_CAP_BYTES) {
    return {
      ok: false,
      warn: true,
      reason: `This download is about ${estimateLabel}. The limit is ${formatMegabytes(DOWNLOAD_HARD_CAP_BYTES)}. Zoom out or narrow the box.`,
      estimateLabel,
      remainingLabel,
    }
  }
  if (savedBytes + estimateBytes > TOTAL_HARD_CAP_BYTES) {
    return {
      ok: false,
      warn: true,
      reason: `Saved areas would pass ${formatMegabytes(TOTAL_HARD_CAP_BYTES)}. Delete a saved area first.`,
      estimateLabel,
      remainingLabel,
    }
  }
  if (input.snapshot.quota > 0) {
    const usable = input.snapshot.remaining * (1 - QUOTA_RESERVE_RATIO)
    if (estimateBytes > usable) {
      return {
        ok: false,
        warn: true,
        reason: `This download is about ${estimateLabel} and only ${remainingLabel} is free. Delete a saved area or pick a smaller box.`,
        estimateLabel,
        remainingLabel,
      }
    }
  }
  const warn = estimateBytes >= DOWNLOAD_WARN_BYTES
  return {
    ok: true,
    warn,
    reason: warn
      ? `This download is about ${estimateLabel}. Large areas can fill phone storage.`
      : `About ${estimateLabel}. ${input.snapshot.quota ? `${remainingLabel} free.` : 'Storage estimate is not available in this browser.'}`,
    estimateLabel,
    remainingLabel,
  }
}
