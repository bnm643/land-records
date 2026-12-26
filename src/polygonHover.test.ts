import { describe, expect, it } from 'vitest'
import {
  POLYGON_HOVER_FILL,
  POLYGON_HOVER_FILL_FALLBACK,
  POLYGON_HOVER_FILL_OPACITY,
  POLYGON_HOVER_LINE,
  POLYGON_HOVER_VT_FILL,
  POLYGON_HOVER_VT_LINE,
  clearHoverState,
  geometryArea,
  hoverCollection,
  hoverFeatureFilter,
  hoverFillColor,
  hoverKey,
  hoverStateAfterMove,
  isHoverableFillLayer,
  isRegionalBoundaryLayer,
  isTiledSourceHit,
  pickHoverPolygon,
  vectorHoverAction,
  vectorHoverLayerFilter,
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
    expect(isHoverableFillLayer('id-access--0', 'fill')).toBe(true)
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

  it('picks the top stacked polygon when fills overlap near Bozeman', () => {
    const picked = pickHoverPolygon([
      hit('mt-grazing--0', LARGE, '309'),
      hit('mt-parcels--0', SMALL, 'trout'),
    ], undefined, layerId => layerId.startsWith('mt-grazing') ? 4 : 1)
    expect(picked?.layerId).toBe('mt-grazing--0')
  })

  it('picks the smallest polygon and writes a fill-plus-line collection', () => {
    const picked = pickHoverPolygon([
      hit('mt-grazing--0', LARGE, '309'),
      hit('id-access--0', SMALL, 'trout'),
    ], layerId => layerId.startsWith('id-access') ? '#b45309' : '#9a3412')
    expect(picked?.layerId).toBe('id-access--0')
    expect(picked?.fillColor).toBe('#b45309')
    expect(geometryArea(SMALL)).toBeLessThan(geometryArea(LARGE))
    const collection = hoverCollection(picked)
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0]?.geometry).toEqual(SMALL)
    expect(collection.features[0]?.properties?.fill).toBe('#b45309')
  })

  it('updates hover state on a new polygon and clears on empty ground', () => {
    const first = pickHoverPolygon([hit('mt-public-land--0', LARGE, 'blm')])
    const second = pickHoverPolygon([hit('id-access--0', SMALL, '42')])
    let state = hoverStateAfterMove(clearHoverState(), first)
    expect(state.key).toBe(first?.key)
    state = hoverStateAfterMove(state, second)
    expect(state.key).toBe(second?.key)
    expect(state.polygon?.layerId).toBe('id-access--0')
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
    expect(pickHoverPolygon([withProps('nifc-fires--0', SMALL, { DM: '3' })], () => drought)?.fillColor).toBe('#e60000')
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

describe('multi-tile vector polygon hover', () => {
  const vt = (
    layerId: string,
    properties: Record<string, unknown>,
    id?: string | number,
    sourceLayer = 'grazing',
  ): HoverHit => ({
    layer: { id: layerId, type: 'fill', source: `src-${layerId.replace(/--\d+$/, '')}`, 'source-layer': sourceLayer },
    geometry: LARGE,
    properties,
    ...(id != null ? { id } : {}),
  })

  it('matches a grazing allotment by its feature id (gid) across every tile', () => {
    expect(hoverFeatureFilter(vt('id-grazing--0', { name: 'Antelope', num: 'ID11000', ac: 7468 }, 1100)))
      .toEqual(['==', ['id'], 1100])
  })

  it('falls back to allotment num / name when a grazing feature has no id', () => {
    expect(hoverFeatureFilter(vt('id-grazing--0', { name: 'Antelope', num: 'ID11000' })))
      .toEqual(['==', ['get', 'num'], 'ID11000'])
    expect(hoverFeatureFilter(vt('id-grazing--0', { name: 'Antelope' })))
      .toEqual(['==', ['get', 'name'], 'Antelope'])
  })

  it('uses the feature id for public land, since unit names repeat across separate features', () => {
    expect(hoverFeatureFilter(vt('id-public-land--0', { mgr: 'USFS', unit: 'Boise National Forest' }, 72, 'publicland')))
      .toEqual(['==', ['id'], 72])
    expect(hoverFeatureFilter(vt('id-public-land--0', { mgr: 'USFS', unit: 'Boise National Forest' }, undefined, 'publicland')))
      .toEqual(['all', ['==', ['get', 'unit'], 'Boise National Forest'], ['==', ['get', 'mgr'], 'USFS']])
  })

  it('matches places of use by promoted gid id or gid property, then wr', () => {
    expect(hoverFeatureFilter(vt('id-pou--0', { gid: 'abc', wr: '37-1' }, 'abc', 'pou'))).toEqual(['==', ['id'], 'abc'])
    expect(hoverFeatureFilter(vt('id-pou--0', { gid: 'abc', wr: '37-1' }, undefined, 'pou'))).toEqual(['==', ['get', 'gid'], 'abc'])
    expect(hoverFeatureFilter(vt('co-pou--0', { wr: '12-3' }, undefined, 'pou'))).toEqual(['==', ['get', 'wr'], '12-3'])
  })

  it('matches parcels by promoted gid id, then gid / pid', () => {
    expect(hoverFeatureFilter(vt('id-parcels--0', { gid: '16001', pid: 'R1' }, '16001', 'parcels'))).toEqual(['==', ['id'], '16001'])
    expect(hoverFeatureFilter(vt('id-parcels--0', { pid: 'R1' }, undefined, 'parcels'))).toEqual(['==', ['get', 'pid'], 'R1'])
  })

  it('returns null for hits with no source and for tiled features with no identity', () => {
    expect(hoverFeatureFilter({ layer: { id: 'id-access--0', type: 'fill' }, geometry: SMALL, properties: { name: 'x' }, id: 4 })).toBeNull()
    expect(hoverFeatureFilter(vt('id-easements--0', { holder: 'IDL' }, undefined, 'easements'))).toBeNull()
    expect(hoverFeatureFilter(vt('id-easements--0', {}, undefined, 'easements'))).toBeNull()
  })

  it('matches a tiled GeoJSON hunt or access polygon by feature id even without a source-layer', () => {
    expect(hoverFeatureFilter({
      layer: { id: 'id-gmu--0', type: 'fill', source: 'src-id-gmu' },
      geometry: LARGE,
      properties: { fid: '1:50:50:', unit: '50', label: '50' },
      id: '1:50:50:',
    })).toEqual(['==', ['id'], '1:50:50:'])
    expect(hoverFeatureFilter({
      layer: { id: 'id-access--0', type: 'fill', source: 'src-id-access' },
      geometry: SMALL,
      properties: { fid: '2:yes:yes:' },
    })).toEqual(['==', ['get', 'fid'], '2:yes:yes:'])
  })

  it('gives every tile chunk of one allotment the same key, and different allotments different keys', () => {
    const left = { ...vt('id-grazing--0', { num: 'ID11000' }, 1100), geometry: SMALL }
    const right = vt('id-grazing--0', { num: 'ID11000' }, 1100)
    const other = vt('id-grazing--0', { num: 'ID11001' }, 1101)
    expect(hoverKey(left)).toBe(hoverKey(right))
    expect(hoverKey(left)).not.toBe(hoverKey(other))
    const picked = pickHoverPolygon([right])
    expect(picked?.vector).toEqual({ source: 'src-id-grazing', sourceLayer: 'grazing', filter: ['==', ['id'], 1100] })
  })

  it('includes the geometry bbox in fallback keys so chunk-to-chunk moves are not stuck', () => {
    const a: HoverHit = { layer: { id: 'feed--0', type: 'fill' }, geometry: SMALL, properties: { name: 'same' } }
    const b: HoverHit = { layer: { id: 'feed--0', type: 'fill' }, geometry: LARGE, properties: { name: 'same' } }
    expect(hoverKey(a)).not.toBe(hoverKey(b))
    const noIdChunkA = { ...vt('id-easements--0', { holder: 'IDL' }, undefined, 'easements'), geometry: SMALL }
    const noIdChunkB = vt('id-easements--0', { holder: 'IDL' }, undefined, 'easements')
    expect(hoverKey(noIdChunkA)).not.toBe(hoverKey(noIdChunkB))
    expect(pickHoverPolygon([noIdChunkA])).toBeNull()
  })

  it('never treats the dynamic vector hover layers as hoverable fills', () => {
    expect(isHoverableFillLayer(POLYGON_HOVER_VT_FILL, 'fill')).toBe(false)
    expect(isHoverableFillLayer(POLYGON_HOVER_VT_LINE, 'line')).toBe(false)
    expect(isHoverableFillLayer(POLYGON_HOVER_VT_LINE, 'fill')).toBe(false)
  })

  it('updates filters within one source-layer, recreates across sources, and clears cleanly', () => {
    const a = pickHoverPolygon([vt('id-grazing--0', { num: 'ID11000' }, 1100)])
    const b = pickHoverPolygon([vt('id-grazing--0', { num: 'ID11001' }, 1101)])
    const land = pickHoverPolygon([vt('id-public-land--0', { unit: 'X' }, 5, 'publicland')])
    const geo: HoverHit = { layer: { id: 'feed--0', type: 'fill' }, geometry: SMALL, id: 'h' }
    const g = pickHoverPolygon([geo])
    expect(vectorHoverAction(null, a)).toBe('recreate')
    expect(vectorHoverAction({ source: 'src-id-grazing', sourceLayer: 'grazing' }, b)).toBe('update')
    expect(vectorHoverAction({ source: 'src-id-grazing', sourceLayer: 'grazing' }, land)).toBe('recreate')
    expect(vectorHoverAction({ source: 'src-id-grazing', sourceLayer: 'grazing' }, g)).toBe('fallback')
    expect(vectorHoverAction({ source: 'src-id-grazing', sourceLayer: 'grazing' }, null)).toBe('clear')
    expect(vectorHoverAction(null, null)).toBe('none')
    let state = hoverStateAfterMove(clearHoverState(), a)
    state = hoverStateAfterMove(state, b)
    expect(state.key).toBe(b?.key)
    state = hoverStateAfterMove(state, null)
    expect(state).toEqual({ key: null, polygon: null })
  })

  it('keeps the hovered layer filter when building the vector hover filter', () => {
    expect(vectorHoverLayerFilter(undefined, ['==', ['id'], 1])).toEqual(['==', ['id'], 1])
    expect(vectorHoverLayerFilter(['==', ['get', 'st'], 'ID'], ['==', ['id'], 1]))
      .toEqual(['all', ['==', ['get', 'st'], 'ID'], ['==', ['id'], 1]])
  })
})

describe('regional and tiled polygon hover', () => {
  it('skips hover on hunt units, habitat, winter range, and other regional outlines', () => {
    for (const id of [
      'id-gmu--0', 'co-gmu--0', 'mt-hunt--0', 'ut-gmu--0', 'or-wmu--0', 'nv-hunt--0',
      'wy-elk--0', 'az-gmu--0', 'wa-gmu--0', 'nm-gmu--0', 'ca-deer--0',
      'id-sage-grouse--0', 'co-winter-elk--0', 'usfws-critical-habitat--0', 'id-migration--0',
      'id-basins--0', 'co-districts--0', 'ok-aquifers--0', 'ut-areas--0', 'az-ama--0',
      'nj-pinelands--0', 'tx-edwards--0', 'usda-phzm--0', 'usdm-drought--0', 'nv-wma--0',
    ]) {
      expect(isRegionalBoundaryLayer(id), id).toBe(true)
      expect(isHoverableFillLayer(id, 'fill'), id).toBe(false)
    }
    expect(isRegionalBoundaryLayer('id-pou--0')).toBe(false)
    expect(isHoverableFillLayer('id-access--0', 'fill')).toBe(true)
    expect(isHoverableFillLayer('id-parcels--0', 'fill')).toBe(true)
    expect(isHoverableFillLayer('opportunity-zones--0', 'fill')).toBe(true)
    const gmu = hit('id-gmu--0', LARGE, '1:50:50:')
    const pou = hit('id-pou--0', SMALL, 'pou')
    expect(pickHoverPolygon([gmu])).toBeNull()
    expect(pickHoverPolygon([gmu, pou])?.layerId).toBe('id-pou--0')
  })

  it('highlights a tiled GeoJSON access polygon from its source filter, never the clipped chunk', () => {
    const tiled: HoverHit = {
      layer: { id: 'id-access--0', type: 'fill', source: 'src-id-access' },
      geometry: LARGE,
      properties: { fid: '2:yes:yes:', name: 'Access tract' },
      id: '2:yes:yes:',
    }
    expect(isTiledSourceHit(tiled)).toBe(true)
    const picked = pickHoverPolygon([tiled])
    expect(picked?.vector).toEqual({
      source: 'src-id-access',
      sourceLayer: '',
      filter: ['==', ['id'], '2:yes:yes:'],
    })
    expect(vectorHoverAction(null, picked)).toBe('recreate')
  })

  it('does not hover a tiled polygon that has no identity, so a tile rectangle is never drawn', () => {
    const clipped: HoverHit = {
      layer: { id: 'zoning--0', type: 'fill', source: 'src-zoning' },
      geometry: LARGE,
      properties: {},
    }
    expect(pickHoverPolygon([clipped])).toBeNull()
    expect(hoverCollection(pickHoverPolygon([clipped])).features).toEqual([])
  })
})
