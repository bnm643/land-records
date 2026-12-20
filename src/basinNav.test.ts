import { describe, expect, it } from 'vitest'
import { basinPickerVisible, isWaterLayerId, waterLayersActive } from './basinNav'

describe('basin picker visibility', () => {
  it('treats places of use, diversions, and curtailment as water layers', () => {
    expect(isWaterLayerId('id-pou')).toBe(true)
    expect(isWaterLayerId('co-districts')).toBe(true)
    expect(isWaterLayerId('water-curtailment')).toBe(true)
    expect(isWaterLayerId('id-parcels')).toBe(false)
    expect(isWaterLayerId('id-gmu')).toBe(false)
  })

  it('shows the basin control when water layers or the water preset are on', () => {
    expect(waterLayersActive(['id-pou', 'id-parcels'])).toBe(true)
    expect(basinPickerVisible(['id-pou'], false, true)).toBe(true)
    expect(basinPickerVisible(['id-gmu'], true, true)).toBe(true)
    expect(basinPickerVisible(['id-gmu', 'id-parcels'], false, true)).toBe(false)
    expect(basinPickerVisible(['id-pou'], false, false)).toBe(false)
  })
})
