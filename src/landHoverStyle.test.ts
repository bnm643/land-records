import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

interface LayerStyle {
  type: string
  paint?: Record<string, unknown>
}

interface RegistryLayer {
  id: string
  sourceLayer?: string | null
  styles?: LayerStyle[]
}

const DESIGNATION = new Set(['easements', 'publicland', 'grazing'])
const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as { layers: RegistryLayer[] }

function hasHoverState(expr: unknown): boolean {
  return JSON.stringify(expr).includes('["feature-state","hover"]')
}

/** Hover and rest values from every feature-state hover case in a paint expression. */
function hoverCases(expr: unknown, found: Array<{ hover: unknown; rest: unknown }> = []) {
  if (!Array.isArray(expr)) return found
  if (expr[0] === 'case' && expr.length >= 4 && hasHoverState(expr[1])) {
    found.push({ hover: expr[2], rest: expr[expr.length - 1] })
  }
  for (const item of expr) hoverCases(item, found)
  return found
}

function numericLeaves(expr: unknown, found: number[] = []) {
  if (typeof expr === 'number') found.push(expr)
  else if (Array.isArray(expr)) for (const item of expr) numericLeaves(item, found)
  return found
}

function paint(layer: RegistryLayer, type: string): Record<string, unknown> {
  const style = layer.styles?.find(item => item.type === type)
  if (!style?.paint) throw new Error(`${layer.id} is missing a ${type} style`)
  return style.paint
}

describe('land designation hover paint', () => {
  const pou = registry.layers.find(layer => layer.id === 'id-pou')
  if (!pou) throw new Error('id-pou is missing')
  const pouFillHover = Math.max(...hoverCases(paint(pou, 'fill')['fill-opacity']).flatMap(item => numericLeaves(item.hover).filter(value => value <= 1)))
  const pouLineWidthHover = hoverCases(paint(pou, 'line')['line-width']).map(item => item.hover)
  const pouLineOpacityHover = hoverCases(paint(pou, 'line')['line-opacity']).map(item => item.hover)
  const landLayers = registry.layers.filter(layer => DESIGNATION.has(layer.sourceLayer || ''))

  it('finds the places-of-use hover fill and outline', () => {
    expect(pouFillHover).toBe(0.24)
    expect(new Set(pouLineWidthHover)).toEqual(new Set([1.75]))
    expect(new Set(pouLineOpacityHover)).toEqual(new Set([0.9]))
  })

  it('reuses that hover fill and outline on public land, grazing, and easements', () => {
    expect(landLayers.map(layer => layer.id).sort()).toEqual([
      'az-easements',
      'az-grazing',
      'az-public-land',
      'ca-easements',
      'ca-grazing',
      'ca-public-land',
      'co-easements',
      'co-grazing',
      'co-public-land',
      'id-easements',
      'id-grazing',
      'id-public-land',
      'ma-open-space',
      'md-protected-lands',
      'me-conserved',
      'mt-easements',
      'mt-grazing',
      'mt-public-land',
      'nh-conserved',
      'nm-easements',
      'nm-grazing',
      'nm-public-land',
      'nv-easements',
      'nv-grazing',
      'nv-public-land',
      'ny-dec-lands',
      'or-easements',
      'or-grazing',
      'or-public-land',
      'pa-game-lands',
      'pa-state-forests',
      'us-public-land',
      'ut-easements',
      'ut-grazing',
      'ut-public-land',
      'vt-conserved',
      'wa-easements',
      'wa-grazing',
      'wa-public-land',
      'wv-wma',
      'wy-easements',
      'wy-grazing',
      'wy-public-land',
    ])
    for (const layer of landLayers) {
      const fill = hoverCases(paint(layer, 'fill')['fill-opacity'])
      const width = hoverCases(paint(layer, 'line')['line-width'])
      const opacity = hoverCases(paint(layer, 'line')['line-opacity'])
      expect(fill, layer.id).toHaveLength(1)
      expect(fill[0]?.hover, layer.id).toBe(0.55)
      expect(width[0]?.hover, layer.id).toBe(2.25)
      expect(width[0]?.rest, layer.id).toBe(0.7)
      expect(opacity[0]?.hover, layer.id).toBe(1)
      expect(opacity[0]?.rest, layer.id).toBe(0.8)
    }
  })
})
