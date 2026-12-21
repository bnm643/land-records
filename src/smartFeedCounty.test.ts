import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  PERMIT_COUNTY_UNKNOWN_NOTE,
  evaluateLocalHits,
  federalRegisterCountyUrl,
  filterPermitsByCounties,
  noticeNamesCounty,
  parseFederalRegister,
  topicCatalog,
  type SmartFeedArea,
} from './smartFeeds'
import {
  countyFromBoundary,
  countyLookupBody,
  lookupWatchCounties,
  parseCountyLookup,
  watchCountyRings,
} from './smartFeedCounties'

const app = readFileSync('src/publicApp.ts', 'utf8')

function body(name: string): string {
  const start = app.indexOf('function ' + name + '(')
  if (start < 0) throw new Error(name + ' missing')
  const next = app.indexOf('\nfunction ', start + 1)
  const nextAsync = app.indexOf('\nasync function ', start + 1)
  return app.slice(start, Math.min(...[next, nextAsync].filter(i => i > 0)))
}

describe('Smart Feeds sidebar Clear button for drawn polygons', () => {
  it('puts a Clear button beside Draw and Apply under the polygon tools', () => {
    const panel = app.slice(app.indexOf('<div id="watch-polygon"'), app.indexOf('<div id="watch-boundary"'))
    expect(panel).toContain('class="tool-row"')
    expect(panel).toContain('id="smart-feed-draw"')
    expect(panel).toContain('id="smart-feed-finish"')
    expect(panel).toContain('id="smart-feed-clear-polygon" class="header-btn"')
    expect(panel.indexOf('id="smart-feed-finish"')).toBeLessThan(panel.indexOf('id="smart-feed-clear-polygon"'))
  })

  it('wires Clear to wipe the drawn polygon, stop drawing, and refresh the draft', () => {
    expect(app).toContain("$('smart-feed-clear-polygon').addEventListener('click', () => clearSmartFeedPolygon())")
    const clear = body('clearSmartFeedPolygon')
    expect(clear).toContain('stopSmartFeedStroke()')
    expect(clear).toContain('smartFeedDraw = []')
    expect(clear).toContain('smartFeedDrawing = false')
    expect(clear).toContain("smartFeedDraft?.geometry.kind === 'polygon') smartFeedDraft = null")
    expect(clear).toContain('refreshSmartFeedDraft()')
    expect(clear).toContain('Drag on the map to draw a border, or switch to Points.')
  })

  it('disables Clear only when no drawn or applied polygon exists', () => {
    expect(body('renderAreaWatch')).toContain('clearPolygon.disabled = !smartFeedPolygonPresent()')
    const present = body('smartFeedPolygonPresent')
    expect(present).toContain('smartFeedDraw.length > 0')
    expect(present).toContain("smartFeedDraft?.geometry.kind === 'polygon'")
  })
})

// Small drawn polygon near Bozeman, Gallatin County, Montana.
const gallatinPolygon: SmartFeedArea = {
  id: 'sf-gallatin',
  name: 'Gallatin block',
  geometry: {
    kind: 'polygon',
    ring: [[-111.10, 45.62], [-111.00, 45.62], [-111.00, 45.70], [-111.10, 45.70], [-111.10, 45.62]],
  },
  topics: ['permits'],
  createdAt: '2026-12-20',
  lastCheckAt: '',
  lastItemIds: [],
}

const notices = parseFederalRegister({
  results: [
    {
      document_number: 'fr-owyhee',
      title: 'Notice of Intent To Prepare an Environmental Impact Statement for the Proposed DeLamar Mine Project, Owyhee County, Idaho',
      abstract: 'The BLM is preparing an EIS for a mine in Owyhee County, Idaho.',
      publication_date: '2026-12-10',
      html_url: 'https://example.test/owyhee',
    },
    {
      document_number: 'fr-cassia',
      title: 'Black Pine Gold Project, Cassia and Oneida Counties, Idaho',
      abstract: 'The Forest Service intends to prepare an EIS for the proposed mine.',
      publication_date: '2026-12-09',
      html_url: 'https://example.test/cassia',
    },
    {
      document_number: 'fr-gallatin',
      title: 'Notice of Proposed Withdrawal, Gallatin County, Montana',
      abstract: 'Public meeting on lands in Gallatin County.',
      publication_date: '2026-12-08',
      html_url: 'https://example.test/gallatin',
    },
    {
      document_number: 'fr-forest',
      title: 'Custer Gallatin National Forest; Montana; Stillwater Mine Complex Amendment',
      abstract: 'Mining amendment on the Custer Gallatin National Forest in Stillwater County, Montana.',
      publication_date: '2026-12-07',
      html_url: 'https://example.test/forest',
    },
    {
      document_number: 'fr-mesa',
      title: 'Notice of Realty Action: Direct Sale of Public Lands in Mesa County, CO',
      abstract: 'Sale of public land in Mesa County, Colorado.',
      publication_date: '2026-12-06',
      html_url: 'https://example.test/mesa',
    },
  ],
}, '')

describe('Federal Register permit notices are matched by county', () => {
  it('does not match notices for other counties to a polygon in Gallatin County', () => {
    const kept = filterPermitsByCounties(notices, ['Gallatin'])
    expect(kept.map(row => row.id)).toEqual(['fr-gallatin'])
  })

  it('matches a notice naming the overlapping county, including multi-county lists', () => {
    expect(filterPermitsByCounties(notices, ['Cassia County']).map(row => row.id)).toEqual(['fr-cassia'])
    expect(filterPermitsByCounties(notices, ['Oneida']).map(row => row.id)).toEqual(['fr-cassia'])
    expect(filterPermitsByCounties(notices, ['Owyhee']).map(row => row.id)).toEqual(['fr-owyhee'])
    expect(filterPermitsByCounties(notices, ['Mesa']).map(row => row.id)).toEqual(['fr-mesa'])
  })

  it('does not treat a forest or river name as a county mention', () => {
    expect(noticeNamesCounty('Custer Gallatin National Forest travel plan', 'Gallatin')).toBe(false)
    expect(noticeNamesCounty('lands in Gallatin County, Montana', 'Gallatin County')).toBe(true)
    expect(noticeNamesCounty('County of Mesa, Colorado', 'Mesa')).toBe(true)
    expect(noticeNamesCounty('Gallatin County', 'Gallatin')).toBe(true)
  })

  it('returns nothing when no county is known', () => {
    expect(filterPermitsByCounties(notices, [])).toEqual([])
  })

  it('evaluateLocalHits drops out-of-county notices when permitCounties is given', () => {
    const evaluation = evaluateLocalHits(gallatinPolygon, { permits: notices, permitCounties: ['Gallatin'] })
    expect(evaluation.hits.map(hit => hit.id)).toEqual(['permits:fr-gallatin'])
  })

  it('evaluateLocalHits shows no permit hits and a clear note when the county is unknown', () => {
    const evaluation = evaluateLocalHits(gallatinPolygon, { permits: [], permitCountyUnknown: true })
    expect(evaluation.hits).toEqual([])
    const permits = evaluation.topics.find(topic => topic.id === 'permits')
    expect(permits?.note).toBe(PERMIT_COUNTY_UNKNOWN_NOTE)
    expect(permits?.note).toMatch(/No county-matched Federal Register notices in this area/)
  })

  it('describes the permits topic as county-matched', () => {
    const permits = topicCatalog().find(topic => topic.id === 'permits')
    expect(permits?.note).toMatch(/county overlapping this area/)
    expect(permits?.note).not.toMatch(/name this state/)
  })

  it('searches the Federal Register for the state plus the overlapping counties', () => {
    const url = federalRegisterCountyUrl('Montana', ['Gallatin County'])
    expect(url).toContain('federalregister.gov')
    expect(url).toContain('per_page=100')
    expect(decodeURIComponent(url)).toContain('Montana')
  })

  it('the app looks up counties for the watch area and filters permits by them', () => {
    const collect = body('collectAreaHits')
    expect(collect).toContain('lookupWatchCounties(area.geometry)')
    expect(collect).toContain('filterPermitsByCounties(')
    expect(collect).toContain('permitCountyUnknown = true')
    expect(collect).not.toContain('federalRegisterUrl(')
  })
})

describe('watch area county lookup', () => {
  it('builds a TIGERweb polygon query from the drawn ring, radius, and boundary', () => {
    const rings = watchCountyRings(gallatinPolygon.geometry)
    expect(rings).toHaveLength(1)
    expect(rings[0][0]).toEqual([-111.1, 45.62])
    const params = new URLSearchParams(countyLookupBody(gallatinPolygon.geometry) || '')
    expect(params.get('geometryType')).toBe('esriGeometryPolygon')
    expect(JSON.parse(params.get('geometry') || '{}').rings).toHaveLength(1)
    const radius = watchCountyRings({ kind: 'radius', lat: 39.06, lng: -108.55, miles: 5 })
    expect(radius[0].length).toBeGreaterThan(30)
  })

  it('reads county names from a TIGERweb response and fails closed on errors', () => {
    expect(parseCountyLookup({ features: [{ attributes: { NAME: 'Gallatin County', BASENAME: 'Gallatin', STATE: '30' } }] }))
      .toEqual([{ name: 'Gallatin', stateFips: '30' }])
    expect(parseCountyLookup({ error: { code: 400 } })).toBeNull()
    expect(parseCountyLookup({})).toBeNull()
  })

  it('uses a picked county boundary without a network call', async () => {
    const geometry = {
      kind: 'boundary' as const,
      state: 'CO',
      unit: 'county' as const,
      id: 'CO:Mesa',
      name: 'Mesa County',
      geometry: { type: 'Polygon' as const, coordinates: [] },
    }
    expect(countyFromBoundary(geometry)).toEqual([{ name: 'Mesa', stateFips: '' }])
    const failing = (async () => { throw new Error('offline') }) as unknown as typeof fetch
    expect(await lookupWatchCounties(geometry, failing)).toEqual([{ name: 'Mesa', stateFips: '' }])
    expect(await lookupWatchCounties(gallatinPolygon.geometry, failing)).toBeNull()
  })

  it('returns the overlapping counties from a successful lookup', async () => {
    const ok = (async () => ({
      ok: true,
      json: async () => ({ features: [{ attributes: { BASENAME: 'Mesa', STATE: '08' } }] }),
    })) as unknown as typeof fetch
    expect(await lookupWatchCounties({ kind: 'radius', lat: 39.06, lng: -108.55, miles: 5 }, ok))
      .toEqual([{ name: 'Mesa', stateFips: '08' }])
  })
})
