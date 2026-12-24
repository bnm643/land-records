import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)

interface LayerStyle {
  type: string
  paint?: Record<string, unknown>
  minzoom?: number
  maxzoom?: number
  filter?: unknown
  layout?: Record<string, unknown>
}

interface RegistryLayer {
  id: string
  sourceLayer?: string | null
  styles?: LayerStyle[]
}

const KIND_ALIASES: Record<string, string> = {
  areas: 'basins',
  districts: 'basins',
  aquifers: 'basins',
  publicland: 'public-land',
}

const PAINTED = new Set([
  'pou', 'pods', 'wells', 'parcels', 'public-land', 'grazing', 'easements', 'basins',
  'flood', 'soils', 'streams', 'waterbodies', 'canals',
])

function layerKind(layer: RegistryLayer): string | null {
  const source = layer.sourceLayer || ''
  if (source) {
    const mapped = KIND_ALIASES[source] || source
    if (PAINTED.has(mapped)) return mapped
  }
  const suffix = layer.id.includes('-') ? layer.id.split('-').slice(1).join('-') : layer.id
  const mapped = KIND_ALIASES[suffix] || suffix
  return PAINTED.has(mapped) ? mapped : null
}

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as { layers: RegistryLayer[] }

describe('shared kind paint', () => {
  const byKind = new Map<string, RegistryLayer[]>()
  for (const layer of registry.layers) {
    const kind = layerKind(layer)
    if (!kind) continue
    const list = byKind.get(kind) || []
    list.push(layer)
    byKind.set(kind, list)
  }

  it('groups every painted layer into a known kind', () => {
    expect([...byKind.keys()].sort()).toEqual([...PAINTED].sort())
    const painted = registry.layers.filter(layer => layerKind(layer))
    expect(painted.map(layer => layer.id).sort()).toEqual([
      'ar-parcels',
      'az-basins', 'az-easements', 'az-grazing', 'az-parcels', 'az-pods', 'az-public-land', 'az-wells',
      'ca-basins', 'ca-easements', 'ca-grazing', 'ca-parcels', 'ca-pods', 'ca-public-land', 'ca-wells',
      'co-districts', 'co-easements', 'co-grazing', 'co-parcels', 'co-pods', 'co-pou', 'co-public-land', 'co-wells',
      'ct-parcels',
      'de-parcels',
      'fl-districts', 'fl-parcels',
      'ia-wells',
      'id-basins', 'id-easements', 'id-grazing', 'id-parcels', 'id-pods', 'id-pou', 'id-public-land', 'id-wells',
      'in-parcels',
      'ks-districts', 'ks-pods', 'ks-wells',
      'ma-open-space', 'ma-parcels',
      'md-parcels', 'md-protected-lands',
      'me-conserved', 'me-parcels',
      'mn-districts', 'mn-parcels', 'mn-wells',
      'mt-basins', 'mt-easements', 'mt-grazing', 'mt-parcels', 'mt-pods', 'mt-pou', 'mt-public-land', 'mt-wells',
      'nc-parcels',
      'nd-aquifers', 'nd-parcels',
      'ne-districts', 'ne-parcels', 'ne-pods', 'ne-wells',
      'nfhl-flood',
      'nh-conserved', 'nh-parcels',
      'nhd-canals', 'nhd-streams', 'nhd-waterbodies',
      'nj-parcels',
      'nm-basins', 'nm-easements', 'nm-grazing', 'nm-pods', 'nm-public-land', 'nm-wells',
      'nv-basins', 'nv-easements', 'nv-grazing', 'nv-parcels', 'nv-pods', 'nv-pou', 'nv-public-land', 'nv-wells',
      'ny-dec-lands', 'ny-parcels',
      'oh-parcels',
      'ok-aquifers', 'ok-basins', 'ok-wells',
      'or-basins', 'or-easements', 'or-grazing', 'or-pods', 'or-pou', 'or-public-land', 'or-wells',
      'pa-game-lands', 'pa-parcels', 'pa-state-forests',
      'sd-pods', 'sd-wells',
      'ssurgo-soils',
      'tn-parcels',
      'tx-basins', 'tx-districts', 'tx-parcels', 'tx-wells',
      'us-public-land',
      'ut-areas', 'ut-easements', 'ut-grazing', 'ut-parcels', 'ut-pods', 'ut-pou', 'ut-public-land', 'ut-wells',
      'va-parcels',
      'vt-conserved', 'vt-parcels',
      'wa-basins', 'wa-easements', 'wa-grazing', 'wa-parcels', 'wa-pods', 'wa-pou', 'wa-public-land', 'wa-wells',
      'wi-parcels',
      'wv-parcels', 'wv-wma',
      'wy-easements', 'wy-grazing', 'wy-parcels', 'wy-public-land', 'wy-springs', 'wy-wells',
    ])
  })

  it('gives every state the same paint for layers of the same kind', () => {
    for (const [kind, layers] of byKind) {
      const [first, ...rest] = layers
      for (const layer of rest) {
        expect(layer.styles, `${layer.id} should match ${first.id} (${kind})`).toEqual(first.styles)
      }
    }
  })

  it('fills places of use and parcels, and highlights them on hover', () => {
    const pou = byKind.get('pou')?.[0]
    const parcels = byKind.get('parcels')?.[0]
    if (!pou || !parcels) throw new Error('pou or parcels missing')
    const pouFill = pou.styles?.find(style => style.type === 'fill')?.paint
    const parcelFill = parcels.styles?.find(style => style.type === 'fill')?.paint
    const encoded = JSON.stringify({ pouFill, parcelFill })
    expect(pouFill?.['fill-color']).toBe('#6fcf8a')
    expect(parcelFill?.['fill-color']).toBe('#d6c49a')
    expect(encoded).toContain('["feature-state","hover"]')
    expect(encoded).toContain('0.12')
    expect(encoded).toContain('0.15')
    const sortKey = ['*', -1, ['to-number', ['coalesce', ['get', 'a'], ['get', 'ac'], 0]]]
    const pouFillLayout = pou.styles?.find(style => style.type === 'fill')?.layout
    const pouLineLayout = pou.styles?.find(style => style.type === 'line')?.layout
    expect(pouFillLayout?.['fill-sort-key']).toEqual(sortKey)
    expect(pouLineLayout?.['line-sort-key']).toEqual(sortKey)
    expect(pouFill?.['fill-opacity']).toEqual([
      'interpolate', ['linear'], ['zoom'],
      9, ['case', ['any', ['boolean', ['feature-state', 'hover'], false], ['boolean', ['feature-state', 'selected'], false]], 0.22, 0.12],
      13, ['case', ['any', ['boolean', ['feature-state', 'hover'], false], ['boolean', ['feature-state', 'selected'], false]], 0.24, 0.15],
    ])
  })
})

const ZOOM_CURVE_OPS = new Set(['interpolate', 'interpolate-hcl', 'interpolate-lab', 'step'])

function isZoomExpr(value: unknown): boolean {
  return Array.isArray(value) && value[0] === 'zoom'
}

/** Collect every ["zoom"] that is not the input of a top-level interpolate/step. */
function nestedZoomPaths(expr: unknown, path: string, topLevel: boolean, found: string[] = []): string[] {
  if (!Array.isArray(expr) || expr.length === 0) return found
  const op = expr[0]
  if (op === 'zoom' && !topLevel) found.push(path)
  const zoomCurve = topLevel && typeof op === 'string' && ZOOM_CURVE_OPS.has(op)
  const inputIndex = op === 'step' ? 1 : 2
  expr.forEach((item, index) => {
    if (index === 0) return
    if (zoomCurve && index === inputIndex && isZoomExpr(item)) return
    nestedZoomPaths(item, `${path}[${index}]`, false, found)
  })
  return found
}

function expressionErrors(result: { result: string; value: unknown }): string[] {
  if (result.result !== 'error') return []
  const errors = Array.isArray(result.value) ? result.value : [result.value]
  return errors.map(error => (error instanceof Error ? error.message : String(error)))
}

describe('MapLibre style expressions', () => {
  it('keeps ["zoom"] only as input to a top-level interpolate or step', () => {
    const problems: string[] = []
    for (const layer of registry.layers) {
      for (const [index, style] of (layer.styles || []).entries()) {
        for (const [prop, value] of Object.entries(style.paint || {})) {
          const nested = nestedZoomPaths(value, `${layer.id} styles[${index}].paint.${prop}`, true)
          if (nested.length) problems.push(...nested)
        }
        for (const [prop, value] of Object.entries(style.layout || {})) {
          const nested = nestedZoomPaths(value, `${layer.id} styles[${index}].layout.${prop}`, true)
          if (nested.length) problems.push(...nested)
        }
        if (style.filter != null) {
          const nested = nestedZoomPaths(style.filter, `${layer.id} styles[${index}].filter`, true)
          if (nested.length) problems.push(...nested)
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('parses every paint, layout, and filter expression with the MapLibre style spec', () => {
    const spec = require('@maplibre/maplibre-gl-style-spec') as {
      latest: Record<string, Record<string, unknown>>
      createPropertyExpression: (
        expression: unknown,
        rootKey: string,
        propertySpec: unknown,
      ) => { result: string; value: unknown }
      featureFilter: (filter: unknown, rootKey: string) => { filter: unknown }
      isExpression: (value: unknown) => boolean
    }
    const problems: string[] = []
    for (const layer of registry.layers) {
      for (const [index, style] of (layer.styles || []).entries()) {
        const paintSpec = spec.latest[`paint_${style.type}`] || {}
        const layoutSpec = spec.latest[`layout_${style.type}`] || {}
        for (const [prop, value] of Object.entries(style.paint || {})) {
          if (!spec.isExpression(value)) continue
          const propertySpec = paintSpec[prop]
          if (!propertySpec) {
            problems.push(`${layer.id} styles[${index}].paint.${prop}: unknown paint property`)
            continue
          }
          const parsed = spec.createPropertyExpression(value, `${layer.id}.${prop}`, propertySpec)
          for (const message of expressionErrors(parsed)) {
            problems.push(`${layer.id} styles[${index}].paint.${prop}: ${message}`)
          }
        }
        for (const [prop, value] of Object.entries(style.layout || {})) {
          if (!spec.isExpression(value)) continue
          const propertySpec = layoutSpec[prop]
          if (!propertySpec) {
            problems.push(`${layer.id} styles[${index}].layout.${prop}: unknown layout property`)
            continue
          }
          const parsed = spec.createPropertyExpression(value, `${layer.id}.${prop}`, propertySpec)
          for (const message of expressionErrors(parsed)) {
            problems.push(`${layer.id} styles[${index}].layout.${prop}: ${message}`)
          }
        }
        if (style.filter != null) {
          try {
            spec.featureFilter(style.filter, `${layer.id}.filter`)
          } catch (error) {
            problems.push(`${layer.id} styles[${index}].filter: ${error instanceof Error ? error.message : String(error)}`)
          }
        }
      }
    }
    expect(problems).toEqual([])
  })
})
