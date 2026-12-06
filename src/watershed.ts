/** HUC12 context for a water right, compared with a place the viewer pinned. */

export interface HucRecord {
  code: string
  name: string
  downstream: string
}

export type WatershedRelation = 'same' | 'upstream' | 'downstream' | 'unrelated' | 'unknown'

const AFFECT =
  'May affect you. Your pinned place is in the same HUC12 as this right, or this right is downstream of your pin on the published watershed network. This is map context from the Watershed Boundary Dataset. It is not a determination of injury, priority, or any legal effect.'

export function hucFromAttributes(attrs: Record<string, unknown> | null | undefined): HucRecord | null {
  if (!attrs) return null
  const code = String(attrs.huc12 || attrs.HUC12 || '').trim()
  if (!/^\d{12}$/.test(code)) return null
  const name = String(attrs.name || attrs.NAME || '').trim()
  const downstream = String(attrs.tohuc || attrs.TOHUC || '').trim()
  return { code, name, downstream: /^\d{12}$/.test(downstream) ? downstream : '' }
}

export function hucFeatures(payload: unknown): HucRecord[] {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  if (!Array.isArray(features)) return []
  const out: HucRecord[] = []
  for (const feature of features) {
    if (!feature || typeof feature !== 'object') continue
    const attrs = (feature as { attributes?: Record<string, unknown> }).attributes
    const row = hucFromAttributes(attrs)
    if (row) out.push(row)
  }
  return out
}

/** Rings from an Esri query, as a GeoJSON polygon. */
export function hucPolygon(payload: unknown): { type: 'Polygon'; coordinates: number[][][] } | null {
  if (!payload || typeof payload !== 'object') return null
  const features = (payload as { features?: Array<{ geometry?: { rings?: number[][][] } }> }).features
  const rings = features?.[0]?.geometry?.rings
  if (!rings?.length) return null
  return { type: 'Polygon', coordinates: rings }
}

export function walkDownstream(
  start: string,
  lookup: (code: string) => string | null,
  limit = 12,
): string[] {
  const out: string[] = []
  const seen = new Set<string>([start])
  let code = start
  for (let step = 0; step < limit; step++) {
    const next = lookup(code)
    if (!next || seen.has(next)) break
    seen.add(next)
    out.push(next)
    code = next
  }
  return out
}

/**
 * `downstreamOfPin` is the HUC12 chain walking downstream from the pin.
 * `downstreamOfRight` walks downstream from the right.
 * The right is downstream of the pin when its code is on the pin's chain.
 * The right is upstream of the pin when the pin's code is on the right's chain.
 */
export function relateWatershed(
  pinCode: string | null,
  rightCode: string | null,
  downstreamOfPin: readonly string[],
  downstreamOfRight: readonly string[],
): WatershedRelation {
  if (!pinCode || !rightCode) return 'unknown'
  if (pinCode === rightCode) return 'same'
  if (downstreamOfPin.includes(rightCode)) return 'downstream'
  if (downstreamOfRight.includes(pinCode)) return 'upstream'
  return 'unrelated'
}

export function relationSentence(relation: WatershedRelation, hucName = ''): string {
  const named = hucName ? ` (${hucName})` : ''
  if (relation === 'same') return `This right is in the same HUC12 as your pinned place${named}.`
  if (relation === 'upstream') return `This right is upstream of your pinned place${named}.`
  if (relation === 'downstream') return `This right is downstream of your pinned place${named}.`
  if (relation === 'unrelated') return 'This right is not on the published downstream path from your pinned place within 12 HUC12 steps.'
  return 'Pin a place to see whether this right is upstream or downstream of it.'
}

/** Shown for the same HUC, or when the right is downstream of the pinned place. */
export function affectNote(relation: WatershedRelation): string | null {
  if (relation === 'same' || relation === 'downstream') return AFFECT
  return null
}

export function hucTitle(record: HucRecord | null): string {
  if (!record) return 'No HUC12 was returned for this point.'
  return record.name ? `${record.name} · HUC12 ${record.code}` : `HUC12 ${record.code}`
}
