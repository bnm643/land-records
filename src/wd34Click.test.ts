import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { polygonContains, showsWd34Accounting } from './wd34Click'

const basins = JSON.parse(readFileSync('public/data/id-basins.geojson', 'utf8')) as {
  features: Array<{ properties?: { b?: unknown }; geometry?: { type?: string; coordinates?: unknown } }>
}
const wd34 = basins.features.find(feature => Number(feature.properties?.b) === 34)?.geometry

describe('Water District 34 click routing', () => {
  it('shows published accounting inside the district polygon', () => {
    expect(polygonContains(-113.613, 43.915, wd34)).toBe(true)
    expect(showsWd34Accounting({ insideWd34: true })).toBe(true)
  })

  it('hides it for a click outside the district with no district right', () => {
    expect(polygonContains(-116.2, 43.6, wd34)).toBe(false)
    expect(showsWd34Accounting({ insideWd34: false, basin: 35, wr: '35-100' })).toBe(false)
  })

  it('shows it for a district 34 right or basin even outside the polygon', () => {
    expect(showsWd34Accounting({ insideWd34: false, wr: '34-100' })).toBe(true)
    expect(showsWd34Accounting({ insideWd34: false, basin: '34' })).toBe(true)
    expect(showsWd34Accounting({ insideWd34: false, wr: ' 34-8A ' })).toBe(true)
    expect(showsWd34Accounting({ insideWd34: false, basin: 35, wr: '37-1' })).toBe(false)
  })
})
