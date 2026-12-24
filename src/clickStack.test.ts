import { describe, expect, it } from 'vitest'
import { dedupeStack, orderStackTopToBottom, stackIdentity, visiblePolygonStack, type StackHit } from './clickStack'

const habitat: StackHit = {
  layerId: 'mt-sage-grouse',
  title: 'Sage-grouse habitat',
  sourceLayer: 'sagegrouse',
  properties: { cls: 'phma', gid: 'hab-1' },
  geometryType: 'Polygon',
  paintIndex: 4,
}

const forest: StackHit = {
  layerId: 'mt-public-land',
  title: 'Public land',
  sourceLayer: 'publicland',
  properties: { mgr: 'USFS', gid: 'forest-1', unit: 'Gallatin National Forest' },
  geometryType: 'MultiPolygon',
  paintIndex: 2,
}

const hunt: StackHit = {
  layerId: 'mt-hunt',
  title: 'Hunting districts',
  sourceLayer: 'hunt',
  properties: { unit: '301', gid: 'hd-301' },
  geometryType: 'Polygon',
  paintIndex: 6,
}

const duplicateForest: StackHit = {
  ...forest,
  paintId: 'mt-public-land--1',
}

const stream: StackHit = {
  layerId: 'nhd-streams',
  title: 'Streams',
  sourceLayer: 'streams',
  properties: { gnis_name: 'East Gallatin River' },
  geometryType: 'LineString',
  paintIndex: 8,
}

describe('overlapping polygon stack', () => {
  it('deduplicates by layer and feature identity', () => {
    expect(stackIdentity(forest)).toBe('mt-public-land|forest-1')
    expect(dedupeStack([forest, duplicateForest, habitat]).map(item => item.layerId)).toEqual([
      'mt-public-land',
      'mt-sage-grouse',
    ])
  })

  it('orders the stack top-to-bottom and drops non-polygons', () => {
    const stacked = visiblePolygonStack([forest, habitat, hunt, stream, duplicateForest])
    expect(stacked.map(item => item.layerId)).toEqual(['mt-hunt', 'mt-sage-grouse', 'mt-public-land'])
    expect(orderStackTopToBottom([forest, hunt]).map(item => item.layerId)).toEqual(['mt-hunt', 'mt-public-land'])
  })

  it('keeps query order when paint index is absent', () => {
    const topFirst = visiblePolygonStack([
      { ...hunt, paintIndex: undefined },
      { ...habitat, paintIndex: undefined },
      { ...forest, paintIndex: undefined },
    ])
    expect(topFirst.map(item => item.layerId)).toEqual(['mt-hunt', 'mt-sage-grouse', 'mt-public-land'])
  })
})
