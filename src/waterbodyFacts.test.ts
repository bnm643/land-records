import { describe, expect, it } from 'vitest'
import { waterbodyDetailRows, waterbodyKind } from './waterbodyFacts'

describe('waterbodyKind', () => {
  it('labels fcode 390, 436, 361, 378, 466', () => {
    expect(waterbodyKind(12345, 390)).toBe('Lake or pond')
    expect(waterbodyKind(12345, 436)).toBe('Reservoir')
    expect(waterbodyKind(12345, 361)).toBe('Playa')
    expect(waterbodyKind(12345, 378)).toBe('Ice mass')
    expect(waterbodyKind(12345, 466)).toBe('Swamp or marsh')
  })
  it('returns Waterbody for unknown codes', () => {
    expect(waterbodyKind(0, 999)).toBe('Waterbody')
    expect(waterbodyKind(undefined, undefined)).toBe('Waterbody')
  })
})

describe('waterbodyDetailRows', () => {
  it('named lake with area and elevation', () => {
    const rows = waterbodyDetailRows({
      gnis_name: 'Example Spring',
      fcode: 39000,
      ftype: 390,
      areasqkm: 1.234,
      elevation: 1609,
    })
    expect(rows.map(r => r.label)).toEqual(['Name', 'Type', 'Surface area', 'Elevation'])
    expect(rows[0]).toEqual({ label: 'Name', value: 'Example Spring' })
    expect(rows[1]).toEqual({ label: 'Type', value: 'Lake or pond' })
    expect(rows[2]!.value).toMatch(/^\d[\d,]* acres$/)
    expect(rows[3]!.value).toBe('5,279 ft')
  })
  it('unnamed reservoir', () => {
    const rows = waterbodyDetailRows({
      gnis_name: '  ',
      ftype: 436,
      fcode: 43601,
      areasqkm: 4,
      elevation: -9999,
    })
    expect(rows[0]).toEqual({ label: 'Name', value: 'Unnamed reservoir' })
    expect(rows.map(r => r.label)).toEqual(['Name', 'Type', 'Surface area'])
  })
  it('missing/-9999 elevation omitted', () => {
    const rows = waterbodyDetailRows({ gnis_name: 'Example Spring', ftype: 361, areasqkm: 2, elevation: -9999 })
    expect(rows.map(r => r.label)).toEqual(['Name', 'Type', 'Surface area'])
    const missing = waterbodyDetailRows({ gnis_name: 'Example Spring', ftype: 361, areasqkm: 2 })
    expect(missing.map(r => r.label)).toEqual(['Name', 'Type', 'Surface area'])
  })
  it('zero area omitted', () => {
    const rows = waterbodyDetailRows({ gnis_name: 'Example Spring', ftype: 361, areasqkm: 0 })
    expect(rows.map(r => r.label)).toEqual(['Name', 'Type'])
  })
  it('area under 10 acres has one decimal', () => {
    const rows = waterbodyDetailRows({ gnis_name: 'Example Spring', ftype: 361, areasqkm: 0.02 })
    expect(rows[2]).toEqual({ label: 'Surface area', value: '4.9 acres' })
  })
})
