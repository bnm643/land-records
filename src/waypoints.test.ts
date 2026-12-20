import { describe, expect, it } from 'vitest'
import { waypointPinSvg } from './waypointIcons'
import { savePin } from './pinPlace'
import {
  MAX_WAYPOINTS,
  WAYPOINT_CATEGORIES,
  appleMapsUrl,
  categoryDef,
  categoryFromGpx,
  createWaypoint,
  deleteWaypoint,
  emptyWaypointState,
  filteredWaypoints,
  formatCoords,
  googleMapsUrl,
  importSummary,
  importWaypoints,
  insertWaypoint,
  loadWaypointState,
  mergeImported,
  nextWaypointTitle,
  saveWaypointState,
  updateWaypoint,
  visibleWaypoints,
  waypointsToGeoJSON,
  waypointsToGpx,
  withCategoryFilter,
  withShowPins,
  type Waypoint,
  type WaypointDraft,
} from './waypoints'

const NOW = new Date('2026-12-18T19:00:00.000Z')

function make(overrides: Partial<WaypointDraft> = {}, now = NOW): Waypoint {
  const waypoint = createWaypoint({
    lat: 43.615,
    lng: -116.202,
    title: 'North gate',
    notes: 'Locked after dark',
    category: 'gate',
    id: 'wp-gate-1',
    ...overrides,
  }, now)
  if (!waypoint) throw new Error('expected a waypoint')
  return waypoint
}

describe('waypoint records', () => {
  it('creates, edits, and deletes a waypoint', () => {
    const created = make()
    expect(created).toMatchObject({
      id: 'wp-gate-1',
      title: 'North gate',
      notes: 'Locked after dark',
      category: 'gate',
      color: categoryDef('gate').color,
      lat: 43.615,
      lng: -116.202,
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    })
    const state = insertWaypoint(emptyWaypointState(), created)
    const editedAt = new Date('2026-12-18T20:00:00.000Z')
    const edited = updateWaypoint(state, created.id, {
      title: 'South gate',
      notes: 'Tom & Jerry <north>',
      category: 'hazard',
      color: '#ff00aa',
    }, editedAt)
    expect(edited.waypoints[0]).toMatchObject({
      title: 'South gate',
      notes: 'Tom & Jerry <north>',
      category: 'hazard',
      color: '#ff00aa',
      lat: 43.615,
      lng: -116.202,
      createdAt: NOW.toISOString(),
      updatedAt: editedAt.toISOString(),
    })
    expect(updateWaypoint(edited, 'missing', { title: 'Nope' })).toBe(edited)
    const removed = deleteWaypoint(edited, created.id)
    expect(removed.waypoints).toEqual([])
    expect(deleteWaypoint(removed, created.id)).toBe(removed)
  })

  it('rejects a coordinate off the earth and blank titles', () => {
    expect(createWaypoint({ lat: 91, lng: 0 })).toBeNull()
    expect(createWaypoint({ lat: 10, lng: Number.NaN })).toBeNull()
    expect(make({ title: '   ', notes: 12 as unknown as string }).title).toBe('Waypoint')
    expect(make({ notes: 12 as unknown as string }).notes).toBe('')
  })

  it('names the next dropped pin without colliding', () => {
    expect(nextWaypointTitle([])).toBe('Waypoint')
    expect(nextWaypointTitle([{ title: 'Waypoint' }, { title: 'Waypoint 2' }])).toBe('Waypoint 3')
  })

  it('uses the category color until a color is set', () => {
    expect(make({ category: 'camp' }).color).toBe('#c2410c')
    expect(make({ category: 'parking', color: '#abc' }).color).toBe('#aabbcc')
    expect(make({ color: 'red' }).color).toBe(categoryDef('gate').color)
  })
})

describe('waypoint storage', () => {
  it('round-trips the list, the filter, and the show-pins flag', () => {
    const state = withShowPins(withCategoryFilter(insertWaypoint(emptyWaypointState(), make()), 'gate'), false)
    const loaded = loadWaypointState(saveWaypointState(state), null)
    expect(loaded.migrated).toBe(false)
    expect(loaded.state).toEqual(state)
    expect(visibleWaypoints(loaded.state)).toEqual([])
    expect(filteredWaypoints(loaded.state)).toEqual(state.waypoints)
  })

  it('migrates the older single pin and does not import it again once a list exists', () => {
    const legacy = savePin({ lat: 43.615004, lng: -116.202006 })
    const migrated = loadWaypointState(null, legacy, NOW)
    expect(migrated.migrated).toBe(true)
    expect(migrated.state.waypoints).toEqual([
      {
        id: 'wp-legacy-43.61500--116.20201',
        title: 'Pinned place',
        notes: '',
        category: 'custom',
        color: '#b45309',
        lat: 43.615,
        lng: -116.20201,
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      },
    ])
    const savedEmpty = saveWaypointState(emptyWaypointState())
    const again = loadWaypointState(savedEmpty, legacy, NOW)
    expect(again.migrated).toBe(false)
    expect(again.state.waypoints).toEqual([])
  })

  it('drops a broken entry and a broken file', () => {
    const raw = JSON.stringify({
      version: 1,
      showPins: true,
      categoryFilter: 'nope',
      waypoints: [
        make(),
        { title: 'Broken', lat: 'north', lng: -116 },
      ],
    })
    const loaded = loadWaypointState(raw, savePin({ lat: 1, lng: 2 }))
    expect(loaded.migrated).toBe(false)
    expect(loaded.state.categoryFilter).toBe('all')
    expect(loaded.state.waypoints.map(item => item.id)).toEqual(['wp-gate-1'])
    expect(loadWaypointState('{', null).state.waypoints).toEqual([])
    expect(loadWaypointState('null', null).migrated).toBe(false)
  })
})

describe('GPX and GeoJSON', () => {
  const gate = make()
  const camp = make({
    id: 'wp-camp-1',
    title: 'Tom & Jerry <north>',
    notes: 'Bring "water" & a tarp',
    category: 'camp',
    color: '#112233',
    lat: 44.1,
    lng: -115.5,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
  })

  it('round-trips GPX 1.1 waypoints, including symbols and escaped text', () => {
    const gpx = waypointsToGpx([gate, camp])
    expect(gpx).toContain('version="1.1"')
    expect(gpx).toContain('<wpt lat="43.615000" lon="-116.202000">')
    expect(gpx).toContain('<name>North gate</name>')
    expect(gpx).toContain('<desc>Locked after dark</desc>')
    expect(gpx).toContain('<sym>Gate</sym>')
    expect(gpx).toContain('<type>gate</type>')
    expect(gpx).toContain('<name>Tom &amp; Jerry &lt;north&gt;</name>')
    expect(gpx).toContain('<sym>Campground</sym>')
    expect(gpx).toContain('<lr:color>#112233</lr:color>')
    expect(gpx.match(/<wpt /g)).toHaveLength(2)
    expect(gpx.match(/<\/wpt>/g)).toHaveLength(2)

    const imported = importWaypoints(gpx, 'pins.gpx', [], NOW)
    expect(imported.errors).toEqual([])
    expect(imported.invalid).toBe(0)
    expect(imported.added.map(item => ({
      id: item.id,
      title: item.title,
      notes: item.notes,
      category: item.category,
      color: item.color,
      lat: item.lat,
      lng: item.lng,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }))).toEqual([
      {
        id: gate.id,
        title: gate.title,
        notes: gate.notes,
        category: 'gate',
        color: gate.color,
        lat: gate.lat,
        lng: gate.lng,
        createdAt: gate.createdAt,
        updatedAt: gate.updatedAt,
      },
      {
        id: camp.id,
        title: 'Tom & Jerry <north>',
        notes: 'Bring "water" & a tarp',
        category: 'camp',
        color: '#112233',
        lat: 44.1,
        lng: -115.5,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-02T00:00:00.000Z',
      },
    ])
    const again = importWaypoints(gpx, 'pins.gpx', imported.added, NOW)
    expect(again.added).toEqual([])
    expect(again.skippedDuplicate).toBe(2)
    expect(importSummary(again)).toBe('Imported 0 waypoints. Skipped 2 duplicates.')
  })

  it('reads a third-party GPX symbol and skips a bad point', () => {
    const gpx = `
      <gpx version="1.1">
        <wpt lat="45" lon="-114"><name>Trail</name><sym>Trail Head</sym><desc>Start</desc></wpt>
        <wpt lat="north" lon="-114"><name>Nope</name></wpt>
        <wpt lat="45" lon="-114"><name>Trail</name><sym>Trail Head</sym></wpt>
      </gpx>`
    const result = importWaypoints(gpx, 'other.gpx', [], NOW)
    expect(result.added).toHaveLength(1)
    expect(result.added[0]).toMatchObject({ title: 'Trail', notes: 'Start', category: 'trailhead', lat: 45, lng: -114 })
    expect(result.invalid).toBe(1)
    expect(result.skippedDuplicate).toBe(1)
    expect(importSummary(result)).toContain('Imported 1 waypoint.')
    expect(importSummary(result)).toContain('Skipped 1 duplicate.')
    expect(importSummary(result)).toContain('Skipped 1 invalid point.')
  })

  it('round-trips GeoJSON and keeps a filtered export', () => {
    const state = withCategoryFilter(
      insertWaypoint(insertWaypoint(emptyWaypointState(), gate), camp),
      'camp',
    )
    const exported = waypointsToGeoJSON(filteredWaypoints(state))
    expect(exported.features).toHaveLength(1)
    expect(exported.features[0].geometry.coordinates).toEqual([camp.lng, camp.lat])
    expect(exported.features[0].properties['marker-color']).toBe('#112233')
    const imported = importWaypoints(JSON.stringify(waypointsToGeoJSON([gate, camp])), 'pins.geojson')
    expect(imported.added.map(item => item.id)).toEqual([gate.id, camp.id])
    expect(mergeImported(emptyWaypointState(), imported).waypoints).toHaveLength(2)
    const single = importWaypoints(JSON.stringify({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [-110, 46] },
      properties: { name: 'Lot', 'marker-color': '#abc', sym: 'Parking Area' },
    }), 'one.json', [], NOW)
    expect(single.added[0]).toMatchObject({ title: 'Lot', category: 'parking', color: '#aabbcc', lat: 46, lng: -110 })
  })

  it('explains an unreadable file and stops at the waypoint cap', () => {
    expect(importSummary(importWaypoints('hello', 'notes.txt'))).toBe('This file is not GPX or GeoJSON.')
    expect(importSummary(importWaypoints('', 'empty.gpx'))).toBe('The file is empty.')
    expect(importSummary(importWaypoints('<gpx version="1.1"></gpx>', 'none.gpx'))).toBe('No waypoints found in the GPX file.')
    expect(importSummary(importWaypoints('{', 'bad.geojson'))).toBe('This GeoJSON file could not be read.')
    const features = Array.from({ length: MAX_WAYPOINTS + 1 }, (_, index) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [-110, 40 + index / 1000] },
      properties: { name: `Pin ${index}` },
    }))
    const capped = importWaypoints(JSON.stringify({ type: 'FeatureCollection', features }), 'many.geojson')
    expect(capped.added).toHaveLength(MAX_WAYPOINTS)
    expect(capped.errors[0]).toContain(MAX_WAYPOINTS.toLocaleString('en-US'))
    expect(importSummary(capped)).toContain('Stopped at')
  })

  it('maps common GPS symbols onto categories', () => {
    expect(categoryFromGpx('gate', 'Danger')).toBe('gate')
    expect(categoryFromGpx('', 'Drinking Water')).toBe('headgate')
    expect(categoryFromGpx('', 'Campground')).toBe('camp')
    expect(categoryFromGpx('', 'Scenic Area')).toBe('glassing')
    expect(categoryFromGpx('', 'Trail Head')).toBe('trailhead')
    expect(categoryFromGpx('', 'Danger')).toBe('hazard')
    expect(categoryFromGpx('', 'Information')).toBe('wildlife')
    expect(categoryFromGpx('', 'Parking Area')).toBe('parking')
    expect(categoryFromGpx('', 'Waypoint')).toBe('custom')
  })
})

describe('waypoint pins', () => {
  it('draws a distinct svg for every category and keeps the chosen color', () => {
    const svgs = WAYPOINT_CATEGORIES.map(item => waypointPinSvg(item.id, item.color, false))
    expect(new Set(svgs).size).toBe(WAYPOINT_CATEGORIES.length)
    for (const item of WAYPOINT_CATEGORIES) {
      const selected = waypointPinSvg(item.id, '#ff00aa', true)
      expect(selected).toContain('#ff00aa')
      expect(selected).toContain('stroke="#111827"')
      expect(waypointPinSvg(item.id, 'nope', false)).toContain(item.color)
    }
  })

  it('formats a coordinate and the map links', () => {
    expect(formatCoords(43.615, -116.202)).toBe('43.615000, -116.202000')
    expect(googleMapsUrl(43.615, -116.202)).toBe('https://www.google.com/maps/search/?api=1&query=43.615,-116.202')
    expect(appleMapsUrl(43.615, -116.202, 'North gate')).toBe('https://maps.apple.com/?ll=43.615%2C-116.202&q=North+gate')
  })
})
