import { describe, expect, it } from 'vitest'
import { eventsForItem, isNewSince, loadStarred, loadWatch, saveWatch, toggleStar, unseenCount, type WatchItem } from './browserWatch'

const right: WatchItem = { kind: 'right', id: '34-600', label: '34-600', added: '2026-11-01' }
const spot: WatchItem = { kind: 'spot', id: '43.61500,-116.20200', label: 'Spot', added: '2026-11-01', lat: 43.615, lng: -116.202 }
const events = [
  { id: 'a', record_id: '34-600', summary: 'transfer', filed: '2026-12-02', first_seen: '2026-12-03', lat: 43.616, lon: -116.203 },
  { id: 'b', record_id: '34-600', summary: 'older', filed: '2026-10-02', first_seen: '2026-10-03', lat: 42.2, lon: -114.2 },
  { id: 'c', record_id: '99-1001', summary: 'mentions 34-600 in the text', filed: '2026-12-01', first_seen: '2026-12-01', lat: 42.7, lon: -114.4 },
]

describe('browser watchlist', () => {
  it('stars a right, matches record id or summary, and badges what is new since the last visit', () => {
    const stored = toggleStar(loadWatch(null), right)
    expect(loadWatch(saveWatch(stored)).items).toEqual([right])
    expect(eventsForItem(right, events).map(event => event.id)).toEqual(['a', 'b', 'c'])
    expect(eventsForItem(spot, events).map(event => event.id)).toEqual(['a'])
    expect(unseenCount(right, events, '2026-11-01')).toBe(2)
    expect(isNewSince(events[1], '2026-11-01')).toBe(false)
    expect(unseenCount(right, events, '')).toBe(3)
  })

  it('copies a legacy watchlist into Starred and leaves a saved Starred list alone', () => {
    const legacy = saveWatch({ items: [right, spot], seenAt: '2026-11-01' })
    const moved = loadStarred(null, legacy)
    expect(moved.migrated).toBe(true)
    expect(moved.store.items).toEqual([right, spot])
    expect(moved.store.seenAt).toBe('')
    const kept = loadStarred(saveWatch({ items: [spot], seenAt: '' }), legacy)
    expect(kept.migrated).toBe(false)
    expect(kept.store.items).toEqual([spot])
  })
})
