import { describe, expect, it } from 'vitest'
import { paintStack, stackRank } from './map/hitPriority'
import {
  activePolygonStack,
  defaultPolygonStack,
  formatPolygonHoverReadout,
  layerStackKind,
  linePaintIdsAbovePolygons,
  orderKeyLayerIds,
  polygonPaintMoveOrder,
  polygonStackRank,
  promotePolygonLayer,
  restoreSpotlightPaint,
  showsFrontButton,
  showsFrontForSection,
  snapshotSpotlightPaint,
  spotlightPaintFor,
  topPolygonLayerId,
  uniquePolygonLayerIds,
  type StackLayer,
} from './polygonStack'

const LAYERS: StackLayer[] = [
  { id: 'mt-public-land', styles: [{ type: 'fill' }, { type: 'line' }] },
  { id: 'mt-parcels', styles: [{ type: 'fill' }, { type: 'line' }] },
  { id: 'nhd-streams', styles: [{ type: 'line' }] },
  { id: 'mt-pou', styles: [{ type: 'fill' }, { type: 'line' }] },
  { id: 'mt-pods', styles: [{ type: 'circle' }] },
  { id: 'blm-mining-claims', styles: [{ type: 'fill' }, { type: 'line' }] },
  { id: 'nv-grazing', styles: [{ type: 'fill' }, { type: 'line' }] },
]

describe('polygon stack promotion', () => {
  it('starts with later registry polygons on top and promotes one layer above the others', () => {
    const stack = defaultPolygonStack(LAYERS)
    expect(stack[0]).toBe('nv-grazing')
    expect(stack).toContain('mt-public-land')
    const promoted = promotePolygonLayer(stack, 'mt-parcels')
    expect(promoted[0]).toBe('mt-parcels')
    expect(promoted.indexOf('mt-parcels')).toBeLessThan(promoted.indexOf('nv-grazing'))
    expect(polygonStackRank(promoted, 'mt-parcels--0')).toBeGreaterThan(polygonStackRank(promoted, 'nv-grazing--0'))
  })

  it('keeps points and lines above every polygon after a promote', () => {
    const stack = promotePolygonLayer(defaultPolygonStack(LAYERS), 'mt-public-land')
    const paint = polygonPaintMoveOrder(
      ['mt-public-land--0', 'mt-public-land--1', 'mt-parcels--0', 'nv-grazing--0', 'nhd-streams--0', 'mt-pods--0'],
      stack,
      id => id.replace(/--\d+$/, ''),
    )
    const polygons = paint.filter(id => !id.startsWith('nhd-streams') && !id.startsWith('mt-pods'))
    expect(polygons.at(-1)?.startsWith('mt-public-land')).toBe(true)
    const lines = linePaintIdsAbovePolygons(
      ['mt-public-land--1', 'nhd-streams--0', 'mt-pods--0'],
      id => id.startsWith('nhd-streams') ? 'line' : id.startsWith('mt-pods') ? 'point' : 'polygon',
    )
    expect(lines).toEqual(['nhd-streams--0'])
    const raised = paintStack(['mt-public-land--0', 'nhd-streams--0', 'mt-pods--0', 'mt-parcels--0'])
    expect(stackRank('mt-pods--0')).toBeGreaterThan(stackRank('mt-public-land--0'))
    expect(raised.indexOf('mt-pods--0')).toBeGreaterThan(raised.indexOf('mt-public-land--0'))
    expect(raised.indexOf('mt-pods--0')).toBeGreaterThan(raised.indexOf('mt-parcels--0'))
  })
})

describe('Key order and Front visibility', () => {
  it('lists points, then lines, then polygons from top to bottom', () => {
    const stack = promotePolygonLayer(defaultPolygonStack(LAYERS), 'mt-parcels')
    const ordered = orderKeyLayerIds(
      ['mt-public-land', 'nhd-streams', 'mt-pods', 'mt-parcels', 'blm-mining-claims'],
      id => layerStackKind(LAYERS.find(layer => layer.id === id)),
      stack,
    )
    expect(ordered).toEqual(['mt-pods', 'nhd-streams', 'mt-parcels', 'blm-mining-claims', 'mt-public-land'])
  })

  it('shows Front only on a non-top polygon when two or more polygon layers are active', () => {
    const active = activePolygonStack(
      promotePolygonLayer(defaultPolygonStack(LAYERS), 'mt-parcels'),
      ['mt-parcels', 'mt-public-land', 'blm-mining-claims'],
    )
    expect(active[0]).toBe('mt-parcels')
    expect(showsFrontButton('mt-parcels', active)).toBe(false)
    expect(showsFrontButton('mt-public-land', active)).toBe(true)
    expect(showsFrontButton('blm-mining-claims', active)).toBe(true)
    expect(showsFrontButton('mt-parcels', ['mt-parcels'])).toBe(false)
    expect(showsFrontForSection(['mt-public-land'], active)).toBe(true)
    expect(showsFrontForSection(['mt-parcels'], active)).toBe(false)
    expect(showsFrontForSection(['nv-grazing'], active)).toBe(false)
  })
})

describe('hover spotlight restore', () => {
  it('dims other fills, crispens the focused outline, and restores the original paint', () => {
    const focused = { fillOpacity: 0.22, lineOpacity: 0.7, lineWidth: 1.2 }
    const other = { fillOpacity: 0.18, lineOpacity: 0.8, lineWidth: 1 }
    const lit = spotlightPaintFor(focused, 'focus')
    const dimmed = spotlightPaintFor(other, 'dim')
    expect(lit.lineOpacity).toBeGreaterThanOrEqual(0.95)
    expect(lit.lineWidth).toBeGreaterThan(focused.lineWidth)
    expect(lit.fillOpacity).toBe(focused.fillOpacity)
    expect(dimmed.fillOpacity).toBeLessThan(other.fillOpacity as number)
    expect(dimmed.lineWidth).toBe(other.lineWidth)
    const snap = snapshotSpotlightPaint('mt-parcels--0', other)
    expect(restoreSpotlightPaint(snap)).toEqual(other)
    expect(restoreSpotlightPaint(snapshotSpotlightPaint('mt-parcels--0', focused))).toEqual(focused)
  })
})

describe('top polygon hover readout', () => {
  it('names one layer, or the top layer plus the count underneath', () => {
    expect(formatPolygonHoverReadout('Unpatented mining claims (BLM)', 1)).toBe('Unpatented mining claims (BLM)')
    expect(formatPolygonHoverReadout('Unpatented mining claims (BLM)', 3)).toBe('Unpatented mining claims (BLM) · +2 layers')
    expect(formatPolygonHoverReadout('Public land', 2)).toBe('Public land · +1 layer')
    expect(formatPolygonHoverReadout('', 2)).toBe('')
  })

  it('picks the top stacked polygon among overlapping layers near Bozeman', () => {
    const stack = promotePolygonLayer(defaultPolygonStack(LAYERS), 'blm-mining-claims')
    const owners = uniquePolygonLayerIds(
      ['mt-public-land--0', 'mt-parcels--0', 'blm-mining-claims--0', 'nhd-streams--0'],
      id => id.replace(/--\d+$/, ''),
      id => layerStackKind(LAYERS.find(layer => layer.id === id)) === 'polygon',
    )
    expect(owners).toEqual(['mt-public-land', 'mt-parcels', 'blm-mining-claims'])
    expect(topPolygonLayerId(owners, stack)).toBe('blm-mining-claims')
  })
})
