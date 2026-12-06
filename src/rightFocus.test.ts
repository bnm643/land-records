import { describe, expect, it } from 'vitest'
import { boundsOf, diversionStatus, rightTokens } from './rightFocus'

describe('linked water-right numbers', () => {
  it('finds right numbers in a notice and frames their points', () => {
    expect(rightTokens('Transfer of 34-600 and application 99-A200, plus 76L 30144554.')).toEqual([
      '34-600', '99-A200', '76L 30144554',
    ])
    const bounds = boundsOf([{ lon: -116.2, lat: 43.6 }])
    expect(bounds?.[0][0]).toBeLessThan(-116.2)
    expect(bounds?.[1][0]).toBeGreaterThan(-116.2)
    expect(diversionStatus('34-600')).toBe('Showing diversion for 34-600')
  })
})
