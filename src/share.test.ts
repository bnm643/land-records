import { describe, expect, it } from 'vitest'
import { parseShare, serializeShare } from './share'

describe('share hash', () => {
  it('round-trips view, layers, basin, and selection', () => {
    const hash = serializeShare({
      lat: 43.615,
      lng: -116.202,
      z: 11,
      base: 'terrain',
      layers: ['id-basins', 'id-pods'],
      basin: '63',
      sel: 'id-pods:63-10752',
      spot: '43.61500,-116.20200',
    })
    expect(parseShare(hash)).toEqual({
      lat: 43.615,
      lng: -116.202,
      z: 11,
      base: 'terrain',
      layers: ['id-basins', 'id-pods'],
      basin: '63',
      sel: 'id-pods:63-10752',
      spot: '43.61500,-116.20200',
    })
  })

  it('round-trips the land-managers map style', () => {
    const hash = serializeShare({ base: 'managers' })
    expect(parseShare(hash)).toEqual({ base: 'managers' })
  })

  it('ignores a hash marker and unknown basemap', () => {
    expect(parseShare('#base=hybrid&lat=nope')).toEqual({})
  })

  it('keeps an empty layer list', () => {
    expect(parseShare(serializeShare({ layers: [] }))).toEqual({ layers: [] })
  })

  it('round-trips hunting, sage-grouse, and winter-range layer ids', () => {
    const hash = serializeShare({
      lat: 45.677,
      lng: -111.043,
      z: 10,
      state: 'MT',
      layers: ['mt-hunt', 'mt-block', 'mt-sage-grouse', 'mt-winter-elk'],
    })
    expect(parseShare(hash)).toEqual({
      lat: 45.677,
      lng: -111.043,
      z: 10,
      state: 'MT',
      layers: ['mt-hunt', 'mt-block', 'mt-sage-grouse', 'mt-winter-elk'],
    })
  })
})
