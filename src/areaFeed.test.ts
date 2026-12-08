import { describe, expect, it } from 'vitest'
import {
  feedPath,
  filterChanges,
  handleFeed,
  itemInRadius,
  parseCatalog,
  parseFeedQuery,
  type ChangeItem,
} from './areaFeed'

const well: ChangeItem = {
  id: 'well-1',
  kind: 'new_well',
  state: 'ID',
  area: '34',
  date: '2026-11-20',
  record: '490001',
  status: '',
  summary: 'New well 490001 in basin 34.',
  url: 'https://example.test/well',
  basis: 'IDWR construction date',
  lat: 43.62,
  lon: -113.3,
}

const transfer: ChangeItem = {
  id: 'tr-1',
  kind: 'transfer',
  state: 'ID',
  area: '61',
  date: '2026-10-14',
  record: '90145',
  status: 'Pending',
  summary: 'Transfer application 90145 in basin 61.',
  url: 'https://example.test/transfer',
  basis: 'IDWR transfer received date',
  lat: 42.6,
  lon: -114.2,
  pts: [[-114.2, 42.6], [-114.0, 42.7]],
}

const permit: ChangeItem = {
  id: 'co-1',
  kind: 'permit',
  state: 'CO',
  area: '2',
  div: 1,
  date: '2026-09-16',
  record: '39-GX',
  status: 'Permit issued',
  summary: 'Well permit 39-GX.',
  url: '',
  basis: 'CDSS permit issued action date',
  lat: 39.84,
  lon: -104.99,
}

describe('area feed', () => {
  const today = '2026-12-06'

  it('keeps a basin and a radius on the dated filings', () => {
    const basin = filterChanges([well, transfer, permit], {
      state: 'ID', basin: '34', district: '', division: '', lat: null, lon: null, miles: null, days: 90, format: 'atom',
    }, today)
    expect(basin.map(item => item.id)).toEqual(['well-1'])
    const near = filterChanges([well, transfer], {
      state: '', basin: '', district: '', division: '', lat: 42.7, lon: -114.0, miles: 10, days: 180, format: 'atom',
    }, today)
    expect(near.map(item => item.id)).toEqual(['tr-1'])
    expect(itemInRadius(transfer, 42.7, -114.0, 10)).toBe(true)
    expect(itemInRadius(well, 42.7, -114.0, 10)).toBe(false)
  })

  it('builds a subscribable URL and rejects a half-specified radius', () => {
    expect(feedPath({
      state: 'ID', basin: '34', district: '', division: '', lat: null, lon: null, miles: null, days: 90, format: 'atom',
    })).toBe('/api/feed?state=ID&basin=34&days=90')
    expect(feedPath({
      state: '', basin: '', district: '', division: '', lat: 43.615, lon: -116.202, miles: 5, days: 90, format: 'rss',
    })).toBe('/api/feed?lat=43.615&lon=-116.202&r=5&days=90&format=rss')
    const bad = parseFeedQuery(new URLSearchParams('lat=43&lon=-116'), 180)
    expect('error' in bad).toBe(true)
    const miles = parseFeedQuery(new URLSearchParams('lat=43.6&lon=-116.2&r=3'), 180)
    expect('query' in miles && miles.query.miles).toBe(3)
    expect('query' in miles && miles.query.state).toBe('')
  })

  it('renders Atom without dropping the date basis, and RSS when asked', () => {
    const catalog = parseCatalog({
      generated: '2026-12-06',
      since: '2026-06-09',
      through: '2026-12-06',
      windowDays: 180,
      coverage: [],
      items: [well, { ...well, kind: 'not-a-kind' }],
    })
    expect(catalog?.items).toHaveLength(1)
    const atom = handleFeed(new URL('https://land-records.pages.dev/api/feed?state=ID&basin=34&days=90'), catalog, today)
    expect(atom.status).toBe(200)
    expect(atom.contentType).toContain('atom+xml')
    expect(atom.body).toContain('Area activity in ID basin 34')
    expect(atom.body).toContain('New well')
    expect(atom.body).toContain('Date basis: IDWR construction date.')
    expect(atom.body).not.toContain('date..')
    expect(atom.body).not.toContain('not-a-kind')
    const rss = handleFeed(new URL('https://land-records.pages.dev/api/feed?lat=43.62&lon=-113.3&r=5&format=rss'), catalog, today)
    expect(rss.contentType).toContain('rss+xml')
    expect(rss.body).toContain('<rss version="2.0">')
    expect(rss.body).toContain('490001')
  })

  it('keeps transfer facts on the filing and in the feed', () => {
    const catalog = parseCatalog({
      generated: '2026-12-06',
      since: '2026-06-09',
      through: '2026-12-06',
      windowDays: 180,
      coverage: [],
      items: [{
        ...transfer,
        applicant: 'J R SIMPLOT CO',
        current: ['61-7088'],
        protest: '2026-12-21',
        cfs: 10.14,
        acreFeet: 2444,
        acres: 611,
        docs: 'https://example.test/docs',
        places: [{ lon: -116.0, lat: 43.0, kind: 'pod' }],
      }],
    })
    const item = catalog?.items[0]
    expect(item?.applicant).toBe('J R SIMPLOT CO')
    expect(item?.current).toEqual(['61-7088'])
    expect(item?.places?.[0]?.kind).toBe('pod')
    const atom = handleFeed(new URL('https://land-records.pages.dev/api/feed?state=ID&basin=61&days=180'), catalog, today)
    expect(atom.body).toContain('Applicant: J R SIMPLOT CO.')
    expect(atom.body).toContain('Protest deadline: 2026-12-21.')
    expect(atom.body).toContain('10.14 cfs, 2444 acre-feet, 611 acres.')
    expect(atom.body).toContain('Current rights: 61-7088.')
  })

  it('adds a land notice and does not treat an Idaho filing as Colorado', () => {
    const catalog = parseCatalog({
      generated: '2026-12-08',
      since: '2026-06-11',
      through: '2026-12-08',
      windowDays: 180,
      coverage: [],
      items: [],
    })
    const notices = [{
      id: 'fr-co',
      state: 'CO',
      area: '56',
      div: 6,
      date: '2026-09-23',
      type: 'land_order',
      title: 'Public land order',
      place: 'Colorado',
      summary: 'Withdrawal extension.',
      url: 'https://www.federalregister.gov/documents/example',
      source: 'Federal Register',
    }, {
      id: 'id-63',
      state: 'ID',
      area: '63',
      date: '2026-11-25',
      type: 'new_application',
      title: 'Application 63-1',
      place: 'Basin 63',
      summary: 'Idaho filing',
      url: 'https://research.idwr.idaho.gov/apps/example',
    }]
    const colorado = handleFeed(
      new URL('https://land-records.pages.dev/api/feed?state=CO&district=63&days=90'),
      catalog,
      today,
      notices,
    )
    expect(colorado.body).toContain('Area activity in Colorado district 63')
    expect(colorado.body).not.toContain('Application 63-1')
    expect(colorado.body).not.toContain('Public land order')
    const division = handleFeed(
      new URL('https://land-records.pages.dev/api/feed?state=CO&division=6&days=180'),
      catalog,
      today,
      notices,
    )
    expect(division.body).toContain('Public land order')
    expect(division.body).toContain('Federal Register')
  })

  it('keeps other notices when water-right changes fill the feed', () => {
    const items = Array.from({ length: 201 }, (_, index) => ({
      ...permit,
      id: `co-cap-${index}`,
      date: '2026-12-06',
      record: String(index),
    }))
    const catalog = parseCatalog({
      generated: '2026-12-08',
      since: '2026-06-11',
      through: '2026-12-06',
      windowDays: 180,
      coverage: [],
      items,
    })
    const feed = handleFeed(
      new URL('https://land-records.pages.dev/api/feed?state=CO&days=180'),
      catalog,
      today,
      [{
        id: 'fr-co',
        state: 'CO',
        area: '',
        date: '2026-09-23',
        type: 'land_order',
        title: 'Public land order',
        place: 'Colorado',
        summary: 'Withdrawal extension.',
        url: 'https://www.federalregister.gov/documents/example',
        source: 'Federal Register',
      }],
    )
    expect(feed.body).toContain('Public land order')
    expect(feed.body).toContain('Other notices in this window are included.')
  })
})
