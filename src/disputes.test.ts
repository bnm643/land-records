/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  DISPUTE_CHIP_LIMIT,
  DISPUTE_KINDS,
  appendDisputeChips,
  disputeChips,
  disputeKey,
  disputeRights,
  disputesForRights,
  filedProtestStatus,
  parseDisputeIndex,
  protestWindowFromNotice,
  protestWindowsForRights,
  type DisputeRecord,
} from './disputes'

const court = (wr: string, caseNumber: string, extra: Partial<DisputeRecord> = {}): DisputeRecord => ({
  state: 'MT',
  wr,
  kind: 'court-case',
  caseNumber,
  url: 'https://dnrwaterrightdocuments.mt.gov/execute-search?Basin=41I&WR_Number=1',
  source: 'Montana DNRC Water Right Query System, Cases',
  detail: '',
  ...extra,
})

describe('dispute matching', () => {
  it('matches a water right across spacing and shows each open case', () => {
    const hits = disputesForRights(
      [court('41I 105635-00', '41I-2041-R-2024'), court('41I 105635-00', '41I-2042-R-2024')],
      ['41I105635-00'],
    )
    expect(hits.map(hit => hit.caseNumber)).toEqual(['41I-2041-R-2024', '41I-2042-R-2024'])
    expect(disputeKey('41I 105635-00')).toBe('41I105635-00')
  })

  it('reads every right on a place of use', () => {
    const rights = disputeRights({ wr: '36-9', wrs: '36-1, 36-2' })
    expect(rights.map(disputeKey)).toEqual(['36-9', '36-1', '36-2'])
    expect(disputesForRights([court('36-2', '36-2-R-2026')], rights).map(hit => hit.wr)).toEqual(['36-2'])
    expect(disputesForRights([court('36-9', '36-9-R-2026')], rights).map(hit => hit.wr)).toEqual(['36-9'])
  })

  it('treats the Nevada protested status as a filed protest and leaves other statuses alone', () => {
    expect(filedProtestStatus('Ready for action, protested')).toBe(true)
    expect(filedProtestStatus(' Permit ')).toBe(false)
    expect(filedProtestStatus('Ready for action')).toBe(false)
    const hits = disputesForRights([], ['89400'], 'Ready for action, protested')
    expect(hits.map(hit => hit.kind)).toEqual(['filed-protest'])
    const chips = disputeChips(hits, [])
    expect(chips[0].title).toBe('Filed protest')
    expect(chips[0].kind).not.toBe('protest-window')
  })

  it('does not turn a protest deadline into a filed dispute', () => {
    const window = protestWindowFromNotice({
      recordId: '32-13409',
      protest: '2026-12-21',
      url: 'https://research.idwr.idaho.gov/apps/Shared/LfRelatedDocs//Home/SearchWrGet?Basin=32&Sequence=13409&SplitSuffix=',
      source: 'Idaho Department of Water Resources',
    })
    expect(window?.deadline).toBe('2026-12-21')
    expect(protestWindowFromNotice({ recordId: '32-13409', protest: 'soon' })).toBeNull()
    expect(protestWindowFromNotice({ recordId: '32-13409', protest: '2026-12-21', example: true })).toBeNull()
    const chips = disputeChips(
      [court('32-13409', '32-1', { state: 'ID', detail: 'Hearing 2026-12-01. Motion to file late objections.', source: 'Snake River Basin Adjudication docket sheet', url: 'http://www.srba.state.id.us/docket.htm#IWT055' })],
      protestWindowsForRights([{
        recordId: '32-13409',
        protest: '2026-12-21',
        url: 'https://research.idwr.idaho.gov/example',
        source: 'Idaho Department of Water Resources',
      }], ['32-13409']),
    )
    expect(chips.map(chip => chip.kind)).toEqual(['court-case', 'protest-window'])
    expect(chips[0].title).toBe('Adjudication hearing')
    expect(chips[1].title).toBe('Protest window')
    expect(chips[1].detail).toContain('December 21, 2026')
    expect(chips[1].detail).not.toContain('filed protest')
  })
})

describe('dispute chips', () => {
  it('renders the case link and keeps a protest window in its own chip', () => {
    const host = document.createElement('div')
    appendDisputeChips(host, disputeChips(
      [court('41I 1-00', '41I-0001-R-2026')],
      [{ wr: '41I 1-00', deadline: '2026-06-01', url: 'https://example.test/notice', source: 'Idaho Department of Water Resources' }],
    ))
    const rows = [...host.querySelectorAll<HTMLElement>('.dispute-chip')]
    expect(rows.map(row => row.dataset.kind)).toEqual(['court-case', 'protest-window'])
    expect(rows[0].querySelector('strong')?.textContent).toBe('Open Water Court case')
    expect(rows[0].querySelector('a')?.textContent).toBe('Scanned water right file')
    expect(rows[0].querySelector('a')?.getAttribute('href')).toContain('dnrwaterrightdocuments.mt.gov')
    expect(rows[1].querySelector('strong')?.textContent).toBe('Protest window')
    expect(rows[1].textContent).toContain('Deadline to file an objection')
  })

  it('stops the card after the chip limit and counts the rest', () => {
    const host = document.createElement('div')
    const records = Array.from({ length: DISPUTE_CHIP_LIMIT + 2 }, (_, index) => court(`41I ${index}-00`, `41I-${index}-R-2026`))
    appendDisputeChips(host, disputeChips(records, []))
    expect(host.querySelectorAll('.dispute-chip')).toHaveLength(DISPUTE_CHIP_LIMIT)
    expect(host.querySelector('[data-kind="more"]')?.textContent).toBe('2 more dispute records on this place.')
  })
})

describe('parcel and block flags stay as published', () => {
  const layers = JSON.parse(readFileSync('public/data/layers.json', 'utf8')).layers as Array<{
    id: string
    defaultOn?: boolean
    ready?: boolean
  }>
  const byId = new Map(layers.map(layer => [layer.id, layer]))

  it('keeps Wyoming parcels off by default, Colorado parcels published, and Montana block management ready', () => {
    expect(byId.get('wy-parcels')?.defaultOn).toBe(false)
    expect(byId.get('co-parcels')?.ready).toBe(true)
    expect(byId.get('mt-block')?.ready).toBe(true)
  })
})

describe('official dispute snapshot', () => {
  const index = parseDisputeIndex(JSON.parse(readFileSync('public/data/disputes.json', 'utf8')))
  const geo = JSON.parse(readFileSync('public/data/disputes.geojson', 'utf8')) as {
    features: Array<{ properties: Record<string, string>; geometry: { type: string; coordinates: number[] } }>
  }

  it('keeps only verified kinds and drops compact case numbers', () => {
    expect(index.length).toBeGreaterThan(1000)
    for (const record of index) {
      expect(DISPUTE_KINDS).toContain(record.kind)
      expect(record.wr).not.toBe('')
      expect(record.caseNumber.startsWith('WC')).toBe(false)
      if (record.url) expect(record.url).toMatch(/^https?:\/\//)
      if (record.kind === 'court-case') expect(record.caseNumber).not.toBe('')
    }
    const nevada = index.filter(record => record.state === 'NV')
    expect(nevada.length).toBeGreaterThan(100)
    expect(nevada.every(record => record.kind === 'filed-protest')).toBe(true)
    const montana = index.filter(record => record.state === 'MT')
    expect(montana.length).toBeGreaterThan(1000)
    expect(montana.every(record => record.kind === 'court-case')).toBe(true)
    const idaho = index.filter(record => record.state === 'ID')
    expect(idaho.length).toBeGreaterThan(1)
    expect(idaho.map(record => record.wr)).toContain('37-23474')
    expect(idaho.every(record => record.kind === 'court-case' || record.kind === 'filed-objection' || record.kind === 'filed-protest')).toBe(true)
    expect(idaho.some(record => record.wr === '37-23474' && record.kind === 'court-case')).toBe(true)
    expect(idaho.some(record => record.wr === '37-23474' && record.kind === 'filed-objection')).toBe(true)
    expect(idaho.find(record => record.wr === '37-23474' && /Hearing 2026-12-01/.test(record.detail))?.detail).not.toMatch(/Y00035/)
    expect(idaho.some(record => record.kind === 'filed-protest' && record.wr.startsWith('63-'))).toBe(true)
    const idahoBlob = JSON.stringify(idaho)
    expect(idahoBlob).not.toMatch(/CASA DEL NORTE|SEMANKO|208-562-4900|MAIN STREET/i)
  })

  it('draws a point only for a record that is in the index', () => {
    const keys = new Set(index.map(record => `${record.state}|${disputeKey(record.wr)}|${record.kind}`))
    expect(geo.features.length).toBeGreaterThan(100)
    for (const feature of geo.features) {
      expect(feature.geometry.type).toBe('Point')
      expect(feature.properties.st).toBeUndefined()
      const kind = feature.properties.kind
      expect(DISPUTE_KINDS).toContain(kind)
      expect(keys.has(`MT|${disputeKey(feature.properties.wr)}|${kind}`)
        || keys.has(`NV|${disputeKey(feature.properties.wr)}|${kind}`)
        || keys.has(`ID|${disputeKey(feature.properties.wr)}|${kind}`)).toBe(true)
      const [lon, lat] = feature.geometry.coordinates
      expect(lon).toBeGreaterThan(-125)
      expect(lon).toBeLessThan(-100)
      expect(lat).toBeGreaterThan(30)
      expect(lat).toBeLessThan(50)
    }
  })
})
