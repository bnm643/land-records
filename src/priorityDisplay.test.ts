import { describe, expect, it } from 'vitest'
import {
  agencyPriorityQuery,
  formatPriorityDate,
  formatPriorityYear,
  lookupPriorityInHits,
  mergePriority,
  parsePriorityValue,
  priorityFromAgencyPayload,
  priorityFromProps,
  rightsForPriority,
  seniorPriority,
} from './priorityDisplay'

describe('priority display', () => {
  it('reads tile keys and agency field names', () => {
    expect(priorityFromProps({ pd: '1884-06-01', y: 1884 })).toEqual({ date: '1884-06-01', year: 1884 })
    expect(priorityFromProps({ PriorityDate: '1912-04-15' })).toEqual({ date: '1912-04-15', year: 1912 })
    expect(priorityFromProps({ PRIORITY: '1879' })).toEqual({ date: null, year: 1879 })
    expect(priorityFromProps({ priority_date: '1901-07-04' })).toEqual({ date: '1901-07-04', year: 1901 })
    expect(priorityFromProps({ y: 1966 })).toEqual({ date: null, year: 1966 })
  })

  it('parses compact dates, years, and epoch milliseconds', () => {
    expect(parsePriorityValue('18890501')).toEqual({ date: '1889-05-01', year: 1889 })
    expect(parsePriorityValue(1884)).toEqual({ date: null, year: 1884 })
    expect(parsePriorityValue(-2761430400000).year).toBe(1882)
  })

  it('picks the senior stamp when a place lists several rights', () => {
    expect(seniorPriority([
      { date: '1910-01-01', year: 1910 },
      { date: '1884-06-01', year: 1884 },
      { date: null, year: 1900 },
    ])).toEqual({ date: '1884-06-01', year: 1884 })
  })

  it('joins a missing place-of-use year from the search index', () => {
    const stamp = lookupPriorityInHits(
      [{ wr: '13-4017', y: 1888 }, { wr: '34-600', y: 1902, sid: '0100500' }],
      ['34-600'],
    )
    expect(stamp).toEqual({ date: null, year: 1902 })
    expect(lookupPriorityInHits([{ wr: '16CW3196', y: 1884, sid: '0100500' }], ['0100500']).year).toBe(1884)
  })

  it('keeps a tile date and fills a missing year from the join', () => {
    expect(mergePriority({ date: '1902-03-04', year: null }, { date: null, year: 1902 })).toEqual({
      date: '1902-03-04',
      year: 1902,
    })
    expect(mergePriority({ date: null, year: 1886 }, { date: '1910-01-01', year: 1910 })).toEqual({
      date: null,
      year: 1886,
    })
    expect(mergePriority({ date: null, year: null }, { date: null, year: 1879 })).toEqual({
      date: null,
      year: 1879,
    })
  })

  it('lists rights from wr, wrs, and Colorado structure ids', () => {
    expect(rightsForPriority({ wr: '34-600', wrs: '34-600, 34-601' })).toEqual(['34-600', '34-601'])
    expect(rightsForPriority({ sid: '0100500', wrs: '0100500' })).toEqual(['0100500'])
  })

  it('formats the date and year for the popup banner', () => {
    expect(formatPriorityDate({ date: '1884-06-01', year: 1884 })).toBe('1884-06-01')
    expect(formatPriorityYear({ date: null, year: 1884 })).toBe('1884')
    expect(formatPriorityDate({ date: null, year: 1884 })).toBe('1884')
  })

  it('builds a Utah agency query and reads PRIORITY from the payload', () => {
    expect(agencyPriorityQuery('UT', '01-493')).toContain('WRNUM')
    expect(agencyPriorityQuery('UT', '01-493')).toContain('01-493')
    expect(priorityFromAgencyPayload({
      features: [{ attributes: { WRNUM: '01-493', PRIORITY: '1879' } }],
    })).toEqual({ date: null, year: 1879 })
  })
})
