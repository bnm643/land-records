/** One-click layer views. Matching is by layer id and source, so a new state uses the same presets. */

export type ViewPresetId = 'water' | 'ownership' | 'hunting' | 'diligence' | 'infrastructure'

export interface ViewPresetLayer {
  id: string
  sourceLayer?: string | null
  group?: string | null
}

export interface ViewPreset {
  id: ViewPresetId
  label: string
}

export const VIEW_PRESETS: readonly ViewPreset[] = [
  { id: 'water', label: 'Water & Curtailment' },
  { id: 'ownership', label: 'Ownership & Parcels' },
  { id: 'hunting', label: 'Hunting & Wildlife' },
  { id: 'diligence', label: 'Due Diligence' },
  { id: 'infrastructure', label: 'Infrastructure' },
]

const HUNT_IDS = /(?:-gmu|-hunt|-wmu|-elk|-wma|-walkin|-fish|-fas|-paa|-wif|-hma|-swa)$/
const ACCESS_IDS = /(?:-access|-trust|-block)$/
const PUBLIC_LAND_IDS = /(?:-public-land)$/
const SAGE_IDS = /(?:-sage-grouse)$/
const WINTER_IDS = /(?:-winter-)/
const MIGRATION_IDS = /(?:-migration)$/
const WILDLIFE_FIELD_IDS = new Set([
  'nifc-fires',
  'usfs-mvum',
  'blm-gtlf',
  'nwi-wetlands',
  'usfws-critical-habitat',
])

function waterRightLayer(layer: ViewPresetLayer): boolean {
  return layer.id.endsWith('-pou') || layer.id.endsWith('-pods') || layer.id.endsWith('-wells')
}

export function layerMatchesPreset(layer: ViewPresetLayer, preset: ViewPresetId): boolean {
  const source = layer.sourceLayer || ''
  if (preset === 'water') {
    return waterRightLayer(layer)
      || layer.id === 'water-curtailment'
      || layer.id === 'usgs-gauges'
  }
  if (preset === 'ownership') {
    return source === 'parcels' || layer.id.endsWith('-parcels')
      || layer.id === 'tax-lots' || source === 'taxlots'
      || layer.id === 'blm-sma'
      || layer.id === 'plss-grid'
      || source === 'plss'
  }
  if (preset === 'infrastructure') {
    return layer.group === 'infrastructure' || layer.id === 'zoning' || layer.sourceLayer === 'zoning'
  }
  if (preset === 'hunting') {
    return source === 'hunt' || source === 'access' || source === 'easements'
      || source === 'publicland' || source === 'sagegrouse' || source === 'winter'
      || source === 'fires' || source === 'mvum' || source === 'blm-routes' || source === 'wetlands'
      || source === 'habitat' || source === 'migration'
      || HUNT_IDS.test(layer.id) || ACCESS_IDS.test(layer.id)
      || PUBLIC_LAND_IDS.test(layer.id) || SAGE_IDS.test(layer.id) || WINTER_IDS.test(layer.id)
      || MIGRATION_IDS.test(layer.id) || WILDLIFE_FIELD_IDS.has(layer.id)
      || layer.id.endsWith('-easements')
      || layer.id === 'blm-sma'
  }
  return waterRightLayer(layer)
    || layer.id === 'water-disputes'
    || layer.id === 'water-curtailment'
    || layer.id === 'tax-lots'
    || layer.id.endsWith('-parcels')
    || layer.sourceLayer === 'parcels'
    || layer.id === 'nfhl-flood'
    || layer.id === 'ssurgo-soils'
    || layer.id === 'nwi-wetlands'
    || layer.id === 'nid-dams'
    || layer.id === 'epa-superfund'
    || layer.id === 'epa-brownfields'
    || layer.id === 'epa-echo'
    || layer.id === 'opportunity-zones'
    || layer.id === 'ira-energy-communities'
    || layer.id === 'hubzones'
}

/** Layer ids that belong to the preset, in the order they were given. */
export function presetLayerIds(layers: readonly ViewPresetLayer[], preset: ViewPresetId): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  for (const layer of layers) {
    if (!layerMatchesPreset(layer, preset) || seen.has(layer.id)) continue
    seen.add(layer.id)
    ids.push(layer.id)
  }
  return ids
}

/** Presets that have at least one matching layer in the current viewport. */
export function presetsForViewport(layers: readonly ViewPresetLayer[]): ViewPreset[] {
  return VIEW_PRESETS.filter(preset => presetLayerIds(layers, preset.id).length > 0)
}

/**
 * Next on/off map after a preset click. Matching layers turn on. Other overlay
 * layers turn off. Ids that are not in `available` stay as they were.
 */
export function applyPresetLayers(
  available: readonly string[],
  currentlyOn: readonly string[],
  presetIds: readonly string[],
): string[] {
  const allowed = new Set(available)
  const want = new Set(presetIds.filter(id => allowed.has(id)))
  const next: string[] = []
  for (const id of available) {
    if (want.has(id)) next.push(id)
  }
  for (const id of currentlyOn) {
    if (!allowed.has(id) && !next.includes(id)) next.push(id)
  }
  return next
}

/** True when every preset layer is on and no extra overlay from `available` is on. */
export function presetIsActive(
  available: readonly string[],
  currentlyOn: readonly string[],
  presetIds: readonly string[],
): boolean {
  if (!presetIds.length) return false
  const on = new Set(currentlyOn)
  const want = new Set(presetIds)
  for (const id of presetIds) {
    if (!on.has(id)) return false
  }
  for (const id of available) {
    if (on.has(id) && !want.has(id)) return false
  }
  return true
}

export function activePresetId(
  available: readonly string[],
  currentlyOn: readonly string[],
  layers: readonly ViewPresetLayer[],
): ViewPresetId | null {
  for (const preset of VIEW_PRESETS) {
    const ids = presetLayerIds(layers, preset.id)
    if (presetIsActive(available, currentlyOn, ids)) return preset.id
  }
  return null
}
