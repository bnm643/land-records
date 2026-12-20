import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import catalogJson from '../public/data/states.json'
import { parseCatalog } from './states'
import {
  focusedStateId,
  geometryIntersectsBounds,
  inheritLayerOn,
  layerKindKey,
  layerMatchesViewport,
  shareLayerOn,
  parseStateQuery,
  parseStateShapes,
  sameStateSet,
  stateAtPoint,
  statesIntersectingViewport,
} from './viewportStates'

const catalog = parseCatalog(catalogJson)
const borders = JSON.parse(readFileSync('public/data/state-borders.geojson', 'utf8'))
const shapes = parseStateShapes(borders, catalog.states.map(state => state.id))

describe('viewport state detection', () => {
  it('places Bozeman in Montana and Twin Falls in Idaho', () => {
    expect(stateAtPoint(-111.043, 45.677, catalog.states, shapes)).toBe('MT')
    expect(stateAtPoint(-114.461, 42.563, catalog.states, shapes)).toBe('ID')
    expect(stateAtPoint(-111.834, 41.737, catalog.states, shapes)).toBe('UT')
    expect(stateAtPoint(-108.551, 39.064, catalog.states, shapes)).toBe('CO')
    expect(stateAtPoint(-96.702, 40.813, catalog.states, shapes)).toBe('NE')
    expect(stateAtPoint(-97.743, 30.267, catalog.states, shapes)).toBe('TX')
    expect(stateAtPoint(-89.401, 43.073, catalog.states, shapes)).toBe('WI')
  })

  it('reads a ?state= deep link and ignores junk', () => {
    expect(parseStateQuery('?state=mt')).toBe('MT')
    expect(parseStateQuery('?state=ne')).toBe('NE')
    expect(parseStateQuery('?state=tx')).toBe('TX')
    expect(parseStateQuery('state=CO&panel=area')).toBe('CO')
    expect(parseStateQuery('?state=Montana')).toBeNull()
    expect(parseStateQuery('')).toBeNull()
  })
})

describe('cross-border viewport scoping', () => {
  it('loads both states when the view straddles the Idaho–Utah line near Logan', () => {
    const ids = statesIntersectingViewport(
      { west: -112.05, south: 41.7, east: -111.6, north: 42.2 },
      catalog.states,
      shapes,
    )
    expect(ids).toContain('ID')
    expect(ids).toContain('UT')
  })

  it('loads Montana and Idaho when the view straddles that line west of Bozeman', () => {
    const ids = statesIntersectingViewport(
      { west: -113.4, south: 44.6, east: -111.0, north: 45.9 },
      catalog.states,
      shapes,
    )
    expect(ids).toContain('MT')
    expect(ids).toContain('ID')
  })

  it('keeps a Twin Falls view inside Idaho', () => {
    const ids = statesIntersectingViewport(
      { west: -114.7, south: 42.4, east: -114.2, north: 42.7 },
      catalog.states,
      shapes,
    )
    expect(ids).toEqual(['ID'])
    expect(focusedStateId({ lng: -114.461, lat: 42.563 }, ids, catalog.states, shapes)).toBe('ID')
  })

  it('keeps a Lincoln view inside Nebraska and a Madison view inside Wisconsin', () => {
    expect(statesIntersectingViewport(
      { west: -96.75, south: 40.78, east: -96.65, north: 40.85 },
      catalog.states,
      shapes,
    )).toEqual(['NE'])
    expect(statesIntersectingViewport(
      { west: -89.45, south: 43.04, east: -89.35, north: 43.10 },
      catalog.states,
      shapes,
    )).toEqual(['WI'])
    expect(layerMatchesViewport('US', ['NE'])).toBe(true)
    expect(layerMatchesViewport('WI', ['NE'])).toBe(false)
    expect(layerMatchesViewport('NE,TX,OK', ['TX'])).toBe(true)
  })

  it('matches national layers everywhere and state layers only for visible states', () => {
    expect(layerMatchesViewport('US', ['MT'])).toBe(true)
    expect(layerMatchesViewport(null, ['MT'])).toBe(true)
    expect(layerMatchesViewport('MT', ['MT', 'ID'])).toBe(true)
    expect(layerMatchesViewport('ID,MT,NV', ['MT'])).toBe(true)
    expect(layerMatchesViewport('CO', ['MT', 'ID'])).toBe(false)
    expect(layerMatchesViewport('CO', [])).toBe(false)
  })

  it('inherits a sibling parcels toggle when a neighboring state enters the view', () => {
    const previous = new Map([['id-parcels', true], ['id-pou', false]])
    expect(layerKindKey({ id: 'mt-parcels', sourceLayer: 'parcels', state: 'MT' })).toBe('src:parcels')
    expect(inheritLayerOn(
      { id: 'mt-parcels', sourceLayer: 'parcels', state: 'MT', defaultOn: false },
      previous,
      [{ id: 'id-parcels', sourceLayer: 'parcels', state: 'ID' }],
    )).toBe(true)
    expect(inheritLayerOn(
      { id: 'mt-pou', sourceLayer: 'pou', state: 'MT', defaultOn: true },
      previous,
      [{ id: 'id-pou', sourceLayer: 'pou', state: 'ID' }],
    )).toBe(false)
    expect(inheritLayerOn(
      { id: 'ut-wells', sourceLayer: 'wells', state: 'UT', defaultOn: true },
      new Map([['id-wells', true]]),
      [{ id: 'id-wells', sourceLayer: 'wells', state: 'ID' }],
    )).toBe(true)
    expect(sameStateSet(['ID', 'MT'], ['MT', 'ID'])).toBe(true)
  })

  it('keeps a neighboring places-of-use overlay on when an older hash only names Idaho', () => {
    const siblings = [
      { id: 'id-pou', sourceLayer: 'pou', state: 'ID' },
      { id: 'mt-pou', sourceLayer: 'pou', state: 'MT' },
      { id: 'id-pods', sourceLayer: 'pods', state: 'ID' },
      { id: 'mt-wells', sourceLayer: 'wells', state: 'MT' },
    ]
    expect(shareLayerOn(
      { id: 'mt-pou', sourceLayer: 'pou', state: 'MT' },
      ['id-pou', 'id-pods'],
      siblings,
      true,
    )).toBe(true)
    expect(shareLayerOn(
      { id: 'mt-wells', sourceLayer: 'wells', state: 'MT' },
      ['id-pou', 'id-pods'],
      siblings,
      true,
    )).toBe(false)
    expect(shareLayerOn(
      { id: 'mt-pou', sourceLayer: 'pou', state: 'MT' },
      ['id-pou', 'mt-wells'],
      siblings,
      true,
    )).toBe(false)
    expect(shareLayerOn(
      { id: 'id-pou', sourceLayer: 'pou', state: 'ID' },
      [],
      siblings,
      true,
    )).toBe(false)
  })

  it('treats a Montana polygon as intersecting a Bozeman envelope', () => {
    const montana = shapes.find(shape => shape.id === 'MT')
    expect(montana).toBeTruthy()
    expect(geometryIntersectsBounds(montana!.geometry, {
      west: -111.2, south: 45.5, east: -110.9, north: 45.8,
    })).toBe(true)
  })
})
