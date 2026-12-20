import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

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
      'az-basins', 'az-easements', 'az-grazing', 'az-pods', 'az-public-land', 'az-wells', 'ca-basins', 'ca-easements', 'ca-grazing', 'ca-pods', 'ca-public-land', 'ca-wells',
      'co-districts', 'co-easements', 'co-grazing', 'co-parcels', 'co-pods', 'co-pou', 'co-public-land', 'co-wells',
      'id-basins', 'id-easements', 'id-grazing', 'id-parcels', 'id-pods', 'id-pou', 'id-public-land', 'id-wells',
      'in-parcels', 'ks-pods',
      'mn-parcels',
      'mt-basins', 'mt-easements', 'mt-grazing', 'mt-parcels', 'mt-pods', 'mt-pou', 'mt-public-land', 'mt-wells',
      'nc-parcels', 'nd-parcels', 'ne-parcels', 'ne-wells',
      'nfhl-flood', 'nhd-canals', 'nhd-streams', 'nhd-waterbodies',
      'nm-basins', 'nm-easements', 'nm-grazing', 'nm-pods', 'nm-public-land', 'nm-wells',
      'nv-basins', 'nv-easements', 'nv-grazing', 'nv-pods', 'nv-pou', 'nv-public-land', 'nv-wells',
      'ny-parcels',
      'oh-parcels', 'ok-wells',
      'or-basins', 'or-easements', 'or-grazing', 'or-pods', 'or-pou', 'or-public-land', 'or-wells',
      'pa-parcels',
      'ssurgo-soils',
      'tx-wells',
      'us-public-land',
      'ut-areas', 'ut-easements', 'ut-grazing', 'ut-parcels', 'ut-pods', 'ut-pou', 'ut-public-land', 'ut-wells',
      'va-parcels',
      'wa-basins', 'wa-easements', 'wa-grazing', 'wa-parcels', 'wa-pods', 'wa-pou', 'wa-public-land', 'wa-wells',
      'wi-parcels',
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
    expect(pouFill?.['fill-color']).toBe('#7dd3fc')
    expect(parcelFill?.['fill-color']).toBe('#d6c49a')
    expect(encoded).toContain('["feature-state","hover"]')
    expect(encoded).toContain('0.16')
    expect(encoded).toContain('0.18')
    const sortKey = ['*', -1, ['to-number', ['coalesce', ['get', 'a'], ['get', 'ac'], 0]]]
    const pouFillLayout = pou.styles?.find(style => style.type === 'fill')?.layout
    const pouLineLayout = pou.styles?.find(style => style.type === 'line')?.layout
    expect(pouFillLayout?.['fill-sort-key']).toEqual(sortKey)
    expect(pouLineLayout?.['line-sort-key']).toEqual(sortKey)
  })
})
