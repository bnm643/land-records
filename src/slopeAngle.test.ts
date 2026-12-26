import { describe, expect, it } from 'vitest'
import { SLOPE_ANGLE_BANDS, slopeAngleBand, slopeAngleBandId, slopeAngleColor } from './slopeAngle'

describe('CalTopo slope-angle bands', () => {
  it('classifies the published degree breaks', () => {
    expect(slopeAngleBandId(0)).toBe('flat')
    expect(slopeAngleBandId(26.9)).toBe('flat')
    expect(slopeAngleBandId(27)).toBe('27-30')
    expect(slopeAngleBandId(29.9)).toBe('27-30')
    expect(slopeAngleBandId(30)).toBe('30-32')
    expect(slopeAngleBandId(31.9)).toBe('30-32')
    expect(slopeAngleBandId(32)).toBe('32-35')
    expect(slopeAngleBandId(34.9)).toBe('32-35')
    expect(slopeAngleBandId(35)).toBe('35-45')
    expect(slopeAngleBandId(44.9)).toBe('35-45')
    expect(slopeAngleBandId(45)).toBe('45-50')
    expect(slopeAngleBandId(49.9)).toBe('45-50')
    expect(slopeAngleBandId(50)).toBe('50+')
    expect(slopeAngleBandId(72)).toBe('50+')
  })

  it('keeps ground under 27 degrees transparent and paints the band colors', () => {
    expect(slopeAngleColor(12)).toEqual([0, 0, 0, 0])
    expect(slopeAngleBand(28).color).toBe('#facc15')
    expect(slopeAngleBand(31).color).toBe('#f97316')
    expect(slopeAngleBand(33).color).toBe('#c2410c')
    expect(slopeAngleBand(40).color).toBe('#dc2626')
    expect(slopeAngleBand(47).color).toBe('#7c3aed')
    expect(slopeAngleBand(55).color).toBe('#1e3a8a')
    expect(SLOPE_ANGLE_BANDS.map(band => band.label)).toEqual(['27–30°', '30–32°', '32–35°', '35–45°', '45–50°', '50°+'])
  })
})
