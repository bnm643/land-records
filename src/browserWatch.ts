/** Starred rights and places kept in this browser. Area alerts are a separate feed. */

export interface WatchItem {
  kind: 'right' | 'spot'
  id: string
  label: string
  added: string
  lat?: number
  lng?: number
}

export interface WatchStore {
  items: WatchItem[]
  /** Calendar day the watchlist was last opened, `YYYY-MM-DD`, or empty. */
  seenAt: string
}

export interface WatchEvent {
  id: string
  record_id: string
  summary?: string
  filed: string
  first_seen?: string
  lat?: number | null
  lon?: number | null
}

/** Legacy key. Entries are copied into {@link STAR_KEY} once. */
export const WATCH_KEY = 'land-records-watch'
export const STAR_KEY = 'land-records-starred'
const SPOT_KM = 8

export function emptyWatch(): WatchStore {
  return { items: [], seenAt: '' }
}

export function loadWatch(raw: string | null): WatchStore {
  if (!raw) return emptyWatch()
  try {
    const data = JSON.parse(raw) as Partial<WatchStore>
    const items: WatchItem[] = []
    for (const row of data.items || []) {
      if (!row || (row.kind !== 'right' && row.kind !== 'spot') || !row.id) continue
      items.push({
        kind: row.kind,
        id: String(row.id),
        label: String(row.label || row.id),
        added: String(row.added || ''),
        ...(typeof row.lat === 'number' ? { lat: row.lat } : {}),
        ...(typeof row.lng === 'number' ? { lng: row.lng } : {}),
      })
    }
    return { items, seenAt: typeof data.seenAt === 'string' ? data.seenAt : '' }
  } catch {
    return emptyWatch()
  }
}

export function saveWatch(store: WatchStore): string {
  return JSON.stringify(store)
}

/** Prefer the Starred list. When it is missing, copy the old watchlist and drop its seen-date. */
export function loadStarred(starredRaw: string | null, legacyRaw: string | null): { store: WatchStore, migrated: boolean } {
  if (starredRaw) return { store: loadWatch(starredRaw), migrated: false }
  if (legacyRaw) {
    const legacy = loadWatch(legacyRaw)
    return { store: { items: legacy.items, seenAt: '' }, migrated: true }
  }
  return { store: emptyWatch(), migrated: false }
}

export function isStarred(store: WatchStore, kind: WatchItem['kind'], id: string): boolean {
  return store.items.some(item => item.kind === kind && item.id === id)
}

export function toggleStar(store: WatchStore, item: WatchItem): WatchStore {
  if (isStarred(store, item.kind, item.id)) {
    return { ...store, items: store.items.filter(row => !(row.kind === item.kind && row.id === item.id)) }
  }
  return { ...store, items: [...store.items, item] }
}

function normalize(value: string): string {
  return value.replace(/\s/g, '').toUpperCase()
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function eventsForItem(item: WatchItem, events: WatchEvent[]): WatchEvent[] {
  if (item.kind === 'right') {
    const id = normalize(item.id)
    return events.filter(event => {
      if (normalize(event.record_id) === id) return true
      return normalize(event.summary || '').includes(id)
    })
  }
  if (item.lat == null || item.lng == null) return []
  return events.filter(event => {
    if (event.lat == null || event.lon == null) return false
    return haversineKm(item.lat as number, item.lng as number, event.lat, event.lon) <= SPOT_KM
  })
}

export function isNewSince(event: WatchEvent, seenAt: string): boolean {
  const stamp = event.first_seen || event.filed
  if (!seenAt) return true
  return stamp > seenAt
}

export function unseenCount(item: WatchItem, events: WatchEvent[], seenAt: string): number {
  return eventsForItem(item, events).filter(event => isNewSince(event, seenAt)).length
}
