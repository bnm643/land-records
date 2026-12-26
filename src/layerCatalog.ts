/** Layer catalog membership versus map visibility.
 * The left catalog adds a layer to the Key. The Key can hide a layer
 * without dropping it from the working stack. The share hash lists visible layers.
 */

export interface LayerCatalogState {
  /** Layers staged in the Key, in the order they were added. */
  key: string[]
  /** Layers currently drawn on the map. Always a subset of `key`. */
  visible: string[]
}

export const KEY_DEFAULT_OPEN = true

export function emptyLayerCatalog(): LayerCatalogState {
  return { key: [], visible: [] }
}

function unique(ids: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of ids) {
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

function withVisibleSubset(state: LayerCatalogState): LayerCatalogState {
  const key = unique(state.key)
  const allowed = new Set(key)
  return {
    key,
    visible: unique(state.visible).filter(id => allowed.has(id)),
  }
}

export function layerInKey(state: LayerCatalogState, layerId: string): boolean {
  return state.key.includes(layerId)
}

export function layerIsVisible(state: LayerCatalogState, layerId: string): boolean {
  return state.visible.includes(layerId)
}

export function keyLayerIds(state: LayerCatalogState): string[] {
  return [...state.key]
}

export function visibleLayerIds(state: LayerCatalogState): string[] {
  return [...state.visible]
}

/** Add a layer to the Key and show it on the map immediately. */
export function addLayerToKey(state: LayerCatalogState, layerId: string): LayerCatalogState {
  if (!layerId) return withVisibleSubset(state)
  const key = state.key.includes(layerId) ? [...state.key] : [...state.key, layerId]
  const visible = state.visible.includes(layerId) ? [...state.visible] : [...state.visible, layerId]
  return withVisibleSubset({ key, visible })
}

/** Drop a layer from the Key and hide it on the map. */
export function removeLayerFromKey(state: LayerCatalogState, layerId: string): LayerCatalogState {
  return withVisibleSubset({
    key: state.key.filter(id => id !== layerId),
    visible: state.visible.filter(id => id !== layerId),
  })
}

/** Catalog `+` / `✓`: add and show, or remove and hide. */
export function toggleCatalogLayer(state: LayerCatalogState, layerId: string): LayerCatalogState {
  return layerInKey(state, layerId) ? removeLayerFromKey(state, layerId) : addLayerToKey(state, layerId)
}

/** Hide or show a Key layer without changing Key membership. */
export function setKeyLayerVisible(
  state: LayerCatalogState,
  layerId: string,
  visible: boolean,
): LayerCatalogState {
  if (!layerInKey(state, layerId)) return withVisibleSubset(state)
  if (visible) {
    if (state.visible.includes(layerId)) return withVisibleSubset(state)
    return withVisibleSubset({ key: [...state.key], visible: [...state.visible, layerId] })
  }
  return withVisibleSubset({
    key: [...state.key],
    visible: state.visible.filter(id => id !== layerId),
  })
}

export function toggleKeyLayerVisible(state: LayerCatalogState, layerId: string): LayerCatalogState {
  return setKeyLayerVisible(state, layerId, !layerIsVisible(state, layerId))
}

/** Add every group layer to the Key and show them, or remove them when all are already added. */
export function toggleGroupInKey(state: LayerCatalogState, groupIds: readonly string[]): LayerCatalogState {
  const ids = unique(groupIds)
  if (!ids.length) return withVisibleSubset(state)
  const allAdded = ids.every(id => layerInKey(state, id))
  let next = state
  if (allAdded) {
    for (const id of ids) next = removeLayerFromKey(next, id)
    return next
  }
  for (const id of ids) next = addLayerToKey(next, id)
  return next
}

/** Load a curated view: those layers fill the Key as visible; other overlays leave the Key. */
export function applyPresetToKey(
  state: LayerCatalogState,
  available: readonly string[],
  presetIds: readonly string[],
): LayerCatalogState {
  const allowed = new Set(available)
  const want = unique(presetIds.filter(id => allowed.has(id)))
  const keep = state.key.filter(id => !allowed.has(id))
  const key = unique([...want, ...keep])
  const visibleKeep = state.visible.filter(id => !allowed.has(id) && key.includes(id))
  return withVisibleSubset({ key, visible: unique([...want, ...visibleKeep]) })
}

/** Share hash layers load into the Key as visible. */
export function catalogFromVisibleLayers(layerIds: readonly string[]): LayerCatalogState {
  const ids = unique(layerIds)
  return { key: [...ids], visible: [...ids] }
}

export function resetLayerCatalog(defaultOnIds: readonly string[] = []): LayerCatalogState {
  return catalogFromVisibleLayers(defaultOnIds)
}

export function catalogAddedCount(state: LayerCatalogState, groupIds: readonly string[]): { on: number; total: number } {
  const ids = unique(groupIds)
  let on = 0
  for (const id of ids) if (layerInKey(state, id)) on += 1
  return { on, total: ids.length }
}

export function keyStartsOpen(rememberedOpen: boolean | null | undefined): boolean {
  if (rememberedOpen == null) return KEY_DEFAULT_OPEN
  return rememberedOpen
}
