import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { clickTarget, isLinkPointLayer, isWaterRightLayer } from './clickRoute'

describe('map click routing', () => {
  it('routes places of use and diversions to the water-right detail panel', () => {
    for (const id of ['id-pou', 'id-pods', 'co-pou', 'co-pods', 'mt-pou', 'wy-springs']) {
      expect(isWaterRightLayer(id)).toBe(true)
      expect(clickTarget({ hitLayerId: `${id}--fill`, layerId: id })).toBe('details')
    }
  })

  it('routes linked diversion markers to the diversion detail panel', () => {
    expect(isLinkPointLayer('link-points')).toBe(true)
    expect(clickTarget({ hitLayerId: 'link-points', layerId: null })).toBe('details')
  })

  it('routes parcels, curtailment, and hardiness to details', () => {
    for (const id of ['id-parcels', 'water-curtailment', 'usda-phzm', 'id-wells']) {
      expect(clickTarget({ hitLayerId: id, layerId: id })).toBe('details')
    }
  })

  it("routes basin outline clicks to What's here without treating them as records", () => {
    for (const id of ['id-basins', 'mt-basins', 'mt-basins--0', 'co-districts', 'ok-aquifers', 'tx-edwards', 'ne-ogallala']) {
      expect(clickTarget({ hitLayerId: id, layerId: id.replace(/--\d+$/, '') })).toBe('spot')
    }
  })

  it('routes infrastructure pins to the facility detail panel', () => {
    for (const id of ['infra-airports', 'infra-hospitals', 'infra-cell-towers', 'infra-asr-towers', 'infra-substations', 'infra-fire-stations']) {
      expect(clickTarget({ hitLayerId: `${id}--0`, layerId: id })).toBe('details')
    }
  })

  it("routes infrastructure lines and broadband blocks to What's here", () => {
    for (const id of ['infra-broadband', 'infra-rail', 'infra-transmission', 'infra-pipelines']) {
      expect(clickTarget({ hitLayerId: id, layerId: id })).toBe('spot')
    }
  })

  it("routes bare ground to What's here", () => {
    expect(clickTarget({})).toBe('spot')
    expect(clickTarget({ hitLayerId: null, layerId: null })).toBe('spot')
  })
})

describe('click handler wiring', () => {
  const app = readFileSync('src/publicApp.ts', 'utf8')
  const start = app.indexOf("map.on('click', async (event) => {")
  const handler = app.slice(start, app.indexOf('wireMapWaypointGestures()', start))

  it('opens water-right details (and draws diversion links) for POU, POD, and link-point clicks', () => {
    expect(handler).toContain("if (hit.layer.id === 'link-points') {")
    expect(handler).toContain("const layer = waterLayer('pods')")
    expect(handler).toContain("openDetails(layer, hit.properties as Record<string, unknown>, { geometry: hit.geometry, id: hit.id })")
    expect(handler).toContain("clickTarget({ hitLayerId: hit.layer.id, layerId: layer.id }) === 'spot'")
  })

  it('keeps notice, county coverage, and alert clicks on their own panels', () => {
    expect(handler).toContain('openNotice(notice)')
    expect(handler).toContain('openCountyCoverage(')
    expect(handler).toContain('openWeatherAlerts(')
  })

  it("still opens What's here with clicked feature cards for bare ground and infrastructure lines", () => {
    expect(handler).toContain('clickedSpotFeatures(event.point)')
    expect(handler).toContain('void openSpotReport(event.lngLat.lat, event.lngLat.lng, clicked)')
    expect(app).toContain('fillClickedFeatureCards(host, clicked)')
  })

  it('opens a dedicated facility readout when an infrastructure pin is clicked', () => {
    expect(handler).toContain("clickTarget({ hitLayerId: hit.layer.id, layerId: layer.id }) === 'spot'")
    expect(handler).toContain('openDetails(layer, hit.properties as Record<string, unknown>, { geometry: hit.geometry, id: hit.id })')
    expect(app).toContain('isInfraPointLayer(layer.id)')
    const query = app.slice(app.indexOf('function queryClickedPaint('), app.indexOf('function featureFromHit('))
    const pointsAt = query.indexOf('points.length')
    const linesAt = query.indexOf('lines.length')
    const areasAt = query.indexOf('areas.length')
    expect(pointsAt).toBeGreaterThan(-1)
    expect(pointsAt).toBeLessThan(linesAt)
    expect(linesAt).toBeLessThan(areasAt)
  })

  it("does not zoom out or call fitBasin when a click only hits a basin outline", () => {
    const outline = handler.slice(handler.indexOf('if (isOutlineLayer(layer.id))'), handler.indexOf('if (layer.id === HARDINESS_LAYER_ID)'))
    expect(outline).toContain("void openSpotReport(event.lngLat.lat, event.lngLat.lng, clicked)")
    expect(outline).not.toContain('fitBasin(')
    expect(outline).not.toContain('applyFilters()')
    expect(outline).not.toContain("$('area')")
    const areaChange = app.slice(app.indexOf("$('area').addEventListener('change'"), app.indexOf("$('area').addEventListener('change'") + 280)
    expect(areaChange).toContain('fitBasin(basinNumber())')
  })

  it('lets a parcel or place of use win the click over a regional hunt or habitat outline', () => {
    expect(app).toContain('isRegionalBoundaryLayer(layer.id)')
    expect(app).toContain("outlinedAt(point, 'hunt') || regionalPolygonAt(point)")
    expect(app).toContain('Never paint queryRenderedFeatures geometry for a tiled source')
  })

  it('adds a Layers at this spot mini-Key on details and What\'s here without changing POU routing', () => {
    expect(app).toContain('fillLayersAtSpot(host, stack, registry.layers)')
    expect(readFileSync('src/whatsHerePanel.ts', 'utf8')).toContain("heading.textContent = 'Layers at this spot'")
    expect(handler).toContain("if (hit.layer.id === 'link-points') {")
    expect(handler).toContain('openDetails(layer, hit.properties as Record<string, unknown>, { geometry: hit.geometry, id: hit.id })')
  })
})
