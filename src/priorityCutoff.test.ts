import { describe, expect, it } from 'vitest'
import {
  activeCutoffs,
  cutoffYear,
  earliestCutoff,
  highlightJuniorPaint,
  juniorToCutoffYear,
  juniorYearFilter,
} from './priorityCutoff'

const records = [
  { state: 'ID', basin: '37', status: 'active', priorityCutoff: '1900-10-11' },
  { state: 'ID', basin: '37', status: 'historical', priorityCutoff: '1880-01-01' },
  { state: 'ID', basin: '63', status: 'active', priorityCutoff: '1885-06-01' },
  { state: 'CO', basin: '1', status: 'active', priorityCutoff: '1922-01-05' },
  { state: 'ID', basin: '37', status: 'active', priorityCutoff: null },
]

describe('priority cutoff filter', () => {
  it('keeps active cutoffs for the selected state and basin', () => {
    expect(activeCutoffs(records, 'ID', '37').map(row => row.priorityCutoff)).toEqual(['1900-10-11'])
    expect(earliestCutoff(activeCutoffs(records, 'ID'))).toBe('1885-06-01')
    expect(cutoffYear('1900-10-11')).toBe(1900)
  })

  it('marks a right junior when its date or year is after the cutoff', () => {
    expect(juniorToCutoffYear(1901, '1900-10-11')).toBe(true)
    expect(juniorToCutoffYear(1900, '1900-10-11')).toBe(false)
    expect(juniorToCutoffYear(1899, '1900-10-11')).toBe(false)
    expect(juniorToCutoffYear(1900, '1900-10-11', '1900-10-12')).toBe(true)
    expect(juniorToCutoffYear(1900, '1900-10-11', '1900-10-11')).toBe(false)
    expect(juniorToCutoffYear(null, '1900-10-11')).toBe(false)
  })

  it('builds a MapLibre highlight for junior years', () => {
    expect(juniorYearFilter(1900)).toEqual(['all', ['has', 'y'], ['>', ['to-number', ['get', 'y']], 1900]])
    expect(highlightJuniorPaint('#1e88e5', 1900, '#dc2626')).toEqual([
      'case',
      ['all', ['has', 'y'], ['>', ['to-number', ['get', 'y']], 1900]],
      '#dc2626',
      '#1e88e5',
    ])
  })
})
