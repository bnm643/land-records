import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ZONING_FEEDS,
  ZONING_LAYER_ID,
  ZONING_NO_DISTRICT,
  ZONING_UNPUBLISHED,
  ZONING_UNSHARED,
  feedAtPoint,
  feedsInView,
  parseZoningHit,
  zoningDetailRows,
  zoningFallback,
  zoningFeatures,
  zoningPointUrl,
  zoningSpotLabel,
  zoningViewUrl,
} from './zoningLayers'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: Array<{
    id: string
    group?: string
    defaultOn?: boolean
    state?: string
    sourceUrl?: string
    service?: { dataset?: string; mode?: string; minzoom?: number }
  }>
}

describe('phased zoning layer', () => {
  it('registers zoning off by default on the current view', () => {
    const layer = registry.layers.find(item => item.id === ZONING_LAYER_ID)
    expect(layer).toMatchObject({ defaultOn: false, state: 'US', group: 'reference' })
    expect(layer?.service).toMatchObject({ mode: 'viewport', dataset: 'zoning', minzoom: 11 })
    expect(ZONING_FEEDS.map(feed => feed.id)).toEqual(['or-statewide', 'twin-falls-city', 'bozeman-city'])
  })

  it('picks a verified feed for Twin Falls, Bozeman, and Bend, and none for Grand Junction', () => {
    expect(feedAtPoint(-114.47, 42.56)?.id).toBe('twin-falls-city')
    expect(feedAtPoint(-111.04, 45.68)?.id).toBe('bozeman-city')
    expect(feedAtPoint(-121.31, 44.06)?.id).toBe('or-statewide')
    expect(feedAtPoint(-108.55, 39.07)).toBeNull()
    expect(feedsInView({ west: -114.50, south: 42.54, east: -114.44, north: 42.59 }).map(feed => feed.id)).toEqual(['twin-falls-city'])
  })

  it('builds viewport and point queries against the city FeatureServer', () => {
    const feed = feedAtPoint(-114.47, 42.56)!
    expect(zoningViewUrl(feed, { west: -114.50, south: 42.54, east: -114.44, north: 42.59 }, 12)).toContain(feed.url)
    expect(zoningPointUrl(feed, -114.47, 42.56)).toContain('geometryType=esriGeometryPoint')
  })

  it('reads a published district and never invents a code', () => {
    const feed = feedAtPoint(-114.47, 42.56)!
    const hit = parseZoningHit(feed, {
      features: [{ attributes: { District: 'TN-1', ZONEDESC: 'Town Neighborhood 1' } }],
    })
    expect(hit).toMatchObject({ code: 'TN-1', description: 'Town Neighborhood 1' })
    expect(zoningDetailRows({ code: 'TN-1', description: 'Town Neighborhood 1', jurisdiction: 'City of Twin Falls' })).toEqual([
      { label: 'District', value: 'TN-1' },
      { label: 'Description', value: 'Town Neighborhood 1' },
      { label: 'Jurisdiction', value: 'City of Twin Falls' },
    ])
    const polygons = zoningFeatures(feed, {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: { District: 'COM', ZONEDESC: 'Commercial' },
        geometry: { type: 'Polygon', coordinates: [[[-114.47, 42.56], [-114.46, 42.56], [-114.46, 42.57], [-114.47, 42.56]]] },
      }],
    })
    expect(polygons[0]?.properties.code).toBe('COM')
  })

  it('labels an unshared Oregon district without a fake code', () => {
    const feed = ZONING_FEEDS[0]
    const hit = parseZoningHit(feed, {
      features: [{ attributes: { orZCode: 'NS', orZDesc: 'not shared', ownerName: 'Example County' } }],
    })
    expect(hit?.code).toBe('')
    expect(hit?.description).toBe(ZONING_UNSHARED)
  })

  it('falls back with a GIS portal link when no feed is wired', () => {
    const miss = zoningFallback(-108.55, 39.07, 'CO')
    expect(miss.message).toBe(ZONING_UNPUBLISHED)
    expect(miss.href).toMatch(/^https:\/\//)
    expect(zoningSpotLabel({ unpublished: true, portalLabel: miss.portalLabel }).label).toBe(ZONING_UNPUBLISHED)
    expect(ZONING_NO_DISTRICT).toMatch(/No zoning district/)
    const rural = zoningFallback(-114.62, 42.40, 'ID')
    expect(rural.message).toBe(ZONING_UNPUBLISHED)
    expect(rural.href).toContain('twinfallscounty.org')
  })
})
