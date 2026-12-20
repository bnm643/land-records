/** Saved offline areas. Metadata lives in IndexedDB; tiles live in Cache Storage. */

import { DATA_CACHE, TILE_CACHE, tileUrlsForArea, type OfflineBasemap, type OfflineBBox } from './offlineTiles'

export const OFFLINE_DB = 'land-records-offline'
export const OFFLINE_STORE = 'areas'

export interface SavedOfflineArea {
  id: string
  label: string
  box: OfflineBBox
  minZoom: number
  maxZoom: number
  basemaps: OfflineBasemap[]
  tileCount: number
  bytes: number
  dataUrls: string[]
  createdAt: string
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(OFFLINE_DB, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(OFFLINE_STORE)) db.createObjectStore(OFFLINE_STORE, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('IndexedDB unavailable'))
  })
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed'))
  })
}

export async function listSavedAreas(): Promise<SavedOfflineArea[]> {
  if (typeof indexedDB === 'undefined') return []
  const db = await openDb()
  try {
    const rows = await requestToPromise(db.transaction(OFFLINE_STORE, 'readonly').objectStore(OFFLINE_STORE).getAll())
    return (rows as SavedOfflineArea[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  } finally {
    db.close()
  }
}

export async function saveArea(area: SavedOfflineArea): Promise<void> {
  const db = await openDb()
  try {
    await requestToPromise(db.transaction(OFFLINE_STORE, 'readwrite').objectStore(OFFLINE_STORE).put(area))
  } finally {
    db.close()
  }
}

export async function savedBytesTotal(areas?: SavedOfflineArea[]): Promise<number> {
  const rows = areas || await listSavedAreas()
  return rows.reduce((sum, area) => sum + (Number(area.bytes) || 0), 0)
}

export async function deleteSavedArea(id: string): Promise<void> {
  const areas = await listSavedAreas()
  const target = areas.find(area => area.id === id)
  if (!target) return
  const remaining = areas.filter(area => area.id !== id)
  const keepTiles = new Set(remaining.flatMap(area => tileUrlsForArea(area.box, area.minZoom, area.maxZoom, area.basemaps)))
  const keepData = new Set(remaining.flatMap(area => area.dataUrls))
  const tileCache = await caches.open(TILE_CACHE)
  const dataCache = await caches.open(DATA_CACHE)
  for (const url of tileUrlsForArea(target.box, target.minZoom, target.maxZoom, target.basemaps)) {
    if (!keepTiles.has(url)) await tileCache.delete(url)
  }
  for (const url of target.dataUrls) {
    if (!keepData.has(url)) await dataCache.delete(url)
  }
  const db = await openDb()
  try {
    await requestToPromise(db.transaction(OFFLINE_STORE, 'readwrite').objectStore(OFFLINE_STORE).delete(id))
  } finally {
    db.close()
  }
}

export function newAreaId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `area-${Date.now()}`
}
