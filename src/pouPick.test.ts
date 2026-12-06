import { describe, expect, it } from 'vitest'
import { overlappingPous, pouFeatureArea, pouFeatureLabel, smallestPouRecord, uniquePous } from './pouPick'

const small = {
  id: 's',
  properties: { gid: 's', wr: '36-100', a: 0.4 },
  geometry: { type: 'Polygon' as const, coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] },
}
const large = {
  id: 'L',
  properties: { gid: 'L', wr: '36-1', wrs: '36-1,36-2', a: 40 },
  geometry: { type: 'Polygon' as const, coordinates: [[[0, 0], [20, 0], [20, 20], [0, 20], [0, 0]]] },
}
const mid = {
  id: 'm',
  properties: { gid: 'm', wr: '36-50', a: 8 },
  geometry: { type: 'Polygon' as const, coordinates: [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]] },
}

describe('overlapping place of use picking', () => {
  it('picks the smallest published area and lists only the larger places', () => {
    const picked = smallestPouRecord([large, small, mid])
    expect(picked?.feature.properties?.gid).toBe('s')
    const overlap = overlappingPous([large, small, mid], small)
    expect(overlap.larger.map(item => item.feature.properties?.gid)).toEqual(['L', 'm'])
    expect(overlap.smaller).toEqual([])
    expect(pouFeatureLabel(large.properties)).toBe('2 water rights (36-1 and others)')
  })

  it('does not let a clipped tile copy of a large place beat a small field', () => {
    const clippedLarge = {
      id: 'L',
      properties: { gid: 'L', wr: '36-1', a: 40 },
      geometry: { type: 'Polygon' as const, coordinates: [[[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2], [0, 0]]] },
    }
    const unique = uniquePous([clippedLarge, large, small])
    expect(unique.find(item => item.key === 'g:L')?.area).toBe(40)
    expect(smallestPouRecord([clippedLarge, large, small])?.feature.properties?.gid).toBe('s')
  })

  it('falls back to geometry when acres are missing, and ignores a huge document-acre value on a small polygon when a is absent and geometry is present', () => {
    const field = {
      id: 'f',
      properties: { gid: 'f', wr: '1-1', ac: 9000 },
      geometry: { type: 'Polygon' as const, coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] },
    }
    const project = {
      id: 'p',
      properties: { gid: 'p', wr: '1-2', ac: 50 },
      geometry: { type: 'Polygon' as const, coordinates: [[[0, 0], [30, 0], [30, 30], [0, 30], [0, 0]]] },
    }
    expect(pouFeatureArea(field)).toBeLessThan(pouFeatureArea(project))
    expect(smallestPouRecord([project, field])?.feature.properties?.gid).toBe('f')
  })
})
