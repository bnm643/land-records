/**
 * Map layers, click cards, and the Field tools panel for imported
 * GPX / KML / KMZ / GeoJSON waypoints, tracks, and area shapes.
 */

import type { Map as MlMap, GeoJSONSource, MapLayerMouseEvent } from 'maplibre-gl'
import {
  areaAcres,
  createFieldImport,
  featureAnchor,
  fieldFeaturesToGeoJSON,
  fieldFeaturesToGpx,
  geometryBounds,
  kindSummary,
  loadFieldImports,
  parseFieldFile,
  perimeterMiles,
  saveFieldImports,
  trackMiles,
  type FieldFeature,
  type FieldImportState,
  type StorageLike,
} from './fieldImport'
import {
  fieldIconDef,
  fieldIconImageId,
  fieldIconSvg,
  mapCompetitorIcon,
  registerFieldIconImages,
  type FieldIconKey,
} from './waypointIcons'
import { PLSS_FONT } from './plss'
import { setFieldToolsDockOpen } from './fieldToolsDock'

export const FIELD_IMPORT_SOURCE = 'olr-field-imports'
export const FIELD_IMPORT_LAYERS = [
  'olr-field-area-fill',
  'olr-field-area-line',
  'olr-field-track-casing',
  'olr-field-track-line',
  'olr-field-points',
  'olr-field-labels',
] as const

export const FIELD_DEFAULT_LINE = '#f97316'
export const FIELD_DEFAULT_AREA = '#a855f7'

export interface FieldIconChoice {
  key: FieldIconKey
  color: string
  label: string
}

export function featureIcon(feature: FieldFeature): FieldIconChoice {
  const mapped = mapCompetitorIcon(feature.iconToken, feature.name)
  return { key: mapped.key, color: feature.color ?? mapped.defaultColor, label: mapped.label }
}

export function featureColor(feature: FieldFeature): string {
  if (feature.color) return feature.color
  if (feature.kind === 'waypoint') return featureIcon(feature).color
  return feature.kind === 'track' ? FIELD_DEFAULT_LINE : FIELD_DEFAULT_AREA
}

export function visibleFieldFeatures(state: FieldImportState): FieldFeature[] {
  return state.imports.filter(item => item.visible).flatMap(item => item.features)
}

export function allFieldFeatures(state: FieldImportState): FieldFeature[] {
  return state.imports.flatMap(item => item.features)
}

export function findFieldFeature(state: FieldImportState, id: string): FieldFeature | null {
  for (const item of state.imports) {
    const found = item.features.find(feature => feature.id === id)
    if (found) return found
  }
  return null
}

export function fieldImportGeoJSON(state: FieldImportState, selectedId: string | null = null) {
  return {
    type: 'FeatureCollection' as const,
    features: visibleFieldFeatures(state).map(feature => ({
      type: 'Feature' as const,
      id: feature.id,
      geometry: feature.geometry,
      properties: {
        fid: feature.id,
        kind: feature.kind,
        name: feature.name,
        color: featureColor(feature),
        icon: feature.kind === 'waypoint' ? fieldIconImageId(featureIcon(feature).key, featureIcon(feature).color) : '',
        selected: feature.id === selectedId,
      },
    })),
  }
}

function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function fmt(value: number, digits = 2): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

function download(filename: string, mime: string, body: string) {
  const blob = new Blob([body], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function fieldToolsImportHtml(): string {
  return `
            <div id="field-import" class="field-import">
              <div class="tool-row">
                <button type="button" id="field-import-btn" class="header-btn" aria-describedby="field-import-help">Import GPX / KML / GeoJSON</button>
                <input id="field-import-file" type="file" accept=".gpx,.kml,.kmz,.geojson,.json,application/gpx+xml,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz,application/geo+json,application/json" multiple hidden />
              </div>
              <p id="field-import-help" class="fine">Import waypoints, tracks, and area shapes from onX, Gaia GPS, BaseMap, HuntStand, Garmin, or Google Earth. You can also drop a file on the map. Saved in this browser only.</p>
              <p id="field-import-status" class="fine" role="status" hidden></p>
              <div id="field-import-summary" class="field-import-summary" hidden>
                <p id="field-import-counts" class="fine"></p>
                <div class="tool-row">
                  <label class="field-import-toggle"><input type="checkbox" id="field-import-visible" checked /> Show on map</label>
                  <button type="button" id="field-import-zoom" class="header-btn">Zoom to all</button>
                  <button type="button" id="field-import-export-geojson" class="header-btn">Export GeoJSON</button>
                  <button type="button" id="field-import-export-gpx" class="header-btn">Export GPX</button>
                  <button type="button" id="field-import-clear" class="header-btn">Clear all</button>
                </div>
              </div>
              <ul id="field-import-list" class="field-import-list"></ul>
            </div>`
}

export interface FieldImportController {
  /** Call after the map style has loaded. */
  onMapReady(): void
  /** Returns true when an imported feature was clicked and its card opened. */
  handleClick(point: { x: number; y: number }): boolean
  /** Re-add layers if a style change dropped them. */
  ensureLayers(): void
}

export function setupFieldImports(map: MlMap): FieldImportController {
  const storage = browserStorage()
  const state = loadFieldImports(storage)
  let selectedId: string | null = null
  let ready = false
  let renderToken = 0

  const el = (id: string) => document.getElementById(id)

  function setStatus(message: string) {
    const status = el('field-import-status')
    if (!status) return
    status.textContent = message
    status.hidden = !message
  }

  function persist() {
    const result = saveFieldImports(storage, state)
    if (result.message) setStatus(result.message)
  }

  function ensureLayers() {
    if (!ready) return
    if (!map.getSource(FIELD_IMPORT_SOURCE)) {
      try {
        map.addSource(FIELD_IMPORT_SOURCE, { type: 'geojson', data: fieldImportGeoJSON(state, selectedId) })
      } catch {
        return
      }
    }
    const add = (layer: Parameters<MlMap['addLayer']>[0]) => {
      if (!map.getLayer(layer.id)) map.addLayer(layer)
    }
    const polygons: maplibreglFilter = ['any', ['==', ['geometry-type'], 'Polygon'], ['==', ['geometry-type'], 'MultiPolygon']]
    const lines: maplibreglFilter = ['any', ['==', ['geometry-type'], 'LineString'], ['==', ['geometry-type'], 'MultiLineString']]
    add({
      id: 'olr-field-area-fill',
      type: 'fill',
      source: FIELD_IMPORT_SOURCE,
      filter: ['all', ['==', ['get', 'kind'], 'area'], polygons],
      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': ['case', ['boolean', ['get', 'selected'], false], 0.38, 0.22],
      },
    })
    add({
      id: 'olr-field-area-line',
      type: 'line',
      source: FIELD_IMPORT_SOURCE,
      filter: ['all', ['==', ['get', 'kind'], 'area'], polygons],
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['case', ['boolean', ['get', 'selected'], false], 3.4, 2.2],
      },
    })
    add({
      id: 'olr-field-track-casing',
      type: 'line',
      source: FIELD_IMPORT_SOURCE,
      filter: ['all', ['==', ['get', 'kind'], 'track'], lines],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#111827', 'line-width': 5, 'line-opacity': 0.55 },
    })
    add({
      id: 'olr-field-track-line',
      type: 'line',
      source: FIELD_IMPORT_SOURCE,
      filter: ['all', ['==', ['get', 'kind'], 'track'], lines],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['case', ['boolean', ['get', 'selected'], false], 4, 2.8],
      },
    })
    add({
      id: 'olr-field-points',
      type: 'symbol',
      source: FIELD_IMPORT_SOURCE,
      filter: ['==', ['geometry-type'], 'Point'],
      layout: {
        'icon-image': ['get', 'icon'],
        'icon-size': ['case', ['boolean', ['get', 'selected'], false], 1.25, 1],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    })
    add({
      id: 'olr-field-labels',
      type: 'symbol',
      source: FIELD_IMPORT_SOURCE,
      filter: ['==', ['geometry-type'], 'Point'],
      minzoom: 12,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': [PLSS_FONT],
        'text-size': 11.5,
        'text-offset': [0, 1.15],
        'text-anchor': 'top',
        'text-optional': true,
        'text-max-width': 9,
      },
      paint: { 'text-color': '#ffffff', 'text-halo-color': '#111827', 'text-halo-width': 1.4 },
    })
    for (const id of FIELD_IMPORT_LAYERS) if (map.getLayer(id)) map.moveLayer(id)
  }

  async function refreshMap() {
    if (!ready) return
    ensureLayers()
    const token = ++renderToken
    const pairs = visibleFieldFeatures(state)
      .filter(feature => feature.kind === 'waypoint')
      .map(feature => {
        const icon = featureIcon(feature)
        return { key: icon.key, color: icon.color }
      })
    await registerFieldIconImages(map as never, pairs)
    if (token !== renderToken) return
    const source = map.getSource(FIELD_IMPORT_SOURCE) as GeoJSONSource | undefined
    source?.setData(fieldImportGeoJSON(state, selectedId) as never)
  }

  function fitFeatures(features: readonly FieldFeature[]) {
    const bounds = geometryBounds(features.map(feature => feature.geometry))
    if (!bounds) return
    const [[minX, minY], [maxX, maxY]] = bounds
    if (minX === maxX && minY === maxY) {
      map.easeTo({ center: [minX, minY], zoom: Math.max(map.getZoom(), 14) })
      return
    }
    map.fitBounds([[minX, minY], [maxX, maxY]], { padding: 60, maxZoom: 15, duration: 600 })
  }

  function row(label: string, value: string): HTMLElement | null {
    if (!value) return null
    const wrap = document.createElement('div')
    wrap.className = 'field-import-detail-row'
    const dt = document.createElement('span')
    dt.className = 'field-import-detail-label'
    dt.textContent = label
    const dd = document.createElement('span')
    dd.textContent = value
    wrap.append(dt, dd)
    return wrap
  }

  function closeCard() {
    selectedId = null
    document.getElementById('details')?.classList.remove('open')
    void refreshMap()
  }

  function deleteFeature(id: string) {
    for (const item of state.imports) item.features = item.features.filter(feature => feature.id !== id)
    state.imports = state.imports.filter(item => item.features.length > 0)
    if (selectedId === id) closeCard()
    persist()
    renderPanel()
    void refreshMap()
    setStatus('Imported item deleted.')
  }

  function openCard(feature: FieldFeature) {
    const details = document.getElementById('details')
    const heading = document.getElementById('details-heading')
    const host = document.getElementById('details-content')
    if (!details || !heading || !host) return
    selectedId = feature.id
    const icon = featureIcon(feature)
    const kindLabel = feature.kind === 'waypoint' ? icon.label : feature.kind === 'track' ? 'Track' : 'Area shape'
    heading.textContent = feature.kind === 'waypoint' ? 'Imported waypoint' : feature.kind === 'track' ? 'Imported track' : 'Imported area shape'
    host.replaceChildren()
    document.getElementById('details-lidar-footer')?.replaceChildren()
    const lidarFooter = document.getElementById('details-lidar-footer')
    if (lidarFooter) lidarFooter.hidden = true
    const card = document.createElement('section')
    card.className = 'field-import-card'
    card.dataset.fieldFeature = feature.id

    const head = document.createElement('div')
    head.className = 'field-import-card-head'
    const badge = document.createElement('span')
    badge.className = 'field-import-card-icon'
    if (feature.kind === 'waypoint') {
      badge.innerHTML = fieldIconSvg(icon.key, icon.color, 36)
    } else {
      const swatch = document.createElement('span')
      swatch.className = feature.kind === 'track' ? 'field-import-swatch is-line' : 'field-import-swatch is-area'
      swatch.style.setProperty('--field-color', featureColor(feature))
      badge.append(swatch)
    }
    const titles = document.createElement('div')
    const type = document.createElement('p')
    type.className = 'field-import-card-type'
    type.textContent = kindLabel
    const name = document.createElement('h3')
    name.textContent = feature.name || 'Unnamed'
    titles.append(type, name)
    head.append(badge, titles)
    card.append(head)

    const rows = [
      row('Folder', feature.folder),
      row('Notes', feature.notes),
      feature.kind === 'waypoint' && feature.iconToken && feature.iconToken.toLowerCase() !== icon.key
        ? row('Source icon', feature.iconToken)
        : null,
      feature.geometry.type === 'Point'
        ? row('Coordinates', `${feature.geometry.coordinates[1].toFixed(5)}, ${feature.geometry.coordinates[0].toFixed(5)}`)
        : null,
      feature.kind === 'track' ? row('Distance', `${fmt(trackMiles(feature.geometry))} mi`) : null,
      feature.kind === 'area' ? row('Acreage', `${fmt(areaAcres(feature.geometry), areaAcres(feature.geometry) < 10 ? 2 : 1)} acres`) : null,
      feature.kind === 'area' ? row('Perimeter', `${fmt(perimeterMiles(feature.geometry))} mi`) : null,
    ]
    const list = document.createElement('div')
    list.className = 'field-import-detail-rows'
    for (const item of rows) if (item) list.append(item)
    card.append(list)

    const actions = document.createElement('div')
    actions.className = 'tool-row'
    const zoom = document.createElement('button')
    zoom.type = 'button'
    zoom.className = 'header-btn'
    zoom.textContent = 'Zoom to'
    zoom.addEventListener('click', () => {
      if (feature.geometry.type === 'Point') {
        const anchor = featureAnchor(feature)
        if (anchor) map.easeTo({ center: anchor, zoom: Math.max(map.getZoom(), 14.5) })
      } else {
        fitFeatures([feature])
      }
    })
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'header-btn'
    remove.textContent = 'Delete'
    remove.addEventListener('click', () => deleteFeature(feature.id))
    actions.append(zoom, remove)
    card.append(actions)

    const note = document.createElement('p')
    note.className = 'fine'
    note.textContent = 'Imported from your file and saved in this browser only.'
    card.append(note)
    host.append(card)
    details.classList.add('open')
    void refreshMap()
  }

  function renderPanel() {
    const summary = el('field-import-summary')
    const counts = el('field-import-counts')
    const list = el('field-import-list')
    const all = allFieldFeatures(state)
    if (summary) summary.hidden = state.imports.length === 0
    if (counts) counts.textContent = state.imports.length ? `Imported: ${kindSummary(all)}` : ''
    const visible = el('field-import-visible') as HTMLInputElement | null
    if (visible) visible.checked = state.imports.some(item => item.visible)
    if (!list) return
    list.replaceChildren()
    for (const item of state.imports) {
      const li = document.createElement('li')
      li.className = 'field-import-item'
      li.dataset.importId = item.id
      const text = document.createElement('button')
      text.type = 'button'
      text.className = 'field-import-item-name'
      text.dataset.action = 'zoom'
      text.textContent = item.fileName
      const meta = document.createElement('span')
      meta.className = 'fine'
      meta.textContent = `${item.format.toUpperCase()} · ${kindSummary(item.features)}${item.visible ? '' : ' · hidden'}`
      const info = document.createElement('span')
      info.className = 'field-import-item-text'
      info.append(text, meta)
      const toggle = document.createElement('button')
      toggle.type = 'button'
      toggle.className = 'header-btn'
      toggle.dataset.action = 'toggle'
      toggle.textContent = item.visible ? 'Hide' : 'Show'
      toggle.setAttribute('aria-pressed', String(item.visible))
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.className = 'header-btn'
      remove.dataset.action = 'remove'
      remove.textContent = 'Delete'
      remove.setAttribute('aria-label', `Delete imported file ${item.fileName}`)
      li.append(info, toggle, remove)
      list.append(li)
    }
  }

  async function importFiles(files: readonly File[]) {
    const messages: string[] = []
    const added: FieldFeature[] = []
    for (const file of files) {
      let result
      try {
        result = await parseFieldFile(file)
      } catch {
        messages.push(`${file.name}: could not read that file.`)
        continue
      }
      if (!result.features.length || !result.format) {
        messages.push(`${file.name}: ${result.errors[0] || 'nothing to import.'}`)
        continue
      }
      const item = createFieldImport(file.name, result.format, result.features)
      state.imports.push(item)
      added.push(...item.features)
      messages.push(`${file.name}: imported ${kindSummary(item.features)}.${result.errors.length ? ' ' + result.errors.join(' ') : ''}`)
    }
    if (added.length) {
      persist()
      renderPanel()
      await refreshMap()
      fitFeatures(added)
    }
    setStatus(messages.join(' '))
  }

  function wireUi() {
    const tools = document.getElementById('field-tools')
    const host = tools?.querySelector('.field-tools-body') || tools
    if (host && !document.getElementById('field-import')) {
      const help = document.getElementById('pin-help')
      const holder = document.createElement('div')
      holder.innerHTML = fieldToolsImportHtml()
      const block = holder.firstElementChild
      if (block) {
        if (help && help.parentElement === host) host.insertBefore(block, help)
        else host.append(block)
      }
    }
    el('field-import-btn')?.addEventListener('click', () => (el('field-import-file') as HTMLInputElement | null)?.click())
    el('field-import-file')?.addEventListener('change', () => {
      const input = el('field-import-file') as HTMLInputElement
      const files = [...(input.files ?? [])]
      input.value = ''
      if (files.length) void importFiles(files)
    })
    el('field-import-visible')?.addEventListener('change', () => {
      const checked = (el('field-import-visible') as HTMLInputElement).checked
      for (const item of state.imports) item.visible = checked
      persist()
      renderPanel()
      void refreshMap()
    })
    el('field-import-zoom')?.addEventListener('click', () => fitFeatures(visibleFieldFeatures(state)))
    el('field-import-export-geojson')?.addEventListener('click', () => {
      const features = allFieldFeatures(state)
      download('open-land-records-imports.geojson', 'application/geo+json', fieldFeaturesToGeoJSON(features, f => featureIcon(f).key))
      setStatus(`Exported ${kindSummary(features)} as GeoJSON.`)
    })
    el('field-import-export-gpx')?.addEventListener('click', () => {
      const features = allFieldFeatures(state)
      download('open-land-records-imports.gpx', 'application/gpx+xml', fieldFeaturesToGpx(features, f => fieldIconDef(featureIcon(f).key).label))
      setStatus(`Exported ${kindSummary(features)} as GPX.`)
    })
    el('field-import-clear')?.addEventListener('click', () => {
      state.imports = []
      if (selectedId) closeCard()
      persist()
      renderPanel()
      void refreshMap()
      setStatus('Cleared imported files.')
    })
    el('field-import-list')?.addEventListener('click', (event) => {
      const target = event.target
      if (!(target instanceof Element)) return
      const li = target.closest<HTMLElement>('[data-import-id]')
      const item = state.imports.find(entry => entry.id === li?.dataset.importId)
      if (!item) return
      const action = target.closest<HTMLElement>('[data-action]')?.dataset.action
      if (action === 'remove') {
        const hadSelected = selectedId && item.features.some(feature => feature.id === selectedId)
        state.imports = state.imports.filter(entry => entry.id !== item.id)
        if (hadSelected) closeCard()
        persist()
        renderPanel()
        void refreshMap()
        setStatus(`Removed ${item.fileName}.`)
      } else if (action === 'toggle') {
        item.visible = !item.visible
        persist()
        renderPanel()
        void refreshMap()
      } else if (action === 'zoom') {
        if (!item.visible) {
          item.visible = true
          persist()
          renderPanel()
          void refreshMap()
        }
        fitFeatures(item.features)
      }
    })

    // Drag and drop onto the map.
    const wrap = document.getElementById('map-wrap') ?? map.getContainer()
    wrap.addEventListener('dragover', (event) => {
      if (event.dataTransfer?.types?.includes('Files')) {
        event.preventDefault()
        wrap.classList.add('field-import-dragover')
      }
    })
    wrap.addEventListener('dragleave', () => wrap.classList.remove('field-import-dragover'))
    wrap.addEventListener('drop', (event) => {
      wrap.classList.remove('field-import-dragover')
      const files = [...(event.dataTransfer?.files ?? [])].filter(file => /\.(gpx|kml|kmz|geojson|json)$/i.test(file.name))
      if (!files.length) return
      event.preventDefault()
      setFieldToolsDockOpen(document, true)
      void importFiles(files)
    })
  }

  function handleClick(point: { x: number; y: number }): boolean {
    if (!ready) return false
    const layers = FIELD_IMPORT_LAYERS.filter(id => id !== 'olr-field-labels' && map.getLayer(id))
    if (!layers.length) return false
    const box: [[number, number], [number, number]] = [[point.x - 6, point.y - 6], [point.x + 6, point.y + 6]]
    let hits: ReturnType<MlMap['queryRenderedFeatures']> = []
    try {
      hits = map.queryRenderedFeatures(box, { layers: [...layers] })
    } catch {
      return false
    }
    if (!hits.length) return false
    const rank = (kind: unknown) => (kind === 'waypoint' ? 0 : kind === 'track' ? 1 : 2)
    hits.sort((a, b) => rank(a.properties?.kind) - rank(b.properties?.kind))
    const id = hits[0].properties?.fid
    const feature = typeof id === 'string' ? findFieldFeature(state, id) : null
    if (!feature) return false
    openCard(feature)
    return true
  }

  wireUi()
  renderPanel()

  return {
    onMapReady() {
      ready = true
      void refreshMap()
      map.on('styledata', () => {
        if (ready && !map.getSource(FIELD_IMPORT_SOURCE)) void refreshMap()
      })
      map.on('styleimagemissing', (event: { id: string }) => {
        if (event.id.startsWith('olr-field-')) void refreshMap()
      })
    },
    handleClick,
    ensureLayers,
  }
}

type maplibreglFilter = NonNullable<Extract<Parameters<MlMap['addLayer']>[0], { type: 'fill' }>['filter']>
export type { MapLayerMouseEvent }
