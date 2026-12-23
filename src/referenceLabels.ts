/** Place and street names drawn over the basemap, with one Labels toggle.
 *
 * Two transparent Esri reference tile layers (no key, same host the imagery
 * already uses): World_Boundaries_and_Places for states, counties, towns and
 * water names, and World_Transportation for highway shields and street names.
 * Esri tiers both by zoom on the server, so the map shows only the big names
 * zoomed out and fills in towns, rivers and local streets as you zoom in.
 *
 * Satellite and Land managers carry no names of their own, so Labels default
 * on there. Streets and Topo already print names, so Labels default off to
 * avoid a doubled-up map; turning it on there is still one click.
 */

export type LabelsBasemap = 'streets' | 'satellite' | 'terrain' | 'managers'

export const LABELS_PREF_KEY = 'land-records-labels'
export const LABELS_PLACES_SOURCE = 'ref-labels-places'
export const LABELS_ROADS_SOURCE = 'ref-labels-roads'
export const LABELS_PLACES_LAYER = 'basemap-labels-places'
export const LABELS_ROADS_LAYER = 'basemap-labels-roads'
export const LABELS_LAYER_IDS = [LABELS_PLACES_LAYER, LABELS_ROADS_LAYER] as const

const ESRI_REFERENCE = 'https://services.arcgisonline.com/ArcGIS/rest/services/Reference'

export const LABELS_SOURCES = {
  [LABELS_PLACES_SOURCE]: {
    type: 'raster' as const,
    tiles: [`${ESRI_REFERENCE}/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`],
    tileSize: 256,
    maxzoom: 16,
    attribution: 'Labels © Esri',
  },
  [LABELS_ROADS_SOURCE]: {
    type: 'raster' as const,
    tiles: [`${ESRI_REFERENCE}/World_Transportation/MapServer/tile/{z}/{y}/{x}`],
    tileSize: 256,
    maxzoom: 16,
    attribution: 'Labels © Esri',
  },
}

/** Roads start at zoom 8 so the zoomed-out view stays to states, counties and towns. */
export const LABELS_ROADS_MINZOOM = 8

/** Basemaps that print no names of their own. */
export function basemapNeedsLabels(base: LabelsBasemap): boolean {
  return base === 'satellite' || base === 'managers'
}

/** A saved choice, kept separately for the basemaps that need labels and the ones that bake them in. */
export interface LabelsPref {
  bare?: boolean
  baked?: boolean
}

export function parseLabelsPref(raw: string | null | undefined): LabelsPref {
  if (!raw) return {}
  try {
    const value = JSON.parse(raw) as Record<string, unknown>
    const out: LabelsPref = {}
    if (typeof value?.bare === 'boolean') out.bare = value.bare
    if (typeof value?.baked === 'boolean') out.baked = value.baked
    return out
  } catch {
    return {}
  }
}

export function labelsOn(base: LabelsBasemap, pref: LabelsPref): boolean {
  if (basemapNeedsLabels(base)) return pref.bare ?? true
  return pref.baked ?? false
}

export function withLabelsChoice(base: LabelsBasemap, pref: LabelsPref, on: boolean): LabelsPref {
  return basemapNeedsLabels(base) ? { ...pref, bare: on } : { ...pref, baked: on }
}

export function labelsButtonHtml(): string {
  return `<button type="button" id="labels-toggle" class="map-ctrl-icon labels-toggle" aria-pressed="true" title="Toggle map labels" aria-label="Toggle map labels">
    <svg viewBox="0 0 29 29" width="18" height="18" aria-hidden="true" focusable="false">
      <path d="M8.2 20.6 13.1 8.4h2.8l4.9 12.2h-2.5l-1-2.6h-5.6l-1 2.6H8.2zm4.2-4.6h4.2L14.5 10.7 12.4 16z" fill="currentColor"/>
    </svg>
  </button>`
}

export function syncLabelsButton(root: Pick<Document, 'getElementById'>, on: boolean): void {
  const button = root.getElementById('labels-toggle')
  if (!button) return
  button.setAttribute('aria-pressed', on ? 'true' : 'false')
  button.classList.toggle('is-active', on)
}

/** The structural slice of a MapLibre map this module touches. */
export interface LabelsMap {
  getSource(id: string): unknown
  getLayer(id: string): unknown
  addSource(id: string, source: never): unknown
  addLayer(layer: never): unknown
  moveLayer(id: string, before?: string): unknown
  setLayoutProperty(id: string, name: string, value: unknown): unknown
  getStyle(): { layers?: { id: string }[] } | undefined
}

/** Add the two label layers (hidden) once; safe to call again. */
export function mountLabelLayers(map: LabelsMap): void {
  for (const [id, source] of Object.entries(LABELS_SOURCES)) {
    if (!map.getSource(id)) map.addSource(id, source as never)
  }
  if (!map.getLayer(LABELS_PLACES_LAYER)) {
    map.addLayer({
      id: LABELS_PLACES_LAYER,
      type: 'raster',
      source: LABELS_PLACES_SOURCE,
      layout: { visibility: 'none' },
      paint: { 'raster-fade-duration': 150 },
    } as never)
  }
  if (!map.getLayer(LABELS_ROADS_LAYER)) {
    map.addLayer({
      id: LABELS_ROADS_LAYER,
      type: 'raster',
      source: LABELS_ROADS_SOURCE,
      minzoom: LABELS_ROADS_MINZOOM,
      layout: { visibility: 'none' },
      paint: { 'raster-fade-duration': 150, 'raster-opacity': 0.85 },
    } as never)
  }
}

export function setLabelsVisible(map: LabelsMap, on: boolean): void {
  for (const id of LABELS_LAYER_IDS) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
  }
}

/**
 * Keep the names above every data layer. Raster layers never take clicks in
 * MapLibre, so this cannot block a popup or a parcel or water-right pick.
 * Returns true when it had to move them.
 */
export function raiseLabels(map: LabelsMap): boolean {
  const layers = map.getStyle()?.layers
  if (!layers || layers.length < 2) return false
  const tail = layers.slice(-2).map(layer => layer.id)
  if (tail[0] === LABELS_PLACES_LAYER && tail[1] === LABELS_ROADS_LAYER) return false
  if (!map.getLayer(LABELS_PLACES_LAYER) || !map.getLayer(LABELS_ROADS_LAYER)) return false
  map.moveLayer(LABELS_PLACES_LAYER)
  map.moveLayer(LABELS_ROADS_LAYER)
  return true
}
