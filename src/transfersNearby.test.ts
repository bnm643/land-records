import { describe, expect, it } from 'vitest'
import type { ChangeCatalog } from './areaFeed'
import {
  TRANSFER_NEAR_MILES,
  amountLine,
  collectTransfers,
  formatCalendarDate,
  protestOpen,
  transfersNear,
  type NearbyTransfer,
} from './transfersNearby'

const transfer = (over: Partial<NearbyTransfer> = {}): NearbyTransfer => ({
  id: 'tr-1',
  record: '90821',
  date: '2026-10-26',
  applicant: 'EXAMPLE RANCH',
  status: 'Protest deadline 2026-12-21',
  protest: '2026-12-21',
  cfs: 1.5,
  acreFeet: 0,
  acres: 12,
  docs: 'https://example.test/docs',
  current: ['34-1'],
  proposed: [],
  places: [{ lon: -113.3, lat: 43.62, kind: 'pod' }],
  ...over,
})

describe('transfers nearby', () => {
  it('keeps filings whose existing diversion or place of use is within 5 miles, newest first', () => {
    const near = transfer()
    const farther = transfer({
      id: 'tr-old',
      record: '90001',
      date: '2026-09-01',
      places: [{ lon: -113.3, lat: 43.62, kind: 'pou' }],
    })
    const outside = transfer({
      id: 'tr-far',
      record: '90002',
      date: '2026-11-02',
      places: [{ lon: -116.2, lat: 43.62, kind: 'pod' }],
    })
    const unlocated = transfer({ id: 'tr-none', record: '90003', date: '2026-12-01', places: [] })
    const picked = transfersNear([outside, farther, unlocated, near], 43.62, -113.3, TRANSFER_NEAR_MILES)
    expect(picked.map(item => item.id)).toEqual(['tr-1', 'tr-old'])
    expect(TRANSFER_NEAR_MILES).toBe(5)
  })

  it('reads Idaho transfer rows and keeps the located copy', () => {
    const catalog: ChangeCatalog = {
      generated: '2026-12-07',
      since: '2026-06-10',
      through: '2026-12-07',
      windowDays: 180,
      coverage: [],
      items: [{
        id: 'from-changes',
        kind: 'transfer',
        state: 'ID',
        area: '34',
        date: '2026-10-26',
        record: '90821',
        status: 'Pending',
        summary: 'EXAMPLE transfer.',
        url: 'https://example.test/docs',
        basis: 'received date',
        applicant: 'EXAMPLE RANCH',
        places: [{ lon: -113.3, lat: 43.62, kind: 'pod' }],
      }, {
        id: 'co-transfer',
        kind: 'transfer',
        state: 'CO',
        area: '2',
        date: '2026-10-01',
        record: 'nope',
        status: '',
        summary: '',
        url: '',
        basis: '',
      }],
    }
    const rows = collectTransfers(catalog, [{
      id: 'from-log',
      type: 'transfer_application',
      record_id: '90821',
      record_kind: 'application',
      basin: '34',
      filed: '2026-10-26',
      status: 'Pending',
      summary: 'EXAMPLE transfer.',
      source_url: 'https://example.test/docs',
      first_seen: '2026-10-27',
    }])
    expect(rows).toHaveLength(1)
    expect(rows[0]?.id).toBe('from-changes')
    expect(rows[0]?.places).toHaveLength(1)
  })

  it('formats amounts and an open protest deadline without shifting the calendar day', () => {
    expect(amountLine(transfer())).toBe('1.5 cfs · 0 acre-feet · 12 acres')
    expect(amountLine(transfer({ cfs: null, acreFeet: null, acres: null }))).toBe('')
    expect(formatCalendarDate('2026-12-21')).toBe('December 21, 2026')
    expect(protestOpen('2026-12-07', '2026-12-07')).toBe(true)
    expect(protestOpen('2026-12-06', '2026-12-07')).toBe(false)
  })
})