/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest'
import { getAvailableLandsatYears } from './historicalImagery'

describe('imagery archive', () => {
  it('does not ship a Landsat year list', () => {
    expect(getAvailableLandsatYears()).toEqual([])
  })
})
