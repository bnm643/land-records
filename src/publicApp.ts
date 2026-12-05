import './style.css'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Protocol } from 'pmtiles'
import type { FilterSpecification, Map as MlMap } from 'maplibre-gl'
import { fetchDailyYear, fetchInstantaneousCfs } from './usgs'
import { basinFeedPath, eventTypeLabel, EVENT_TYPES, filterEvents, parseEventLog, rightFeedPath, type ActivityEvent } from './events'
import { PLACES } from './places'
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
  tilePath: string | null
  dataPath: string | null
  sourceLayer: string | null
  count: number | null
  bytes: number | null
  defaultOn: boolean
  legend: LegendSwatch[]
  styles: LayerStyle[]
}
interface Registry {
  name: string
  tagline: string
  disclaimer: string
  namePolicy: Array<{ state: string; names: string; terms: string }>
  layers: RegistryLayer[]
}
interface BasinRow { b: number; name?: string; pods?: number; pou?: number; wells?: number }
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

const IDAHO: maplibregl.LngLatBoundsLike = [[-117.24, 41.99], [-111.04, 49.0]]
const FIELD_LABELS: Record<string, string> = {
  wr: 'Water right',
  wrs: 'Water rights',
  n: 'Rights on this place',
  id: 'Well',
  o: 'Owner',
  y: 'Year',
  src: 'Source',
  st: 'Status',
  cfs: 'Max diversion (cfs)',
  dv: 'Diversion type',
  u: 'Use',
  d: 'District code',
  b: 'Basin',
  ac: 'Acres',
  use: 'Well use',
  dep: 'Depth (ft)',
  swl: 'Static water level at construction (ft)',
  gpm: 'Production',
  cty: 'County',
}

maplibregl.setWorkerUrl(maplibreWorkerUrl)
const protocol = new Protocol()
maplibregl.addProtocol('pmtiles', protocol.tile)

const searchCache = new Map<string, Promise<SearchHit[]>>()
let registry: Registry
let map: MlMap
let paintOf = new Map<string, RegistryLayer>()
let hoveredPou: string | null = null
let selectedPou: string | null = null
let selection: { layer: string; key: string } | null = null
let basinRows: BasinRow[] = []
let activityEvents: ActivityEvent[] = []
let activityExample = false
let suppressHash = false
let resolveMap: () => void = () => {}
let mapReady: Promise<void> = Promise.resolve()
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

function basinNumber(): number | null {
  const value = (document.getElementById('basin') as HTMLSelectElement).value
  if (!value) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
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
  if (layer.id === 'id-wells') {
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
  const basin = (document.getElementById('basin') as HTMLSelectElement | null)?.value || ''
  const hash = serializeShare({
    lat: center.lat,
    lng: center.lng,
    z: map.getZoom(),
    base: currentBasemap(),
    layers,
    basin: basin || undefined,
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
  })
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
        <button type="button" id="about-btn" class="header-btn">About</button>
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
          <p class="site-disclaimer">${reg.disclaimer}</p>
          <search>
            <label for="q">Search records</label>
            <input id="q" type="search" placeholder="Water right, owner, basin, or place" autocomplete="off" />
          </search>
          <div id="search-results" hidden></div>
          <label for="basin">Basin</label>
          <select id="basin"><option value="">All Idaho</option></select>
          <p class="fine">Basin number is the statewide filter. District codes are shown as published.</p>
          <div id="activity-panel" hidden>
            <h2>Recent activity</h2>
            <p id="activity-example" class="fine" hidden>Example notices, not agency records.</p>
            <label for="activity-days">Window</label>
            <select id="activity-days">
              <option value="30">30 days</option>
              <option value="90" selected>90 days</option>
              <option value="365">365 days</option>
            </select>
            <label for="activity-type">Type</label>
            <select id="activity-type"><option value="">All types</option></select>
            <label for="activity-basin">Activity basin</label>
            <select id="activity-basin"><option value="">All basins</option></select>
            <div id="activity-list"></div>
            <p id="activity-none" class="fine" hidden>No notices in this window.</p>
            <span class="copy">
              <button type="button" id="watch-basin" class="header-btn">Watch this basin</button>
              <span class="tip" role="status"></span>
            </span>
            <p id="watch-basin-url" class="fine"></p>
          </div>
          <h2>Layers</h2>
          <div id="layer-toggles"></div>
          <details>
            <summary>Filters</summary>
            <label><input type="checkbox" id="filter-gw" checked /> Groundwater</label>
            <label><input type="checkbox" id="filter-sw" checked /> Surface</label>
            <label>Years <input id="year-min" type="number" value="1800" min="1800" max="2100" /> – <input id="year-max" type="number" value="2026" min="1800" max="2100" /></label>
          </details>
          <h2>Basemap</h2>
          <div class="flex gap-1" id="basemap-switcher">
            <button type="button" class="basemap-btn" data-basemap="streets">Streets</button>
            <button type="button" class="basemap-btn active" data-basemap="satellite">Satellite</button>
            <button type="button" class="basemap-btn" data-basemap="terrain">Terrain</button>
          </div>
          <details id="acct-panel">
            <summary>Published accounting</summary>
            <div id="acct-body" class="fine">Loading…</div>
          </details>
          <details id="gage-panel">
            <summary>USGS streamflow</summary>
            <label for="gage-site">Site number</label>
            <input id="gage-site" type="text" inputmode="numeric" autocomplete="off" />
            <button type="button" id="gage-go" class="header-btn">Show recent daily mean</button>
            <div id="gage-out" class="fine"></div>
          </details>
          <h2>Legend</h2>
          <div id="legend"></div>
          <p id="as-of" class="fine"></p>
        </section>
      </aside>
      <div id="map-wrap">
        <div id="map"></div>
        <p class="record-notice">${reg.disclaimer}</p>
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
      <h1 id="about-title">About</h1>
      <p>${reg.disclaimer}</p>
      <div id="about-layers"></div>
      <form method="dialog"><button type="submit" class="header-btn" autofocus>Close</button></form>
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

function renderToggles() {
  const host = $('layer-toggles')
  host.replaceChildren()
  for (const layer of registry.layers) {
    if (layer.kind === 'table' || layer.kind === 'live') continue
    const row = document.createElement('label')
    row.className = 'layer-item'
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.checked = layer.defaultOn
    input.dataset.layer = layer.id
    input.addEventListener('change', () => {
      for (const [paintId, owner] of paintOf) {
        if (owner.id !== layer.id) continue
        map.setLayoutProperty(paintId, 'visibility', input.checked ? 'visible' : 'none')
      }
      renderLegend()
      writeHash()
    })
    const count = layer.count == null ? '' : ` (${layer.count.toLocaleString('en-US')})`
    row.append(input, document.createTextNode(` ${layer.title}${count}`))
    host.append(row)
  }
}

function renderLegend() {
  const host = $('legend')
  host.replaceChildren()
  for (const layer of registry.layers) {
    const toggle = document.querySelector<HTMLInputElement>(`input[data-layer="${layer.id}"]`)
    if (toggle && !toggle.checked) continue
    for (const swatch of layer.legend) {
      const row = document.createElement('div')
      row.className = 'legend-row'
      const mark = document.createElement('span')
      const shape = swatch.shape || 'circle'
      mark.className = `legend-swatch ${shape}${swatch.small ? ' small' : ''}`
      mark.style.setProperty('--swatch', swatch.color)
      if (swatch.stroke) mark.style.setProperty('--swatch-stroke', swatch.stroke)
      if (shape === 'square') {
        const mix = Math.round((swatch.opacity ?? 0.35) * 100)
        mark.style.background = `color-mix(in srgb, ${swatch.color} ${mix}%, transparent)`
      }
      row.append(mark, document.createTextNode(swatch.label))
      host.append(row)
    }
  }
  appendActivityLegend()
}

function renderAbout() {
  const host = $('about-layers')
  host.replaceChildren()
  const policy = document.createElement('p')
  policy.className = 'fine'
  const idaho = registry.namePolicy.find(row => row.state === 'ID')
  policy.textContent = idaho
    ? `Owner and right-holder names are shown where the state's terms allow it. ${idaho.terms}`
    : 'Owner and right-holder names are shown where the state’s terms allow it.'
  host.append(policy)
  for (const layer of registry.layers) {
    const block = document.createElement('section')
    const title = document.createElement('h2')
    title.textContent = layer.title
    const body = document.createElement('p')
    body.className = 'fine'
    const when = layer.fetched ? ` Fetched ${layer.fetched}.` : ''
    const count = layer.count == null ? '' : ` ${layer.count.toLocaleString('en-US')} records.`
    body.textContent = `${layer.attribution}. ${layer.license} ${layer.disclaimer}${count}${when} ${layer.names === 'hide' ? layer.namesNote : ''}`
    const link = document.createElement('a')
    link.href = layer.sourceUrl
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.textContent = 'Agency source'
    block.append(title, body, link)
    host.append(block)
  }
}

async function loadBasins() {
  const select = $('basin') as HTMLSelectElement
  try {
    const res = await fetch('/data/basins.json')
    if (!res.ok) return
    const data = await res.json() as { basins: BasinRow[]; fetched?: string }
    basinRows = data.basins
    const asOf = $('as-of')
    if (data.fetched) asOf.textContent = `Idaho layers fetched ${data.fetched}.`
    for (const row of data.basins) {
      const option = document.createElement('option')
      option.value = String(row.b)
      option.textContent = row.name ? `${row.b} — ${row.name}` : String(row.b)
      select.append(option)
    }
  } catch {
    /* statewide view still works without the list */
  }
}

function applyFilters() {
  const basin = basinNumber()
  const gw = (document.getElementById('filter-gw') as HTMLInputElement).checked
  const sw = (document.getElementById('filter-sw') as HTMLInputElement).checked
  const minY = Number((document.getElementById('year-min') as HTMLInputElement).value)
  const maxY = Number((document.getElementById('year-max') as HTMLInputElement).value)
  for (const [paintId, layer] of paintOf) {
    const parts: FilterSpecification[] = []
    const style = layer.styles.find((_item, index) => paintId.endsWith(`--${index}`))
    if (style?.filter) parts.push(style.filter)
    if (basin != null) parts.push(['==', ['get', 'b'], basin])
    if ((layer.id === 'id-pods' || layer.id === 'id-pou') && Number.isFinite(minY) && Number.isFinite(maxY)) {
      parts.push(['any', ['!', ['has', 'y']], ['all', ['>=', ['get', 'y'], minY], ['<=', ['get', 'y'], maxY]]])
    }
    if (layer.id === 'id-pods') {
      const ground: FilterSpecification = ['>=', ['index-of', 'GROUND', ['upcase', ['to-string', ['coalesce', ['get', 'src'], '']]]], 0]
      if (gw && !sw) parts.push(ground)
      if (!gw && sw) parts.push(['!', ground])
      if (!gw && !sw) parts.push(['==', ['literal', 1], 0])
    }
    const filter = (parts.length ? ['all', ...parts] : null) as FilterSpecification | null
    map.setFilter(paintId, filter)
  }
}

function fitBasin(basin: number | null) {
  if (basin == null) {
    map.fitBounds(IDAHO, { padding: 24, duration: 0 })
    return
  }
  const features = map.querySourceFeatures('src-id-basins', { filter: ['==', ['get', 'b'], basin] })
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

function setPouFlag(id: string | null, key: 'hover' | 'selected', on: boolean) {
  if (!id || !map.getSource('src-id-pou')) return
  map.setFeatureState({ source: 'src-id-pou', sourceLayer: 'pou', id }, { [key]: on })
}

function smallestPou(features: maplibregl.MapGeoJSONFeature[]): maplibregl.MapGeoJSONFeature | null {
  let best: maplibregl.MapGeoJSONFeature | null = null
  let bestArea = Infinity
  for (const feature of features) {
    if (paintOf.get(feature.layer.id)?.id !== 'id-pou') continue
    const raw = feature.properties?.a
    const area = raw == null || raw === '' || !Number.isFinite(Number(raw)) ? Number.POSITIVE_INFINITY : Number(raw)
    if (area < bestArea) {
      best = feature
      bestArea = area
    }
  }
  return best
}

function openDetails(layer: RegistryLayer, props: Record<string, unknown>) {
  const heading = $('details-heading')
  heading.textContent = layer.title
  const host = $('details-content')
  host.replaceChildren()
  const order = ['wr', 'n', 'wrs', 'id', 'o', 'y', 'st', 'src', 'cfs', 'dv', 'u', 'use', 'ac', 'dep', 'swl', 'gpm', 'cty', 'd', 'b']
  for (const key of order) {
    if (layer.names === 'hide' && key === 'o') continue
    if (key === 'wr' && props.wrs) continue
    if (key === 'n' && (props.n == null || Number(props.n) < 2)) continue
    const value = props[key]
    if (value == null || value === '') continue
    const row = document.createElement('p')
    const label = document.createElement('strong')
    label.textContent = `${FIELD_LABELS[key] || key}: `
    row.append(label, document.createTextNode(String(value)))
    host.append(row)
  }
  if (props.d != null && props.d !== '') {
    const note = document.createElement('p')
    note.className = 'fine'
    note.textContent = 'District code is shown as published.'
    host.append(note)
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
  cite.textContent = `${layer.attribution}. ${layer.disclaimer}`
  host.append(cite)
  $('details').classList.add('open')
  if (selectedPou) setPouFlag(selectedPou, 'selected', false)
  selectedPou = layer.id === 'id-pou' ? pouId(props) : null
  if (selectedPou) setPouFlag(selectedPou, 'selected', true)
  const key = selectionKey(layer, props)
  selection = key ? { layer: layer.id, key } : null
  writeHash()
}

function closeDetails() {
  $('details').classList.remove('open')
  if (selectedPou) setPouFlag(selectedPou, 'selected', false)
  selectedPou = null
  selection = null
  writeHash()
}

function buildMap() {
  mapReady = new Promise<void>(resolve => { resolveMap = resolve })
  map = new maplibregl.Map({
    container: 'map',
    bounds: IDAHO,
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
  map.on('load', () => {
    for (const layer of registry.layers) {
      if (layer.kind === 'vector' && layer.tilePath && layer.sourceLayer) {
        map.addSource(`src-${layer.id}`, {
          type: 'vector',
          url: tileUrl(layer.tilePath),
          ...(layer.id === 'id-pou' ? { promoteId: { pou: 'gid' } } : {}),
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
          ...(layer.sourceLayer ? { 'source-layer': layer.sourceLayer } : {}),
        }
        map.addLayer(spec as maplibregl.LayerSpecification)
      })
    }
    applyFilters()
    map.on('moveend', () => writeHash())
    resolveMap()
    const pouIds = [...paintOf.keys()].filter(id => paintOf.get(id)?.id === 'id-pou')
    map.on('mousemove', (event) => {
      if (!pouIds.length) return
      const hits = map.queryRenderedFeatures(event.point, { layers: pouIds })
      const next = pouId(smallestPou(hits)?.properties)
      if (next === hoveredPou) {
        map.getCanvas().style.cursor = next ? 'pointer' : ''
        return
      }
      if (hoveredPou) setPouFlag(hoveredPou, 'hover', false)
      hoveredPou = next
      if (hoveredPou) setPouFlag(hoveredPou, 'hover', true)
      map.getCanvas().style.cursor = hoveredPou ? 'pointer' : ''
    })
    map.on('mouseout', () => {
      if (hoveredPou) setPouFlag(hoveredPou, 'hover', false)
      hoveredPou = null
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
    const ids = [...paintOf.keys()]
    const hits = map.queryRenderedFeatures(event.point, { layers: ids })
    const point = hits.find(item => {
      const id = paintOf.get(item.layer.id)?.id
      return id === 'id-pods' || id === 'id-wells'
    })
    const hit = point ?? smallestPou(hits) ?? hits.find(item => paintOf.get(item.layer.id)?.id !== 'id-basins')
    if (!hit) {
      closeDetails()
      return
    }
    const layer = paintOf.get(hit.layer.id)
    if (!layer) return
    if (layer.id === 'id-basins' && hit.properties.b != null) {
      const select = $('basin') as HTMLSelectElement
      select.value = String(hit.properties.b)
      applyFilters()
      fitBasin(Number(hit.properties.b))
      writeHash()
      return
    }
    openDetails(layer, hit.properties as Record<string, unknown>)
  })
}

async function loadIndex(prefix: string, basin: string): Promise<SearchHit[]> {
  const key = `${prefix}${basin}`
  let pending = searchCache.get(key)
  if (!pending) {
    pending = fetch(`/data/search/${key}.json`).then(async (res) => res.ok ? await res.json() as SearchHit[] : [])
    searchCache.set(key, pending)
  }
  return pending
}

type SearchResult =
  | { kind: 'place'; name: string; lat: number; lon: number }
  | { kind: 'basin'; b: number; name?: string }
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
      button.textContent = item.name ? `Basin ${item.b} — ${item.name}` : `Basin ${item.b}`
      button.addEventListener('click', () => {
        const select = $('basin') as HTMLSelectElement
        select.value = String(item.b)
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
  if (parsed) {
    const rows = await loadIndex('p', parsed.basin)
    const needle = query.replace(/\s/g, '').toUpperCase()
    const hits = rows.filter(row => (row.wr || '').replace(/\s/g, '').toUpperCase() === needle)
    renderResults(hits.map(hit => ({ kind: 'record', layerId: 'id-pods', hit })), hits.length ? '' : 'No matching water right in the extract.')
    return
  }
  const needle = query.toLowerCase()
  const items: SearchResult[] = []
  for (const place of PLACES) {
    if (place.name.toLowerCase().includes(needle)) items.push({ kind: 'place', ...place })
  }
  for (const row of basinRows) {
    const name = (row.name || '').toLowerCase()
    if (String(row.b) === query || name.includes(needle)) items.push({ kind: 'basin', b: row.b, name: row.name })
  }
  const basin = basinNumber()
  if (basin != null) {
    const [pods, wells] = await Promise.all([loadIndex('p', String(basin)), loadIndex('w', String(basin))])
    const podHits = pods.filter(row => (row.o || '').toLowerCase().includes(needle) || (row.wr || '').toLowerCase().includes(needle))
    if (podHits.length) {
      for (const hit of podHits.slice(0, 12)) items.push({ kind: 'record', layerId: 'id-pods', hit })
    } else {
      const wellHits = wells.filter(row => (row.o || '').toLowerCase().includes(needle) || (row.id || '').includes(query))
      for (const hit of wellHits.slice(0, 12)) items.push({ kind: 'record', layerId: 'id-wells', hit })
    }
  }
  const note = items.length
    ? ''
    : basin == null
      ? 'Choose a basin to search by owner name. A water-right number, basin, or place searches the whole state.'
      : 'No matching record in this basin.'
  renderResults(items, note)
}

async function restoreSelection(sel: string) {
  const splitAt = sel.indexOf(':')
  if (splitAt < 0) return
  const layerId = sel.slice(0, splitAt)
  const key = sel.slice(splitAt + 1)
  const layer = registry.layers.find(item => item.id === layerId)
  if (!layer || !key) return
  if (layerId === 'id-wells') {
    const slash = key.indexOf('/')
    const basin = slash < 0 ? '0' : key.slice(0, slash)
    const id = slash < 0 ? key : key.slice(slash + 1)
    const rows = await loadIndex('w', basin)
    const hit = rows.find(row => row.id === id)
    if (hit) openDetails(layer, { ...hit })
    return
  }
  const parsed = parseWaterRight(key)
  if (!parsed) return
  const rows = await loadIndex('p', parsed.basin)
  const needle = key.replace(/\s/g, '').toUpperCase()
  const hit = rows.find(row => (row.wr || '').replace(/\s/g, '').toUpperCase() === needle)
  if (hit) openDetails(layer, { ...hit })
}

async function applyShare(state: ShareState) {
  suppressHash = true
  try {
    if (state.base) setBasemap(state.base)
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
      renderLegend()
    }
    if (state.basin) {
      const select = $('basin') as HTMLSelectElement
      if ([...select.options].some(option => option.value === state.basin)) select.value = state.basin
      applyFilters()
    }
    if (state.lat != null && state.lng != null) {
      map.jumpTo({ center: [state.lng, state.lat], zoom: state.z ?? 6 })
    } else {
      map.fitBounds(IDAHO, { padding: 24, duration: 0 })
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
  const note = document.createElement('p')
  note.className = 'fine'
  note.textContent = url
  wrap.append(button, tip)
  host.append(wrap, note)
}

function appendActivityLegend() {
  const panel = document.getElementById('activity-panel')
  if (!panel || panel.hidden) return
  const row = document.createElement('div')
  row.className = 'legend-row'
  const mark = document.createElement('span')
  mark.className = 'legend-swatch circle'
  mark.style.setProperty('--swatch', '#c2410c')
  mark.style.setProperty('--swatch-stroke', '#ffffff')
  row.append(mark, document.createTextNode('Recent activity'))
  $('legend').append(row)
}

function visibleActivity(): ActivityEvent[] {
  const days = Number((document.getElementById('activity-days') as HTMLSelectElement | null)?.value) || 90
  const type = (document.getElementById('activity-type') as HTMLSelectElement | null)?.value || ''
  const basin = (document.getElementById('activity-basin') as HTMLSelectElement | null)?.value || ''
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
  if (source) {
    source.setData(data)
    return
  }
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

function renderActivity() {
  const panel = document.getElementById('activity-panel')
  if (!panel || panel.hidden) return
  const rows = visibleActivity()
  const host = $('activity-list')
  host.replaceChildren()
  for (const event of rows) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'search-hit'
    button.textContent = `${event.filed} · ${eventTypeLabel(event.type)} · ${event.record_id}`
    button.addEventListener('click', () => openActivity(event))
    host.append(button)
  }
  $('activity-none').hidden = rows.length > 0
  const basin = ($('activity-basin') as HTMLSelectElement).value
  const path = basinFeedPath(basin)
  const watch = $('watch-basin') as HTMLButtonElement
  watch.textContent = basin ? 'Watch this basin' : 'Watch Idaho'
  $('watch-basin-url').textContent = new URL(path, location.origin).href
  watch.onclick = () => { void copyText(watch, new URL(path, location.origin).href) }
  syncActivityLayer()
  renderLegend()
}

function openActivity(event: ActivityEvent) {
  if (selectedPou) setPouFlag(selectedPou, 'selected', false)
  selectedPou = null
  selection = null
  $('details-heading').textContent = 'Recent activity'
  const host = $('details-content')
  host.replaceChildren()
  const fields: Array<[string, string]> = [
    ['Type', eventTypeLabel(event.type)],
    ['Record', event.record_id],
    ['Basin', event.basin],
    ['Filed', event.filed],
    ['Status', event.status],
    ['Summary', event.summary],
  ]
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
    const types = $('activity-type') as HTMLSelectElement
    for (const type of EVENT_TYPES) {
      const option = document.createElement('option')
      option.value = type
      option.textContent = eventTypeLabel(type)
      types.append(option)
    }
    const basins = $('activity-basin') as HTMLSelectElement
    for (const basin of [...new Set(activityEvents.map(event => event.basin))].sort()) {
      const option = document.createElement('option')
      option.value = basin
      option.textContent = `Basin ${basin}`
      basins.append(option)
    }
    $('activity-example').hidden = !activityExample
    $('activity-panel').hidden = false
    renderActivity()
  } catch {
    /* no catalog means the section stays hidden */
  }
}

function wire() {
  $('about-btn').addEventListener('click', () => ($('about-dialog') as HTMLDialogElement).showModal())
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
  $('basin').addEventListener('change', () => {
    applyFilters()
    fitBasin(basinNumber())
    writeHash()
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
  for (const id of ['activity-days', 'activity-type', 'activity-basin']) {
    $(id).addEventListener('change', renderActivity)
  }
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]')) closeDetails()
  })
  syncSheet()
  window.addEventListener('resize', syncSheet)
  window.addEventListener('hashchange', () => { void applyShare(parseShare(location.hash)) })
}

async function main() {
  const res = await fetch('/data/layers.json')
  registry = await res.json() as Registry
  renderShell(registry)
  renderToggles()
  renderLegend()
  renderAbout()
  wire()
  buildMap()
  await loadBasins()
  await mapReady
  await applyShare(parseShare(location.hash))
  await loadActivity()
  await loadAccounting()
}

void main()
