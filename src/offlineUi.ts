/** Wire the Offline drawer: estimate, download, cancel, and delete saved areas. */

import type { Map as MlMap } from 'maplibre-gl'
import { assessPlan, downloadArea, planEstimateBytes, recordUrlsForState, type DownloadPlan } from './offlineDownload'
import { renderSavedAreas } from './offlinePanel'
import { readStorageEstimate } from './offlineQuota'
import { deleteSavedArea, listSavedAreas } from './offlineStore'
import {
  bboxLabel,
  clampZoom,
  defaultZoomRange,
  formatMegabytes,
  normalizeBBox,
  tilesForBounds,
  type OfflineBasemap,
  type OfflineBBox,
} from './offlineTiles'

export interface OfflineUiContext {
  getMap: () => MlMap | null
  getStateId: () => string
  getAreasPath: () => string | null | undefined
  getLayers: () => Array<{ id: string; state?: string | string[]; dataPath?: string | null; tilePath?: string | null; ready?: boolean }>
  closeOtherDrawers: () => void
}

let downloadAbort: AbortController | null = null

export function wireOfflineUi(ctx: OfflineUiContext): void {
  const open = document.getElementById('offline-open')
  const fab = document.getElementById('offline-fab')
  const hide = document.getElementById('offline-hide')
  open?.addEventListener('click', () => toggleDrawer(ctx))
  fab?.addEventListener('click', () => toggleDrawer(ctx))
  hide?.addEventListener('click', () => closeOfflineDrawer())
  document.querySelectorAll<HTMLInputElement>('input[name="offline-source"]').forEach(input => {
    input.addEventListener('change', () => {
      const custom = document.getElementById('offline-bbox')
      if (custom) custom.hidden = selectedSource() !== 'bbox'
      void refreshEstimate(ctx)
    })
  })
  for (const id of ['offline-west', 'offline-south', 'offline-east', 'offline-north', 'offline-min-zoom', 'offline-max-zoom', 'offline-sat', 'offline-topo', 'offline-streets']) {
    document.getElementById(id)?.addEventListener('change', () => { void refreshEstimate(ctx) })
    document.getElementById(id)?.addEventListener('input', () => { void refreshEstimate(ctx) })
  }
  document.getElementById('offline-download')?.addEventListener('click', () => { void startDownload(ctx) })
  document.getElementById('offline-cancel')?.addEventListener('click', () => {
    downloadAbort?.abort()
  })
  document.getElementById('offline-saved')?.addEventListener('click', event => {
    const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('button[data-delete-area]')
    const id = button?.dataset.deleteArea
    if (!id) return
    void deleteSavedArea(id).then(() => refreshSaved()).then(() => refreshEstimate(ctx))
  })
}

export function openOfflineDrawer(ctx: OfflineUiContext): void {
  ctx.closeOtherDrawers()
  const drawer = document.getElementById('offline-drawer')
  if (!drawer) return
  drawer.hidden = false
  setExpanded(true)
  fillViewportBox(ctx)
  const range = defaultZoomRange(ctx.getMap()?.getZoom() ?? 12)
  const min = document.getElementById('offline-min-zoom') as HTMLInputElement | null
  const max = document.getElementById('offline-max-zoom') as HTMLInputElement | null
  if (min) min.value = String(range.minZoom)
  if (max) max.value = String(range.maxZoom)
  void refreshEstimate(ctx)
  void refreshSaved()
}

export function closeOfflineDrawer(): void {
  const drawer = document.getElementById('offline-drawer')
  if (drawer) drawer.hidden = true
  setExpanded(false)
}

function toggleDrawer(ctx: OfflineUiContext): void {
  const drawer = document.getElementById('offline-drawer')
  if (!drawer || drawer.hidden) openOfflineDrawer(ctx)
  else closeOfflineDrawer()
}

function setExpanded(open: boolean): void {
  document.getElementById('offline-open')?.setAttribute('aria-expanded', open ? 'true' : 'false')
  document.getElementById('offline-fab')?.setAttribute('aria-expanded', open ? 'true' : 'false')
}

function selectedSource(): 'viewport' | 'bbox' {
  const checked = document.querySelector<HTMLInputElement>('input[name="offline-source"]:checked')
  return checked?.value === 'bbox' ? 'bbox' : 'viewport'
}

function fillViewportBox(ctx: OfflineUiContext): void {
  const box = viewportBox(ctx)
  if (!box) return
  setNumber('offline-west', box.west)
  setNumber('offline-south', box.south)
  setNumber('offline-east', box.east)
  setNumber('offline-north', box.north)
}

function setNumber(id: string, value: number): void {
  const input = document.getElementById(id) as HTMLInputElement | null
  if (input) input.value = value.toFixed(4)
}

function viewportBox(ctx: OfflineUiContext): OfflineBBox | null {
  const map = ctx.getMap()
  if (!map) return null
  const bounds = map.getBounds()
  return normalizeBBox({
    west: bounds.getWest(),
    south: bounds.getSouth(),
    east: bounds.getEast(),
    north: bounds.getNorth(),
  })
}

function readBox(ctx: OfflineUiContext): OfflineBBox | null {
  if (selectedSource() === 'viewport') return viewportBox(ctx)
  return normalizeBBox({
    west: Number((document.getElementById('offline-west') as HTMLInputElement | null)?.value),
    south: Number((document.getElementById('offline-south') as HTMLInputElement | null)?.value),
    east: Number((document.getElementById('offline-east') as HTMLInputElement | null)?.value),
    north: Number((document.getElementById('offline-north') as HTMLInputElement | null)?.value),
  })
}

function readBasemaps(): OfflineBasemap[] {
  const out: OfflineBasemap[] = []
  if ((document.getElementById('offline-sat') as HTMLInputElement | null)?.checked) out.push('satellite')
  if ((document.getElementById('offline-topo') as HTMLInputElement | null)?.checked) out.push('terrain')
  if ((document.getElementById('offline-streets') as HTMLInputElement | null)?.checked) out.push('streets')
  return out
}

function currentPlan(ctx: OfflineUiContext): DownloadPlan | null {
  const box = readBox(ctx)
  if (!box) return null
  const minZoom = clampZoom(Number((document.getElementById('offline-min-zoom') as HTMLInputElement | null)?.value))
  const maxZoom = clampZoom(Number((document.getElementById('offline-max-zoom') as HTMLInputElement | null)?.value))
  const basemaps = readBasemaps()
  if (!basemaps.length) return null
  const stateId = ctx.getStateId()
  return {
    box,
    minZoom: Math.min(minZoom, maxZoom),
    maxZoom: Math.max(minZoom, maxZoom),
    basemaps,
    dataUrls: recordUrlsForState({
      stateId,
      areasPath: ctx.getAreasPath(),
      layers: ctx.getLayers(),
    }),
    label: `${stateId} z${Math.min(minZoom, maxZoom)}–${Math.max(minZoom, maxZoom)}`,
  }
}

async function refreshEstimate(ctx: OfflineUiContext): Promise<void> {
  const estimate = document.getElementById('offline-estimate')
  const storage = document.getElementById('offline-storage')
  const download = document.getElementById('offline-download') as HTMLButtonElement | null
  const box = readBox(ctx)
  const label = document.getElementById('offline-box-label')
  if (label) label.textContent = box ? bboxLabel(box) : 'Pick a valid bounding box.'
  const snapshot = await readStorageEstimate()
  if (storage) {
    storage.textContent = snapshot.quota
      ? `Storage: ${formatMegabytes(snapshot.usage)} used of ${formatMegabytes(snapshot.quota)}.`
      : 'Storage estimate is not available in this browser.'
  }
  const plan = currentPlan(ctx)
  if (!plan) {
    if (estimate) estimate.textContent = 'Choose at least one basemap and a valid area.'
    if (download) download.disabled = true
    return
  }
  const tiles = tilesForBounds(plan.box, plan.minZoom, plan.maxZoom)
  const decision = await assessPlan(plan)
  if (estimate) {
    estimate.textContent = `${tiles.length} tiles · ${plan.dataUrls.length} record files · ${decision.reason}`
  }
  if (download) download.disabled = !decision.ok || !!downloadAbort
}

async function refreshSaved(): Promise<void> {
  const list = document.getElementById('offline-saved')
  if (!list) return
  try {
    renderSavedAreas(list, await listSavedAreas(), formatMegabytes)
  } catch {
    list.replaceChildren()
    const empty = document.createElement('li')
    empty.className = 'offline-empty'
    empty.textContent = 'Saved areas could not be read in this browser.'
    list.append(empty)
  }
}

async function startDownload(ctx: OfflineUiContext): Promise<void> {
  const plan = currentPlan(ctx)
  const status = document.getElementById('offline-status')
  if (!plan) {
    if (status) status.textContent = 'Choose a valid area first.'
    return
  }
  const wrap = document.querySelector('.offline-progress-wrap') as HTMLElement | null
  const bar = document.getElementById('offline-progress') as HTMLProgressElement | null
  const progressLabel = document.getElementById('offline-progress-label')
  const cancel = document.getElementById('offline-cancel') as HTMLButtonElement | null
  const download = document.getElementById('offline-download') as HTMLButtonElement | null
  downloadAbort = new AbortController()
  if (wrap) wrap.hidden = false
  if (cancel) cancel.hidden = false
  if (download) download.disabled = true
  if (status) status.textContent = `About ${formatMegabytes(planEstimateBytes(plan))} — downloading…`
  try {
    await downloadArea(plan, {
      signal: downloadAbort.signal,
      onProgress: progress => {
        if (bar) {
          bar.max = Math.max(1, progress.total)
          bar.value = progress.done
        }
        if (progressLabel) progressLabel.textContent = `${progress.label} · ${formatMegabytes(progress.bytes)}`
      },
    })
    if (status) status.textContent = 'Area saved. The map can use these tiles with no cell service.'
    await refreshSaved()
  } catch (err) {
    const canceled = err instanceof DOMException && err.name === 'AbortError'
    if (status) status.textContent = canceled ? 'Download canceled.' : (err instanceof Error ? err.message : 'Download failed.')
  } finally {
    downloadAbort = null
    if (cancel) cancel.hidden = true
    await refreshEstimate(ctx)
  }
}
