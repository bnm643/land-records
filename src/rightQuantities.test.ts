import { describe, expect, it } from 'vitest'
import { formatQuantity, parseQuantities, quantityFor } from './rightQuantities'

describe('right quantities', () => {
  it('reads compact pairs and object rows', () => {
    expect(parseQuantities({ '63-1': [2.9, 140], '63-2': { cfs: 1, af: null } })).toEqual({
      '63-1': { cfs: 2.9, af: 140 },
      '63-2': { cfs: 1 },
    })
  })

  it('uses the largest rate and volume on a place with several rights', () => {
    const index = parseQuantities({ '63-1': [1, 10], '63-2': [4.5, 8] })
    expect(quantityFor(index, ['63-1', '63-2'])).toEqual({ cfs: 4.5, af: 10 })
    expect(formatQuantity(4.5)).toBe('4.5')
  })
})
