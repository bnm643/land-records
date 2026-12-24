/** Layer-panel groups. Titles, order, and which group a layer belongs to
 * come from layers.json. The panel does not hard-code a list per state.
 */

export interface LayerGroupDef {
  id: string
  title: string
  /** Registry hint only. The sidebar starts every group collapsed and ignores this on paint and viewport rebuilds. */
  open?: boolean
  /** Named slot the panel moves into this group. `imagery` is the Wayback slider. */
  slot?: string
}

export interface GroupedLayer {
  id: string
  group?: string | null
  state?: string | null
  ready?: boolean
}

export function parseGroups(raw: unknown): LayerGroupDef[] {
  if (!Array.isArray(raw)) return []
  const groups: LayerGroupDef[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const item = row as Partial<LayerGroupDef>
    if (!item.id || !item.title) continue
    groups.push({
      id: String(item.id),
      title: String(item.title),
      open: Boolean(item.open),
      ...(item.slot ? { slot: String(item.slot) } : {}),
    })
  }
  return groups
}

export function layerGroupId(layer: GroupedLayer): string {
  return layer.group || 'water'
}

/** Groups that have a layer for this state, plus any group that carries a slot
 * (the imagery slider) even when it has no tile layer. Empty groups such as
 * hazards stay out until a layer names them.
 */
export function visibleGroups(
  groups: LayerGroupDef[],
  layers: GroupedLayer[],
  selected: string,
  matches: (layerState: string | null | undefined, selected: string) => boolean,
  published: (layer: GroupedLayer) => boolean,
): LayerGroupDef[] {
  const counts = new Map<string, number>()
  for (const layer of layers) {
    if (!published(layer) || !matches(layer.state, selected)) continue
    const id = layerGroupId(layer)
    counts.set(id, (counts.get(id) || 0) + 1)
  }
  return groups.filter(group => group.slot || (counts.get(group.id) || 0) > 0)
}
