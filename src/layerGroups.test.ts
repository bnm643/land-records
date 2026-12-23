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
})
