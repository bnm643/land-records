import { describe, expect, it } from 'vitest'
import {
  POLYGON_HOVER_FILL,
  POLYGON_HOVER_LINE,
  clearHoverState,
  geometryArea,
  hoverCollection,
  hoverStateAfterMove,
  isHoverableFillLayer,
  pickHoverPolygon,
  type HoverHit,
} from './polygonHover'

const SMALL: GeoJSON.Polygon = {
  type: 'Polygon',
  coordinates: [[[-111.05, 45.67], [-111.04, 45.67], [-111.04, 45.68], [-111.05, 45.68], [-111.05, 45.67]]],
}
const LARGE: GeoJSON.Polygon = {
  type: 'Polygon',
  coordinates: [[[-111.2, 45.5], [-110.8, 45.5], [-110.8, 45.9], [-111.2, 45.9], [-111.2, 45.5]]],
}

function hit(layerId: string, geometry: GeoJSON.Geometry, id?: string): HoverHit {
  return { layer: { id: layerId, type: 'fill' }, geometry, id, properties: id ? { fid: id } : {} }
}

describe('universal polygon hover highlight', () => {
  it('treats every visible fill except the hover overlay as hoverable', () => {
    expect(isHoverableFillLayer('usfws-critical-habitat--0', 'fill')).toBe(true)
    expect(isHoverableFillLayer('mt-hunt--0', 'fill')).toBe(true)
    expect(isHoverableFillLayer('co-grazing--0', 'fill')).toBe(true)
    expect(isHoverableFillLayer('mt-public-land--0', 'fill')).toBe(true)
    expect(isHoverableFillLayer(POLYGON_HOVER_FILL, 'fill')).toBe(false)
    expect(isHoverableFillLayer(POLYGON_HOVER_LINE, 'line')).toBe(false)
    expect(isHoverableFillLayer('mt-hunt--1', 'line')).toBe(false)
  })

  it('picks the smallest polygon and writes a fill-plus-line collection', () => {
    const picked = pickHoverPolygon([
      hit('mt-hunt--0', LARGE, '309'),
      hit('usfws-critical-habitat--0', SMALL, 'trout'),
    ], layerId => layerId.startsWith('usfws') ? '#b45309' : '#9a3412')
    expect(picked?.layerId).toBe('usfws-critical-habitat--0')
    expect(picked?.fillColor).toBe('#b45309')
    expect(geometryArea(SMALL)).toBeLessThan(geometryArea(LARGE))
    const collection = hoverCollection(picked)
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0]?.geometry).toEqual(SMALL)
    expect(collection.features[0]?.properties?.fill).toBe('#b45309')
  })

  it('updates hover state on a new polygon and clears on empty ground', () => {
    const first = pickHoverPolygon([hit('mt-public-land--0', LARGE, 'blm')])
    const second = pickHoverPolygon([hit('co-gmu--0', SMALL, '42')])
    let state = hoverStateAfterMove(clearHoverState(), first)
    expect(state.key).toBe(first?.key)
    state = hoverStateAfterMove(state, second)
    expect(state.key).toBe(second?.key)
    expect(state.polygon?.layerId).toBe('co-gmu--0')
    state = hoverStateAfterMove(state, second)
    expect(state.key).toBe(second?.key)
    state = hoverStateAfterMove(state, null)
    expect(state).toEqual({ key: null, polygon: null })
    expect(hoverCollection(null).features).toEqual([])
    expect(clearHoverState()).toEqual({ key: null, polygon: null })
  })
})
