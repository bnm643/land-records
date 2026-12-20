/** Download basemap tiles and record files for one offline area. */

import { DOWNLOAD_HARD_CAP_BYTES, decideQuota, readStorageEstimate, type QuotaDecision } from './offlineQuota'
import { newAreaId, saveArea, savedBytesTotal, type SavedOfflineArea } from './offlineStore'
import {
  DATA_CACHE,
  TILE_CACHE,
  estimateTileBytes,
  tileUrlsForArea,
  tilesForBounds,
  type OfflineBasemap,
  type OfflineBBox,
} from './offlineTiles'

export interface DownloadPlan {
  box: OfflineBBox
  minZoom: number
  maxZoom: number
  basemaps: OfflineBasemap[]
  dataUrls: string[]
  label: string
}

export interface DownloadProgress {
  done: number
  total: number
  bytes: number
  label: string
}

const DATA_BYTE_ESTIMATE = 180_000
const CONCURRENCY = 4

export function planEstimateBytes(plan: DownloadPlan): number {
  const tiles = tilesForBounds(plan.box, plan.minZoom, plan.maxZoom)
  return estimateTileBytes(tiles.length, plan.basemaps) + plan.dataUrls.length * DATA_BYTE_ESTIMATE
}

async function extraArchiveBytes(urls: readonly string[]): Promise<number> {
  let extra = 0
  for (const url of urls) {
    if (!url.endsWith('.pmtiles')) continue
    try {
      const res = await fetch(url, { method: 'HEAD' })
      const len = Number(res.headers.get('content-length') || 0)
      if (res.ok && len > DATA_BYTE_ESTIMATE) extra += len - DATA_BYTE_ESTIMATE
    } catch {
      /* a missing archive is skipped later */
    }
  }
  return extra
}

export async function assessPlan(plan: DownloadPlan): Promise<QuotaDecision> {
  const snapshot = await readStorageEstimate()
  const savedBytes = await savedBytesTotal()
  const estimateBytes = planEstimateBytes(plan) + await extraArchiveBytes(plan.dataUrls)
  return decideQuota({ estimateBytes, savedBytes, snapshot })
}

export async function downloadArea(
  plan: DownloadPlan,
  options: {
    signal: AbortSignal
    onProgress?: (progress: DownloadProgress) => void
  },
): Promise<SavedOfflineArea> {
  const decision = await assessPlan(plan)
  if (!decision.ok) throw new Error(decision.reason)
  try {
    await navigator.storage?.persist?.()
  } catch {
    /* persist is optional */
  }
  const tileUrls = tileUrlsForArea(plan.box, plan.minZoom, plan.maxZoom, plan.basemaps)
  const jobs = [
    ...tileUrls.map(url => ({ url, cache: TILE_CACHE })),
    ...plan.dataUrls.map(url => ({ url, cache: DATA_CACHE })),
  ]
  const tileCache = await caches.open(TILE_CACHE)
  const dataCache = await caches.open(DATA_CACHE)
  let done = 0
  let bytes = 0
  const report = (label: string) => options.onProgress?.({ done, total: jobs.length, bytes, label })
  report('Starting download…')

  let cursor = 0
  const worker = async () => {
    while (cursor < jobs.length) {
      if (options.signal.aborted) throw new DOMException('Download canceled', 'AbortError')
      const index = cursor
      cursor += 1
      const job = jobs[index]
      const cache = job.cache === TILE_CACHE ? tileCache : dataCache
      const existing = await cache.match(job.url)
      if (existing) {
        done += 1
        report('Using a file already saved')
        continue
      }
      try {
        const res = await fetch(job.url, { signal: options.signal, mode: 'cors' })
        if (res.ok) {
          const buf = await res.arrayBuffer()
          if (bytes + buf.byteLength > DOWNLOAD_HARD_CAP_BYTES) {
            done += 1
            report('Skipped a file that would pass the storage cap')
            continue
          }
          const type = res.headers.get('Content-Type') || 'application/octet-stream'
          await cache.put(job.url, new Response(buf, { status: 200, headers: { 'Content-Type': type } }))
          bytes += buf.byteLength
        }
      } catch (err) {
        if (options.signal.aborted) throw err
        /* skip a tile the agency did not return */
      }
      done += 1
      report(`Saved ${done} of ${jobs.length}`)
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length || 1) }, () => worker()))
  if (options.signal.aborted) throw new DOMException('Download canceled', 'AbortError')

  const area: SavedOfflineArea = {
    id: newAreaId(),
    label: plan.label,
    box: plan.box,
    minZoom: plan.minZoom,
    maxZoom: plan.maxZoom,
    basemaps: [...plan.basemaps],
    tileCount: tileUrls.length,
    bytes,
    dataUrls: [...plan.dataUrls],
    createdAt: new Date().toISOString(),
  }
  await saveArea(area)
  report('Saved for offline use')
  return area
}

export function recordUrlsForState(input: {
  stateId: string
  areasPath?: string | null
  layers: Array<{ id: string; state?: string | string[]; dataPath?: string | null; tilePath?: string | null; ready?: boolean }>
}): string[] {
  const urls = new Set<string>([
    '/data/layers.json',
    '/data/states.json',
    '/data/county-coverage.json',
    '/data/state-borders.geojson',
  ])
  if (input.areasPath) urls.add(input.areasPath)
  const prefix = input.stateId.toLowerCase()
  urls.add(`/data/${prefix}-areas.json`)
  urls.add(`/data/curtailment-${prefix}.json`)
  for (const layer of input.layers) {
    if (layer.ready === false) continue
    if (!layerMatches(layer.state, input.stateId)) continue
    if (layer.dataPath) urls.add(layer.dataPath)
    if (layer.tilePath) urls.add(layer.tilePath)
  }
  return [...urls]
}

function layerMatches(state: string | string[] | undefined, selected: string): boolean {
  if (!state) return true
  if (Array.isArray(state)) return state.includes(selected) || state.includes('US') || state.includes('ALL')
  return state === selected || state === 'US' || state === 'ALL' || state === '*'
}
