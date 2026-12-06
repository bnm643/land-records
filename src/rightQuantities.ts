/** Diversion rate (cfs) and annual volume (acre-feet) for a water right. */

export interface RightQuantity {
  cfs?: number
  af?: number
}

function numberOrUndef(value: unknown): number | undefined {
  if (typeof value === 'boolean' || value == null || value === '') return undefined
  const n = Number(value)
  if (!Number.isFinite(n)) return undefined
  return n
}

export function parseQuantities(raw: unknown): Record<string, RightQuantity> {
  const out: Record<string, RightQuantity> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(value)) {
      const cfs = numberOrUndef(value[0])
      const af = numberOrUndef(value[1])
      if (cfs == null && af == null) continue
      out[key] = { ...(cfs != null ? { cfs } : {}), ...(af != null ? { af } : {}) }
      continue
    }
    if (!value || typeof value !== 'object') continue
    const row = value as { cfs?: unknown; af?: unknown }
    const cfs = numberOrUndef(row.cfs)
    const af = numberOrUndef(row.af)
    if (cfs == null && af == null) continue
    out[key] = { ...(cfs != null ? { cfs } : {}), ...(af != null ? { af } : {}) }
  }
  return out
}

/** The largest rate and volume among the rights on a feature. */
export function quantityFor(index: Record<string, RightQuantity>, rights: string[]): RightQuantity {
  let cfs: number | undefined
  let af: number | undefined
  for (const right of rights) {
    const row = index[right]
    if (!row) continue
    if (row.cfs != null && (cfs == null || row.cfs > cfs)) cfs = row.cfs
    if (row.af != null && (af == null || row.af > af)) af = row.af
  }
  return { ...(cfs != null ? { cfs } : {}), ...(af != null ? { af } : {}) }
}

export function formatQuantity(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 2 })
}
