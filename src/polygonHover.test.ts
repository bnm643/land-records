import { describe, expect, it } from 'vitest'
import {
  POLYGON_HOVER_FILL,
  POLYGON_HOVER_FILL_FALLBACK,
  POLYGON_HOVER_FILL_OPACITY,
  POLYGON_HOVER_LINE,
  clearHoverState,
  geometryArea,
  hoverCollection,
  hoverFillColor,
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

  it('never highlights administrative basins, whose tile-clipped fills are straight-edged rectangles', () => {
    expect(isHoverableFillLayer('id-basins--0', 'fill')).toBe(false)
    expect(isHoverableFillLayer('mt-basins--0', 'fill')).toBe(false)
    expect(isHoverableFillLayer('id-basins', 'fill')).toBe(false)
    expect(isHoverableFillLayer('or-basins--0', 'fill')).toBe(false)
    expect(isHoverableFillLayer('id-pou--0', 'fill')).toBe(true)
    expect(isHoverableFillLayer('mt-public-land--0', 'fill')).toBe(true)
    const basin = hit('id-basins--0', LARGE, 'basin')
    const pou = hit('id-pou--0', SMALL, 'pou')
    expect(pickHoverPolygon([basin])).toBeNull()
    expect(pickHoverPolygon([basin, pou])?.layerId).toBe('id-pou--0')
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

describe('hover keeps the polygon true color', () => {
  const MGR_MATCH = ['match', ['get', 'mgr'], 'BLM', '#c4a35a', 'USFS', '#2f6f4e', 'STATE', '#3d6cb5', '#9a8b78']
  const withProps = (layerId: string, geometry: GeoJSON.Geometry, properties: Record<string, unknown>): HoverHit =>
    ({ layer: { id: layerId, type: 'fill' }, geometry, properties })

  it('resolves data-driven match colors from the hovered feature', () => {
    expect(pickHoverPolygon([withProps('mt-public-land--0', SMALL, { mgr: 'USFS' })], () => MGR_MATCH)?.fillColor).toBe('#2f6f4e')
    expect(pickHoverPolygon([withProps('mt-public-land--0', SMALL, { mgr: 'BLM' })], () => MGR_MATCH)?.fillColor).toBe('#c4a35a')
    expect(pickHoverPolygon([withProps('mt-public-land--0', SMALL, { mgr: 'ZZZ' })], () => MGR_MATCH)?.fillColor).toBe('#9a8b78')
    const drought = ['match', ['to-number', ['get', 'DM']], 0, '#ffff00', 3, '#e60000', '#ffff00']
    expect(pickHoverPolygon([withProps('usdm-drought--0', SMALL, { DM: '3' })], () => drought)?.fillColor).toBe('#e60000')
    const alerts = ['get', 'color']
    expect(pickHoverPolygon([withProps('weather-nws-alerts--0', SMALL, { color: '#ff0000' })], () => alerts)?.fillColor).toBe('#ff0000')
    const feed = ['case', ['==', ['get', 'role'], 'saved'], '#111111', '#222222']
    expect(pickHoverPolygon([withProps('feed--0', SMALL, { role: 'saved' })], () => feed)?.fillColor).toBe('#111111')
    expect(pickHoverPolygon([withProps('feed--0', SMALL, { role: 'other' })], () => feed)?.fillColor).toBe('#222222')
  })

  it('falls back to a neutral white sheen, never amber, when a data-driven color cannot be resolved', () => {
    expect(POLYGON_HOVER_FILL_FALLBACK).toBe('#ffffff')
    expect(POLYGON_HOVER_FILL_FALLBACK).not.toBe('#f59e0b')
    expect(hoverFillColor(MGR_MATCH)).toBe('#ffffff')
    expect(hoverFillColor(['interpolate', ['linear'], ['zoom'], 1, '#000000'])).toBe('#ffffff')
    expect(hoverFillColor(undefined)).toBe('#ffffff')
    expect(pickHoverPolygon([hit('mt-public-land--0', SMALL, 'x')], () => ['interpolate', ['linear'], ['zoom'], 1, '#000000'])?.fillColor).toBe('#ffffff')
    expect(POLYGON_HOVER_FILL_OPACITY).toBeLessThanOrEqual(0.24)
  })
})
