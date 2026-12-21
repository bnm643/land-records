import { describe, expect, it } from 'vitest'
import { isPersistedWaterLayer } from './viewportPersist'

describe('isPersistedWaterLayer', () => {
  it('returns true for nhd-springs', () => {
    expect(isPersistedWaterLayer('nhd-springs')).toBe(true)
  })

  it('returns true for nhd-streams', () => {
    expect(isPersistedWaterLayer('nhd-streams')).toBe(true)
  })

  it('returns false for id-pou', () => {
    expect(isPersistedWaterLayer('id-pou')).toBe(false)
  })
})
