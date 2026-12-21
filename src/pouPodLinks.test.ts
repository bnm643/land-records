/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest'
import {
  areaKeyOfRight,
  basinOfRight,
  diversionChoices,
  diversionRowLabel,
  markDiversion,
  geometryAnchor,
  linkCollection,
  linkLineCount,
  linkPanelNote,
  nearestDiversions,
  DIVERSION_LINE_LIMIT,
  omitDiversionLines,
  placeOfUseLinkNote,
  parseLinkIndex,
  placeChoices,
  placesForRights,
  podsForRights,
  pouFeatureGid,
  pouMatchFilter,
  pouPlaceFilter,
  pouSelectionFilter,
  pouSiblingLandLabel,
  rightsOnPlace,
  writeLinkNote,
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
    expect(areaKeyOfRight('76LJ 30157414')).toBe('76LJ')
    expect(areaKeyOfRight('76LJ30157414')).toBe('76LJ')
    expect(areaKeyOfRight('76LJ 135347 00')).toBe('76LJ')
    expect(areaKeyOfRight('43BV 1200')).toBe('43BV')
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

  it('keeps a Place of Use click on the clicked polygon and still lights sibling land from a diversion', () => {
    const clicked = { id: 'field-a', properties: { gid: 'field-a', wr: '4100545', wrs: '4100545' } }
    const sibling = { id: 'field-b', properties: { gid: 'field-b', wr: '4100545', wrs: '4100545' } }
    const other = { id: 'field-c', properties: { gid: 'field-c', wr: '4100999', wrs: '4100999' } }
    const rights = rightsOnPlace(clicked.properties)
    const placeFilter = pouSelectionFilter({
      source: 'place',
      rights,
      gid: pouFeatureGid(clicked.properties, clicked.id),
    })
    const diversionFilter = pouSelectionFilter({ source: 'diversion', rights })
    expect(featureMatches(placeFilter, clicked)).toBe(true)
    expect(featureMatches(placeFilter, sibling)).toBe(false)
    expect(featureMatches(placeFilter, other)).toBe(false)
    expect(featureMatches(diversionFilter, clicked)).toBe(true)
    expect(featureMatches(diversionFilter, sibling)).toBe(true)
    expect(featureMatches(diversionFilter, other)).toBe(false)
    expect(featureMatches(pouSelectionFilter({ source: 'siblings', rights }), sibling)).toBe(true)
    expect(pouPlaceFilter('field-a')).toEqual(placeFilter)
    expect(pouSiblingLandLabel('wdid', false)).toBe('Show all land on this ditch')
    expect(pouSiblingLandLabel('right', false)).toBe('Show all land on this right')
    const promoted = { id: 'field-a', properties: { wr: '4100545', wrs: '4100545' } }
    const promotedFilter = pouSelectionFilter({
      source: 'place',
      rights,
      gid: pouFeatureGid(promoted.properties, promoted.id),
    })
    expect(featureMatches(promotedFilter, promoted)).toBe(true)
    expect(featureMatches(promotedFilter, sibling)).toBe(false)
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
    const labeled = { wr: '34-600', lon: -114.2, lat: 43.6, src: 'Alder Creek' }
    expect(diversionRowLabel(labeled)).toBe('Water right 34-600 · source Alder Creek · diversion point')
    expect(diversionRowLabel({ wr: '34-600', lon: -114.2, lat: 43.6 }, 2, 2)).toBe('Water right 34-600 (2) · diversion point')
    const marked = markDiversion(linkCollection([labeled], [{ lon: -114.1, lat: 43.55 }]), labeled)
    expect(marked.features.filter(feature => feature.properties.on === '1')).toHaveLength(2)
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

  it('describes rings instead of connector lines when a place has more than 15 diversions', () => {
    expect(placeOfUseLinkNote('right', false)).toBe('Lines connect this place to the diversion points that supply it.')
    expect(placeOfUseLinkNote('wdid', false)).toBe('Lines connect this place to the diversion points listed for it.')
    expect(placeOfUseLinkNote('right', true)).toBe("Rings mark this place's diversion points.")
    expect(placeOfUseLinkNote('wdid', true)).toBe("Rings mark this place's diversion points.")
    const pods = Array.from({ length: 16 }, (_, i) => ({ wr: `34-${i + 1}`, lon: -113.7, lat: 42.72 + i * 0.001 }))
    const ringsOnly = linkCollection(pods, [{ lon: -113.7, lat: 42.72 }], { lines: false })
    expect(linkLineCount(ringsOnly)).toBe(0)
    expect(linkPanelNote('place', 'right', ringsOnly, true)).toBe("Rings mark this place's diversion points.")
    expect(linkPanelNote('place', 'wdid', ringsOnly, true)).toBe("Rings mark this place's diversion points.")
    const shown = linkCollection(pods, [{ lon: -113.7, lat: 42.72 }], { lines: true })
    expect(linkPanelNote('place', 'right', shown)).toBe('Lines connect this place to the diversion points that supply it.')
  })

  it('does not say lines connect a place of use with no mapped diversion points', () => {
    const byBasin = new Map([['76LJ', parseLinkIndex({
      '76LJ 30157414': [[-114.24041, 47.87916, 'JOSH W DWELLE']],
      '76LJ 30152567': [[-114.03195, 47.9281, 'STONE CREEK CAMP LLC']],
    })]])
    expect(areaKeyOfRight('76LJ 135347 00')).toBe('76LJ')
    const missing = podsForRights(['76LJ 135347 00'], byBasin)
    expect(missing).toEqual([])
    const anchor = { lon: -114.1646, lat: 47.7533 }
    const data = linkCollection(missing, [anchor])
    expect(linkLineCount(data)).toBe(0)
    const note = document.createElement('p')
    note.textContent = placeOfUseLinkNote('right', false)
    writeLinkNote(note, 'place', 'right', data)
    expect(note.hidden).toBe(true)
    expect(note.textContent).toBe('')
    const supplied = podsForRights(['76LJ 30157414'], byBasin)
    const drawn = linkCollection(supplied, [{ lon: -114.2393, lat: 47.8799 }])
    expect(linkLineCount(drawn)).toBe(1)
    writeLinkNote(note, 'place', 'right', drawn)
    expect(note.hidden).toBe(false)
    expect(note.textContent).toBe('Lines connect this place to the diversion points that supply it.')
  })

  it('does not say lines connect when diversions cannot be drawn', () => {
    const anchor = { lon: -114.2393, lat: 47.8799 }
    const onThePlace = linkCollection(
      [{ wr: '76LJ 30157414', lon: anchor.lon, lat: anchor.lat }],
      [anchor],
    )
    const unlocated = linkCollection(
      [{ wr: '76LJ 30157414', lon: Number.NaN, lat: Number.NaN }],
      [anchor],
    )
    const noAnchor = linkCollection(
      [{ wr: '76LJ 30157414', lon: -114.24041, lat: 47.87916 }],
      [],
    )
    expect(linkLineCount(onThePlace)).toBe(0)
    expect(linkLineCount(unlocated)).toBe(0)
    expect(linkLineCount(noAnchor)).toBe(0)
    expect(linkPanelNote('place', 'right', onThePlace)).toBe('')
    expect(linkPanelNote('place', 'right', unlocated)).toBe('')
    expect(linkPanelNote('place', 'right', noAnchor)).toBe('')
    expect(linkPanelNote('diversion', 'right', noAnchor)).toBe('')
    const drawn = linkCollection(
      [{ wr: '76LJ 30157414', lon: -114.24041, lat: 47.87916 }],
      [anchor],
    )
    expect(linkLineCount(drawn)).toBe(1)
    expect(linkPanelNote('place', 'right', drawn)).toBe('Lines connect this place to the diversion points that supply it.')
    expect(linkPanelNote('place', 'wdid', drawn)).toBe('Lines connect this place to the diversion points listed for it.')
    expect(linkPanelNote('diversion', 'right', drawn)).toBe('Lines connect this diversion to the land it may water.')
    expect(linkPanelNote('diversion', 'wdid', drawn)).toBe('Lines connect this diversion to the irrigated land that lists it.')
  })

  it('draws every connector line up to the limit and omits them above it, keeping rings', () => {
    const limit = DIVERSION_LINE_LIMIT
    expect(limit).toBe(120)
    const make = (n: number) => Array.from({ length: n }, (_, i) => ({ wr: '34-' + (i + 1), lon: -113.7 + i * 0.001, lat: 42.72 + i * 0.001 }))
    const anchor = [{ lon: -113.7, lat: 42.72 }]
    const atLimit = linkCollection(make(limit), anchor)
    // the first pod sits on the anchor, so its line is skipped
    expect(atLimit.features.filter(feature => feature.properties.kind === 'line')).toHaveLength(limit - 1)
    const over = make(limit + 1)
    const ringsOnly = linkCollection(over, anchor, { lines: false })
    expect(ringsOnly.features.filter(feature => feature.properties.kind === 'line')).toEqual([])
    expect(ringsOnly.features.filter(feature => feature.properties.kind === 'pod')).toHaveLength(limit + 1)
    const revealed = linkCollection(over, anchor)
    expect(revealed.features.filter(feature => feature.properties.kind === 'line')).toHaveLength(limit)
  })

  it('lists the nearest diversions to the place and leaves the rest for Show all', () => {
    const origin = { lon: -113.7, lat: 42.72 }
    const pods = [
      { wr: 'far', lon: -114.7, lat: 43.7 },
      { wr: 'near', lon: -113.701, lat: 42.721 },
      { wr: 'mid', lon: -113.75, lat: 42.75 },
    ]
    const { nearest, rest } = nearestDiversions(pods, origin, 2)
    expect(nearest.map(pod => pod.wr)).toEqual(['near', 'mid'])
    expect(rest.map(pod => pod.wr)).toEqual(['far'])
    expect(omitDiversionLines(15)).toBe(false)
    expect(omitDiversionLines(73)).toBe(false)
    expect(omitDiversionLines(120)).toBe(false)
    expect(omitDiversionLines(121)).toBe(true)
    expect(omitDiversionLines(400)).toBe(true)
    const ten = Array.from({ length: 10 }, (_, i) => ({ wr: `n-${i}`, lon: -113.7, lat: 42.72 }))
    expect(nearestDiversions(ten, origin, 10).rest).toEqual([])
    const twenty = Array.from({ length: 20 }, (_, i) => ({ wr: `n-${i}`, lon: -113.7, lat: 42.72 }))
    expect(nearestDiversions(twenty, origin, 10).nearest).toHaveLength(10)
    expect(nearestDiversions(twenty, origin, 10).rest).toHaveLength(10)
  })
})

function featureMatches(
  filter: unknown,
  feature: { id?: unknown; properties?: Record<string, unknown> },
): boolean {
  const value = evalFilter(filter, feature)
  return value === true
}

function evalFilter(
  expr: unknown,
  feature: { id?: unknown; properties?: Record<string, unknown> },
): unknown {
  if (!Array.isArray(expr)) return expr
  const [op, ...args] = expr
  if (op === '==') return evalFilter(args[0], feature) === evalFilter(args[1], feature)
  if (op === '>=') return Number(evalFilter(args[0], feature)) >= Number(evalFilter(args[1], feature))
  if (op === 'any') return args.some(item => evalFilter(item, feature) === true)
  if (op === 'get') return feature.properties?.[String(args[0])]
  if (op === 'id') return feature.id
  if (op === 'literal') return args[0]
  if (op === 'to-string') return String(evalFilter(args[0], feature) ?? '')
  if (op === 'coalesce') {
    for (const item of args) {
      const value = evalFilter(item, feature)
      if (value != null && value !== '') return value
    }
    return null
  }
  if (op === 'concat') return args.map(item => String(evalFilter(item, feature) ?? '')).join('')
  if (op === 'index-of') {
    return String(evalFilter(args[1], feature) ?? '').indexOf(String(evalFilter(args[0], feature) ?? ''))
  }
  throw new Error(`unsupported filter op ${String(op)}`)
}
