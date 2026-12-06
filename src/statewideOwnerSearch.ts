import { ownerMatches, ownerShardIds } from './ownerName'

export const OWNER_SEARCH_CAP = 12

export interface OwnerSearchHit {
  wr?: string
  id?: string
  o?: string
  y?: number | null
  lat: number
  lon: number
  b?: string | number
}


export function unpackOwnerRows(raw: unknown): OwnerSearchHit[] {
  if (!Array.isArray(raw)) return []
  const rows: OwnerSearchHit[] = []
  for (const item of raw) {
    if (Array.isArray(item)) {
      const [o, wr, lat, lon, b, id] = item as [string, string, number, number, string | number, string]
      rows.push({
        o,
        wr: wr || undefined,
        lat,
        lon,
        b,
        id: id || undefined,
      })
    } else if (item && typeof item === 'object') {
      rows.push(item as OwnerSearchHit)
    }
  }
  return rows
}

export function filterOwnerHits(rows: OwnerSearchHit[], query: string): OwnerSearchHit[]
export function filterOwnerHits(rows: OwnerSearchHit[], query: string, cap: number): { hits: OwnerSearchHit[]; truncated: boolean }
export function filterOwnerHits(rows: OwnerSearchHit[], query: string, cap?: number) {
  const hits: OwnerSearchHit[] = []
  for (const row of rows) {
    if (!ownerMatches(row.o || '', query)) continue
    hits.push(row)
    if (cap != null && hits.length > cap) break
  }
  if (cap == null) return hits
  const truncated = hits.length > cap
  return { hits: truncated ? hits.slice(0, cap) : hits, truncated }
}

/** Path of a compact statewide owner shard, relative to the site root. */
export function ownerShardPath(state: string, prefix: 'p' | 'w', shard: string): string {
  return `/data/search/owners/${state}-${prefix}-${shard}.json`
}

export function ownerShardPaths(state: string, prefix: 'p' | 'w', query: string): string[] {
  return ownerShardIds(query).map(shard => ownerShardPath(state, prefix, shard))
}

export async function loadOwnerShards(
  paths: string[],
  load: (path: string) => Promise<unknown>,
): Promise<OwnerSearchHit[]> {
  const batches = await Promise.all(paths.map(async path => unpackOwnerRows(await load(path))))
  const seen = new Set<string>()
  const rows: OwnerSearchHit[] = []
  for (const batch of batches) {
    for (const row of batch) {
      const key = `${row.wr || ''}|${row.id || ''}|${row.lat}|${row.lon}`
      if (seen.has(key)) continue
      seen.add(key)
      rows.push(row)
    }
  }
  return rows
}

export async function searchOwnersStatewide(
  state: string,
  query: string,
  load: (path: string) => Promise<unknown>,
  prefix: 'p' | 'w' = 'p',
  cap: number = OWNER_SEARCH_CAP,
): Promise<{ hits: OwnerSearchHit[]; truncated: boolean }> {
  const rows = await loadOwnerShards(ownerShardPaths(state, prefix, query), load)
  return filterOwnerHits(rows, query, cap)
}
