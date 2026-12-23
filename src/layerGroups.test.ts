import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { layerGroupId, parseGroups, visibleGroups, type GroupedLayer } from './layerGroups'
import { layerMatchesState } from './states'

const groups = parseGroups([
  { id: 'water', title: 'Water', open: false },
  { id: 'ownership', title: 'Ownership' },
  { id: 'grazing', title: 'Grazing & conservation' },
  { id: 'hazards', title: 'Hazards & soils' },
  { id: 'imagery', title: 'Imagery', open: false, slot: 'imagery' },
])

function show(layers: GroupedLayer[], state = 'UT') {
  return visibleGroups(groups, layers, state, layerMatchesState, layer => layer.ready !== false)
    .map(group => group.id)
}

describe('layer groups', () => {
  it('reads titles and slots from the registry', () => {
    expect(groups.map(group => group.title)).toEqual([
      'Water',
      'Ownership',
      'Grazing & conservation',
      'Hazards & soils',
      'Imagery',
    ])
    expect(groups.find(group => group.id === 'imagery')?.slot).toBe('imagery')
  })

  it('groups a new state by the layer field, not by a state-specific list', () => {
    const layers: GroupedLayer[] = [
      { id: 'wy-pods', group: 'water', state: 'WY' },
      { id: 'wy-parcels', group: 'ownership', state: 'WY' },
      { id: 'wy-grazing', group: 'grazing', state: 'WY' },
    ]
    expect(layerGroupId(layers[0])).toBe('water')
    expect(show(layers, 'WY')).toEqual(['water', 'ownership', 'grazing', 'imagery'])
  })

  it('hides hazards until a layer exists and keeps imagery for the slider', () => {
    expect(show([
      { id: 'ut-pods', group: 'water', state: 'UT' },
      { id: 'ut-parcels', group: 'ownership', state: 'UT' },
      { id: 'co-pods', group: 'water', state: 'CO' },
    ], 'UT')).toEqual(['water', 'ownership', 'imagery'])
  })

  it('shows hazards once a layer names that group', () => {
    expect(show([
      { id: 'ut-soils', group: 'hazards', state: 'UT' },
    ])).toEqual(['hazards', 'imagery'])
  })

  it('drops a layer that is not ready', () => {
    expect(show([
      { id: 'ut-pods', group: 'water', state: 'UT', ready: false },
    ])).toEqual(['imagery'])
  })

  it('styles parent group headers as sticky collapsible sections above indented child rows', () => {
    const css = readFileSync('src/style.css', 'utf8')
    const app = readFileSync('src/publicApp.ts', 'utf8')
    expect(app).toContain("details.className = 'layer-group'")
    expect(app).toContain("summary.className = 'layer-group-header'")
    expect(app).toContain("body.className = 'layer-group-body'")
    expect(app).toContain("count.className = 'layer-group-count'")
    expect(css).toMatch(/\.layer-group-header \{[^}]*position: sticky;[^}]*top: 0;/s)
    expect(css).toMatch(/\.layer-group-body \{[^}]*border-inline-start:/s)
    expect(css).toContain('.layer-group-header::before')
    expect(css).toContain('.layer-group-count')
  })
})
