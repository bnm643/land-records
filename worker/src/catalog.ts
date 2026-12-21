import layersCatalog from '../../public/data/layers.json'
import statesCatalog from '../../public/data/states.json'
import curtailmentWest from '../../public/data/curtailment-west.json'
import { bboxOfGeometry, pointInBbox, type GeoJsonGeometry } from './geo'

export interface LayerStyle {
  type?: string
  minzoom?: number
  maxzoom?: number
}

export interface RegistryLayer {
  id: string
  title: string
  state: string | null
  kind: string
  group: string
  sourceUrl: string | null
  officialRecord: string | null
  attribution: string | null
  license: string | null
  tilePath: string | null
  dataPath: string | null
  sourceLayer: string | null
  styles?: LayerStyle[]
  service?: { minzoom?: number; maxzoom?: number; dataset?: string; mode?: string }
}

export interface CatalogLayer {
  id: string
  title: string
  label: string
  group: string
  state: string | null
  bbox: [number, number, number, number] | null
  type: string
  source: string | null
  minzoom: number | null
  maxzoom: number | null
  tilePath: string | null
  dataPath: string | null
  sourceLayer: string | null
  attribution: string | null
  officialRecord: string | null
}

export interface StateInfo {
  id: string
  name: string
  bounds: [[number, number], [number, number]]
}

export interface CurtailmentRecord {
  id: string
  state: string
  basin: string
  title: string
  kind: string
  status: string
  priorityCutoff: string | null
  effectiveDate: string | null
  callingRight: string | null
  affectedSummary: string
  mitigationNote: string | null
  agency: string
  sourceUrl: string
  waterRightIds: string[]
  geometry: GeoJsonGeometry
  centroid: [number, number]
}

interface LayersFile {
  name: string
  tagline: string
  disclaimer: string
  layers: RegistryLayer[]
  groups: Array<{ id: string; title: string }>
}

interface StatesFile {
  states: StateInfo[]
}

interface CurtailmentFile {
  records: CurtailmentRecord[]
  generatedAt?: string
}

const LAYERS = layersCatalog as unknown as LayersFile
const STATES = statesCatalog as unknown as StatesFile
const CURTAILMENT = curtailmentWest as unknown as CurtailmentFile

const US_BBOX: [number, number, number, number] = [-179.9, 17.5, -64.0, 71.5]

export function layerCatalog(): LayersFile {
  return LAYERS
}

export function stateCatalog(): StateInfo[] {
  return STATES.states
}

export function curtailmentRecords(): CurtailmentRecord[] {
  return CURTAILMENT.records
}

export function curtailmentGeneratedAt(): string | null {
  return CURTAILMENT.generatedAt ?? null
}

function zoomRange(layer: RegistryLayer): { minzoom: number | null; maxzoom: number | null } {
  let min = Infinity
  let max = -Infinity
  for (const style of layer.styles || []) {
    if (typeof style.minzoom === 'number') min = Math.min(min, style.minzoom)
    if (typeof style.maxzoom === 'number') max = Math.max(max, style.maxzoom)
  }
  if (typeof layer.service?.minzoom === 'number') min = Math.min(min, layer.service.minzoom)
  if (typeof layer.service?.maxzoom === 'number') max = Math.max(max, layer.service.maxzoom)
  return {
    minzoom: Number.isFinite(min) ? min : null,
    maxzoom: Number.isFinite(max) ? max : null,
  }
}

export function stateBbox(stateId: string): [number, number, number, number] | null {
  if (!stateId || stateId === 'US') return US_BBOX
  const parts = stateId.split(',').map(part => part.trim()).filter(Boolean)
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const part of parts) {
    const state = STATES.states.find(item => item.id === part)
    if (!state) continue
    minX = Math.min(minX, state.bounds[0][0])
    minY = Math.min(minY, state.bounds[0][1])
    maxX = Math.max(maxX, state.bounds[1][0])
    maxY = Math.max(maxY, state.bounds[1][1])
  }
  if (!Number.isFinite(minX)) return null
  return [minX, minY, maxX, maxY]
}

export function statesAtPoint(lon: number, lat: number): string[] {
  return STATES.states
    .filter(state => {
      const bbox: [number, number, number, number] = [
        state.bounds[0][0],
        state.bounds[0][1],
        state.bounds[1][0],
        state.bounds[1][1],
      ]
      return pointInBbox(lon, lat, bbox, 0.05)
    })
    .map(state => state.id)
}

export function layerCoversPoint(layer: RegistryLayer, lon: number, lat: number): boolean {
  const bbox = stateBbox(layer.state || 'US')
  if (!bbox) return true
  return pointInBbox(lon, lat, bbox, 0.15)
}

export function toCatalogLayer(layer: RegistryLayer): CatalogLayer {
  const zooms = zoomRange(layer)
  return {
    id: layer.id,
    title: layer.title,
    label: layer.title,
    group: layer.group,
    state: layer.state,
    bbox: stateBbox(layer.state || 'US'),
    type: layer.kind,
    source: layer.sourceUrl || layer.attribution,
    minzoom: zooms.minzoom,
    maxzoom: zooms.maxzoom,
    tilePath: layer.tilePath,
    dataPath: layer.dataPath,
    sourceLayer: layer.sourceLayer,
    attribution: layer.attribution,
    officialRecord: layer.officialRecord,
  }
}

export function filterCatalog(state?: string | null, group?: string | null): CatalogLayer[] {
  const stateCode = state?.trim().toUpperCase() || ''
  const groupId = group?.trim().toLowerCase() || ''
  return LAYERS.layers
    .filter(layer => {
      if (groupId && layer.group !== groupId) return false
      if (!stateCode) return true
      const layerState = (layer.state || 'US').toUpperCase()
      if (layerState === 'US') return true
      return layerState.split(',').map(part => part.trim()).includes(stateCode)
    })
    .map(toCatalogLayer)
}

export function findLayer(id: string): RegistryLayer | undefined {
  return LAYERS.layers.find(layer => layer.id === id)
}

const DEFAULT_GROUPS = new Set(['water', 'ownership', 'grazing', 'infrastructure'])

const PRIORITY: Record<string, number> = {
  pou: 1,
  pods: 2,
  wells: 3,
  parcels: 4,
  publicland: 5,
  grazing: 6,
  easements: 7,
}

function layerPriority(layer: RegistryLayer): number {
  const source = layer.sourceLayer || ''
  if (PRIORITY[source] != null) return PRIORITY[source]
  if (layer.id.includes('parcel')) return 4
  if (layer.id.includes('public-land')) return 5
  if (layer.group === 'water') return 8
  if (layer.group === 'ownership') return 9
  if (layer.group === 'infrastructure') return 10
  if (layer.group === 'grazing') return 11
  return 20
}

export interface LayerSelection {
  queried: RegistryLayer[]
  skipped: Array<{ id: string; reason: string }>
}

export function selectLayersForPoint(options: {
  lon: number
  lat: number
  groups?: string[]
  layers?: string[]
  cap?: number
}): LayerSelection {
  const cap = options.cap ?? 12
  const groupFilter = options.groups?.map(item => item.trim().toLowerCase()).filter(Boolean)
  const layerFilter = options.layers?.map(item => item.trim()).filter(Boolean)
  const skipped: Array<{ id: string; reason: string }> = []
  const candidates: RegistryLayer[] = []

  for (const layer of LAYERS.layers) {
    if (layerFilter?.length && !layerFilter.includes(layer.id)) continue
    if (groupFilter?.length && !groupFilter.includes(layer.group)) continue
    if (!layerFilter?.length && !groupFilter?.length && !DEFAULT_GROUPS.has(layer.group)) {
      skipped.push({ id: layer.id, reason: 'group_not_in_default_query' })
      continue
    }
    if (!layerCoversPoint(layer, options.lon, options.lat)) {
      skipped.push({ id: layer.id, reason: 'outside_layer_coverage' })
      continue
    }
    if (layer.kind === 'service') {
      const dataset = layer.service?.dataset || layer.sourceLayer || ''
      if (!layer.sourceUrl || !['parcels', 'wells', 'pods', 'afo', 'oilgas', 'ogwells', 'springs'].includes(dataset)) {
        skipped.push({ id: layer.id, reason: 'live_service_not_bundled' })
        continue
      }
    }
    if (layer.kind === 'vector' && !layer.tilePath) {
      skipped.push({ id: layer.id, reason: 'missing_tile_archive' })
      continue
    }
    if (layer.kind === 'geojson' && !layer.dataPath) {
      skipped.push({ id: layer.id, reason: 'missing_geojson' })
      continue
    }
    candidates.push(layer)
  }

  candidates.sort((a, b) => layerPriority(a) - layerPriority(b) || a.id.localeCompare(b.id))
  const queried = candidates.slice(0, cap)
  for (const layer of candidates.slice(cap)) {
    skipped.push({ id: layer.id, reason: 'query_cap' })
  }
  return { queried, skipped }
}

export function geometrySummary(geometry: GeoJsonGeometry): Record<string, unknown> {
  const bbox = bboxOfGeometry(geometry)
  let vertices = 0
  const walk = (value: unknown) => {
    if (!Array.isArray(value) || value.length === 0) return
    if (typeof value[0] === 'number') {
      vertices += 1
      return
    }
    for (const child of value) walk(child)
  }
  if (geometry.coordinates) walk(geometry.coordinates)
  return {
    type: geometry.type,
    bbox,
    vertices,
  }
}
