import { describe, expect, it } from 'vitest'
import {
  areaKeyOfRight,
  basinOfRight,
  diversionChoices,
  geometryAnchor,
  linkCollection,
  parseLinkIndex,
  placeChoices,
  placesForRights,
  podsForRights,
  pouMatchFilter,
  rightsOnPlace,
  wrsIncludes,
} from './pouPodLinks'

const SQUARE = [[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]

describe('place and diversion linkage', () => {
  it('reads the deduped water-right list, then the primary right', () => {
    expect(rightsOnPlace({ wr: '55-9', wrs: '55-1, 55-2,55-1', n: 2 })).toEqual(['55-1', '55-2'])
    expect(rightsOnPlace({ wr: '55-9', n: 1 })).toEqual(['55-9'])
    expect(rightsOnPlace({})).toEqual([])
    expect(basinOfRight('63-10752')).toBe('63')
    expect(areaKeyOfRight('01-1127')).toBe('1')
    expect(areaKeyOfRight('76L 30144554')).toBe('76L')
    expect(areaKeyOfRight('not a right')).toBeNull()
  })

  it('matches a water right as a whole token', () => {
    expect(wrsIncludes('63-1,63-10,63-1A', '63-1')).toBe(true)
    expect(wrsIncludes('63-1,63-10,63-1A', '63-10')).toBe(true)
    expect(wrsIncludes('63-1,63-10,63-1A', '63-1A')).toBe(true)
    expect(wrsIncludes('63-1,63-10', '63-100')).toBe(false)
    expect(wrsIncludes('63-1,63-10', '63-2')).toBe(false)
    const filter = pouMatchFilter(['63-1'])
    expect(JSON.stringify(filter)).toContain(',63-1,')
    expect(JSON.stringify(filter)).not.toContain('63-10')
    expect(pouMatchFilter([])).toEqual(['==', ['literal', 1], 0])
  })

  it('keeps every diversion for a right and ignores other basins', () => {
    const index = parseLinkIndex({
      '63-10': [[-116.2, 43.6, 'ADA CANAL'], [-116.4, 43.7]],
      '63-100': [[-116.9, 43.9, 'OTHER']],
      '34-1': [[-113.1, 43.5, 'BIG LOST']],
    })
    const byBasin = new Map([['63', index]])
    const pods = podsForRights(['63-10', '34-1'], byBasin)
    expect(pods.map(pod => [pod.wr, pod.lon, pod.o || ''])).toEqual([
      ['63-10', -116.2, 'ADA CANAL'],
      ['63-10', -116.4, ''],
    ])
    expect(diversionChoices(pods).map(item => item.label)).toEqual([
      '63-10 (1) — ADA CANAL',
      '63-10 (2)',
    ])
  })

  it('finds a structure id in every loaded index', () => {
    const byBasin = new Map([
      ['1', parseLinkIndex({ '0100500': [[-104.5, 40.4, 'SOUTH FORK DITCH']] })],
      ['64', parseLinkIndex({ '6401234': [[-106.2, 39.5]] })],
    ])
    const pods = podsForRights(['0100500', '6401234'], byBasin)
    expect(pods.map(pod => pod.wr)).toEqual(['0100500', '6401234'])
    const places = placesForRights(['0100500'], byBasin)
    expect(places).toEqual([{ wr: '0100500', lon: -104.5, lat: 40.4 }])
  })

  it('links a diversion back to each distinct place', () => {
    const index = parseLinkIndex({
      '63-10': [[-116.2, 43.61], [-116.25, 43.62], [-116.2, 43.61]],
    })
    const places = placesForRights(['63-10'], new Map([['63', index]]))
    expect(places).toHaveLength(2)
    expect(placeChoices(places).map(item => item.label)).toEqual(['63-10 (1)', '63-10 (2)'])
  })

  it('anchors a connector on the field and draws one line per diversion', () => {
    const anchor = geometryAnchor({ type: 'Polygon', coordinates: [SQUARE] })
    expect(anchor).toEqual({ lon: 1, lat: 1 })
    const multi = geometryAnchor({
      type: 'MultiPolygon',
      coordinates: [
        [SQUARE],
        [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]],
      ],
    })
    expect(multi).toEqual({ lon: 2, lat: 2 })
    const collection = linkCollection(
      [
        { wr: '63-10', lon: -116.2, lat: 43.6, o: 'ADA CANAL' },
        { wr: '63-11', lon: -116.5, lat: 43.8 },
      ],
      [anchor!],
    )
    const lines = collection.features.filter(feature => feature.properties.kind === 'line')
    const points = collection.features.filter(feature => feature.properties.kind === 'pod')
    expect(points).toHaveLength(2)
    expect(lines).toHaveLength(2)
    expect(lines[0].geometry.coordinates[1]).toEqual([1, 1])
  })

  it('does not draw a zero-length line when the diversion sits on the anchor', () => {
    const collection = linkCollection(
      [{ wr: '63-10', lon: 1, lat: 1 }],
      [{ lon: 1, lat: 1 }],
    )
    expect(collection.features.map(feature => feature.properties.kind)).toEqual(['pod'])
  })
})
