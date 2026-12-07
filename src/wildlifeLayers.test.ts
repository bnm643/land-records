import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

interface PaintLayer {
  id: string
  state?: string
  group?: string
  defaultOn?: boolean
  sourceLayer?: string | null
  disclaimer?: string
  attribution?: string
  license?: string
  styles?: Array<{ type: string; paint?: Record<string, unknown> }>
  legend?: Array<{ label: string; shape?: string }>
}

interface ReasonsState {
  sageGrouse?: { status?: string; license?: string; reason?: string; featureCount?: number }
  winterRange?: Record<string, { status?: string; license?: string; reason?: string; featureCount?: number }>
}

function hoverLeaf(expr: unknown): { hover: unknown; rest: unknown } | null {
  if (!Array.isArray(expr) || expr[0] !== 'case') return null
  if (!JSON.stringify(expr[1]).includes('["feature-state","hover"]')) return null
  return { hover: expr[2], rest: expr[expr.length - 1] }
}

describe('sage-grouse and winter-range layers', () => {
  const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
    groups: Array<{ id: string; title: string; open?: boolean }>
    layers: PaintLayer[]
  }
  const reasons = JSON.parse(readFileSync('scripts/etl/wildlife_reasons.json', 'utf8')) as {
    states: Record<string, ReasonsState>
  }
  const wildlife = registry.layers.filter(layer => layer.sourceLayer === 'sagegrouse' || layer.sourceLayer === 'winter')

  it('adds both groups off, with an outline and a light fill', () => {
    expect(registry.groups.map(group => group.id)).toContain('sage-grouse')
    expect(registry.groups.map(group => group.id)).toContain('winter-range')
    expect(registry.groups.find(group => group.id === 'sage-grouse')).toMatchObject({
      title: 'Sage-grouse habitat',
      open: false,
    })
    expect(registry.groups.find(group => group.id === 'winter-range')).toMatchObject({
      title: 'Winter range',
      open: false,
    })
    expect(wildlife.length).toBeGreaterThan(0)
    for (const layer of wildlife) {
      expect(layer.defaultOn, layer.id).toBe(false)
      expect(layer.disclaimer, layer.id).toContain(' Source: ')
      expect(layer.license, layer.id).toBeTruthy()
      expect(layer.legend?.[0]?.shape, layer.id).toBe('outline')
      const fill = hoverLeaf(layer.styles?.find(style => style.type === 'fill')?.paint?.['fill-opacity'])
      const line = layer.styles?.find(style => style.type === 'line')?.paint
      expect(fill?.rest, layer.id).toBeLessThanOrEqual(0.1)
      expect(fill?.hover, layer.id).toBe(fill?.rest)
      expect(line?.['line-width'], layer.id).toBeLessThanOrEqual(1.25)
      expect(hoverLeaf(line?.['line-opacity']), layer.id).toEqual({ hover: 0.9, rest: 0.9 })
    }
  })

  it('records a license or a reason for every state and species', () => {
    for (const state of ['ID', 'CO', 'MT', 'UT']) {
      const row = reasons.states[state]
      expect(row?.sageGrouse?.status, state).toMatch(/included|gap/)
      if (row?.sageGrouse?.status === 'included') expect(row.sageGrouse.license, state).toBeTruthy()
      else expect(row?.sageGrouse?.reason, state).toBeTruthy()
      for (const species of ['Mule deer', 'Elk', 'Pronghorn', 'Moose']) {
        const winter = row?.winterRange?.[species]
        expect(winter?.status, `${state} ${species}`).toMatch(/included|gap/)
        if (winter?.status === 'included') {
          expect(winter.license, `${state} ${species}`).toBeTruthy()
          expect(winter.featureCount, `${state} ${species}`).toBeGreaterThan(0)
        } else {
          expect(winter?.reason, `${state} ${species}`).toBeTruthy()
        }
      }
    }
    const idaho = reasons.states.ID?.winterRange?.['Mule deer']
    expect(idaho?.status).toBe('gap')
  })
})
