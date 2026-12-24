import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isHoverableFillLayer, isRegionalBoundaryLayer } from './polygonHover'

interface PaintLayer {
  id: string
  group?: string
  sourceLayer?: string | null
  styles?: Array<{ type: string }>
}

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as { layers: PaintLayer[] }

function fillLayers(): PaintLayer[] {
  return registry.layers.filter(layer => (layer.styles || []).some(style => style.type === 'fill'))
}

describe('every polygon layer hover classification', () => {
  it('skips hover on every regional hunt, habitat, basin, and aquifer fill', () => {
    const regional = fillLayers().filter(layer => isRegionalBoundaryLayer(layer.id) || isRegionalBoundaryLayer(`${layer.id}--0`))
    expect(regional.length).toBeGreaterThan(20)
    for (const layer of regional) {
      expect(isHoverableFillLayer(`${layer.id}--0`, 'fill'), layer.id).toBe(false)
    }
    const hunt = fillLayers().filter(layer => layer.sourceLayer === 'hunt')
    expect(hunt.map(layer => layer.id).sort()).toEqual([
      'az-gmu', 'ca-deer', 'co-gmu', 'id-gmu', 'mt-hunt', 'nm-gmu', 'nv-hunt', 'or-wmu', 'ut-gmu', 'wa-gmu', 'wy-elk',
    ])
    for (const layer of hunt) {
      expect(isRegionalBoundaryLayer(layer.id), layer.id).toBe(true)
    }
  })

  it('keeps hover on parcel, public land, grazing, access, incentive, and natural-resource fills', () => {
    const keep = fillLayers().filter(layer =>
      ['parcels', 'taxlots', 'publicland', 'grazing', 'easements', 'pou', 'access', 'opportunity-zones', 'energy-communities', 'hubzones', 'mining-claims', 'oil-gas-leases', 'timber-harvest', 'broadband', 'zoning']
        .includes(layer.sourceLayer || ''),
    )
    expect(keep.length).toBeGreaterThan(20)
    for (const layer of keep) {
      if (isRegionalBoundaryLayer(layer.id)) continue
      expect(isHoverableFillLayer(`${layer.id}--0`, 'fill'), layer.id).toBe(true)
    }
  })
})
