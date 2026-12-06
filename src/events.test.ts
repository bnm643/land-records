import { describe, expect, it } from 'vitest'
import { filterEvents, parseEventLog, protestDate, withinDays, type ActivityEvent } from './events'

const today = '2026-12-05'

function row(over: Partial<ActivityEvent> & Pick<ActivityEvent, 'id' | 'filed'>): ActivityEvent {
  return {
    type: 'legal_notice',
    record_id: '99-1',
    record_kind: 'right',
    basin: '99',
    status: 'published',
    summary: 'EXAMPLE notice',
    source_url: 'https://example.invalid/n',
    first_seen: over.filed,
    ...over,
  }
}

describe('activity windows', () => {
  const events = [
    row({ id: 'new', filed: '2026-11-20', basin: '99', type: 'transfer_application' }),
    row({ id: 'mid', filed: '2026-10-01', basin: '98', type: 'permit_issued' }),
    row({ id: 'year', filed: '2026-03-01', basin: '99', type: 'license_issued' }),
    row({ id: 'old', filed: '2024-01-01', basin: '99', type: 'legal_notice' }),
  ]

  it('keeps a filed date inside the window', () => {
    expect(withinDays('2026-11-20', 30, today)).toBe(true)
    expect(withinDays('2026-10-01', 30, today)).toBe(false)
    expect(withinDays('2026-12-06', 30, today)).toBe(false)
  })

  it('filters by days, type, and basin', () => {
    expect(filterEvents(events, { days: 30, today }).map(event => event.id)).toEqual(['new'])
    expect(filterEvents(events, { days: 90, today, basin: '98' }).map(event => event.id)).toEqual(['mid'])
    expect(filterEvents(events, { days: 365, today, type: 'license_issued' }).map(event => event.id)).toEqual(['year'])
    expect(filterEvents(events, { days: 365, today }).map(event => event.id)).not.toContain('old')
  })

  it('reads a protest deadline from the notice or the status line', () => {
    expect(protestDate(row({ id: 'p', filed: '2026-03-01', protest: '2026-04-01' }))).toBe('2026-04-01')
    expect(protestDate(row({ id: 's', filed: '2026-03-01', status: 'Protest deadline 2026-04-15' }))).toBe('2026-04-15')
  })

  it('parses a jsonl log and skips a broken line', () => {
    const text = `${JSON.stringify(events[0])}\nnot json\n${JSON.stringify(events[1])}\n`
    expect(parseEventLog(text).map(event => event.id)).toEqual(['new', 'mid'])
  })
})
