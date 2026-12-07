import { describe, expect, it } from 'vitest'
import { COLORADO_PLACE_OF_USE, placeSourceMessage, wellIds } from './coPlace'

describe('Colorado place of use', () => {
  it('names the well when a groundwater parcel has one, and says when the state lists neither', () => {
    expect(wellIds({ wid: '339016,339017' })).toEqual(['339016', '339017'])
    expect(placeSourceMessage({ state: 'CO', rights: [], wells: [] })).toBe('No source listed in state data')
    expect(placeSourceMessage({ state: 'CO', rights: [], wells: ['339016'] })).toBeNull()
    expect(placeSourceMessage({ state: 'ID', rights: [], wells: [] })).toBeNull()
    expect(COLORADO_PLACE_OF_USE).toBe('Colorado places of use are irrigated land only, from the state irrigated-lands map, not every water right.')
  })
})
