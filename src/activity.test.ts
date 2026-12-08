import { describe, expect, it } from 'vitest'
import {
  filterNotices,
  hasContact,
  mergeWaterNotices,
  parseNoticeCatalog,
  scrubPublicText,
  type AreaNotice,
} from './activity'
import type { ActivityEvent } from './events'

const today = '2026-12-08'

function event(over: Partial<ActivityEvent> & Pick<ActivityEvent, 'id' | 'type' | 'filed'>): ActivityEvent {
  return {
    record_id: '63-1',
    record_kind: 'application',
    basin: '63',
    status: 'Active',
    summary: 'EXAMPLE application',
    source_url: 'https://research.idwr.idaho.gov/apps/example',
    first_seen: '2026-12-05',
    ...over,
  }
}

describe('area activity', () => {
  it('merges a legal notice into the application and keeps the later date', () => {
    const rows = mergeWaterNotices([
      event({ id: 'idwr-application-63-1', type: 'new_application', filed: '2021-03-17', record_id: '63-1' }),
      event({
        id: 'idwr-legal-63-1',
        type: 'legal_notice',
        filed: '2026-11-25',
        record_id: '63-1',
        status: 'Protest deadline 2026-12-21',
        summary: 'Published notice',
      }),
      event({
        id: 'idwr-transfer-1',
        type: 'transfer_application',
        filed: '2026-11-02',
        record_id: '90844',
        record_kind: 'application',
        basin: '35',
      }),
    ])
    expect(rows).toHaveLength(2)
    const app = rows.find(row => row.recordId === '63-1')
    expect(app?.type).toBe('new_application')
    expect(app?.date).toBe('2026-11-25')
    expect(app?.applicationDate).toBe('2021-03-17')
    expect(app?.protest).toBe('2026-12-21')
    expect(app?.state).toBe('ID')
  })

  it('does not show an Idaho basin on a Colorado district with the same number', () => {
    const idaho: AreaNotice = {
      id: 'idwr-application-63-1',
      state: 'ID',
      area: '63',
      date: '2026-11-25',
      type: 'new_application',
      title: 'Application 63-1',
      place: 'Basin 63',
      summary: 'Idaho filing',
      url: 'https://research.idwr.idaho.gov/apps/example',
    }
    const colorado = filterNotices([idaho], {
      state: 'CO',
      area: '63',
      division: null,
      days: 365,
      today,
    })
    expect(colorado).toEqual([])
    const home = filterNotices([idaho], {
      state: 'ID',
      area: '63',
      division: null,
      days: 90,
      today,
    })
    expect(home.map(row => row.id)).toEqual(['idwr-application-63-1'])
  })

  it('keeps a statewide notice off a specific district', () => {
    const sale: AreaNotice = {
      id: 'fr-1',
      state: 'CO',
      area: '',
      date: '2026-09-23',
      type: 'land_order',
      title: 'Public land order',
      place: 'Colorado',
      summary: 'Withdrawal extension.',
      url: 'https://www.federalregister.gov/documents/example',
    }
    expect(filterNotices([sale], { state: 'CO', area: '56', division: null, days: 90, today })).toEqual([])
    expect(filterNotices([sale], { state: 'CO', area: '', division: null, days: 90, today })).toHaveLength(1)
  })

  it('drops prices, phones, and emails', () => {
    expect(scrubPublicText('Sale of land. Mail comments to 455 Emerson Street, Craig. Call 970-826-5089.')).toBe('Sale of land.')
    expect(scrubPublicText('The price is $17,000. The parcel is 2.13 acres.')).toBe('The parcel is 2.13 acres.')
    expect(hasContact('Write a@example.gov today')).toBe(true)
    const parsed = parseNoticeCatalog({
      items: [{
        id: 'bad',
        state: 'CO',
        area: '56',
        date: '2026-01-14',
        type: 'land_sale',
        title: 'Write ada@blm.gov',
        place: 'Moffat County',
        summary: 'A sale.',
        url: 'https://www.federalregister.gov/documents/example',
      }],
    })
    expect(parsed).toEqual([])
  })
})
