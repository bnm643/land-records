import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  defaultTopics,
  evaluateLocalHits,
  parseSmartFeeds,
  pointInWatch,
  saveSmartFeeds,
  upsertArea,
  emptySmartFeeds,
  type SmartFeedArea,
} from './smartFeeds'
import { closeRing, openRing } from './smartFeedDraw'

const app = readFileSync('src/publicApp.ts', 'utf8')
const css = readFileSync('src/style.css', 'utf8')

function body(name: string): string {
  const start = app.indexOf('function ' + name + '(')
  if (start < 0) throw new Error(name + ' missing')
  const next = app.indexOf('\nfunction ', start + 1)
  const nextAsync = app.indexOf('\nasync function ', start + 1)
  const end = Math.min(...[next, nextAsync].filter(i => i > 0))
  return app.slice(start, end)
}

describe('Smart Feeds Save area with an unapplied drawn polygon', () => {
  it('commits a drawn polygon of 3+ corners before reading the draft on Save area', () => {
    const save = body('saveCurrentFeed')
    const commitAt = save.indexOf('commitDraftPolygon()')
    const draftAt = save.indexOf('currentDraftArea()')
    expect(commitAt).toBeGreaterThan(-1)
    expect(draftAt).toBeGreaterThan(commitAt)
  })

  it('commitDraftPolygon accepts an unapplied drawing with 3+ corners and leaves draw mode', () => {
    const commit = body('commitDraftPolygon')
    expect(commit).toContain("watchMode() !== 'polygon' || smartFeedDraw.length < 3")
    expect(commit).toContain('smartFeedDrawing = false')
  })

  it('both Apply buttons use the same commit path', () => {
    expect(app).toMatch(/'smart-feed-finish'\)\.addEventListener\('click', \(\) => \{\s*if \(commitDraftPolygon\(\)\) refreshSmartFeedDraft\(\)/)
    expect(app).toMatch(/'smart-feed-apply'\)\.addEventListener\('click', \(\) => \{\s*if \(commitDraftPolygon\(\)\) refreshSmartFeedDraft\(\)/)
  })

  it('saves with the default live topics when none are checked, and shows an inline note when nothing is drawn', () => {
    const save = body('saveCurrentFeed')
    expect(save).toContain('renderTopicToggles(defaultTopics())')
    expect(save).toContain('setSmartFeedSaveNote(message)')
    expect(save).toContain('Draw an area on the map first, then Save area.')
    expect(app).toContain('id="smart-feed-save-note"')
    expect(defaultTopics().length).toBeGreaterThan(0)
  })

  it('opens the updates section after saving and reports the saved area and match count', () => {
    const save = body('saveCurrentFeed')
    expect(save).toContain('updates.open = true')
    expect(save).toContain('published ')
    expect(save).toContain('0 matching updates in this area yet.')
  })
})

describe('Smart Feeds drawn polygon matching', () => {
  // Corners as left by Points mode (open ring, not yet applied), closed on save.
  const corners: Array<[number, number]> = [[-112.2, 46.2], [-111.2, 46.2], [-111.2, 45.4], [-112.2, 45.4]]
  const area: SmartFeedArea = {
    id: 'sf-drawn',
    name: 'tester',
    geometry: { kind: 'polygon', ring: closeRing(corners) },
    topics: ['transfers', 'disputes'],
    createdAt: '2026-12-20',
    lastCheckAt: '',
    lastItemIds: [],
  }

  it('closes the drawn ring and matches records inside it only', () => {
    const ring = area.geometry.kind === 'polygon' ? area.geometry.ring : []
    expect(ring[0]).toEqual(ring[ring.length - 1])
    expect(openRing(ring)).toHaveLength(4)
    expect(pointInWatch(-111.7, 45.8, area.geometry)).toBe(true)
    expect(pointInWatch(-110.5, 45.8, area.geometry)).toBe(false)
    const evaluation = evaluateLocalHits(area, {
      disputes: [{ id: 'in', title: 'Inside dispute', lat: 45.8, lng: -111.7 }],
      transfers: [
        { id: 'in', title: 'Inside transfer', lat: 45.6, lng: -111.9 },
        { id: 'out', title: 'Outside transfer', lat: 45.6, lng: -110.2 },
      ],
      curtailments: [{ id: 'c', title: 'Unchecked topic', lat: 45.8, lng: -111.7 }],
    })
    expect(evaluation.hits.map(hit => hit.id).sort()).toEqual(['disputes:in', 'transfers:in'])
  })

  it('round-trips the saved drawn polygon through browser storage', () => {
    const store = upsertArea(emptySmartFeeds(), area)
    const loaded = parseSmartFeeds(saveSmartFeeds(store))
    expect(loaded.areas).toHaveLength(1)
    expect(loaded.areas[0].geometry).toEqual(area.geometry)
    expect(pointInWatch(-111.7, 45.8, loaded.areas[0].geometry)).toBe(true)
  })
})

describe('Smart Feeds docks in the right column', () => {
  it('moves the panel into main beside the inspector', () => {
    expect(app).toContain('main.insertBefore(dialog, details.nextSibling)')
    expect(body('openAreaWatch')).toContain('dockSmartFeedPanel()')
  })

  it('hides the inspector while Smart Feeds is open and gives the panel full column height on desktop', () => {
    expect(css).toMatch(/body\.public-viewer\.smart-feed-open main > #details[^{]*\{\s*display: none !important;/)
    expect(css).toMatch(/main > #area-watch\[open\] \{[^}]*align-self: stretch;/)
    expect(css).toMatch(/main > #area-watch\[open\] \{[^}]*position: relative;/)
  })
})
