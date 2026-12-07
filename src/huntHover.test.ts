import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { accessFeatureId, featuresFromEsri, huntGeoJsonPromoteId } from './huntAccess'

const RING = [[[-114, 43], [-114, 44], [-113, 44], [-113, 43], [-114, 43]]]

function hoverLeaf(expr: unknown): { hover: unknown; rest: unknown } | null {
  if (!Array.isArray(expr) || expr[0] !== 'case') return null
  if (!JSON.stringify(expr[1]).includes('["feature-state","hover"]')) return null
  return { hover: expr[2], rest: expr[expr.length - 1] }
}

describe('hunting and access hover', () => {
  it('gives each polygon its own id and ignores a missing id', () => {
    const collection = featuresFromEsri('id-gmu', {
      features: [
        { attributes: { NAME: '050', Elk_Zone: 'Pioneer' }, geometry: { rings: RING } },
        { attributes: { NAME: '051' }, geometry: { rings: RING } },
      ],
    })
    const ids = collection.features.map(feature => feature.id)
    expect(ids).toEqual(['1:50:50:', '2:51:51:'])
    expect(new Set(ids).size).toBe(ids.length)
    expect(collection.features[0]?.properties?.fid).toBe(ids[0])
    expect(accessFeatureId(undefined)).toBeNull()
    expect(accessFeatureId('')).toBeNull()
    expect(accessFeatureId(ids[0])).toBe(ids[0])
    expect(huntGeoJsonPromoteId('hunt')).toBe('fid')
    expect(huntGeoJsonPromoteId('access')).toBe('fid')
    expect(huntGeoJsonPromoteId('manager')).toBeUndefined()
    expect(huntGeoJsonPromoteId('canals')).toBeUndefined()
  })

  it('keys the highlight to the hovered feature and keeps the resting paint', () => {
    const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
      layers: Array<{ id: string; styles?: Array<{ type: string; paint?: Record<string, unknown>; layout?: Record<string, unknown> }> }>
    }
    const paint = (id: string, type: string) => {
      const layer = registry.layers.find(item => item.id === id)
      return layer?.styles?.find(style => style.type === type)?.paint
    }
    for (const id of ['id-gmu', 'co-gmu', 'mt-hunt', 'ut-gmu']) {
      const fill = hoverLeaf(paint(id, 'fill')?.['fill-opacity'])
      expect(fill?.rest, id).toBeLessThanOrEqual(0.05)
      expect(fill?.hover, id).toBeCloseTo(0.2)
      expect(paint(id, 'line')?.['line-width'], id).toBeLessThanOrEqual(1.25)
      expect(hoverLeaf(paint(id, 'line')?.['line-opacity']), id).toEqual({ hover: 1, rest: 0.95 })
      const layer = registry.layers.find(item => item.id === id)
      const symbol = layer?.styles?.find(style => style.type === 'symbol')
      expect(symbol?.layout?.['text-field'], id).toEqual(['get', 'label'])
    }
    for (const id of ['id-access', 'co-trust', 'mt-block']) {
      const fill = hoverLeaf(paint(id, 'fill')?.['fill-opacity'])
      expect(Number(fill?.rest), id).toBeLessThanOrEqual(0.25)
      expect(Number(fill?.hover), id).toBeLessThanOrEqual(0.25)
      expect(hoverLeaf(paint(id, 'line')?.['line-width']), id).toEqual({ hover: 2.25, rest: 1.5 })
      expect(hoverLeaf(paint(id, 'line')?.['line-opacity']), id).toEqual({ hover: 1, rest: 0.9 })
    }
    expect(registry.layers.find(item => item.id === 'blm-sma')?.styles ?? []).toEqual([])
  })
})
