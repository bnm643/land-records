import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { formatGroupCount, groupActiveCount, groupCheckState } from './groupToggle'
import { layerChecked } from './layerDefaults'
import { parseGroups } from './layerGroups'
import { labelsOn } from './referenceLabels'
import { parseShare } from './share'
import {
  VIEW_PRESETS,
  activePresetId,
  applyPresetLayers,
  presetLayerIds,
  type ViewPresetLayer,
} from './viewPresets'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  groups: unknown
  layers: Array<ViewPresetLayer & { defaultOn?: boolean; state?: string | null }>
}

describe('clean satellite landing', () => {
  it('starts with satellite, labels on, zero data layers, and every group collapsed', () => {
    const groups = parseGroups(registry.groups)
    expect(groups.length).toBeGreaterThan(0)
    for (const group of groups) expect(group.open, group.id).toBe(false)

    expect(registry.layers.length).toBeGreaterThan(0)
    for (const layer of registry.layers) {
      expect(layer.defaultOn, layer.id).toBe(false)
      expect(layerChecked(layer.defaultOn === true, parseShare('').layers, layer.id), layer.id).toBe(false)
    }

    const water = registry.layers.filter(layer => (layer.group || 'water') === 'water')
    const counts = groupActiveCount(water.map(layer => layerChecked(layer.defaultOn === true, undefined, layer.id)))
    expect(counts.on).toBe(0)
    expect(formatGroupCount(counts.on, counts.total)).toBe(`0/${counts.total}`)
    expect(groupCheckState(water.map(() => false))).toBe('off')

    expect(labelsOn('satellite', {})).toBe(true)
    expect(readFileSync('src/mapControl.ts', 'utf8')).toContain('value="satellite" checked')
  })

  it('lets Views presets and a share hash override the clean default', () => {
    const layers = registry.layers
    const available = layers.map(layer => layer.id)
    const cleanOn = layers
      .filter(layer => layerChecked(layer.defaultOn === true, undefined, layer.id))
      .map(layer => layer.id)
    expect(cleanOn).toEqual([])
    expect(activePresetId(available, cleanOn, layers)).toBeNull()

    for (const preset of VIEW_PRESETS) {
      const ids = presetLayerIds(layers, preset.id)
      expect(ids.length, preset.id).toBeGreaterThan(0)
      const next = applyPresetLayers(available, cleanOn, ids)
      expect(next, preset.id).toEqual(ids)
      expect(activePresetId(available, next, layers), preset.id).toBe(preset.id)
    }

    const reset = layers
      .filter(layer => layerChecked(layer.defaultOn === true, undefined, layer.id))
      .map(layer => layer.id)
    expect(reset).toEqual([])

    const saved = parseShare('#layers=id-pods,nhd-streams')
    expect(layerChecked(false, saved.layers, 'id-pods')).toBe(true)
    expect(layerChecked(false, saved.layers, 'nhd-streams')).toBe(true)
    expect(layerChecked(false, saved.layers, 'id-pou')).toBe(false)
    expect(layerChecked(false, parseShare('#lat=43.58&lng=-110.76&z=11').layers, 'id-pods')).toBe(false)
    expect(layerChecked(false, parseShare('#layers=-').layers, 'id-pods')).toBe(false)
  })
})
