import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import catalogJson from '../public/data/states.json'
import {
  STATE_BORDER_ATTRIBUTION,
  STATE_BORDER_INK,
  STATE_BORDER_LAYER_IDS,
  STATE_BORDER_LINE,
  STATE_BORDER_LINE_SELECTED,
  borderWidth,
  coveredBorderIds,
  selectedBorderFilter,
  stateBorderFilter,
  stateBorderLayers,
} from './stateBorders'
import { parseCatalog } from './states'

interface BorderGeometry {
  type: string
  coordinates: number[][][] | number[][][][]
}

interface BorderFeature {
  properties: { id?: string; name?: string; geoid?: string }
  geometry: BorderGeometry
}

const borders = JSON.parse(readFileSync('public/data/state-borders.geojson', 'utf8')) as {
  source?: string
  sourceUrl?: string
  features: BorderFeature[]
}
const catalog = parseCatalog(catalogJson)

function exteriors(feature: BorderFeature): number[][][] {
  if (feature.geometry.type === 'Polygon') return [feature.geometry.coordinates[0] as number[][]]
  if (feature.geometry.type === 'MultiPolygon') {
    return (feature.geometry.coordinates as number[][][][]).map(polygon => polygon[0])
  }
  throw new Error(feature.geometry.type)
}

function bbox(feature: BorderFeature): [number, number, number, number] {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  const walk = (value: unknown) => {
    if (!Array.isArray(value)) return
    if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
      west = Math.min(west, value[0])
      south = Math.min(south, value[1])
      east = Math.max(east, value[0])
      north = Math.max(north, value[1])
      return
    }
    for (const item of value) walk(item)
  }
  walk(feature.geometry.coordinates)
  return [west, south, east, north]
}

describe('Census state borders', () => {
  it('keeps the official outline for each state the catalog already publishes', () => {
    expect(borders.source).toContain('U.S. Census Bureau')
    expect(borders.source).toContain('cb_2025_us_state_500k')
    expect(borders.sourceUrl).toBe('https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_state_500k.zip')
    const ids = borders.features.map(feature => feature.properties.id)
    expect(ids).toEqual(catalog.states.map(state => state.id))
    expect(ids).toHaveLength(50)
    expect(ids.slice(0, 11)).toEqual(['ID', 'CO', 'UT', 'MT', 'WY', 'OR', 'NV', 'AZ', 'WA', 'NM', 'CA'])
    expect(ids).toContain('NE')
    expect(ids).toContain('TX')
    expect(ids).toContain('WI')
    expect(ids).toContain('AK')
    expect(ids).toContain('HI')
    for (const feature of borders.features) {
      const state = catalog.states.find(item => item.id === feature.properties.id)
      expect(state, feature.properties.id).toBeTruthy()
      expect(feature.properties.name).toBe(state?.name)
      expect(['Polygon', 'MultiPolygon']).toContain(feature.geometry.type)
      const rings = exteriors(feature)
      const ring = rings.reduce((longest, item) => item.length > longest.length ? item : longest)
      expect(ring.length).toBeGreaterThan(100)
      for (const part of rings) expect(part[0]).toEqual(part[part.length - 1])
      const [west, south, east, north] = bbox(feature)
      const [[minLng, minLat], [maxLng, maxLat]] = state?.bounds || [[0, 0], [0, 0]]
      expect(Math.abs(west - minLng)).toBeLessThan(0.05)
      expect(Math.abs(south - minLat)).toBeLessThan(0.05)
      expect(Math.abs(east - maxLng)).toBeLessThan(0.05)
      expect(Math.abs(north - maxLat)).toBeLessThan(0.05)
    }
  })

  it('draws every catalog state and holds back a state the catalog does not list', () => {
    expect(coveredBorderIds([' co ', 'ID', 'id', '', 'Colorado'])).toEqual(['CO', 'ID'])
    expect(stateBorderFilter(['ID', 'CO', 'UT', 'MT'])).toEqual([
      'in',
      ['get', 'id'],
      ['literal', ['ID', 'CO', 'UT', 'MT']],
    ])
    expect(stateBorderFilter(['ID', 'WY'])).toEqual(['in', ['get', 'id'], ['literal', ['ID', 'WY']]])
    expect(stateBorderFilter(catalog.states.map(state => state.id))[2]).toEqual([
      'literal',
      catalog.states.map(state => state.id),
    ])
    expect(stateBorderFilter([])).toEqual(['==', ['literal', 1], 0])
    expect(selectedBorderFilter('CO', ['ID', 'CO'])).toEqual(['==', ['get', 'id'], 'CO'])
    expect(selectedBorderFilter('WY', ['ID', 'CO', 'UT', 'MT'])).toEqual(['==', ['literal', 1], 0])
    expect(selectedBorderFilter('co', catalog.states.map(state => state.id))).toEqual(['==', ['get', 'id'], 'CO'])
  })

  it('strokes the boundary, with the selected state a little heavier', () => {
    const layers = stateBorderLayers('CO', catalog.states.map(state => state.id))
    expect(layers.map(layer => layer.id)).toEqual([...STATE_BORDER_LAYER_IDS])
    expect(layers.every(layer => layer.type === 'line')).toBe(true)
    expect(STATE_BORDER_ATTRIBUTION).toContain('Census')
    const ink = layers.find(layer => layer.id === STATE_BORDER_LINE)
    const selected = layers.find(layer => layer.id === STATE_BORDER_LINE_SELECTED)
    expect(ink?.paint['line-color']).toBe(STATE_BORDER_INK)
    expect(selected?.paint['line-color']).toBe(STATE_BORDER_INK)
    expect(selected?.filter).toEqual(['==', ['get', 'id'], 'CO'])
    for (const part of ['halo', 'ink'] as const) {
      const other = borderWidth(part, 'other')
      const strong = borderWidth(part, 'selected')
      const otherStops = other.filter(item => typeof item === 'number')
      const strongStops = strong.filter(item => typeof item === 'number')
      expect(strongStops.length).toBe(otherStops.length)
      for (let i = 1; i < otherStops.length; i += 2) {
        expect(strongStops[i]).toBeGreaterThan(otherStops[i] as number)
      }
    }
  })
})