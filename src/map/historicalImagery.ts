import L from 'leaflet'
import { parseWaybackConfig, waybackTileUrl, waybackYears, type WaybackRelease } from '../wayback'

export type ImageryMode = 'current' | 'wayback'

export type { WaybackRelease }

export interface ImageryState {
  mode: ImageryMode
  landsatYear: number
  waybackReleaseNum: number | null
  waybackDate: string | null
  landsatShownYear: number
  landsatKind: 'local' | 's2' | 'none'
  landsatHint: string
  landsatLabel: string
  landsatBanner: string
}

type Listener = (state: ImageryState) => void

const ESRI_IMAGERY =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'

const WAYBACK_CONFIG =
  'https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json'

const TRANSPARENT_PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

let mapRef: L.Map | null = null
let baseLayer: L.TileLayer | null = null
let active = false
let mode: ImageryMode = 'current'
let waybackReleases: WaybackRelease[] = []
let waybackReleaseNum: number | null = null
let waybackLoaded = false
const listeners = new Set<Listener>()

function notify(): void {
  const state = getImageryState()
  for (const fn of listeners) fn(state)
}

function removeBase(): void {
  if (!mapRef || !baseLayer) return
  mapRef.removeLayer(baseLayer)
  baseLayer = null
}

function addCurrentImagery(): void {
  if (!mapRef) return
  removeBase()
  baseLayer = L.tileLayer(ESRI_IMAGERY, {
    maxZoom: 22,
    maxNativeZoom: 19,
    attribution: 'Imagery © Esri',
  }).addTo(mapRef)
}

function addWaybackImagery(releaseNum: number): void {
  if (!mapRef) return
  removeBase()
  baseLayer = L.tileLayer(waybackTileUrl(releaseNum), {
    maxZoom: 22,
    maxNativeZoom: 19,
    attribution: 'Esri World Imagery Wayback',
    errorTileUrl: TRANSPARENT_PIXEL,
  }).addTo(mapRef)
}

export function isYearOrArchiveActive(): boolean {
  return active && mode === 'wayback'
}

export function getAvailableLandsatYears(): number[] {
  return []
}

export function getLandsatYearRange(): { min: number; max: number } {
  const years = getWaybackYearOptions().map(item => item.year)
  if (!years.length) return { min: 2014, max: 2014 }
  return { min: years[0], max: years[years.length - 1] }
}

export function getImageryState(): ImageryState {
  const rel = waybackReleases.find(item => item.releaseNum === waybackReleaseNum)
  return {
    mode,
    landsatYear: 0,
    waybackReleaseNum,
    waybackDate: rel?.date ?? null,
    landsatShownYear: 0,
    landsatKind: 'none',
    landsatHint: '',
    landsatLabel: '',
    landsatBanner: '',
  }
}

export function onImageryChange(fn: Listener): () => void {
  listeners.add(fn)
  fn(getImageryState())
  return () => {
    listeners.delete(fn)
  }
}

export function getWaybackReleases(): WaybackRelease[] {
  return waybackReleases
}

export function getWaybackYearOptions(): { year: number; release: WaybackRelease }[] {
  return waybackYears(waybackReleases)
}

export async function loadWaybackCatalog(): Promise<WaybackRelease[]> {
  if (waybackLoaded && waybackReleases.length) return waybackReleases
  const res = await fetch(WAYBACK_CONFIG, { cache: 'force-cache' })
  if (!res.ok) throw new Error(`Wayback config HTTP ${res.status}`)
  waybackReleases = parseWaybackConfig(await res.json())
  waybackLoaded = true
  if (waybackReleaseNum == null && waybackReleases.length) {
    waybackReleaseNum = waybackReleases[waybackReleases.length - 1].releaseNum
  }
  notify()
  return waybackReleases
}

export function initHistoricalImagery(map: L.Map): void {
  mapRef = map
  void loadWaybackCatalog().catch(err => console.warn('Wayback catalog failed', err))
  notify()
}

export async function enableHistoricalImagery(): Promise<void> {
  active = true
  await setImageryMode(mode)
}

export function disableHistoricalImagery(): void {
  active = false
  removeBase()
}

export async function setImageryMode(next: ImageryMode): Promise<void> {
  mode = next
  if (!active || !mapRef) {
    notify()
    return
  }
  if (next === 'current') addCurrentImagery()
  else {
    if (!waybackLoaded) await loadWaybackCatalog()
    const num = waybackReleaseNum ?? waybackReleases[waybackReleases.length - 1]?.releaseNum ?? null
    if (num != null) {
      waybackReleaseNum = num
      addWaybackImagery(num)
    }
  }
  notify()
}

/** Older links asked for a Landsat year. The archive slider uses Wayback instead. */
export function setLandsatYear(year: number): void {
  setWaybackYear(year)
}

export function setWaybackRelease(releaseNum: number): void {
  waybackReleaseNum = releaseNum
  notify()
  if (active && mode === 'wayback') addWaybackImagery(releaseNum)
}

export function setWaybackYear(year: number): void {
  const opt = getWaybackYearOptions().find(item => item.year === year)
  if (opt) setWaybackRelease(opt.release.releaseNum)
}
