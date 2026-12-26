/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest'
import {
  KEY_DEFAULT_OPEN,
  addLayerToKey,
  applyPresetToKey,
  catalogFromVisibleLayers,
  emptyLayerCatalog,
  keyLayerIds,
  keyStartsOpen,
  layerInKey,
  layerIsVisible,
  removeLayerFromKey,
  resetLayerCatalog,
  setKeyLayerVisible,
  toggleCatalogLayer,
  toggleGroupInKey,
  toggleKeyLayerVisible,
  visibleLayerIds,
} from './layerCatalog'
import { applyPresetLayers, presetLayerIds, type ViewPresetLayer } from './viewPresets'
import { parseShare, serializeShare } from './share'

const gallatin: ViewPresetLayer[] = [
  { id: 'mt-pou', sourceLayer: 'pou', group: 'water' },
  { id: 'mt-pods', sourceLayer: 'pods', group: 'water' },
  { id: 'mt-wells', sourceLayer: 'wells', group: 'water' },
  { id: 'usgs-gauges', group: 'water' },
  { id: 'water-curtailment', group: 'water' },
  { id: 'mt-parcels', sourceLayer: 'parcels', group: 'ownership' },
  { id: 'tax-lots', sourceLayer: 'taxlots', group: 'ownership' },
  { id: 'nhd-streams', sourceLayer: 'streams', group: 'water' },
]

describe('layer catalog and active Key', () => {
  it('adds a catalog layer to the Key and makes it visible immediately', () => {
    const next = addLayerToKey(emptyLayerCatalog(), 'mt-parcels')
    expect(layerInKey(next, 'mt-parcels')).toBe(true)
    expect(layerIsVisible(next, 'mt-parcels')).toBe(true)
    expect(keyLayerIds(next)).toEqual(['mt-parcels'])
    expect(visibleLayerIds(next)).toEqual(['mt-parcels'])
  })

  it('hides a Key layer from the map without removing it, then shows it again', () => {
    const added = addLayerToKey(emptyLayerCatalog(), 'mt-pou')
    const hidden = setKeyLayerVisible(added, 'mt-pou', false)
    expect(layerInKey(hidden, 'mt-pou')).toBe(true)
    expect(layerIsVisible(hidden, 'mt-pou')).toBe(false)
    expect(keyLayerIds(hidden)).toEqual(['mt-pou'])
    expect(visibleLayerIds(hidden)).toEqual([])
    const shown = toggleKeyLayerVisible(hidden, 'mt-pou')
    expect(layerInKey(shown, 'mt-pou')).toBe(true)
    expect(layerIsVisible(shown, 'mt-pou')).toBe(true)
  })

  it('removes a layer from the Key and hides it on the map', () => {
    const added = addLayerToKey(addLayerToKey(emptyLayerCatalog(), 'mt-parcels'), 'nhd-streams')
    const removed = removeLayerFromKey(added, 'mt-parcels')
    expect(layerInKey(removed, 'mt-parcels')).toBe(false)
    expect(layerIsVisible(removed, 'mt-parcels')).toBe(false)
    expect(keyLayerIds(removed)).toEqual(['nhd-streams'])
    expect(visibleLayerIds(removed)).toEqual(['nhd-streams'])
  })

  it('lets the catalog Added button drop a layer from the Key', () => {
    const added = toggleCatalogLayer(emptyLayerCatalog(), 'nv-grazing')
    expect(layerInKey(added, 'nv-grazing')).toBe(true)
    const removed = toggleCatalogLayer(added, 'nv-grazing')
    expect(layerInKey(removed, 'nv-grazing')).toBe(false)
    expect(layerIsVisible(removed, 'nv-grazing')).toBe(false)
  })

  it('adds every group layer to the Key, then removes them when all are already added', () => {
    const group = ['mt-pou', 'mt-pods', 'mt-wells']
    const added = toggleGroupInKey(emptyLayerCatalog(), group)
    expect(keyLayerIds(added)).toEqual(group)
    expect(visibleLayerIds(added)).toEqual(group)
    const removed = toggleGroupInKey(added, group)
    expect(keyLayerIds(removed)).toEqual([])
    expect(visibleLayerIds(removed)).toEqual([])
  })

  it('loads a Views preset into the Key as visible layers', () => {
    const available = gallatin.map(layer => layer.id)
    const water = presetLayerIds(gallatin, 'water')
    const started = addLayerToKey(emptyLayerCatalog(), 'nhd-streams')
    const next = applyPresetToKey(started, available, water)
    expect(keyLayerIds(next)).toEqual(water)
    expect(visibleLayerIds(next)).toEqual(water)
    expect(applyPresetLayers(available, visibleLayerIds(started), water)).toEqual(water)
    const ownership = applyPresetToKey(next, available, presetLayerIds(gallatin, 'ownership'))
    expect(keyLayerIds(ownership)).toEqual(['mt-parcels', 'tax-lots'])
    expect(visibleLayerIds(ownership)).toEqual(['mt-parcels', 'tax-lots'])
  })

  it('loads share-hash layers into the Key as visible, and writes only visible layers back', () => {
    const loaded = catalogFromVisibleLayers(parseShare('#layers=mt-pods,nhd-streams').layers || [])
    expect(keyLayerIds(loaded)).toEqual(['mt-pods', 'nhd-streams'])
    expect(visibleLayerIds(loaded)).toEqual(['mt-pods', 'nhd-streams'])
    const hidden = setKeyLayerVisible(loaded, 'mt-pods', false)
    expect(serializeShare({ layers: visibleLayerIds(hidden) })).toBe('#layers=nhd-streams')
    const removed = removeLayerFromKey(hidden, 'nhd-streams')
    expect(serializeShare({ layers: visibleLayerIds(removed) })).toBe('#layers=-')
  })

  it('resets the Key to the default visible set', () => {
    const dirty = addLayerToKey(emptyLayerCatalog(), 'mt-parcels')
    expect(resetLayerCatalog()).toEqual(emptyLayerCatalog())
    expect(keyLayerIds(dirty)).toEqual(['mt-parcels'])
  })

  it('opens the Key by default and still lets the user collapse it', () => {
    expect(KEY_DEFAULT_OPEN).toBe(true)
    expect(keyStartsOpen(null)).toBe(true)
    expect(keyStartsOpen(undefined)).toBe(true)
    expect(keyStartsOpen(true)).toBe(true)
    expect(keyStartsOpen(false)).toBe(false)

    const figure = document.createElement('figure')
    figure.id = 'map-legend'
    const details = document.createElement('details')
    details.open = keyStartsOpen(null)
    const summary = document.createElement('summary')
    summary.textContent = 'Key'
    details.append(summary)
    figure.append(details)
    document.body.append(figure)
    expect(details.open).toBe(true)
    details.open = false
    expect(details.open).toBe(false)
    expect(keyStartsOpen(details.open)).toBe(false)
    figure.remove()
  })
})
