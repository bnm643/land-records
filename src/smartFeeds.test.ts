import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  SMART_FEED_EMPTY_HINT,
  SMART_FEED_NEED_BOUNDARY,
  SMART_FEED_NEED_PIN,
  SMART_FEED_NEED_POLYGON,
  SMART_FEED_NEED_TOPICS,
  SMART_FEEDS_KEY,
  defaultTopics,
  diffCheck,
  emptySmartFeeds,
  emptyTopics,
  evaluateLocalHits,
  federalRegisterUrl,
  geometryToFeature,
  parseFederalRegister,
  parseSmartFeeds,
  pointInWatch,
  removeArea,
  saveSmartFeeds,
  smartFeedReady,
  smartFeedRss,
  smartFeedSpec,
  smartFeedStatusCopy,
  topicCatalog,
  upsertArea,
  watchBounds,
  type SmartFeedArea,
} from './smartFeeds'

const radiusArea: SmartFeedArea = {
  id: 'sf-bozeman',
  name: 'Bozeman 15',
  geometry: { kind: 'radius', lat: 45.677, lng: -111.043, miles: 15 },
  topics: ['disputes', 'curtailments', 'transfers', 'zoning', 'permits', 'wildfire'],
  createdAt: '2026-12-01',
  lastCheckAt: '',
  lastItemIds: [],
}

const polygonArea: SmartFeedArea = {
  id: 'sf-twin',
  name: 'Twin Falls block',
  geometry: {
    kind: 'polygon',
    ring: [
      [-114.52, 42.52],
      [-114.40, 42.52],
      [-114.40, 42.60],
      [-114.52, 42.60],
      [-114.52, 42.52],
    ],
  },
  topics: ['transfers', 'zoning'],
  createdAt: '2026-12-01',
  lastCheckAt: '2026-12-10',
  lastItemIds: ['transfers:old'],
}

describe('smart feed geometry', () => {
  it('keeps a Bozeman pin inside a 15 mile radius and Logan outside', () => {
    expect(pointInWatch(-111.043, 45.677, radiusArea.geometry)).toBe(true)
    expect(pointInWatch(-111.834, 41.737, radiusArea.geometry)).toBe(false)
  })

  it('matches a Twin Falls polygon and rejects Grand Junction', () => {
    expect(pointInWatch(-114.461, 42.563, polygonArea.geometry)).toBe(true)
    expect(pointInWatch(-108.551, 39.064, polygonArea.geometry)).toBe(false)
    const bounds = watchBounds(polygonArea.geometry)
    expect(bounds.west).toBeLessThan(-114.46)
    expect(bounds.east).toBeGreaterThan(-114.46)
  })
})

describe('smart feed matching and honesty', () => {
  it('returns only real points inside the area and labels zoning as coming soon', () => {
    const evaluation = evaluateLocalHits(radiusArea, {
      disputes: [
        { id: 'in', title: 'Open case near Bozeman', lat: 45.68, lng: -111.04, url: 'https://example.test/in' },
        { id: 'out', title: 'Logan case', lat: 41.737, lng: -111.834 },
      ],
      curtailments: [
        { id: 'call', title: 'Montana call', lat: 45.67, lng: -111.05 },
      ],
      transfers: [],
      permits: [
        { id: 'fr-1', title: 'Montana hearing notice', date: '2026-12-02', url: 'https://example.test/fr' },
      ],
      wildfire: [
        { id: 'fire', title: 'Incident', lat: 45.69, lng: -111.02 },
      ],
    })
    expect(evaluation.hits.map(hit => hit.id)).toEqual([
      'permits:fr-1',
      'curtailments:call',
      'disputes:in',
      'wildfire:fire',
    ])
    expect(evaluation.hits.some(hit => hit.id === 'disputes:out')).toBe(false)
    const zoning = evaluation.topics.find(topic => topic.id === 'zoning')
    expect(zoning?.status).toBe('coming-soon')
    expect(zoning?.note).toMatch(/coming soon/i)
    expect(evaluation.hits.every(hit => hit.title && hit.id)).toBe(true)
  })

  it('does not invent permit or wildfire rows when those sources did not answer', () => {
    const evaluation = evaluateLocalHits(radiusArea, {
      disputes: [],
      curtailments: [],
      transfers: [],
    })
    expect(evaluation.hits).toEqual([])
    expect(evaluation.topics.find(topic => topic.id === 'permits')?.status).toBe('unavailable')
    expect(evaluation.topics.find(topic => topic.id === 'wildfire')?.status).toBe('unavailable')
  })

  it('keeps Federal Register hits that name the state and drops unrelated titles', () => {
    const rows = parseFederalRegister({
      results: [
        { document_number: '2026-1', title: 'Montana irrigation notice', abstract: 'Hearing in Montana.', publication_date: '2026-12-01', html_url: 'https://example.test/mt' },
        { document_number: '2026-2', title: 'Alaska marine mammal take', abstract: 'Juneau project.', publication_date: '2026-12-01', html_url: 'https://example.test/ak' },
      ],
    }, 'Montana')
    expect(rows.map(row => row.id)).toEqual(['2026-1'])
    expect(federalRegisterUrl('Montana')).toContain('federalregister.gov')
  })
})

describe('smart feed storage, diff, and export', () => {
  it('round-trips saved areas and drops a deleted one', () => {
    let store = emptySmartFeeds()
    store = upsertArea(store, radiusArea)
    store = upsertArea(store, polygonArea)
    const loaded = parseSmartFeeds(saveSmartFeeds(store))
    expect(loaded.areas.map(area => area.name)).toEqual(['Bozeman 15', 'Twin Falls block'])
    expect(SMART_FEEDS_KEY).toBe('land-records-smart-feeds')
    store = removeArea(loaded, 'sf-bozeman')
    expect(store.areas.map(area => area.id)).toEqual(['sf-twin'])
  })

  it('diffs a later check against the last item ids', () => {
    expect(diffCheck(['a', 'b'], ['b', 'c'])).toEqual({ added: ['c'], gone: ['a'] })
  })

  it('exports GeoJSON, a JSON spec, and RSS without placeholder alerts', () => {
    const feature = geometryToFeature(radiusArea)
    expect(feature.geometry.type).toBe('Polygon')
    expect(feature.properties?.name).toBe('Bozeman 15')
    const spec = smartFeedSpec(radiusArea, [{
      id: 'disputes:in',
      topic: 'disputes',
      title: 'Open case near Bozeman',
      date: '2026-12-02',
      url: 'https://example.test/in',
      source: 'DNRC',
    }])
    expect(spec.spec).toBe('open-land-records-smart-feed/1')
    expect((spec.delivery as { hostedStatus: string }).hostedStatus).toBe('coming soon')
    const rss = smartFeedRss(radiusArea, [])
    expect(rss).toContain('<rss')
    expect(rss).not.toMatch(/placeholder|sample alert|fake/i)
    expect(defaultTopics()).toContain('disputes')
    expect(topicCatalog().find(topic => topic.id === 'zoning')?.status).toBe('coming-soon')
  })
})

describe('smart feed empty start and live readiness', () => {
  it('starts a new feed with no topics and waits for geometry plus a topic', () => {
    expect(emptyTopics()).toEqual([])
    expect(smartFeedReady(null, emptyTopics())).toBe(false)
    expect(smartFeedReady(radiusArea.geometry, emptyTopics())).toBe(false)
    expect(smartFeedReady(null, ['transfers'])).toBe(false)
    expect(smartFeedReady(radiusArea.geometry, ['transfers'])).toBe(true)
    expect(smartFeedReady(polygonArea.geometry, ['zoning'])).toBe(true)
  })

  it('returns no hits when a draft has geometry but no selected topics', () => {
    const evaluation = evaluateLocalHits({ ...radiusArea, topics: emptyTopics() }, {
      disputes: [{ id: 'in', title: 'Open case near Bozeman', lat: 45.68, lng: -111.04 }],
      curtailments: [{ id: 'call', title: 'Montana call', lat: 45.67, lng: -111.05 }],
      transfers: [],
      permits: [],
      wildfire: [],
    })
    expect(evaluation.hits).toEqual([])
    expect(evaluation.topics).toEqual([])
  })

  it('uses plain prompts for the empty, pin-only, and topics-only states', () => {
    expect(smartFeedStatusCopy({ mode: 'radius', hasGeometry: false, topicCount: 0 })).toBe(SMART_FEED_EMPTY_HINT)
    expect(SMART_FEED_EMPTY_HINT).toBe(
      'Pick how to define the area, then name and save it.',
    )
    expect(smartFeedStatusCopy({ mode: 'radius', hasGeometry: true, topicCount: 0 })).toBe(SMART_FEED_NEED_TOPICS)
    expect(smartFeedStatusCopy({ mode: 'polygon', hasGeometry: true, topicCount: 0 })).toBe(SMART_FEED_NEED_TOPICS)
    expect(smartFeedStatusCopy({ mode: 'radius', hasGeometry: false, topicCount: 2 })).toBe(SMART_FEED_NEED_PIN)
    expect(smartFeedStatusCopy({ mode: 'polygon', hasGeometry: false, topicCount: 1 })).toBe(SMART_FEED_NEED_POLYGON)
    expect(smartFeedStatusCopy({ mode: 'boundary', hasGeometry: false, topicCount: 1 })).toBe(SMART_FEED_NEED_BOUNDARY)
    expect(smartFeedStatusCopy({ mode: 'radius', hasGeometry: true, topicCount: 1 })).toBe('')
  })

  it('matches a published Montana basin and keeps the saved boundary name', () => {
    const basins = JSON.parse(readFileSync('public/data/mt-basins.geojson', 'utf8')) as {
      features: Array<{ properties?: { b?: string; name?: string }; geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown } }>
    }
    const gallatin = basins.features.find(feature => /gallatin/i.test(String(feature.properties?.name || '')))
    if (!gallatin) throw new Error('Gallatin basin missing')
    const geometry = {
      kind: 'boundary' as const,
      state: 'MT',
      unit: 'basin' as const,
      id: String(gallatin.properties?.b || '41H'),
      name: 'Basin 41H — GALLATIN RIVER',
      geometry: gallatin.geometry,
    }
    expect(pointInWatch(-111.043, 45.677, geometry)).toBe(true)
    expect(pointInWatch(-121.315, 44.058, geometry)).toBe(false)
    const loaded = parseSmartFeeds(saveSmartFeeds({
      areas: [{ ...radiusArea, id: 'sf-gallatin', name: 'Gallatin watch', geometry }],
    }))
    expect(loaded.areas[0]?.geometry.kind).toBe('boundary')
    expect(geometryToFeature(loaded.areas[0]!).geometry.type).toMatch(/Polygon/)
  })
})

describe('smart feed shell placement', () => {
  const app = readFileSync('src/publicApp.ts', 'utf8')
  const css = readFileSync('src/style.css', 'utf8')

  it('puts Smart Feeds in the header and keeps Field tools for pin, waypoints, and area activity', () => {
    const header = app.slice(app.indexOf('<div class="header-actions">'), app.indexOf('</header>'))
    const fieldTools = app.slice(app.indexOf('id="field-tools-dock"'), app.indexOf('${offlineDrawerHtml()}'))
    expect(header).toContain('id="area-watch-btn"')
    expect(header).toContain('Smart Feeds')
    expect(header).toContain('header-btn-primary')
    expect(header.indexOf('area-watch-btn')).toBeLessThan(header.indexOf('copy-view'))
    expect(fieldTools).toContain('id="pin-place"')
    expect(fieldTools).toContain('id="waypoints-open"')
    expect(fieldTools).toContain('id="area-activity-btn"')
    expect(fieldTools).not.toContain('area-watch-btn')
    expect(fieldTools).not.toContain('Smart Feeds')
    expect(css).toContain('.header-btn-primary')
  })

  it('does not seed a new feed from the map center or a prior unrelated click', () => {
    const open = app.slice(app.indexOf('async function openAreaWatch()'), app.indexOf('function handleSmartFeedMapClick'))
    expect(open).toContain('resetSmartFeedDraft()')
    expect(open).not.toContain('map.getCenter()')
    expect(open).not.toContain('lastMapPoint')
    expect(open).not.toContain('defaultTopics()')
    expect(app).toContain('let smartFeedPin:')
    expect(app).toContain('if (!smartFeedPin) return null')
    expect(app).toContain('renderTopicToggles(emptyTopics())')
  })

  it('pins a top Close control on the Smart Feeds dialog and closes on Escape', () => {
    const dialog = app.slice(app.indexOf('<dialog id="area-watch"'), app.indexOf('<dialog id="activity-dialog"'))
    expect(dialog).toContain('class="smart-feed-head"')
    expect(dialog.indexOf('id="area-watch-close"')).toBeLessThan(dialog.indexOf('class="smart-feed-body"'))
    expect(dialog).toContain('× Close')
    expect(dialog).not.toMatch(/Hosted delivery[\s\S]*id="area-watch-close"/)
    expect(css).toContain('#area-watch .smart-feed-head')
    expect(css).toContain('position: sticky')
    expect(app).toContain('function closeSmartFeedDialog()')
    expect(app).toContain("event.key !== 'Escape'")
    expect(app).toContain('smartFeedDrawing = false')
  })

  it('keeps three compact area modes and a map hint for pin placement', () => {
    const dialog = app.slice(app.indexOf('<dialog id="area-watch"'), app.indexOf('<dialog id="activity-dialog"'))
    expect(dialog).toContain('Pin + radius')
    expect(dialog).toContain('Draw area')
    expect(dialog).toContain('id="watch-mode-boundary"')
    expect(dialog).toContain('smart-feed-modes')
    expect(app).toContain('id="smart-feed-hint"')
    expect(app).toContain('id="smart-feed-toolbar"')
    expect(app).toContain('smartFeedPinMarker')
    expect(css).toContain('.smart-feed-hint')
    expect(css).toContain('.smart-feed-toolbar')
    expect(css).toContain('#4f46e5')
  })
})
