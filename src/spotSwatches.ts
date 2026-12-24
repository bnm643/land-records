/** "Layers at this spot" swatches grouped by their left-sidebar section. */

import type { LayerGroupDef } from './layerGroups'

export const OTHER_SPOT_SECTION = 'Other'

export interface SpotSectionLayer {
  id: string
  group?: string | null
}

/** Sidebar section order and titles from layers.json, used when the caller has no registry groups. */
export const DEFAULT_SPOT_SECTIONS: LayerGroupDef[] = [
  { id: 'water', title: 'Water' },
  { id: 'ownership', title: 'Ownership' },
  { id: 'grazing', title: 'Grazing & conservation' },
  { id: 'natural_resources', title: 'Natural resources' },
  { id: 'hazards', title: 'Hazards' },
  { id: 'climate', title: 'Terrain & Climate' },
  { id: 'weather', title: 'Weather' },
  { id: 'field', title: 'Field overlays' },
  { id: 'infrastructure', title: 'Infrastructure & Utilities' },
  { id: 'reference', title: 'Land & reference' },
  { id: 'hunting', title: 'Hunting & Wildlife' },
  { id: 'terrain', title: 'Elevation' },
  { id: 'imagery', title: 'Imagery' },
]

export interface SpotSwatchItem<T = unknown> {
  layerId: string
  section: string
  item: T
}

export interface SpotSwatchSection<T = unknown> {
  section: string
  items: T[]
}

function sectionsOf(groups: readonly LayerGroupDef[] | null | undefined): readonly LayerGroupDef[] {
  return groups && groups.length ? groups : DEFAULT_SPOT_SECTIONS
}

/** User-facing sidebar section title for a layer. Ungrouped layers sit in Water,
 * the same default the sidebar uses; an unknown group id falls back to Other. */
export function spotSectionTitle(
  layerId: string,
  layers: readonly SpotSectionLayer[],
  groups?: readonly LayerGroupDef[] | null,
): string {
  const sections = sectionsOf(groups)
  const layer = layers.find(item => item.id === layerId)
  if (!layer) return OTHER_SPOT_SECTION
  const groupId = layer.group || 'water'
  return sections.find(group => group.id === groupId)?.title || OTHER_SPOT_SECTION
}

/** Group swatches by sidebar section in canonical sidebar order, keeping
 * encounter order inside each section. Other goes last. */
export function groupSpotSwatchesBySection<T>(
  rows: readonly SpotSwatchItem<T>[],
  groups?: readonly LayerGroupDef[] | null,
): SpotSwatchSection<T>[] {
  const order = sectionsOf(groups).map(group => group.title)
  const rank = (section: string) => {
    const index = order.indexOf(section)
    return index === -1 ? order.length : index
  }
  const buckets = new Map<string, T[]>()
  for (const row of rows) {
    const list = buckets.get(row.section)
    if (list) list.push(row.item)
    else buckets.set(row.section, [row.item])
  }
  return [...buckets.entries()]
    .map(([section, items]) => ({ section, items }))
    .sort((a, b) => rank(a.section) - rank(b.section))
}
