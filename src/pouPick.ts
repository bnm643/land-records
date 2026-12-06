/** Pick the smallest place of use under the cursor and list larger ones that also cover the point. */

import { polygonArea, rightsOnPlace } from './pouPodLinks'

export interface PouPickProps {
  gid?: unknown
  wr?: unknown
  wrs?: unknown
  a?: unknown
  ac?: unknown
  [key: string]: unknown
}

export interface PouPickFeature {
  id?: unknown
  properties?: PouPickProps | null
  geometry?: { type?: string; coordinates?: unknown } | null
}

export interface RankedPou<T extends PouPickFeature = PouPickFeature> {
  feature: T
  key: string
  area: number
  label: string
}

/** Published polygon area (`a`) wins; then computed geometry; then acres (`ac`). */
export function pouFeatureArea(feature: PouPickFeature): number {
  const props = feature.properties
  const published = Number(props?.a)
  if (Number.isFinite(published) && published > 0) return published
  const fromGeom = polygonArea(feature.geometry)
  if (fromGeom > 0) return fromGeom
  const acres = Number(props?.ac)
  if (Number.isFinite(acres) && acres > 0) return acres
  return Number.POSITIVE_INFINITY
}

export function pouFeatureKey(feature: PouPickFeature): string {
  const gid = feature.properties?.gid
  if (gid != null && gid !== '') return `g:${gid}`
  if (feature.id != null && feature.id !== '') return `i:${feature.id}`
  const wr = feature.properties?.wr
  if (wr != null && wr !== '') return `w:${wr}`
  return ''
}

export function pouFeatureLabel(props: PouPickProps | null | undefined): string {
  const rights = rightsOnPlace(props)
  if (rights.length === 1) return `Water right ${rights[0]}`
  if (rights.length > 1) return `${rights.length} water rights (${rights[0]} and others)`
  const gid = props?.gid
  if (gid != null && gid !== '') return `Place ${gid}`
  return 'Place of use'
}

function identity(feature: PouPickFeature): string {
  const key = pouFeatureKey(feature)
  if (key) return key
  const area = pouFeatureArea(feature)
  return `x:${area}`
}

/** Dedup overlapping tile copies of the same place, keeping the largest measured area. */
export function uniquePous<T extends PouPickFeature>(features: T[]): RankedPou<T>[] {
  const byKey = new Map<string, RankedPou<T>>()
  let anon = 0
  for (const feature of features) {
    const area = pouFeatureArea(feature)
    const raw = identity(feature)
    const key = raw.startsWith('x:') ? `anon:${anon++}` : raw
    const current = byKey.get(key)
    if (!current || area > current.area) {
      byKey.set(key, {
        feature,
        key,
        area,
        label: pouFeatureLabel(feature.properties),
      })
    }
  }
  return [...byKey.values()]
}

export function smallestPouRecord<T extends PouPickFeature>(features: T[]): RankedPou<T> | null {
  const unique = uniquePous(features)
  let best: RankedPou<T> | null = null
  for (const item of unique) {
    if (!best || item.area < best.area) best = item
  }
  return best
}

export function overlappingPous<T extends PouPickFeature>(features: T[], selected?: T | null): {
  selected: RankedPou<T> | null
  larger: RankedPou<T>[]
  smaller: RankedPou<T>[]
} {
  const unique = uniquePous(features)
  const selectedKey = selected ? identity(selected) : ''
  const picked = (selectedKey && unique.find(item => item.key === selectedKey)) || smallestPouRecord(unique.map(item => item.feature))
  if (!picked) return { selected: null, larger: [], smaller: [] }
  const larger = unique.filter(item => item.key !== picked.key && item.area > picked.area)
  const smaller = unique.filter(item => item.key !== picked.key && item.area <= picked.area)
  larger.sort((a, b) => b.area - a.area)
  smaller.sort((a, b) => a.area - b.area)
  return { selected: picked, larger, smaller }
}
