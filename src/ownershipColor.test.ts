import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  classifyOwnership,
  isParcelPaintLayer,
  ownershipColor,
  parcelOwnership,
  parcelOwnershipColorExpression,
  parcelOwnershipPaint,
  PRIVATE_PARCEL_COLOR,
} from './ownershipColor'
import { hoverPolygonFromHit, pickHoverPolygon } from './polygonHover'
import { featureKey } from './featureKey'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: Array<{ id: string; title: string; sourceLayer?: string | null; legend?: Array<{ label: string; color: string }>; styles?: Array<{ type: string; paint: Record<string, unknown> }> }>
}

const STATE = '#3d6cb5'

describe('parcel ownership colors', () => {
  it('colors USA - FOREST SERVICE as Forest Service green', () => {
    expect(classifyOwnership('USA - FOREST SERVICE')).toBe('Forest Service')
    expect(ownershipColor('USA - FOREST SERVICE')).toBe('#2f6f4e')
    expect(ownershipColor('USDA FOREST SERVICE')).toBe('#2f6f4e')
    expect(ownershipColor('U S FOREST SERVICE')).toBe('#2f6f4e')
  })

  it('colors BLM owners as BLM tan', () => {
    expect(ownershipColor('US BLM')).toBe('#c4a35a')
    expect(ownershipColor('BUREAU OF LAND MANAGEMENT')).toBe('#c4a35a')
    expect(ownershipColor('U.S. BLM')).toBe('#c4a35a')
  })

  it('colors state owners as State blue', () => {
    expect(ownershipColor('STATE OF MONTANA')).toBe(STATE)
    expect(ownershipColor('IDAHO DEPT OF LANDS')).toBe(STATE)
    expect(ownershipColor('MONTANA DNRC')).toBe(STATE)
  })

  it('colors private owners with the distinct Private color', () => {
    const color = ownershipColor('SMITH FAMILY RANCH LLC')
    expect(classifyOwnership('SMITH FAMILY RANCH LLC')).toBe('Private')
    expect(color).toBe(PRIVATE_PARCEL_COLOR)
    expect(color).not.toBe('#c4a35a')
    expect(color).not.toBe('#2f6f4e')
    expect(color).not.toBe('#d6c49a')
    // Whole-word matching: SUSAN does not read as USA.
    expect(classifyOwnership('SUSAN SMITH')).toBe('Private')
    expect(classifyOwnership('')).toBe('Private')
  })

  it('classifies the other Public land categories', () => {
    expect(ownershipColor('US FISH & WILDLIFE SERVICE')).toBe('#3d8b9a')
    expect(ownershipColor('NATIONAL PARK SERVICE')).toBe('#6b5b95')
    expect(ownershipColor('US BUREAU OF RECLAMATION')).toBe('#3d6f8d')
    expect(ownershipColor('US ARMY CORPS OF ENGINEERS')).toBe('#8d5a4a')
    expect(ownershipColor('CONFEDERATED SALISH AND KOOTENAI TRIBES')).toBe('#a15c38')
    expect(ownershipColor('GALLATIN COUNTY')).toBe('#7a7468')
    expect(ownershipColor('UNITED STATES OF AMERICA')).toBe('#5c6b7a')
  })

  it('reads the normalized owner key o and falls back to other owner keys', () => {
    expect(parcelOwnership({ o: 'USA - FOREST SERVICE' }).color).toBe('#2f6f4e')
    expect(parcelOwnership({ owner: 'US BLM' }).color).toBe('#c4a35a')
    expect(parcelOwnership({ pid: '123' }).category).toBe('Private')
  })

  it('uses the exact Public land palette', () => {
    const pub = registry.layers.find(layer => layer.id === 'id-public-land')!
    const byLabel = new Map(pub.legend!.map(item => [item.label, item.color]))
    for (const layer of registry.layers.filter(item => item.sourceLayer === 'parcels' || item.sourceLayer === 'taxlots')) {
      for (const entry of layer.legend || []) {
        if (entry.label.startsWith('Private') || entry.label === 'County not published') continue
        expect(entry.color, `${layer.id} ${entry.label}`).toBe(byLabel.get(entry.label))
      }
      expect(layer.legend!.some(entry => entry.label.startsWith('Private') && entry.color === PRIVATE_PARCEL_COLOR), layer.id).toBe(true)
    }
  })
})

const square: GeoJSON.Polygon = { type: 'Polygon', coordinates: [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]] }

describe('parcel hover color follows ownership', () => {
  const hit = (layerId: string, o: string) => ({
    layer: { id: layerId, type: 'fill', source: `src-${layerId.replace(/--\d+$/, '')}`, 'source-layer': 'parcels' },
    geometry: square,
    properties: { o, gid: '7' },
    id: 7,
  })

  it('highlights a hovered USA - FOREST SERVICE parcel in Forest Service green', () => {
    const polygon = hoverPolygonFromHit(hit('mt-parcels--0', 'USA - FOREST SERVICE'), '#d6c49a')
    expect(polygon?.fillColor).toBe('#2f6f4e')
  })

  it('highlights hovered BLM, State, and Private parcels in their ownership colors', () => {
    expect(pickHoverPolygon([hit('id-parcels--0', 'US BLM')], () => '#d6c49a')?.fillColor).toBe('#c4a35a')
    expect(pickHoverPolygon([hit('id-parcels--0', 'STATE OF MONTANA')], () => '#d6c49a')?.fillColor).toBe(STATE)
    expect(pickHoverPolygon([hit('co-parcels--0', 'SMITH FAMILY RANCH LLC')], () => '#d6c49a')?.fillColor).toBe(PRIVATE_PARCEL_COLOR)
    expect(pickHoverPolygon([hit('tx-parcels--0', 'NORTH STREET DESIGN BUILD LLC')], () => '#d6c49a')?.fillColor).toBe(PRIVATE_PARCEL_COLOR)
  })

  it('highlights tax lots by ownership too', () => {
    expect(hoverPolygonFromHit(hit('tax-lots--0', 'USA - FOREST SERVICE'), '#c4a574')?.fillColor).toBe('#2f6f4e')
  })

  it('leaves non-parcel layers on their own paint color', () => {
    expect(isParcelPaintLayer('mt-public-land--0')).toBe(false)
    expect(isParcelPaintLayer('mt-parcels--1')).toBe(true)
    const polygon = hoverPolygonFromHit(hit('mt-public-land--0', 'USA - FOREST SERVICE'), '#c4a35a')
    expect(polygon?.fillColor).toBe('#c4a35a')
  })
})

describe('parcel map paint follows ownership', () => {
  it('replaces parcel and tax-lot fill and line colors with the ownership expression', () => {
    const parcels = registry.layers.find(layer => layer.id === 'mt-parcels')!
    const fill = parcels.styles!.find(style => style.type === 'fill')!
    const painted = parcelOwnershipPaint(parcels, 'fill', fill.paint)
    expect(painted['fill-color']).toEqual(parcelOwnershipColorExpression())
    expect(painted['fill-opacity']).toEqual(fill.paint['fill-opacity'])
    const tax = registry.layers.find(layer => layer.id === 'tax-lots')!
    const line = tax.styles!.find(style => style.type === 'line')!
    expect(parcelOwnershipPaint(tax, 'line', line.paint)['line-color']).toEqual(parcelOwnershipColorExpression())
    const pub = registry.layers.find(layer => layer.id === 'id-public-land')!
    const pubFill = pub.styles!.find(style => style.type === 'fill')!
    expect(parcelOwnershipPaint(pub, 'fill', pubFill.paint)).toBe(pubFill.paint)
  })

  it('evaluates in MapLibre to the same colors as the classifier', async () => {
    const spec = await import('@maplibre/maplibre-gl-style-spec') as unknown as {
      createExpression: (expr: unknown, propertySpec: unknown) => { result: 'success'; value: { evaluate: (ctx: unknown, feature: unknown) => unknown } } | { result: 'error'; value: unknown[] }
      latest: { paint_fill: Record<string, unknown> }
    }
    const compiled = spec.createExpression(parcelOwnershipColorExpression(), spec.latest.paint_fill['fill-color'])
    expect(compiled.result, JSON.stringify((compiled as { value: unknown }).value)).toBe('success')
    if (compiled.result !== 'success') return
    const cases: Array<[string, string]> = [
      ['USA - FOREST SERVICE', '#2f6f4e'],
      ['U.S. FOREST SERVICE', '#2f6f4e'],
      ['US BLM', '#c4a35a'],
      ['BUREAU OF LAND MANAGEMENT', '#c4a35a'],
      ['STATE OF MONTANA', STATE],
      ['IDAHO DEPT. OF LANDS', STATE],
      ['SMITH FAMILY RANCH LLC', PRIVATE_PARCEL_COLOR],
      ['SUSAN SMITH', PRIVATE_PARCEL_COLOR],
      ['GALLATIN COUNTY', '#7a7468'],
      ['US FISH & WILDLIFE SERVICE', '#3d8b9a'],
    ]
    for (const [o, color] of cases) {
      const drawn = compiled.value.evaluate({}, { type: 'Polygon', properties: { o } })
      const hex = typeof drawn === 'string' ? drawn : (drawn as { toString: () => string }).toString()
      expect(hex.toLowerCase(), o).toBe(color)
      expect(ownershipColor(o), o).toBe(color)
    }
    expect((compiled.value.evaluate({}, { type: 'Polygon', properties: {} }) as { toString: () => string }).toString().toLowerCase()).toBe(PRIVATE_PARCEL_COLOR)
  })
})

describe('parcel click swatch follows ownership', () => {
  it('shows the ownership swatch for a clicked parcel', () => {
    const parcels = registry.layers.find(layer => layer.id === 'mt-parcels')!
    expect(featureKey(parcels, { o: 'USA - FOREST SERVICE' })).toMatchObject({ color: '#2f6f4e', label: 'Parcel — Forest Service' })
    expect(featureKey(parcels, { o: 'US BLM' })).toMatchObject({ color: '#c4a35a' })
    expect(featureKey(parcels, { o: 'SMITH FAMILY RANCH LLC' })).toMatchObject({ color: PRIVATE_PARCEL_COLOR, label: 'Private parcel' })
    const tax = registry.layers.find(layer => layer.id === 'tax-lots')!
    expect(featureKey(tax, { o: 'STATE OF MONTANA' })).toMatchObject({ color: STATE, label: 'Tax lot — State' })
  })
})
