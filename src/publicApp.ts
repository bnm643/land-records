import './style.css'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Protocol } from 'pmtiles'
import type { FilterSpecification, Map as MlMap } from 'maplibre-gl'
import { fetchDailyYear, fetchInstantaneousCfs } from './usgs'
import { basinFeedPath, eventTypeLabel, EVENT_TYPES, filterEvents, parseEventLog, protestDate, rightFeedPath, type ActivityEvent } from './events'
import { formatQuantity, parseQuantities, quantityFor, type RightQuantity } from './rightQuantities'
import { fieldLabel, layerMatchesState, parseCatalog, stateById, type Catalog, type CatalogState } from './states'
import { parseGroups, visibleGroups, type LayerGroupDef } from './layerGroups'
import { CURRENT_IMAGERY_TILES, parseWaybackConfig, waybackTileUrl, waybackYears } from './wayback'
import { PLACES } from './places'
import { closestLocated, chooseHit, isPointLayer, paintStack, pointHitBox, stackRank } from './map/hitPriority'
import { isLandSource, landRecordRows, layerAsOf } from './landRecords'
import { ownerMatches } from './ownerName'
import { OWNER_SEARCH_CAP, searchOwnersStatewide, type OwnerSearchHit } from './statewideOwnerSearch'
import {
  areaKeyOfRight,
  basinOfRight,
  diversionChoices,
  geometryAnchor,
  linkCollection,
  parseLinkIndex,
  placeChoices,
  placesForRights,
  podIndexFromSearch,
  podsForRights,
  pouMatchFilter,
  rightsOnPlace,
  type LinkFeatureCollection,
  type LngLat,
  type PodLink,
  type PouLink,
} from './pouPodLinks'
import { officialRecordUrl } from './recordLink'
import { parseShare, serializeShare, type BasemapId, type ShareState } from './share'
import { parseWaterRight } from './wrLinks'

interface LegendSwatch {
  label: string
  color: string
  shape?: 'circle' | 'square' | 'outline'
  stroke?: string
  opacity?: number
  small?: boolean
}
interface LayerStyle {
  type: 'circle' | 'fill' | 'line'
  minzoom?: number
  maxzoom?: number
  filter?: FilterSpecification
  paint: Record<string, unknown>
}
interface RegistryLayer {
  id: string
  title: string
  state: string
  kind: 'vector' | 'geojson' | 'table' | 'live'
  panel?: string
  sourceUrl: string
  officialRecord: string
  license: string
  attribution: string
  disclaimer: string
  names: 'show' | 'hide'
  namesNote: string
  fetched: string | null
  downloaded?: string | null
  version?: string | null
  tilePath: string | null
  dataPath: string | null
  sourceLayer: string | null
  count: number | null
  bytes: number | null
  defaultOn: boolean
  ready?: boolean
  group?: string
  legend: LegendSwatch[]
  styles: LayerStyle[]
  placeLink?: 'right' | 'wdid' | 'none'
}
interface Registry {
  name: string
  tagline: string
  disclaimer: string
  namePolicy: Array<{ state: string; names: string; terms: string }>
  groups?: LayerGroupDef[]
  layers: RegistryLayer[]
}
interface BasinRow {
  b?: number
  id?: string
  name?: string
  kind?: 'division' | 'district'
  div?: number
  bounds?: [[number, number], [number, number]]
  pods?: number
  pou?: number
  wells?: number
}
interface SearchHit { wr?: string; id?: string; o?: string; y?: number | null; lat: number; lon: number }
interface AcctFile { title: string; url: string; available: boolean; status?: number }
interface AcctDistrict {
  id: string
  name: string
  page: string
  files: AcctFile[]
  workbook: null | {
    url: string
    season: { start: string; end: string; days: number }
    latest: { date?: string; decreeDate?: string | null; percentFilled?: number | null; inflowCfs?: number | null } | null
    note: string
  }
  history: { year: number; path: string; sites: number; note: string; source: string }
}

const WAYBACK_CONFIG = 'https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json'

maplibregl.setWorkerUrl(maplibreWorkerUrl)
const protocol = new Protocol()
maplibregl.addProtocol('pmtiles', protocol.tile)

const searchCache = new Map<string, Promise<SearchHit[]>>()
const ownerShardCache = new Map<string, Promise<OwnerSearchHit[]>>()
const EMPTY_LINKS: LinkFeatureCollection = { type: 'FeatureCollection', features: [] }
type LinkRows = Record<string, Array<{ lon: number; lat: number; o?: string }>>
const podLinkCache = new Map<string, Promise<LinkRows>>()
const pouLinkCache = new Map<string, Promise<LinkRows>>()
let linkToken = 0
let linkRefresh: { token: number; rights: string[]; pod: PodLink; list: HTMLElement; status: HTMLElement } | null = null
let registry: Registry
let map: MlMap
let paintOf = new Map<string, RegistryLayer>()
let hoveredPou: string | null = null
let selectedPou: string | null = null
interface LandRef { source: string; sourceLayer: string; id: string | number }
let hoveredLand: LandRef | null = null
let selectedLand: LandRef | null = null
let landPopup: maplibregl.Popup | null = null
let overLandPopup = false
let landPopupTimer = 0
let selection: { layer: string; key: string } | null = null
let basinRows: BasinRow[] = []
let catalog: Catalog = { labels: {}, states: [] }
let activeState: CatalogState | null = null
let waterFetched = ''
let activityEvents: ActivityEvent[] = []
let activityExample = false
let activityType = ''
const quantityCache = new Map<string, Promise<Record<string, RightQuantity>>>()
let imageryYears: Array<{ year: number; releaseNum: number }> = []
let suppressHash = false
let resolveMap: () => void = () => {}
let mapReady: Promise<void> = Promise.resolve()
let mapLive = false
const copyTimers = new WeakMap<HTMLButtonElement, number>()

function $(id: string): HTMLElement {
  const node = document.getElementById(id)
  if (!node) throw new Error(`missing #${id}`)
  return node
}

function tileUrl(path: string): string {
  const base = String((import.meta.env as Record<string, string | undefined>).VITE_TILE_BASE || '').replace(/\/$/, '')
  const absolute = base ? `${base}${path}` : `${location.origin}${path}`
  return `pmtiles://${absolute}`
}

function statePrefix(): string {
  return (activeState?.id || 'ID').toLowerCase()
}

function waterLayer(kind: 'pods' | 'pou' | 'wells'): RegistryLayer | undefined {
  return registry.layers.find(item => item.id === `${statePrefix()}-${kind}` && item.ready !== false)
}

function layerPublished(layer: { ready?: boolean }): boolean {
  return layer.ready !== false
}

function selectedArea(): { kind: 'division' | 'district' | 'code'; n: number; code: string } | null {
  const value = (document.getElementById('area') as HTMLSelectElement | null)?.value || ''
  if (!value) return null
  const division = /^d(\d+)$/.exec(value)
  if (division) return { kind: 'division', n: Number(division[1]), code: value }
  if (/^\d+$/.test(value)) return { kind: 'district', n: Number(value), code: value }
  return { kind: 'code', n: Number.NaN, code: value }
}

function basinNumber(): number | null {
  const area = selectedArea()
  if (!area || area.kind !== 'district') return null
  return area.n
}

function isPouLayer(id: string | undefined): boolean {
  return !!id && id.endsWith('-pou')
}

function isOutlineLayer(id: string | undefined): boolean {
  return !!id && (id.endsWith('-basins') || id.endsWith('-districts'))
}

function placeLinkMode(layer: RegistryLayer): 'right' | 'wdid' | 'none' {
  if (layer.placeLink === 'wdid' || layer.placeLink === 'none' || layer.placeLink === 'right') return layer.placeLink
  if (isPouLayer(layer.id) || layer.id.endsWith('-pods')) return 'right'
  return 'none'
}

function areasForStructures(ids: string[]): string[] {
  const areas = new Set<string>()
  for (const id of ids) {
    const digits = id.replace(/\D/g, '')
    if (digits.length < 5) continue
    const district = String(Number(digits.padStart(7, '0').slice(0, 2)))
    if (district !== '0') areas.add(district)
  }
  return [...areas]
}

function dataFile(folder: 'links' | 'search', prefix: string, basin: string): string {
  const name = statePrefix() === 'id' ? `${prefix}${basin}` : `${statePrefix()}-${prefix}${basin}`
  return `/data/${folder}/${name}.json`
}

function labelFor(key: string): string {
  if (key === 'b' && activeState?.areaLabel) return activeState.areaLabel
  return fieldLabel(catalog, key)
}

function formatField(key: string, value: unknown): string {
  if (activeState?.id === 'CO' && (key === 'b' || key === 'div')) {
    const n = Number(value)
    const row = basinRows.find(item => key === 'div'
      ? item.kind === 'division' && item.div === n
      : item.kind === 'district' && item.b === n)
    if (row?.name) return `${n} — ${row.name}`
  }
  const numeric = key === 'cfs' || key === 'af'
  return numeric && Number.isFinite(Number(value)) ? formatQuantity(Number(value)) : String(value)
}

function selectedStateId(): string {
  return (document.getElementById('state') as HTMLSelectElement | null)?.value || activeState?.id || ''
}

function reportCopy(button: HTMLButtonElement, ok: boolean) {
  const tip = button.nextElementSibling
  if (!(tip instanceof HTMLElement)) return
  window.clearTimeout(copyTimers.get(button))
  button.removeAttribute('data-copied')
  button.removeAttribute('data-failed')
  tip.textContent = ''
  button.setAttribute(ok ? 'data-copied' : 'data-failed', '')
  tip.textContent = ok ? 'Copied' : 'Copy failed'
  copyTimers.set(button, window.setTimeout(() => {
    button.removeAttribute('data-copied')
    button.removeAttribute('data-failed')
    tip.textContent = ''
  }, 2000))
}

async function copyText(button: HTMLButtonElement, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    reportCopy(button, true)
  } catch {
    reportCopy(button, false)
  }
}

function selectionKey(layer: RegistryLayer, props: Record<string, unknown>): string {
  if (layer.id.endsWith('-wells')) {
    const basin = props.b == null || props.b === '' ? '0' : String(props.b)
    return `${basin}/${props.id ?? ''}`
  }
  return String(props.wr ?? '')
}

function currentBasemap(): BasemapId {
  const active = document.querySelector<HTMLButtonElement>('.basemap-btn.active')
  const id = active?.dataset.basemap
  if (id === 'streets' || id === 'terrain') return id
  return 'satellite'
}

function writeHash() {
  if (suppressHash || !map) return
  const center = map.getCenter()
  const layers = [...document.querySelectorAll<HTMLInputElement>('input[data-layer]')]
    .filter(input => input.checked)
    .map(input => input.dataset.layer || '')
    .filter(Boolean)
  const basin = (document.getElementById('area') as HTMLSelectElement | null)?.value || ''
  const hash = serializeShare({
    lat: center.lat,
    lng: center.lng,
    z: map.getZoom(),
    base: currentBasemap(),
    layers,
    basin: basin || undefined,
    state: selectedStateId() || undefined,
    sel: selection ? `${selection.layer}:${selection.key}` : undefined,
  })
  if (location.hash !== hash) history.replaceState(null, '', hash || `${location.pathname}${location.search}`)
}

function setBasemap(which: string) {
  if (!map.getLayer('basemap-terrain')) return
  const id: BasemapId = which === 'streets' || which === 'terrain' ? which : 'satellite'
  map.setLayoutProperty('basemap-satellite', 'visibility', id === 'satellite' ? 'visible' : 'none')
  map.setLayoutProperty('basemap-osm', 'visibility', id === 'streets' ? 'visible' : 'none')
  map.setLayoutProperty('basemap-terrain', 'visibility', id === 'terrain' ? 'visible' : 'none')
  document.querySelectorAll<HTMLButtonElement>('[data-basemap]').forEach(item => {
    item.classList.toggle('active', item.dataset.basemap === id)
    item.setAttribute('aria-pressed', item.dataset.basemap === id ? 'true' : 'false')
  })
  const imagery = document.getElementById('imagery-controls')
  if (imagery) imagery.hidden = id !== 'satellite'
}

function syncImageryLabel() {
  const slider = document.getElementById('imagery-year') as HTMLInputElement | null
  const label = document.getElementById('imagery-year-value')
  if (!slider || !label) return
  const latest = imageryYears.length ? imageryYears[imageryYears.length - 1].year : Number(slider.max)
  const year = Number(slider.value)
  const current = !imageryYears.length || year >= latest
  label.textContent = current ? 'Current' : String(year)
  slider.setAttribute('aria-valuetext', current ? 'Current imagery' : String(year))
}

function applyImageryYear() {
  const slider = document.getElementById('imagery-year') as HTMLInputElement | null
  if (!slider || !map.getSource('satellite')) return
  syncImageryLabel()
  const year = Number(slider.value)
  const latest = imageryYears.length ? imageryYears[imageryYears.length - 1].year : year
  const tiles = year >= latest || !imageryYears.length
    ? CURRENT_IMAGERY_TILES
    : [waybackTileUrl(imageryYears.find(item => item.year === year)?.releaseNum || imageryYears[imageryYears.length - 1].releaseNum)]
  const source = map.getSource('satellite') as maplibregl.RasterTileSource
  source.setTiles(tiles)
}

async function loadImageryYears() {
  try {
    const res = await fetch(WAYBACK_CONFIG)
    if (!res.ok) return
    imageryYears = waybackYears(parseWaybackConfig(await res.json())).map(item => ({
      year: item.year,
      releaseNum: item.release.releaseNum,
    }))
    const slider = document.getElementById('imagery-year') as HTMLInputElement | null
    if (!slider || !imageryYears.length) return
    slider.min = String(imageryYears[0].year)
    slider.max = String(imageryYears[imageryYears.length - 1].year)
    slider.value = slider.max
    const ends = document.getElementById('imagery-year-ends')
    if (ends) ends.textContent = `${imageryYears[0].year}–${imageryYears[imageryYears.length - 1].year}`
    applyImageryYear()
  } catch {
    /* current imagery stays in place */
  }
}

function lightDismiss(dialog: HTMLDialogElement) {
  if ('closedBy' in HTMLDialogElement.prototype) return
  let pressedOutside = false
  const outside = (event: PointerEvent) => {
    const rect = dialog.getBoundingClientRect()
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom
  }
  dialog.addEventListener('pointerdown', (event) => { pressedOutside = outside(event) })
  dialog.addEventListener('pointerup', (event) => {
    if (pressedOutside && outside(event)) dialog.close()
  })
}

function renderShell(reg: Registry) {
  document.title = reg.name
  document.body.classList.add('public-viewer')
  const app = $('app')
  app.innerHTML = `
    <header>
      <div>
        <h1>${reg.name}</h1>
        <p class="subtitle">${reg.tagline}</p>
      </div>
      <div class="header-actions">
        <span class="copy">
          <button type="button" id="copy-view" class="header-btn">Copy link</button>
          <span class="tip" role="status"></span>
        </span>
        <button type="button" id="support-btn" class="header-btn">Support this map</button>
      </div>
    </header>
    <main>
      <aside id="sidebar">
        <button type="button" id="sheet-handle" class="sheet-handle" aria-expanded="false" aria-controls="sidebar">
          <span class="sheet-handle-bar" aria-hidden="true"></span>
          <span class="sheet-handle-label">Tools</span>
        </button>
        <section id="explore-panel">
          <search>
            <label for="q">Search records</label>
            <input id="q" type="search" placeholder="Water right, owner, area, or place" autocomplete="off" />
            <p id="search-hint" class="fine">Search a water-right number, an owner name, an area, or a place. Numbers, names, and places search the whole state. Choose a basin to narrow an owner search.</p>
          </search>
          <div id="search-results" hidden></div>
          <div class="picker-row">
            <label for="state">State</label>
            <select id="state"></select>
            <label for="area" id="area-label">Area</label>
            <select id="area"><option value="">All areas</option></select>
          </div>
          <details id="activity-panel" hidden>
            <summary>Activity</summary>
            <p id="activity-example" class="fine" hidden>Example notices, not agency records.</p>
            <label for="activity-days">Window</label>
            <select id="activity-days">
              <option value="30">30 days</option>
              <option value="90" selected>90 days</option>
              <option value="365">365 days</option>
            </select>
            <div id="activity-chips" role="group" aria-label="Notice type"></div>
            <div id="activity-list"></div>
            <p id="activity-none" class="fine" hidden>No notices in this window.</p>
            <span class="copy">
              <button type="button" id="watch-basin" class="header-btn">Watch</button>
              <span class="tip" role="status"></span>
            </span>
          </details>
          <h2 id="layers-heading">Layers</h2>
          <p id="state-empty" class="fine" hidden>Water rights for this state are not published here yet.</p>
          <div id="layer-toggles"></div>
          <div id="filters-slot">
            <details>
              <summary>Filters</summary>
              <label><input type="checkbox" id="filter-gw" checked /> Groundwater</label>
              <label><input type="checkbox" id="filter-sw" checked /> Surface</label>
              <label>Years <input id="year-min" type="number" value="1800" min="1800" max="2100" /> – <input id="year-max" type="number" value="2026" min="1800" max="2100" /></label>
            </details>
          </div>
          <div id="acct-slot">
            <details id="acct-panel">
              <summary>Published accounting</summary>
              <div id="acct-body" class="fine">Loading…</div>
            </details>
          </div>
          <div id="gage-slot">
            <details id="gage-panel">
              <summary>Streamflow</summary>
              <label for="gage-site">Site number</label>
              <input id="gage-site" type="text" inputmode="numeric" autocomplete="off" />
              <button type="button" id="gage-go" class="header-btn">Show recent daily mean</button>
              <div id="gage-out" class="fine"></div>
            </details>
          </div>
          <div class="basemap-control">
            <span id="basemap-label">Basemap</span>
            <div id="basemap-switcher" role="group" aria-labelledby="basemap-label">
              <button type="button" class="basemap-btn" data-basemap="streets" aria-pressed="false">Streets</button>
              <button type="button" class="basemap-btn active" data-basemap="satellite" aria-pressed="true">Satellite</button>
              <button type="button" class="basemap-btn" data-basemap="terrain" aria-pressed="false">Terrain</button>
            </div>
          </div>
          <div id="imagery-slot">
            <div id="imagery-controls">
              <label for="imagery-year">Imagery year <span id="imagery-year-value">Current</span></label>
              <input id="imagery-year" type="range" min="2014" max="2026" value="2026" aria-valuetext="Current imagery" />
              <span id="imagery-year-ends" class="fine">2014–now</span>
            </div>
          </div>
          <nav class="site-links" aria-label="About this map">
            <button type="button" id="about-btn" class="text-link">About &amp; sources</button>
          </nav>
        </section>
      </aside>
      <div id="map-wrap">
        <div id="map"></div>
      </div>
      <aside id="details">
        <div class="details-header">
          <h2 id="details-heading" class="details-heading">Record</h2>
          <button id="close-details" type="button">Close</button>
        </div>
        <div id="details-content"></div>
      </aside>
    </main>
    <dialog id="about-dialog" closedby="any" aria-labelledby="about-title">
      <h1 id="about-title" tabindex="-1">About &amp; sources</h1>
      <div id="about-layers"></div>
      <form method="dialog"><button type="submit" class="header-btn">Close</button></form>
    </dialog>
    <dialog id="support-dialog" closedby="any" aria-labelledby="support-title">
      <h1 id="support-title">Support this map</h1>
      <p>Public payment addresses for this map.</p>
      <div id="support-body" class="fine">Loading…</div>
      <form method="dialog"><button type="submit" class="header-btn" autofocus>Close</button></form>
    </dialog>
  `
  lightDismiss($('about-dialog') as HTMLDialogElement)
  lightDismiss($('support-dialog') as HTMLDialogElement)
}

function syncSheet() {
  const narrow = window.matchMedia('(max-width: 768px)').matches
  if (!narrow) document.body.classList.remove('sheet-collapsed', 'sheet-expanded')
  else if (!document.body.classList.contains('sheet-expanded')) document.body.classList.add('sheet-collapsed')
  $('sheet-handle').setAttribute('aria-expanded', document.body.classList.contains('sheet-expanded') ? 'true' : 'false')
}

function swatchMark(swatch: LegendSwatch): HTMLSpanElement {
  const mark = document.createElement('span')
  const shape = swatch.shape || 'circle'
  mark.className = `legend-swatch ${shape}${swatch.small ? ' small' : ''}`
  mark.style.setProperty('--swatch', swatch.color)
  if (swatch.stroke) mark.style.setProperty('--swatch-stroke', swatch.stroke)
  if (shape === 'square') {
    const mix = Math.round((swatch.opacity ?? 0.35) * 100)
    mark.style.background = `color-mix(in srgb, ${swatch.color} ${mix}%, transparent)`
  }
  mark.title = swatch.label
  return mark
}

function fixtureParcel(): boolean {
  return new URLSearchParams(location.search).get('fixture') === 'parcel'
}

function nestId(layerId: string): string {
  if (layerId.endsWith('-pods')) return 'filters-slot'
  if (layerId === 'id-accounting') return 'acct-slot'
  if (layerId === 'usgs-daily') return 'gage-slot'
  return ''
}

function renderToggles() {
  const host = $('layer-toggles')
  const parked = $('explore-panel')
  const imagery = document.getElementById('imagery-controls')
  const imagerySlot = document.getElementById('imagery-slot')
  if (imagery && imagerySlot) imagerySlot.append(imagery)
  for (const id of ['filters-slot', 'acct-slot', 'gage-slot', 'imagery-slot', 'state-empty']) {
    const slot = document.getElementById(id)
    if (slot) parked.append(slot)
  }
  host.replaceChildren()
  const selected = selectedStateId()
  const groups = visibleGroups(
    parseGroups(registry.groups),
    registry.layers,
    selected,
    layerMatchesState,
    layer => layerPublished(layer),
  )
  const section = document.createElement('section')
  section.className = 'layer-groups'
  section.setAttribute('aria-labelledby', 'layers-heading')
  let water = false
  for (const layer of registry.layers) {
    const shown = layerMatchesState(layer.state, selected) && layerPublished(layer)
    if (shown && (layer.id.endsWith('-pou') || layer.id.endsWith('-pods') || layer.id.endsWith('-wells'))) water = true
  }
  const empty = document.getElementById('state-empty')
  if (empty) empty.hidden = water || !selected
  for (const group of groups) {
    const details = document.createElement('details')
    details.className = 'layer-group'
    details.id = `group-${group.id}`
    const opened = group.open || (fixtureParcel() && (group.id === 'water' || group.id === 'ownership' || group.id === 'grazing' || group.id === 'imagery'))
    if (opened) details.open = true
    const summary = document.createElement('summary')
    summary.textContent = group.title
    const body = document.createElement('div')
    body.className = 'layer-group-body'
    if (group.id === 'water' && empty) body.append(empty)
    for (const layer of registry.layers) {
      if ((layer.group || 'water') !== group.id) continue
      if (!layerMatchesState(layer.state, selected) || !layerPublished(layer)) continue
      const block = document.createElement('div')
      block.className = 'layer-block'
      if (layer.kind === 'vector' || layer.kind === 'geojson') {
        const row = document.createElement('label')
        row.className = 'layer-item'
        const input = document.createElement('input')
        input.type = 'checkbox'
        input.checked = layer.defaultOn
        input.dataset.layer = layer.id
        input.addEventListener('change', () => {
          for (const [paintId, owner] of paintOf) {
            if (owner.id !== layer.id || !map.getLayer(paintId)) continue
            map.setLayoutProperty(paintId, 'visibility', input.checked ? 'visible' : 'none')
          }
          writeHash()
        })
        const count = layer.count == null ? '' : ` (${layer.count.toLocaleString('en-US')})`
        const name = document.createElement('span')
        name.textContent = `${layer.title}${count}`
        row.append(input)
        if (layer.legend[0]) row.append(swatchMark(layer.legend[0]))
        row.append(name)
        block.append(row)
        if (layer.legend.length > 1) {
          const extra = document.createElement('div')
          extra.className = 'swatch-row'
          for (const swatch of layer.legend) {
            const item = document.createElement('span')
            item.className = 'swatch-key'
            item.append(swatchMark(swatch), document.createTextNode(swatch.label))
            extra.append(item)
          }
          block.append(extra)
        }
      }
      const nest = document.getElementById(nestId(layer.id))
      if (nest) block.append(nest)
      if (block.childNodes.length) body.append(block)
    }
    if (group.slot === 'imagery') {
      const imagery = document.getElementById('imagery-controls')
      if (imagery) body.append(imagery)
    }
    details.append(summary, body)
    section.append(details)
  }
  host.append(section)
  for (const id of ['filters-slot', 'acct-slot', 'gage-slot', 'imagery-slot']) {
    const slot = document.getElementById(id)
    if (!slot) continue
    slot.hidden = slot.parentElement === parked
  }
  syncLayerVisibility()
}

function syncLayerVisibility() {
  if (!mapLive) return
  const selected = selectedStateId()
  for (const [paintId, layer] of paintOf) {
    if (!map.getLayer(paintId)) continue
    const input = document.querySelector<HTMLInputElement>(`input[data-layer="${layer.id}"]`)
    const allowed = layerMatchesState(layer.state, selected)
    const on = allowed && (input ? input.checked : layer.defaultOn)
    map.setLayoutProperty(paintId, 'visibility', on ? 'visible' : 'none')
  }
}

function renderAbout() {
  const host = $('about-layers')
  host.replaceChildren()
  const lead = document.createElement('p')
  lead.textContent = registry.disclaimer
  host.append(lead)
  const filterNote = document.createElement('p')
  filterNote.textContent = 'The area number is the statewide filter. District codes are shown as published.'
  host.append(filterNote)
  if (waterFetched) {
    const fetched = document.createElement('p')
    fetched.className = 'fine'
    fetched.textContent = `Water records fetched ${waterFetched}.`
    host.append(fetched)
  }
  for (const row of registry.namePolicy) {
    const policy = document.createElement('p')
    policy.className = 'fine'
    const named = stateById(catalog, row.state)
    policy.textContent = `${named?.agency || row.state}. ${row.terms}`
    host.append(policy)
  }
  for (const layer of registry.layers) {
    if (!layerPublished(layer)) continue
    const block = document.createElement('section')
    const title = document.createElement('h2')
    title.textContent = layer.title
    const body = document.createElement('p')
    body.className = 'fine'
    const count = layer.count == null ? '' : ` ${layer.count.toLocaleString('en-US')} records.`
    const version = layer.version ? ` ${layer.version.replace(/\.$/, '')}.` : ''
    const downloaded = layer.downloaded ? ` Downloaded ${layer.downloaded}.` : ''
    body.textContent = `${layerAsOf(layer)}${version}${downloaded} ${layer.license} ${layer.disclaimer}${count} ${layer.names === 'hide' ? layer.namesNote : ''}`
    const link = document.createElement('a')
    link.href = layer.sourceUrl
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.textContent = 'Agency source'
    block.append(title, body, link)
    host.append(block)
  }
}

function fillStates() {
  const select = $('state') as HTMLSelectElement
  select.replaceChildren()
  for (const item of catalog.states) {
    const option = document.createElement('option')
    option.value = item.id
    option.textContent = item.name
    select.append(option)
  }
  const initial = catalog.states.find(item => item.ready) || catalog.states[0]
  if (initial) {
    select.value = initial.id
    activeState = initial
  }
}

async function loadAreas() {
  const select = $('area') as HTMLSelectElement
  $('area-label').textContent = activeState?.areaLabel || 'Area'
  select.replaceChildren()
  const all = document.createElement('option')
  all.value = ''
  all.textContent = activeState ? `All ${activeState.areaLabel.toLowerCase()}s` : 'All areas'
  select.append(all)
  basinRows = []
  const path = activeState?.areasPath
  if (!path) {
    renderAbout()
    return
  }
  try {
    const res = await fetch(path)
    if (!res.ok) return
    const data = await res.json() as { basins?: BasinRow[]; areas?: BasinRow[]; fetched?: string }
    basinRows = data.areas || data.basins || []
    waterFetched = data.fetched || waterFetched
    renderAbout()
    const divisions = basinRows.filter(row => row.kind === 'division')
    const districts = basinRows.filter(row => row.kind === 'district')
    const plain = basinRows.filter(row => row.kind !== 'division' && row.kind !== 'district')
    const addOption = (parent: HTMLElement, row: BasinRow) => {
      const option = document.createElement('option')
      option.value = row.id || String(row.b)
      if (row.kind === 'division') option.textContent = row.name ? `Division ${row.div} — ${row.name}` : `Division ${row.div}`
      else {
        const code = row.b ?? row.id
        option.textContent = row.name && code != null && String(code) !== row.name ? `${code} — ${row.name}` : (row.name || String(code ?? ''))
      }
      parent.append(option)
    }
    if (divisions.length || districts.length) {
      if (divisions.length) {
        const group = document.createElement('optgroup')
        group.label = 'Divisions'
        for (const row of divisions) addOption(group, row)
        select.append(group)
      }
      if (districts.length) {
        const group = document.createElement('optgroup')
        group.label = 'Districts'
        for (const row of districts) addOption(group, row)
        select.append(group)
      }
    } else {
      for (const row of plain) addOption(select, row)
    }
  } catch {
    renderAbout()
  }
}

function applyFilters() {
  const area = selectedArea()
  const gw = (document.getElementById('filter-gw') as HTMLInputElement).checked
  const sw = (document.getElementById('filter-sw') as HTMLInputElement).checked
  const minY = Number((document.getElementById('year-min') as HTMLInputElement).value)
  const maxY = Number((document.getElementById('year-max') as HTMLInputElement).value)
  for (const [paintId, layer] of paintOf) {
    const parts: FilterSpecification[] = []
    const style = layer.styles.find((_item, index) => paintId.endsWith(`--${index}`))
    if (isLandSource(layer.sourceLayer)) {
      map.setFilter(paintId, style?.filter ?? null)
      continue
    }
    if (style?.filter) parts.push(style.filter)
    if (area?.kind === 'division') parts.push(['==', ['get', 'div'], area.n])
    if (area?.kind === 'district') parts.push(['==', ['get', 'b'], area.n])
    if (area?.kind === 'code') parts.push(['==', ['to-string', ['get', 'b']], area.code])
    if ((layer.id.endsWith('-pods') || layer.id.endsWith('-pou')) && Number.isFinite(minY) && Number.isFinite(maxY)) {
      parts.push(['any', ['!', ['has', 'y']], ['all', ['>=', ['get', 'y'], minY], ['<=', ['get', 'y'], maxY]]])
    }
    if (layer.id.endsWith('-pods')) {
      const ground: FilterSpecification = ['>=', ['index-of', 'GROUND', ['upcase', ['to-string', ['coalesce', ['get', 'src'], '']]]], 0]
      if (gw && !sw) parts.push(ground)
      if (!gw && sw) parts.push(['!', ground])
      if (!gw && !sw) parts.push(['==', ['literal', 1], 0])
    }
    const filter = (parts.length ? ['all', ...parts] : null) as FilterSpecification | null
    map.setFilter(paintId, filter)
  }
}

function fitState(duration = 0) {
  const bounds = activeState?.bounds
  if (bounds) map.fitBounds(bounds, { padding: 24, duration })
}

function outlineSource(): string | null {
  const layer = registry.layers.find(item => item.state === activeState?.id && isOutlineLayer(item.id))
  if (!layer || !map.getSource(`src-${layer.id}`)) return null
  return `src-${layer.id}`
}

function fitBasin(basin: number | null) {
  const value = (document.getElementById('area') as HTMLSelectElement | null)?.value || ''
  const row = value ? basinRows.find(item => (item.id || String(item.b)) === value) : undefined
  if (row?.bounds) {
    map.fitBounds(row.bounds, { padding: 28, duration: 0 })
    return
  }
  if (basin == null) {
    fitState()
    return
  }
  const source = outlineSource()
  if (!source) return
  const features = map.querySourceFeatures(source, { filter: ['==', ['get', 'b'], basin] })
  if (!features.length) return
  const bounds = new maplibregl.LngLatBounds()
  for (const feature of features) {
    const geom = feature.geometry
    const coords = geom.type === 'Polygon'
      ? geom.coordinates.flat()
      : geom.type === 'MultiPolygon'
        ? geom.coordinates.flat(2)
        : []
    for (const pair of coords) {
      if (pair.length >= 2) bounds.extend([pair[0], pair[1]])
    }
  }
  if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 28, duration: 0 })
}

function pouId(props: Record<string, unknown> | null | undefined): string | null {
  const gid = props?.gid
  if (gid != null && gid !== '') return String(gid)
  const wr = props?.wr
  if (wr == null || wr === '') return null
  return String(wr)
}

function pouSource(): string | null {
  const layer = waterLayer('pou')
  if (!layer || !map.getSource(`src-${layer.id}`)) return null
  return `src-${layer.id}`
}

function setPouFlag(id: string | null, key: 'hover' | 'selected', on: boolean) {
  const source = pouSource()
  if (!id || !source) return
  map.setFeatureState({ source, sourceLayer: 'pou', id }, { [key]: on })
}

function landRef(layer: RegistryLayer, props: Record<string, unknown>, featureId?: unknown): LandRef | null {
  if (!isLandSource(layer.sourceLayer) || !layer.sourceLayer) return null
  // Land tiles store gid as the feature id and do not keep a gid property.
  const raw = featureId ?? props.gid
  if (raw == null || raw === '') return null
  const id = typeof raw === 'number' || typeof raw === 'string' ? raw : String(raw)
  return { source: `src-${layer.id}`, sourceLayer: layer.sourceLayer, id }
}

function sameLand(a: LandRef | null, b: LandRef | null): boolean {
  return !!a && !!b && a.source === b.source && String(a.id) === String(b.id)
}

function setLandFlag(ref: LandRef | null, key: 'hover' | 'selected', on: boolean) {
  const source = ref ? map.getSource(ref.source) : undefined
  if (!ref || !source) return
  const target: maplibregl.FeatureIdentifier = { source: ref.source, id: ref.id }
  if (source.type === 'vector') target.sourceLayer = ref.sourceLayer
  map.setFeatureState(target, { [key]: on })
}

function appendRecordRows(host: HTMLElement, rows: Array<{ label: string; value: string }>) {
  for (const row of rows) {
    const line = document.createElement('p')
    const label = document.createElement('strong')
    label.textContent = `${row.label}: `
    line.append(label, document.createTextNode(row.value))
    host.append(line)
  }
}

function hideLandPopupSoon() {
  window.clearTimeout(landPopupTimer)
  landPopupTimer = window.setTimeout(() => {
    if (!overLandPopup) landPopup?.remove()
  }, 250)
}

function showLandPopup(lngLat: maplibregl.LngLatLike, layer: RegistryLayer, props: Record<string, unknown>) {
  if (!landPopup) return
  const host = document.createElement('div')
  const title = document.createElement('p')
  const strong = document.createElement('strong')
  strong.textContent = layer.title
  title.append(strong)
  host.append(title)
  appendRecordRows(host, landRecordRows(layer.sourceLayer, props))
  const cite = document.createElement('p')
  cite.className = 'fine'
  cite.textContent = layer.attribution
  host.append(cite)
  window.clearTimeout(landPopupTimer)
  landPopup.setDOMContent(host).setLngLat(lngLat)
  if (!landPopup.isOpen()) landPopup.addTo(map)
}

function smallestPou(features: maplibregl.MapGeoJSONFeature[]): maplibregl.MapGeoJSONFeature | null {
  let best: maplibregl.MapGeoJSONFeature | null = null
  let bestArea = Infinity
  for (const feature of features) {
    if (!isPouLayer(paintOf.get(feature.layer.id)?.id)) continue
    const raw = feature.properties?.a
    const area = raw == null || raw === '' || !Number.isFinite(Number(raw)) ? Number.POSITIVE_INFINITY : Number(raw)
    if (area < bestArea) {
      best = feature
      bestArea = area
    }
  }
  return best
}

function noHitFilter(): FilterSpecification {
  return ['==', ['literal', 1], 0]
}

function visiblePaintIds(layerIds: string[]): string[] {
  const want = new Set(layerIds)
  const out: string[] = []
  for (const [paintId, layer] of paintOf) {
    if (!want.has(layer.id) || !map.getLayer(paintId)) continue
    if (map.getLayoutProperty(paintId, 'visibility') === 'none') continue
    out.push(paintId)
  }
  return out
}

function raisePointLayers() {
  const pointPaint = [...paintOf.keys()].filter(id => isPointLayer(paintOf.get(id)?.id))
  const ids = paintStack([
    ...pouLinkLayerIds(),
    'link-casing',
    'link-lines',
    'link-points',
    ...pointPaint,
    'events-points',
  ])
  for (const id of ids) {
    if (stackRank(id) === 0 || !map.getLayer(id)) continue
    map.moveLayer(id)
  }
}

function pouLinkLayerIds(): string[] {
  const ids = ['pou-linked', 'pou-linked-fill']
  for (const layer of registry.layers) {
    if (!isPouLayer(layer.id) || layer.id === 'id-pou') continue
    ids.push(`${layer.id}-linked-fill`, `${layer.id}-linked`)
  }
  return ids.filter(id => map.getLayer(id))
}

function setPouLinkFilter(filter: FilterSpecification) {
  const active = waterLayer('pou')?.id
  for (const id of pouLinkLayerIds()) {
    const mine = active === 'id-pou' ? id.startsWith('pou-linked') : !!active && id.startsWith(`${active}-linked`)
    map.setFilter(id, mine ? filter : noHitFilter())
  }
}

function clearLinks() {
  linkToken += 1
  linkRefresh = null
  const source = map?.getSource('links') as maplibregl.GeoJSONSource | undefined
  source?.setData(EMPTY_LINKS)
  for (const id of pouLinkLayerIds()) map.setFilter(id, noHitFilter())
}

function setLinkData(data: LinkFeatureCollection) {
  const source = map?.getSource('links') as maplibregl.GeoJSONSource | undefined
  source?.setData(data)
}

function addLinkLayers() {
  if (map.getSource('links')) return
  map.addSource('links', { type: 'geojson', data: EMPTY_LINKS })
  map.addLayer({
    id: 'link-casing',
    type: 'line',
    source: 'links',
    filter: ['==', ['get', 'kind'], 'line'],
    paint: {
      'line-color': '#083344',
      'line-width': 3.5,
      'line-opacity': 0.8,
    },
  })
  map.addLayer({
    id: 'link-lines',
    type: 'line',
    source: 'links',
    filter: ['==', ['get', 'kind'], 'line'],
    paint: {
      'line-color': '#22d3ee',
      'line-width': 1.75,
      'line-dasharray': [2, 2],
      'line-opacity': 1,
    },
  })
  map.addLayer({
    id: 'link-points',
    type: 'circle',
    source: 'links',
    filter: ['==', ['get', 'kind'], 'pod'],
    paint: {
      'circle-radius': 8,
      'circle-color': '#22d3ee',
      'circle-opacity': 0.35,
      'circle-stroke-width': 2,
      'circle-stroke-color': '#ecfeff',
    },
  })
  const hidden = noHitFilter()
  const highlight = (sourceId: string, fillId: string, lineId: string) => {
    const source = map.getSource(sourceId)
    if (!source || map.getLayer(lineId)) return
    const vector = source.type === 'vector' ? { 'source-layer': 'pou' as const } : {}
    map.addLayer({
      id: fillId,
      type: 'fill',
      source: sourceId,
      ...vector,
      filter: hidden,
      paint: { 'fill-color': '#0891b2', 'fill-opacity': 0.18 },
    })
    map.addLayer({
      id: lineId,
      type: 'line',
      source: sourceId,
      ...vector,
      filter: hidden,
      minzoom: 5,
      paint: { 'line-color': '#0891b2', 'line-width': 2.25, 'line-opacity': 1 },
    })
  }
  for (const layer of registry.layers) {
    if (!isPouLayer(layer.id)) continue
    if (layer.id === 'id-pou') highlight('src-id-pou', 'pou-linked-fill', 'pou-linked')
    else highlight(`src-${layer.id}`, `${layer.id}-linked-fill`, `${layer.id}-linked`)
  }
  raisePointLayers()
}

async function loadBasinLinks(prefix: 'p' | 'u', basin: string): Promise<LinkRows> {
  const cache = prefix === 'p' ? podLinkCache : pouLinkCache
  const cacheKey = `${statePrefix()}:${prefix}${basin}`
  let pending = cache.get(cacheKey)
  if (!pending) {
    pending = (async () => {
      const res = await fetch(dataFile('links', prefix, basin))
      if (res.ok) return parseLinkIndex(await res.json())
      if (prefix === 'p') {
        const rows = await loadIndex('p', basin)
        const index: LinkRows = {}
        for (const [key, pods] of Object.entries(podIndexFromSearch(rows))) {
          index[key] = pods.map(pod => pod.o ? { lon: pod.lon, lat: pod.lat, o: pod.o } : { lon: pod.lon, lat: pod.lat })
        }
        return index
      }
      return {}
    })()
    cache.set(cacheKey, pending)
  }
  return pending
}

async function indexesFor(rights: string[], prefix: 'p' | 'u', areas?: string[]): Promise<Map<string, LinkRows>> {
  const basins = areas?.length
    ? [...new Set(areas)]
    : [...new Set(rights.map(areaKeyOfRight).filter((basin): basin is string => !!basin))]
  const pairs = await Promise.all(basins.map(async basin => [basin, await loadBasinLinks(prefix, basin)] as const))
  return new Map(pairs)
}

function screenOf(feature: maplibregl.MapGeoJSONFeature): { x: number; y: number } | null {
  const anchor = geometryAnchor(feature.geometry)
  if (!anchor) return null
  const projected = map.project([anchor.lon, anchor.lat])
  return { x: projected.x, y: projected.y }
}

function activePointLayerIds(): string[] {
  return [waterLayer('pods')?.id, waterLayer('wells')?.id].filter((id): id is string => !!id)
}

function topPoint(point: { x: number; y: number }): maplibregl.MapGeoJSONFeature | null {
  const layers = visiblePaintIds(activePointLayerIds())
  if (map.getLayer('link-points')) layers.push('link-points')
  if (!layers.length) return null
  const hits = map.queryRenderedFeatures(pointHitBox(point.x, point.y), { layers })
  const located = []
  for (const feature of hits) {
    const at = screenOf(feature)
    if (!at) continue
    const layerId = feature.layer.id === 'link-points' ? '' : paintOf.get(feature.layer.id)?.id
    located.push({ item: feature, x: at.x, y: at.y, rank: isPointLayer(layerId) ? 2 : 0 })
  }
  return closestLocated(point.x, point.y, located)
}

function pickFeature(point: { x: number; y: number }): maplibregl.MapGeoJSONFeature | null {
  const pointHit = topPoint(point)
  if (pointHit) return pointHit
  const layers = [...paintOf.keys()].filter(id => {
    const layer = paintOf.get(id)
    if (!layer || isPointLayer(layer.id) || isOutlineLayer(layer.id) || !map.getLayer(id)) return false
    return map.getLayoutProperty(id, 'visibility') !== 'none'
  })
  if (!layers.length) return null
  const hits = map.queryRenderedFeatures([point.x, point.y], { layers })
  const polygons: Array<{ item: maplibregl.MapGeoJSONFeature; area: number }> = []
  const parcels: Array<{ item: maplibregl.MapGeoJSONFeature; area: number }> = []
  const others: maplibregl.MapGeoJSONFeature[] = []
  for (const feature of hits) {
    const layer = paintOf.get(feature.layer.id)
    if (!layer) continue
    if (isPouLayer(layer.id)) {
      const raw = feature.properties?.a
      const area = raw == null || raw === '' || !Number.isFinite(Number(raw)) ? Number.POSITIVE_INFINITY : Number(raw)
      polygons.push({ item: feature, area })
    } else if (layer.sourceLayer === 'parcels') {
      const raw = feature.properties?.ac
      const area = raw == null || raw === '' || !Number.isFinite(Number(raw)) ? Number.POSITIVE_INFINITY : Number(raw)
      parcels.push({ item: feature, area })
    } else {
      others.push(feature)
    }
  }
  return chooseHit(null, polygons, []) || chooseHit(null, parcels, []) || chooseHit(null, [], others)
}

function clearLandHover() {
  if (hoveredLand) setLandFlag(hoveredLand, 'hover', false)
  hoveredLand = null
  hideLandPopupSoon()
}

function applyHover(point: { x: number; y: number }) {
  if (topPoint(point)) {
    if (hoveredPou) setPouFlag(hoveredPou, 'hover', false)
    hoveredPou = null
    clearLandHover()
    map.getCanvas().style.cursor = 'pointer'
    return
  }
  const pouLayerId = waterLayer('pou')?.id
  const pouIds = visiblePaintIds(pouLayerId ? [pouLayerId] : [])
  const hits = pouIds.length ? map.queryRenderedFeatures([point.x, point.y], { layers: pouIds }) : []
  const next = pouId(smallestPou(hits)?.properties)
  if (next !== hoveredPou) {
    if (hoveredPou) setPouFlag(hoveredPou, 'hover', false)
    hoveredPou = next
    if (hoveredPou) setPouFlag(hoveredPou, 'hover', true)
  }
  if (hoveredPou) {
    clearLandHover()
    map.getCanvas().style.cursor = 'pointer'
    return
  }
  const parcelIds = [...paintOf.keys()].filter(id => paintOf.get(id)?.sourceLayer === 'parcels' && map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none')
  const parcelHits = parcelIds.length ? map.queryRenderedFeatures([point.x, point.y], { layers: parcelIds }) : []
  const parcelHit = chooseHit(null, parcelHits.map(feature => {
    const raw = feature.properties?.ac
    const area = raw == null || raw === '' || !Number.isFinite(Number(raw)) ? Number.POSITIVE_INFINITY : Number(raw)
    return { item: feature, area }
  }), [])
  if (parcelHit) {
    const parcelLayer = paintOf.get(parcelHit.layer.id)
    if (hoveredLand) setLandFlag(hoveredLand, 'hover', false)
    hoveredLand = parcelLayer ? landRef(parcelLayer, parcelHit.properties as Record<string, unknown>, parcelHit.id) : null
    if (hoveredLand) setLandFlag(hoveredLand, 'hover', true)
    // Hover only highlights, the same as public land and places of use. Click opens details.
    landPopup?.remove()
    map.getCanvas().style.cursor = 'pointer'
    return
  }
  const landIds = [...paintOf.keys()].filter(id => {
    const source = paintOf.get(id)?.sourceLayer
    return isLandSource(source) && source !== 'parcels' && map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none'
  })
  const landHits = landIds.length ? map.queryRenderedFeatures([point.x, point.y], { layers: landIds }) : []
  const landHit = landHits[0]
  const landLayer = landHit ? paintOf.get(landHit.layer.id) : undefined
  const ref = landLayer && landHit ? landRef(landLayer, landHit.properties as Record<string, unknown>, landHit.id) : null
  if (!sameLand(ref, hoveredLand)) {
    if (hoveredLand) setLandFlag(hoveredLand, 'hover', false)
    hoveredLand = ref
    if (hoveredLand) setLandFlag(hoveredLand, 'hover', true)
  }
  if (landLayer && landHit) {
    landPopup?.remove()
    map.getCanvas().style.cursor = 'pointer'
  } else {
    hideLandPopupSoon()
    map.getCanvas().style.cursor = ''
  }
}

function anchorsFromLoadedPou(rights: string[]): LngLat[] {
  const source = pouSource()
  if (!source) return []
  const features = map.querySourceFeatures(source, {
    sourceLayer: 'pou',
    filter: pouMatchFilter(rights) as FilterSpecification,
  })
  const seen = new Set<string>()
  const anchors: LngLat[] = []
  for (const feature of features) {
    const anchor = geometryAnchor(feature.geometry)
    if (!anchor) continue
    const key = `${anchor.lon.toFixed(4)},${anchor.lat.toFixed(4)}`
    if (seen.has(key)) continue
    seen.add(key)
    anchors.push(anchor)
  }
  return anchors
}

function renderLinkButtons(
  list: HTMLElement,
  status: HTMLElement,
  choices: Array<{ label: string; fly: () => void }>,
  empty: string,
) {
  list.replaceChildren()
  if (!choices.length) {
    status.textContent = empty
    return
  }
  status.remove()
  for (const choice of choices) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'search-hit'
    button.textContent = choice.label
    button.addEventListener('click', choice.fly)
    list.append(button)
  }
}

function flyToRecord(lon: number, lat: number, zoom: number, done: () => void) {
  const target = Math.max(map.getZoom(), zoom)
  const center = map.getCenter()
  const same = Math.abs(center.lng - lon) < 1e-5 && Math.abs(center.lat - lat) < 1e-5 && Math.abs(map.getZoom() - target) < 0.05
  const finish = () => {
    if (map.isMoving()) {
      map.once('idle', finish)
      return
    }
    done()
  }
  if (same && map.areTilesLoaded()) {
    done()
    return
  }
  map.once('idle', finish)
  if (!same) map.flyTo({ center: [lon, lat], zoom: target })
}

function findRenderedPod(lon: number, lat: number, wr: string): maplibregl.MapGeoJSONFeature | null {
  const screen = map.project([lon, lat])
  const podLayerId = waterLayer('pods')?.id
  const layers = visiblePaintIds(podLayerId ? [podLayerId] : [])
  if (!layers.length) return null
  const hits = map.queryRenderedFeatures(pointHitBox(screen.x, screen.y, 12), { layers })
  const needle = wr.replace(/\s/g, '').toUpperCase()
  const matches = hits.filter(hit => {
    const props = hit.properties || {}
    const right = String(props.wr || '').replace(/\s/g, '').toUpperCase()
    const sid = String(props.sid || '').replace(/\s/g, '').toUpperCase()
    return right === needle || right.split(',').some(part => part.trim() === needle) || sid === needle
  })
  const located = []
  for (const feature of (matches.length ? matches : hits)) {
    const at = screenOf(feature)
    if (!at) continue
    located.push({ item: feature, x: at.x, y: at.y, rank: 2 })
  }
  return closestLocated(screen.x, screen.y, located)
}

function keepFocusVisible(anchor: LngLat) {
  if (!window.matchMedia('(max-width: 768px)').matches) return
  const rect = map.getCanvas().getBoundingClientRect()
  const sheetTop = window.innerHeight * 0.54
  const overlap = Math.max(0, rect.bottom - sheetTop)
  const visible = rect.height - overlap
  if (visible < 100) return
  const projected = map.project([anchor.lon, anchor.lat])
  const dy = projected.y - visible * 0.42
  if (Math.abs(dy) < 20) return
  map.panBy([0, dy], { duration: 200 })
}

function focusAnchor(
  props: Record<string, unknown>,
  focus: { geometry?: { type?: string; coordinates?: unknown } | null; place?: LngLat | null },
): LngLat | null {
  if (focus.place) return focus.place
  const fromGeometry = geometryAnchor(focus.geometry)
  if (fromGeometry) return fromGeometry
  const lon = Number(props.lon)
  const lat = Number(props.lat)
  if (Number.isFinite(lon) && Number.isFinite(lat)) return { lon, lat }
  return null
}

async function fillPouLinks(
  token: number,
  list: HTMLElement,
  status: HTMLElement,
  props: Record<string, unknown>,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null; place?: LngLat | null },
) {
  const mode = waterLayer('pou') ? placeLinkMode(waterLayer('pou') as RegistryLayer) : 'right'
  const rights = rightsOnPlace(props)
  if (!rights.length) {
    status.textContent = mode === 'wdid'
      ? 'This place has no structure id to trace.'
      : 'This place has no water right number to trace.'
    return
  }
  const areas = mode === 'wdid' ? areasForStructures(rights) : undefined
  const podIndex = await indexesFor(rights, 'p', areas)
  if (token !== linkToken) return
  const pods = podsForRights(rights, podIndex)
  let anchors: LngLat[] = []
  if (focus.place) anchors = [focus.place]
  else if (focus.geometry && (focus.geometry.type === 'Polygon' || focus.geometry.type === 'MultiPolygon')) {
    const anchor = geometryAnchor(focus.geometry)
    if (anchor) anchors = [anchor]
  }
  if (!anchors.length) {
    const placeIndex = await indexesFor(rights, 'u', areas)
    if (token !== linkToken) return
    anchors = placesForRights(rights, placeIndex)
  }
  if (!anchors.length) anchors = anchorsFromLoadedPou(rights)
  if (token !== linkToken) return
  setLinkData(linkCollection(pods, anchors))
  if (!props.gid) setPouLinkFilter(pouMatchFilter(rights) as FilterSpecification)
  const layer = waterLayer('pods')
  renderLinkButtons(
    list,
    status,
    layer ? diversionChoices(pods).map(choice => ({
      label: choice.label,
      fly: () => {
        flyToRecord(choice.pod.lon, choice.pod.lat, 14, () => {
          const hit = findRenderedPod(choice.pod.lon, choice.pod.lat, choice.pod.wr)
          if (hit) {
            openDetails(layer, hit.properties as Record<string, unknown>, { geometry: hit.geometry })
            return
          }
          const linked = mode === 'wdid'
            ? { sid: choice.pod.wr, o: choice.pod.o, lon: choice.pod.lon, lat: choice.pod.lat }
            : { wr: choice.pod.wr, o: choice.pod.o, lon: choice.pod.lon, lat: choice.pod.lat, b: basinOfRight(choice.pod.wr) }
          openDetails(layer, linked, { geometry: { type: 'Point', coordinates: [choice.pod.lon, choice.pod.lat] } })
        })
      },
    })) : [],
    mode === 'wdid'
      ? 'No diversion points for these structures are in the extract.'
      : 'No diversion points for these water rights are in the extract.',
  )
}

function showPlaceList(
  list: HTMLElement,
  status: HTMLElement,
  places: PouLink[],
  pod: PodLink | null,
  empty = 'No places of use for this water right are in the extract. Fields in view are outlined when the tiles include them.',
) {
  const shown = places.slice(0, 40)
  const extra = places.length - shown.length
  const layer = waterLayer('pou')
  if (pod) setLinkData(linkCollection([pod], shown))
  renderLinkButtons(
    list,
    status,
    layer ? placeChoices(shown).map(choice => ({
      label: choice.label,
      fly: () => {
        flyToRecord(choice.place.lon, choice.place.lat, 13, () => {
          const screen = map.project([choice.place.lon, choice.place.lat])
          const pouLayerId = waterLayer('pou')?.id
          const pouIds = visiblePaintIds(pouLayerId ? [pouLayerId] : [])
          const hits = pouIds.length ? map.queryRenderedFeatures([screen.x, screen.y], { layers: pouIds }) : []
          const hit = smallestPou(hits)
          if (hit) {
            openDetails(layer, hit.properties as Record<string, unknown>, { geometry: hit.geometry })
            return
          }
          const linked = statePrefix() === 'id'
            ? { wr: choice.place.wr }
            : { wrs: choice.place.wr, sid: choice.place.wr }
          openDetails(layer, linked, { place: choice.place })
        })
      },
    })) : [],
    empty,
  )
  if (extra > 0) {
    const more = document.createElement('p')
    more.className = 'fine'
    more.textContent = `Showing 40 of ${places.length} irrigated parcels. The rest are outlined on the map.`
    list.append(more)
  }
}

async function fillPodLinks(
  token: number,
  list: HTMLElement,
  status: HTMLElement,
  props: Record<string, unknown>,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null },
) {
  const mode = waterLayer('pods') ? placeLinkMode(waterLayer('pods') as RegistryLayer) : 'right'
  const wr = mode === 'wdid'
    ? (props.sid == null ? '' : String(props.sid).trim())
    : (props.wr == null ? '' : String(props.wr).trim())
  if (!wr) {
    status.textContent = mode === 'wdid'
      ? 'This diversion has no structure id to trace.'
      : 'This diversion has no water right number to trace.'
    return
  }
  const rights = [wr]
  const placeIndex = await indexesFor(rights, 'u', mode === 'wdid' ? areasForStructures(rights) : undefined)
  if (token !== linkToken) return
  let places = placesForRights(rights, placeIndex)
  const fromMap = geometryAnchor(focus.geometry)
  const lon = fromMap?.lon ?? (Number.isFinite(Number(props.lon)) ? Number(props.lon) : null)
  const lat = fromMap?.lat ?? (Number.isFinite(Number(props.lat)) ? Number(props.lat) : null)
  const owner = props.o == null || props.o === '' ? undefined : String(props.o)
  const pod: PodLink | null = lon == null || lat == null ? null : { wr, lon, lat, ...(owner ? { o: owner } : {}) }
  if (!places.length) {
    places = anchorsFromLoadedPou(rights).map(anchor => ({ wr, ...anchor }))
    if (!places.length) linkRefresh = { token, rights, pod: pod || { wr, lon: 0, lat: 0 }, list, status }
  }
  if (token !== linkToken) return
  setPouLinkFilter(pouMatchFilter(rights) as FilterSpecification)
  const empty = mode === 'wdid'
    ? 'CDSS does not list an irrigated parcel for this structure.'
    : 'No places of use for this water right are in the extract. Fields in view are outlined when the tiles include them.'
  showPlaceList(list, status, places, pod, empty)
}

function refreshLinkedPlaces() {
  const job = linkRefresh
  if (!job || job.token !== linkToken) return
  const places = anchorsFromLoadedPou(job.rights).map(anchor => ({ wr: job.rights[0] || job.pod.wr, ...anchor }))
  if (!places.length) return
  linkRefresh = null
  if (job.token !== linkToken || !job.list.isConnected) return
  setPouLinkFilter(pouMatchFilter(job.rights) as FilterSpecification)
  showPlaceList(job.list, job.status, places, job.pod.lon === 0 && job.pod.lat === 0 ? null : job.pod)
}

function sourceName(layer: RegistryLayer): string {
  const named = stateById(catalog, layer.state)
  const water = layer.id.endsWith('-pou') || layer.id.endsWith('-pods') || layer.id.endsWith('-wells') || layer.id.endsWith('-basins') || layer.id.endsWith('-districts') || layer.id.endsWith('-accounting')
  if (named && water) return named.source
  return layer.attribution
}

function loadQuantities(basin: string): Promise<Record<string, RightQuantity>> {
  const pending = quantityCache.get(basin)
  if (pending) return pending
  const next = fetch(`/data/links/q${encodeURIComponent(basin)}.json`).then(async res => {
    if (!res.ok) return {}
    return parseQuantities(await res.json())
  }).catch(() => ({}))
  quantityCache.set(basin, next)
  return next
}

async function fillMissingQuantities(
  host: HTMLElement,
  props: Record<string, unknown>,
  addField: (key: string, value: unknown) => void,
) {
  if (activeState?.id !== 'ID') return
  if (props.cfs != null && props.cfs !== '' && props.af != null && props.af !== '') return
  const fromRight = basinOfRight(String(props.wr || props.wrs || ''))
  const basin = fromRight || (props.b == null || props.b === '' ? '' : String(props.b))
  if (!basin) return
  const quantities = quantityFor(await loadQuantities(basin), rightsOnPlace(props as Record<string, unknown>))
  if ((props.cfs == null || props.cfs === '') && quantities.cfs != null) addField('cfs', quantities.cfs)
  if ((props.af == null || props.af === '') && quantities.af != null) addField('af', quantities.af)
  const link = host.querySelector('.link-block')
  if (!link) return
  for (const key of ['cfs', 'af']) {
    const row = host.querySelector(`[data-field="${key}"]`)
    if (row) host.insertBefore(row, link)
  }
}

function openDetails(
  layer: RegistryLayer,
  props: Record<string, unknown>,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null; place?: LngLat | null; id?: unknown } = {},
) {
  const heading = $('details-heading')
  heading.textContent = layer.title
  const host = $('details-content')
  host.replaceChildren()
  landPopup?.remove()
  if (isLandSource(layer.sourceLayer)) {
    appendRecordRows(host, landRecordRows(layer.sourceLayer, props))
  }
  const order = ['wr', 'n', 'wrs', 'id', 'o', 'pd', 'y', 'st', 'src', 'cfs', 'af', 'dv', 'u', 'use', 'ac', 'dep', 'swl', 'gpm', 'cty', 'd', 'b', 'div']
  const shown = new Set<string>()
  const addField = (key: string, value: unknown) => {
    if (isLandSource(layer.sourceLayer) || shown.has(key)) return
    if (layer.names === 'hide' && key === 'o') return
    if (key === 'wr' && props.wrs) return
    if (key === 'y' && props.pd) return
    if (key === 'n' && (props.n == null || Number(props.n) < 2)) return
    if (value == null || value === '') return
    shown.add(key)
    const row = document.createElement('p')
    row.dataset.field = key
    const label = document.createElement('strong')
    label.textContent = `${labelFor(key)}: `
    const text = formatField(key, value)
    row.append(label, document.createTextNode(text))
    host.append(row)
  }
  for (const key of order) addField(key, props[key])
  if (layer.id.endsWith('-pou') || layer.id.endsWith('-pods')) {
    void fillMissingQuantities(host, props, addField)
  }
  clearLinks()
  const token = linkToken
  const mode = placeLinkMode(layer)
  if (mode !== 'none' && (isPouLayer(layer.id) || layer.id.endsWith('-pods'))) {
    const onPlace = isPouLayer(layer.id)
    const block = document.createElement('section')
    block.className = 'link-block'
    const title = document.createElement('h3')
    title.id = 'link-heading'
    title.textContent = onPlace ? 'Source diversions' : 'Places of use'
    const note = document.createElement('p')
    note.className = 'fine'
    note.textContent = mode === 'wdid'
      ? (onPlace
        ? 'Lines connect this place to the structures listed on the parcel.'
        : 'Lines connect this diversion to irrigated parcels that list its structure.')
      : (onPlace
        ? 'Lines connect this place to the diversion points that supply it.'
        : 'Lines connect this diversion to its places of use.')
    const status = document.createElement('p')
    status.className = 'fine'
    status.textContent = 'Looking up linked records…'
    const list = document.createElement('div')
    list.className = 'link-list'
    list.setAttribute('aria-labelledby', 'link-heading')
    block.append(title, note, status, list)
    host.append(block)
    const failed = () => {
      if (token !== linkToken || !status.isConnected) return
      status.textContent = 'The linked records could not be loaded.'
    }
    if (isPouLayer(layer.id)) void fillPouLinks(token, list, status, props, focus).catch(failed)
    else void fillPodLinks(token, list, status, props, focus).catch(failed)
  }
  const href = officialRecordUrl(layer.officialRecord, props)
  if (href) {
    const link = document.createElement('a')
    link.href = href
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.textContent = 'Official record'
    host.append(link)
  }
  const watchId = props.wr == null || props.wr === '' ? '' : String(props.wr)
  if (watchId) appendWatch(host, 'Watch this right', rightFeedPath(watchId))
  const copyWrap = document.createElement('span')
  copyWrap.className = 'copy'
  const copyBtn = document.createElement('button')
  copyBtn.type = 'button'
  copyBtn.className = 'header-btn'
  copyBtn.textContent = 'Copy link'
  const tip = document.createElement('span')
  tip.className = 'tip'
  tip.setAttribute('role', 'status')
  copyBtn.addEventListener('click', () => {
    writeHash()
    void copyText(copyBtn, location.href)
  })
  copyWrap.append(copyBtn, tip)
  host.append(copyWrap)
  const cite = document.createElement('p')
  cite.className = 'fine'
  cite.textContent = sourceName(layer)
  host.append(cite)
  $('details').classList.add('open')
  if (selectedPou) setPouFlag(selectedPou, 'selected', false)
  selectedPou = isPouLayer(layer.id) ? pouId(props) : null
  if (selectedPou) setPouFlag(selectedPou, 'selected', true)
  if (selectedLand) setLandFlag(selectedLand, 'selected', false)
  selectedLand = landRef(layer, props, focus.id)
  if (selectedLand) setLandFlag(selectedLand, 'selected', true)
  const key = selectionKey(layer, props)
  selection = key ? { layer: layer.id, key } : null
  writeHash()
  const anchor = focusAnchor(props, focus)
  if (anchor) keepFocusVisible(anchor)
}

function closeDetails() {
  $('details').classList.remove('open')
  if (selectedPou) setPouFlag(selectedPou, 'selected', false)
  selectedPou = null
  if (selectedLand) setLandFlag(selectedLand, 'selected', false)
  selectedLand = null
  selection = null
  clearLinks()
  writeHash()
}

function buildMap() {
  mapReady = new Promise<void>(resolve => { resolveMap = resolve })
  map = new maplibregl.Map({
    container: 'map',
    bounds: activeState?.bounds || [[-125, 24], [-66, 49]],
    fitBoundsOptions: { padding: 24 },
    maxZoom: 16,
    attributionControl: { compact: true },
    style: {
      version: 8,
      sources: {
        satellite: {
          type: 'raster',
          tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          attribution: 'Imagery © Esri',
        },
        osm: {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '© OpenStreetMap',
        },
        terrain: {
          type: 'raster',
          tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          attribution: 'Terrain © Esri',
        },
      },
      layers: [
        { id: 'basemap-satellite', type: 'raster', source: 'satellite' },
        { id: 'basemap-osm', type: 'raster', source: 'osm', layout: { visibility: 'none' } },
        { id: 'basemap-terrain', type: 'raster', source: 'terrain', layout: { visibility: 'none' } },
      ],
    },
  })
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
  landPopup = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false,
    maxWidth: '16rem',
    className: 'record-popup',
    anchor: 'bottom',
    offset: 12,
  })
  landPopup.on('open', () => {
    const el = landPopup?.getElement()
    if (!el || el.dataset.bound) return
    el.dataset.bound = '1'
    el.addEventListener('mouseenter', () => { overLandPopup = true })
    el.addEventListener('mouseleave', () => {
      overLandPopup = false
      hideLandPopupSoon()
    })
  })
  map.on('load', () => {
    mapLive = true
    const drawOrder = [
      ...registry.layers.filter(layer => isLandSource(layer.sourceLayer)),
      ...registry.layers.filter(layer => !isLandSource(layer.sourceLayer)),
    ]
    for (const layer of drawOrder) {
      if (!layerPublished(layer)) continue
      const fixtureLayer = fixtureParcel() && layer.id === 'ut-parcels'
      if (fixtureLayer) {
        map.addSource(`src-${layer.id}`, {
          type: 'geojson',
          data: '/data/fixtures/parcel.geojson',
          promoteId: 'gid',
        })
      } else if (layer.kind === 'vector' && layer.tilePath && layer.sourceLayer) {
        // Land archives already encode gid as the feature id and omit the gid property,
        // so promoting a missing gid would wipe the id and break hover. Parcel tiles
        // keep gid as a property (and tippecanoe may not have used it as the feature
        // id when the values were strings), so promote it here.
        const promoteId = isPouLayer(layer.id)
          ? { pou: 'gid' }
          : layer.sourceLayer === 'parcels'
            ? 'gid'
            : undefined
        map.addSource(`src-${layer.id}`, {
          type: 'vector',
          url: tileUrl(layer.tilePath),
          ...(promoteId ? { promoteId } : {}),
        })
      } else if (layer.kind === 'geojson' && layer.dataPath) {
        map.addSource(`src-${layer.id}`, { type: 'geojson', data: layer.dataPath })
      } else {
        continue
      }
      layer.styles.forEach((style, index) => {
        const paintId = `${layer.id}--${index}`
        paintOf.set(paintId, layer)
        const spec = {
          id: paintId,
          type: style.type,
          source: `src-${layer.id}`,
          paint: style.paint,
          layout: { visibility: layer.defaultOn ? 'visible' : 'none' },
          ...(style.minzoom != null ? { minzoom: style.minzoom } : {}),
          ...(style.maxzoom != null ? { maxzoom: style.maxzoom } : {}),
          ...(style.filter ? { filter: style.filter } : {}),
          ...(layer.sourceLayer && !(fixtureParcel() && layer.id === 'ut-parcels') ? { 'source-layer': layer.sourceLayer } : {}),
        }
        map.addLayer(spec as maplibregl.LayerSpecification)
      })
    }
    applyFilters()
    syncLayerVisibility()
    addLinkLayers()
    map.on('moveend', () => writeHash())
    map.on('idle', () => refreshLinkedPlaces())
    resolveMap()
    let hoverFrame = 0
    let hoverPoint: { x: number; y: number } | null = null
    let pointerInside = false
    map.on('mousemove', (event) => {
      pointerInside = true
      hoverPoint = event.point
      if (hoverFrame) return
      hoverFrame = requestAnimationFrame(() => {
        hoverFrame = 0
        const point = hoverPoint
        hoverPoint = null
        if (point && pointerInside) applyHover(point)
      })
    })
    map.on('mouseout', () => {
      pointerInside = false
      hoverPoint = null
      if (hoveredPou) setPouFlag(hoveredPou, 'hover', false)
      hoveredPou = null
      if (hoveredLand) setLandFlag(hoveredLand, 'hover', false)
      hoveredLand = null
      hideLandPopupSoon()
      map.getCanvas().style.cursor = ''
    })
  })
  map.on('click', (event) => {
    if (map.getLayer('events-points')) {
      const notices = map.queryRenderedFeatures(event.point, { layers: ['events-points'] })
      const noticeId = notices[0]?.properties?.id
      const notice = noticeId ? activityEvents.find(item => item.id === String(noticeId)) : undefined
      if (notice) {
        openActivity(notice)
        return
      }
    }
    const hit = pickFeature(event.point)
    if (!hit) {
      closeDetails()
      return
    }
    if (hit.layer.id === 'link-points') {
      const layer = waterLayer('pods')
      const anchor = geometryAnchor(hit.geometry)
      if (!layer || !anchor) return
      openDetails(layer, {
        wr: hit.properties?.wr,
        o: hit.properties?.o || undefined,
        lon: anchor.lon,
        lat: anchor.lat,
      }, { geometry: hit.geometry })
      return
    }
    const layer = paintOf.get(hit.layer.id)
    if (!layer) return
    if (isOutlineLayer(layer.id) && hit.properties.b != null) {
      const select = $('area') as HTMLSelectElement
      const value = String(hit.properties.b)
      if ([...select.options].some(option => option.value === value)) select.value = value
      applyFilters()
      fitBasin(basinNumber())
      writeHash()
      return
    }
    openDetails(layer, hit.properties as Record<string, unknown>, { geometry: hit.geometry, id: hit.id })
  })
}

async function loadIndex(prefix: string, basin: string): Promise<SearchHit[]> {
  const key = `${statePrefix()}:${prefix}${basin}`
  let pending = searchCache.get(key)
  if (!pending) {
    pending = fetch(dataFile('search', prefix, basin)).then(async (res) => res.ok ? await res.json() as SearchHit[] : [])
    searchCache.set(key, pending)
  }
  return pending
}

type SearchResult =
  | { kind: 'place'; name: string; lat: number; lon: number }
  | { kind: 'basin'; b: number; id?: string; name?: string }
  | { kind: 'record'; layerId: string; hit: SearchHit }

function renderResults(items: SearchResult[], note: string) {
  const host = $('search-results')
  host.replaceChildren()
  if (note) {
    const p = document.createElement('p')
    p.className = 'fine'
    p.textContent = note
    host.append(p)
  }
  for (const item of items.slice(0, 20)) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'search-hit'
    if (item.kind === 'place') {
      button.textContent = item.name
      button.addEventListener('click', () => {
        closeDetails()
        map.flyTo({ center: [item.lon, item.lat], zoom: 11 })
      })
    } else if (item.kind === 'basin') {
      const division = item.id?.startsWith('d')
      const prefix = division ? 'Division' : (activeState?.areaLabel || 'Area')
      const num = division ? item.id?.slice(1) : item.b
      button.textContent = item.name ? `${prefix} ${num} — ${item.name}` : `${prefix} ${num}`
      button.addEventListener('click', () => {
        const select = $('area') as HTMLSelectElement
        select.value = item.id || String(item.b)
        applyFilters()
        fitBasin(item.b)
        writeHash()
      })
    } else {
      const layer = registry.layers.find(entry => entry.id === item.layerId)
      const who = layer?.names === 'hide' ? '' : (item.hit.o || '')
      const label = item.hit.wr || item.hit.id || 'Record'
      button.textContent = who ? `${label} — ${who}` : label
      button.addEventListener('click', () => {
        map.flyTo({ center: [item.hit.lon, item.hit.lat], zoom: 13 })
        if (layer) openDetails(layer, { ...item.hit })
      })
    }
    host.append(button)
  }
  host.hidden = host.childElementCount === 0
}

async function runSearch(raw: string) {
  const query = raw.trim()
  if (query.length < 2) {
    $('search-results').hidden = true
    return
  }
  const parsed = parseWaterRight(query)
  const montana = !parsed ? areaKeyOfRight(query) : null
  if (parsed || (montana && /[A-Za-z]/.test(montana))) {
    const area = parsed ? parsed.basin : montana || ''
    const rows = await loadIndex('p', area)
    const needle = query.replace(/\s/g, '').toUpperCase()
    const hits = rows.filter(row => (row.wr || '').replace(/\s/g, '').toUpperCase() === needle)
    const podsId = waterLayer('pods')?.id || 'id-pods'
    renderResults(hits.map(hit => ({ kind: 'record', layerId: podsId, hit })), hits.length ? '' : 'No matching water right in the extract.')
    return
  }
  const needle = query.toLowerCase()
  const items: SearchResult[] = []
  for (const place of PLACES) {
    if (place.name.toLowerCase().includes(needle)) items.push({ kind: 'place', ...place })
  }
  for (const row of basinRows) {
    const name = (row.name || '').toLowerCase()
    if (String(row.b) === query || (row.id && row.id.toLowerCase() === query.toLowerCase()) || name.includes(needle)) {
      items.push({ kind: 'basin', b: row.b ?? row.div ?? 0, id: row.id || (row.b == null ? undefined : String(row.b)), name: row.name })
    }
  }
  const basin = basinNumber()
  const areaCode = selectedArea()
  const indexKey = basin != null ? String(basin) : areaCode?.kind === 'code' ? areaCode.code : null
  // Places and areas first, then owner records, so the list appears quickly.
  renderResults(items, '')
  const podsId = waterLayer('pods')?.id || 'id-pods'
  const wellsId = waterLayer('wells')?.id || 'id-wells'
  let truncated = false
  if (indexKey) {
    const [pods, wells] = await Promise.all([
      loadIndex('p', indexKey),
      waterLayer('wells') ? loadIndex('w', indexKey) : Promise.resolve([] as SearchHit[]),
    ])
    const podHits = pods.filter(row => ownerMatches(row.o || '', query) || (row.wr || '').toLowerCase().includes(needle))
    if (podHits.length) {
      truncated = podHits.length > OWNER_SEARCH_CAP
      for (const hit of podHits.slice(0, OWNER_SEARCH_CAP)) items.push({ kind: 'record', layerId: podsId, hit })
    } else {
      const wellHits = wells.filter(row => ownerMatches(row.o || '', query) || (row.id || '').includes(query))
      truncated = wellHits.length > OWNER_SEARCH_CAP
      for (const hit of wellHits.slice(0, OWNER_SEARCH_CAP)) items.push({ kind: 'record', layerId: wellsId, hit })
    }
  } else {
    const loadShard = (path: string): Promise<OwnerSearchHit[]> => {
      let pending = ownerShardCache.get(path)
      if (!pending) {
        pending = fetch(path).then(async res => res.ok ? await res.json() as OwnerSearchHit[] : [])
        ownerShardCache.set(path, pending)
      }
      return pending
    }
    let found = await searchOwnersStatewide(statePrefix(), query, loadShard, 'p')
    let layerId = podsId
    if (!found.hits.length && waterLayer('wells')) {
      found = await searchOwnersStatewide(statePrefix(), query, loadShard, 'w')
      layerId = wellsId
    }
    truncated = found.truncated
    for (const hit of found.hits) items.push({ kind: 'record', layerId, hit })
  }
  const hasRecord = items.some(item => item.kind === 'record')
  const note = truncated
    ? 'Showing the first matches. Choose a basin to see every owner match in that basin.'
    : hasRecord || items.length
      ? ''
      : indexKey == null
        ? 'No matching record in this state.'
        : `No matching record in this ${(activeState?.areaLabel || 'area').toLowerCase()}.`
  renderResults(items, note)
}

async function restoreSelection(sel: string) {
  const splitAt = sel.indexOf(':')
  if (splitAt < 0) return
  const layerId = sel.slice(0, splitAt)
  const key = sel.slice(splitAt + 1)
  const layer = registry.layers.find(item => item.id === layerId)
  if (!layer || !key) return
  if (layer.id.endsWith('-wells')) {
    const slash = key.indexOf('/')
    const basin = slash < 0 ? '0' : key.slice(0, slash)
    const id = slash < 0 ? key : key.slice(slash + 1)
    const rows = await loadIndex('w', basin)
    const hit = rows.find(row => row.id === id)
    if (hit) openDetails(layer, { ...hit })
    return
  }
  if (statePrefix() === 'id') {
    const parsed = parseWaterRight(key)
    if (!parsed) return
    const rows = await loadIndex('p', parsed.basin)
    const needle = key.replace(/\s/g, '').toUpperCase()
    const hit = rows.find(row => (row.wr || '').replace(/\s/g, '').toUpperCase() === needle)
    if (hit) openDetails(layer, { ...hit })
    return
  }
  const area = basinNumber()
  if (area == null) return
  const rows = await loadIndex('p', String(area))
  const needle = key.replace(/\s/g, '').toUpperCase()
  const hit = rows.find(row => (row.wr || '').replace(/\s/g, '').toUpperCase() === needle)
  if (hit) openDetails(layer, { ...hit })
}

async function applyShare(state: ShareState) {
  suppressHash = true
  try {
    if (state.base) setBasemap(state.base)
    const requested = state.state ? stateById(catalog, state.state) : undefined
    if (requested && requested.id !== activeState?.id) {
      ($('state') as HTMLSelectElement).value = requested.id
      activeState = requested
      await loadAreas()
      renderToggles()
    }
    if (state.layers) {
      const on = new Set(state.layers)
      for (const input of document.querySelectorAll<HTMLInputElement>('input[data-layer]')) {
        const id = input.dataset.layer || ''
        const visible = on.has(id)
        input.checked = visible
        for (const [paintId, owner] of paintOf) {
          if (owner.id !== id) continue
          map.setLayoutProperty(paintId, 'visibility', visible ? 'visible' : 'none')
        }
      }
      syncLayerVisibility()
    }
    if (state.basin) {
      const select = $('area') as HTMLSelectElement
      if ([...select.options].some(option => option.value === state.basin)) select.value = state.basin
      applyFilters()
    }
    if (state.lat != null && state.lng != null) {
      map.jumpTo({ center: [state.lng, state.lat], zoom: state.z ?? 6 })
    } else {
      fitBasin(basinNumber())
    }
    if (state.sel) await restoreSelection(state.sel)
  } finally {
    suppressHash = false
    writeHash()
  }
}

function renderAccounting(districts: AcctDistrict[]) {
  const host = $('acct-body')
  host.replaceChildren()
  const select = document.createElement('select')
  select.id = 'acct-district'
  const blank = document.createElement('option')
  blank.value = ''
  blank.textContent = 'Choose a district'
  select.append(blank)
  for (const dist of districts) {
    const option = document.createElement('option')
    option.value = dist.id
    option.textContent = `${dist.id} — ${dist.name}`
    select.append(option)
  }
  const out = document.createElement('div')
  select.addEventListener('change', () => {
    out.replaceChildren()
    const dist = districts.find(item => item.id === select.value)
    if (!dist) return
    const page = document.createElement('a')
    page.href = dist.page
    page.target = '_blank'
    page.rel = 'noopener noreferrer'
    page.textContent = 'District accounting page'
    out.append(page)
    if (dist.workbook?.latest) {
      const p = document.createElement('p')
      const latest = dist.workbook.latest
      p.textContent =
        `Storage workbook ${dist.workbook.season.start} to ${dist.workbook.season.end}. ` +
        `Latest published day ${latest.date || '—'}: decree date ${latest.decreeDate || '—'}, ` +
        `percent filled ${latest.percentFilled ?? '—'}, inflow ${latest.inflowCfs ?? '—'} cfs. ` +
        dist.workbook.note
      out.append(p)
    } else {
      const p = document.createElement('p')
      p.textContent = 'No storage workbook was reachable for this district.'
      out.append(p)
    }
    const files = document.createElement('ul')
    for (const file of dist.files) {
      const li = document.createElement('li')
      if (file.available) {
        const a = document.createElement('a')
        a.href = file.url
        a.target = '_blank'
        a.rel = 'noopener noreferrer'
        a.textContent = file.title
        li.append(a)
      } else {
        li.textContent = `${file.title} (HTTP ${file.status ?? '—'})`
      }
      files.append(li)
    }
    out.append(files)
    const hist = document.createElement('p')
    hist.textContent = `Measured history, irrigation year ${dist.history.year}: ${dist.history.sites} sites. ${dist.history.note}`
    out.append(hist)
    void fetch(dist.history.path).then(async (res) => {
      if (!res.ok) return
      const data = await res.json() as { sites?: Record<string, { name: string; days: Array<[string, number | null]> }> }
      const sites = Object.entries(data.sites || {}).slice(0, 8)
      if (!sites.length) return
      const list = document.createElement('ul')
      for (const [id, site] of sites) {
        const last = site.days[site.days.length - 1]
        const li = document.createElement('li')
        li.textContent = last
          ? `${site.name} (${id}): ${last[1] ?? '—'} cfs on ${last[0]}`
          : `${site.name} (${id})`
        list.append(li)
      }
      out.append(list)
    })
  })
  host.append(select, out)
}

async function loadAccounting() {
  try {
    const res = await fetch('/data/accounting/index.json')
    if (!res.ok) {
      $('acct-body').textContent = 'Accounting extract is not available.'
      return
    }
    const data = await res.json() as { districts: AcctDistrict[]; note?: string }
    renderAccounting(data.districts)
  } catch {
    $('acct-body').textContent = 'Accounting extract is not available.'
  }
}

async function showGage() {
  const site = (document.getElementById('gage-site') as HTMLInputElement).value.trim()
  const out = $('gage-out')
  out.replaceChildren()
  if (!/^\d{7,}$/.test(site)) {
    out.textContent = 'Enter a USGS site number.'
    return
  }
  const layer = registry.layers.find(item => item.id === 'usgs-daily')
  try {
    const year = new Date().getFullYear()
    const [latest, days] = await Promise.all([
      fetchInstantaneousCfs(site).catch(() => null),
      fetchDailyYear(site, year).catch(() => []),
    ])
    const p = document.createElement('p')
    if (latest) {
      p.textContent = `Latest ${latest.cfs} cfs at ${latest.dateTime}${latest.qualifiers ? ` (${latest.qualifiers})` : ''}.`
    } else {
      p.textContent = 'No latest continuous discharge value.'
    }
    out.append(p)
    const recent = days.slice(-5)
    if (recent.length) {
      const list = document.createElement('ul')
      for (const day of recent) {
        const li = document.createElement('li')
        li.textContent = `${day.date}: ${day.cfs} cfs`
        list.append(li)
      }
      out.append(list)
    }
    if (layer) {
      const href = officialRecordUrl(layer.officialRecord, { id: site })
      if (href) {
        const link = document.createElement('a')
        link.href = href
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.textContent = 'Official record'
        out.append(link)
      }
      const cite = document.createElement('p')
      cite.textContent = `${layer.attribution}. ${layer.disclaimer}`
      out.append(cite)
    }
  } catch (error) {
    out.textContent = error instanceof Error ? error.message : 'USGS request failed.'
  }
}

function supportAddressOk(label: string, address: string): boolean {
  if (label === 'EVM') return /^0x[a-fA-F0-9]{40}$/.test(address)
  if (label === 'Solana') return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)
  if (label === 'Bitcoin') return /^bc1[ac-hj-np-z02-9]{25,87}$/.test(address)
  return false
}

async function loadSupport() {
  const host = $('support-body')
  try {
    const res = await fetch('/data/support.json')
    if (!res.ok) throw new Error('missing')
    const data = await res.json() as { addresses?: Array<{ label?: string; note?: string; address?: string }> }
    const rows = (data.addresses || []).filter(row => row.label && row.address && supportAddressOk(row.label, row.address))
    if (!rows.length) throw new Error('missing')
    host.replaceChildren()
    for (const row of rows) {
      const block = document.createElement('section')
      block.className = 'support-row'
      const title = document.createElement('h2')
      title.textContent = row.label || ''
      block.append(title)
      if (row.note) {
        const note = document.createElement('p')
        note.className = 'support-note'
        note.textContent = row.note
        block.append(note)
      }
      const code = document.createElement('code')
      code.textContent = row.address || ''
      const copyWrap = document.createElement('span')
      copyWrap.className = 'copy'
      const copy = document.createElement('button')
      copy.type = 'button'
      copy.className = 'header-btn'
      copy.textContent = 'Copy address'
      const tip = document.createElement('span')
      tip.className = 'tip'
      tip.setAttribute('role', 'status')
      const address = row.address || ''
      copy.addEventListener('click', () => { void copyText(copy, address) })
      copyWrap.append(copy, tip)
      block.append(code, copyWrap)
      host.append(block)
    }
    const warning = document.createElement('p')
    warning.className = 'support-warning'
    warning.textContent = 'Send each coin only on its listed network.'
    host.append(warning)
  } catch {
    host.textContent = 'Payment address is not configured.'
  }
}

function appendWatch(host: HTMLElement, label: string, path: string) {
  const wrap = document.createElement('span')
  wrap.className = 'copy'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'header-btn'
  button.textContent = label
  const tip = document.createElement('span')
  tip.className = 'tip'
  tip.setAttribute('role', 'status')
  const url = new URL(path, location.origin).href
  button.addEventListener('click', () => { void copyText(button, url) })
  wrap.append(button, tip)
  host.append(wrap)
}

function visibleActivity(type = activityType): ActivityEvent[] {
  const days = Number((document.getElementById('activity-days') as HTMLSelectElement | null)?.value) || 90
  const basin = (document.getElementById('area') as HTMLSelectElement | null)?.value || ''
  return filterEvents(activityEvents, {
    days,
    type: type || undefined,
    basin: basin || undefined,
    today: new Date().toISOString().slice(0, 10),
  })
}

function syncActivityLayer() {
  if (!map?.isStyleLoaded()) return
  const features = visibleActivity()
    .filter(event => event.lat != null && event.lon != null)
    .map(event => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [event.lon as number, event.lat as number] },
      properties: { id: event.id },
    }))
  const data = { type: 'FeatureCollection' as const, features }
  const source = map.getSource('events') as maplibregl.GeoJSONSource | undefined
  if (source) source.setData(data)
  else {
    map.addSource('events', { type: 'geojson', data })
    map.addLayer({
      id: 'events-points',
      type: 'circle',
      source: 'events',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 3, 12, 5],
        'circle-color': '#c2410c',
        'circle-opacity': 0.95,
        'circle-stroke-width': 1.25,
        'circle-stroke-color': '#ffffff',
      },
    })
  }
  raisePointLayers()
}

function renderActivity() {
  const panel = document.getElementById('activity-panel')
  if (!panel || panel.hidden) return
  const untyped = visibleActivity('')
  const chips = $('activity-chips')
  chips.replaceChildren()
  const counts = new Map<string, number>()
  for (const event of untyped) counts.set(event.type, (counts.get(event.type) || 0) + 1)
  const addChip = (type: string, label: string, count: number) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'chip'
    button.setAttribute('aria-pressed', activityType === type ? 'true' : 'false')
    button.textContent = `${label} ${count}`
    button.addEventListener('click', () => {
      activityType = type
      renderActivity()
    })
    chips.append(button)
  }
  addChip('', 'All', untyped.length)
  for (const type of EVENT_TYPES) {
    const count = counts.get(type) || 0
    if (count) addChip(type, eventTypeLabel(type), count)
  }
  const rows = visibleActivity()
  const host = $('activity-list')
  host.replaceChildren()
  for (const event of rows) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'search-hit'
    const deadline = protestDate(event)
    button.textContent = deadline
      ? `${event.filed} · protest ${deadline} · ${event.record_id}`
      : `${event.filed} · ${eventTypeLabel(event.type)} · ${event.record_id}`
    button.addEventListener('click', () => openActivity(event))
    host.append(button)
  }
  $('activity-none').hidden = rows.length > 0
  const basin = (document.getElementById('area') as HTMLSelectElement | null)?.value || ''
  const watch = $('watch-basin') as HTMLButtonElement
  watch.textContent = 'Watch'
  watch.onclick = () => { void copyText(watch, new URL(basinFeedPath(basin), location.origin).href) }
  syncActivityLayer()
}

function openActivity(event: ActivityEvent) {
  if (selectedPou) setPouFlag(selectedPou, 'selected', false)
  selectedPou = null
  selection = null
  clearLinks()
  $('details-heading').textContent = 'Recent activity'
  const host = $('details-content')
  host.replaceChildren()
  const deadline = protestDate(event)
  const fields: Array<[string, string]> = [
    ['Type', eventTypeLabel(event.type)],
    ['Record', event.record_id],
    [activeState?.areaLabel || 'Area', event.basin],
    [event.type === 'new_application' ? 'Application date' : 'Filed', event.filed],
  ]
  if (deadline) fields.push(['Protest deadline', deadline])
  fields.push(['Status', event.status], ['Summary', event.summary])
  for (const [label, value] of fields) {
    const row = document.createElement('p')
    const strong = document.createElement('strong')
    strong.textContent = `${label}: `
    row.append(strong, document.createTextNode(value))
    host.append(row)
  }
  if (event.example) {
    const note = document.createElement('p')
    note.className = 'fine'
    note.textContent = 'Example notice, not an agency record.'
    host.append(note)
  }
  const source = document.createElement('a')
  source.href = event.source_url
  source.target = '_blank'
  source.rel = 'noopener noreferrer'
  source.textContent = 'Source notice'
  host.append(source)
  if (event.record_kind === 'right') {
    const pods = registry.layers.find(layer => layer.id === 'id-pods')
    const href = pods ? officialRecordUrl(pods.officialRecord, { wr: event.record_id }) : null
    if (href) {
      const official = document.createElement('a')
      official.href = href
      official.target = '_blank'
      official.rel = 'noopener noreferrer'
      official.textContent = 'Official record'
      host.append(official)
    }
  }
  appendWatch(host, 'Watch this right', rightFeedPath(event.record_id))
  $('details').classList.add('open')
  writeHash()
  if (event.lat != null && event.lon != null) {
    map.flyTo({ center: [event.lon, event.lat], zoom: Math.max(map.getZoom(), 12) })
  }
}

async function loadActivity() {
  try {
    const indexRes = await fetch('/data/events/index.json')
    if (!indexRes.ok) return
    const index = await indexRes.json() as { count?: number; example?: boolean; log?: string }
    if (!index.count) return
    const logRes = await fetch(index.log || '/data/events/all.jsonl')
    if (!logRes.ok) return
    activityEvents = parseEventLog(await logRes.text())
    if (!activityEvents.length) return
    activityExample = Boolean(index.example)
    $('activity-example').hidden = !activityExample
    $('activity-panel').hidden = false
    renderActivity()
  } catch {
    /* no catalog means the section stays hidden */
  }
}

function wire() {
  $('about-btn').addEventListener('click', () => {
    const dialog = $('about-dialog') as HTMLDialogElement
    dialog.showModal()
    dialog.scrollTop = 0
    $('about-title').focus()
  })
  $('copy-view').addEventListener('click', () => {
    writeHash()
    void copyText($('copy-view') as HTMLButtonElement, location.href)
  })
  $('support-btn').addEventListener('click', () => {
    ($('support-dialog') as HTMLDialogElement).showModal()
    void loadSupport()
  })
  $('close-details').addEventListener('click', closeDetails)
  $('sheet-handle').addEventListener('click', () => {
    const open = document.body.classList.toggle('sheet-expanded')
    const narrow = window.matchMedia('(max-width: 768px)').matches
    document.body.classList.toggle('sheet-collapsed', narrow && !open)
    $('sheet-handle').setAttribute('aria-expanded', open ? 'true' : 'false')
  })
  document.querySelectorAll<HTMLButtonElement>('[data-basemap]').forEach(button => {
    button.addEventListener('click', () => {
      setBasemap(button.dataset.basemap || 'satellite')
      writeHash()
    })
  })
  $('state').addEventListener('change', () => {
    closeDetails()
    activeState = stateById(catalog, selectedStateId()) || activeState
    void loadAreas().then(() => {
      renderToggles()
      applyFilters()
      fitState(900)
      renderActivity()
      writeHash()
    })
  })
  $('area').addEventListener('change', () => {
    applyFilters()
    fitBasin(basinNumber())
    renderActivity()
    writeHash()
  })
  $('imagery-year').addEventListener('input', () => {
    const slider = $('imagery-year') as HTMLInputElement
    slider.style.setProperty('--attr-min', slider.min)
    slider.style.setProperty('--attr-max', slider.max)
    slider.style.setProperty('--control-value', slider.value)
    applyImageryYear()
  })
  for (const id of ['filter-gw', 'filter-sw', 'year-min', 'year-max']) {
    $(id).addEventListener('change', applyFilters)
  }
  let timer = 0
  $('q').addEventListener('input', () => {
    window.clearTimeout(timer)
    const value = (document.getElementById('q') as HTMLInputElement).value
    timer = window.setTimeout(() => { void runSearch(value) }, 200)
  })
  $('gage-go').addEventListener('click', () => { void showGage() })
  $('activity-days').addEventListener('change', renderActivity)
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
    landPopup?.remove()
    closeDetails()
  })
  syncSheet()
  if (fixtureParcel() && window.matchMedia('(max-width: 768px)').matches) {
    document.body.classList.add('sheet-expanded')
    document.body.classList.remove('sheet-collapsed')
    $('sheet-handle').setAttribute('aria-expanded', 'true')
  }
  window.addEventListener('resize', syncSheet)
  window.addEventListener('hashchange', () => { void applyShare(parseShare(location.hash)) })
}

async function openFixtureParcel() {
  if (!fixtureParcel()) return
  const layer = registry.layers.find(item => item.id === 'ut-parcels')
  if (!layer) return
  const res = await fetch('/data/fixtures/parcel.geojson')
  if (!res.ok) return
  const data = await res.json() as { features?: Array<{ properties?: Record<string, unknown>; geometry?: maplibregl.GeoJSONFeature['geometry'] }> }
  const feature = data.features?.[0]
  const props = feature?.properties
  if (!props) return
  const lon = -111.888
  const lat = 40.777
  const narrow = window.matchMedia('(max-width: 768px)').matches
  map.jumpTo({
    center: [lon, lat],
    zoom: 15,
    padding: narrow
      ? { top: 64, bottom: Math.round(window.innerHeight * 0.62) }
      : { top: 24, bottom: 24, left: 300, right: 360 },
  })
  if (!narrow) openDetails(layer, props, { geometry: feature?.geometry || null })
  showLandPopup([lon, lat], layer, props)
}

async function main() {
  const [layersRes, statesRes] = await Promise.all([
    fetch('/data/layers.json'),
    fetch('/data/states.json'),
  ])
  registry = await layersRes.json() as Registry
  catalog = parseCatalog(await statesRes.json())
  renderShell(registry)
  fillStates()
  if (fixtureParcel()) {
    const utah = stateById(catalog, 'UT')
    if (utah) {
      activeState = utah
      ;($('state') as HTMLSelectElement).value = 'UT'
    }
  }
  renderToggles()
  renderAbout()
  wire()
  buildMap()
  await loadAreas()
  await mapReady
  void loadImageryYears()
  await applyShare(parseShare(location.hash))
  await openFixtureParcel()
  await loadActivity()
  await loadAccounting()
}

void main()
