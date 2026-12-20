import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { clampPercent, defaultOpacityPercent, paintOpacity, unitFromPercent } from './overlayOpacity'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: Array<{
    id: string
    service?: { opacity?: number }
    styles?: Array<{ type?: string; paint?: Record<string, unknown> }>
  }>
}

function layer(id: string) {
  const found = registry.layers.find(item => item.id === id)
  if (!found) throw new Error(`missing ${id}`)
  return found
}

describe('overlay opacity', () => {
  it('uses the published look as the slider default', () => {
    expect(defaultOpacityPercent(layer('usgs-hillshade'))).toBe(62)
    expect(defaultOpacityPercent(layer('usgs-slope'))).toBe(42)
    expect(defaultOpacityPercent(layer('usgs-aspect'))).toBe(42)
    expect(defaultOpacityPercent(layer('usgs-contours'))).toBe(88)
    expect(defaultOpacityPercent(layer('usda-phzm'))).toBe(62)
    expect(defaultOpacityPercent({})).toBe(100)
  })

  it('writes raster and fill opacity from the slider and scales the line with them', () => {
    const hardiness = layer('usda-phzm')
    const line = hardiness.styles?.find(style => style.type === 'line')?.paint?.['line-opacity']
    expect(typeof line).toBe('number')
    expect(unitFromPercent(62)).toBeCloseTo(0.62)
    expect(paintOpacity(0.62, 62, 62)).toBeCloseTo(0.62)
    expect(paintOpacity(line as number, 62, 62)).toBeCloseTo(0.35)
    expect(paintOpacity(0.62, 100, 62)).toBe(1)
    expect(paintOpacity(line as number, 100, 62)).toBeCloseTo(0.35 / 0.62)
    expect(paintOpacity(0.42, 0, 42)).toBe(0)
    expect(paintOpacity(line as number, 0, 62)).toBe(0)
    expect(paintOpacity(0.42, 21, 42)).toBeCloseTo(0.21)
  })

  it('clamps the slider to 0–100', () => {
    expect(clampPercent(-20)).toBe(0)
    expect(clampPercent(140)).toBe(100)
    expect(clampPercent(42.4)).toBe(42)
    expect(clampPercent(Number.NaN)).toBe(0)
    expect(paintOpacity(undefined, 150, 62)).toBe(1)
  })
})
