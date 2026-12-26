import { describe, expect, it } from 'vitest'
import { CANAL_HIT_PX, chooseHit, closestLocated, collectActivePointLayerIds, hitBeforeCanal, isCanalLayer, isPointLayer, paintStack, pointHitBox, POINT_HIT_PX, POINT_PICK_ALWAYS_VIEWPORT_IDS, stackRank } from './hitPriority'

describe('point hit priority', () => {
  const pou = { id: 'pou' }
  const pod = { id: 'pod' }
  const well = { id: 'well' }
  const basin = { id: 'basin' }

  it('uses a twelve pixel box around the cursor so pins stay easy to click', () => {
    expect(POINT_HIT_PX).toBe(12)
    expect(pointHitBox(20, 35)).toEqual([[8, 23], [32, 47]])
  })

  it('picks the point closest to the click, not the polygon underneath', () => {
    const point = closestLocated(10, 10, [
      { item: pod, x: 14, y: 12, rank: 2 },
      { item: well, x: 40, y: 40, rank: 2 },
    ])
    expect(point).toBe(pod)
    expect(chooseHit(point, [{ item: pou, area: 0.2 }], [basin])).toBe(pod)
  })

  it('keeps a real point over a highlight halo at the same center', () => {
    const halo = { id: 'halo' }
    const point = closestLocated(5, 5, [
      { item: halo, x: 5, y: 5, rank: 0 },
      { item: pod, x: 5, y: 5, rank: 2 },
    ])
    expect(point).toBe(pod)
  })

  it('falls back to the smallest polygon when no point is in the buffer', () => {
    const small = { id: 'small' }
    const large = { id: 'large' }
    expect(chooseHit(null, [
      { item: large, area: 40 },
      { item: small, area: 0.4 },
    ], [basin])).toBe(small)
  })

  it('ignores a non-finite area and still prefers a measured field', () => {
    const field = { id: 'field' }
    const unknown = { id: 'unknown' }
    expect(chooseHit(null, [
      { item: unknown, area: Number.NaN },
      { item: field, area: 2 },
    ], [])).toBe(field)
  })

  it('uses a non-polygon feature only when nothing else was hit', () => {
    expect(chooseHit(null, [], [basin])).toBe(basin)
    expect(chooseHit(null, [], [])).toBeNull()
  })

  it('keeps a grid, land, or water hit ahead of a canal', () => {
    expect(CANAL_HIT_PX).toBe(10)
    expect(isCanalLayer('nhd-canals--1')).toBe(true)
    expect(isCanalLayer('nhd-streams--0')).toBe(false)
    expect(isCanalLayer('plss-grid--0', 'plss')).toBe(false)
    expect(isCanalLayer('id-pou--0', 'pou')).toBe(false)
    expect(hitBeforeCanal(pou, { id: 'canal' })).toBe(pou)
    expect(hitBeforeCanal(null, { id: 'canal' })).toEqual({ id: 'canal' })
    expect(hitBeforeCanal(null, null)).toBeNull()
  })

  it('stacks diversion and well layers above polygons and link overlays', () => {
    const ids = ['id-pou--0', 'id-pou--1', 'link-lines', 'id-pods--0', 'pou-linked', 'id-wells--0', 'events-points', 'id-basins--0']
    const stacked = paintStack(ids)
    expect(stackRank('id-pods--0')).toBeGreaterThan(stackRank('id-pou--0'))
    expect(stackRank('id-wells--0')).toBeGreaterThan(stackRank('pou-linked'))
    expect(stackRank('link-lines')).toBeGreaterThan(stackRank('id-pou--1'))
    expect(stacked.indexOf('id-pods--0')).toBeGreaterThan(stacked.indexOf('id-pou--0'))
    expect(stacked.indexOf('id-wells--0')).toBeGreaterThan(stacked.indexOf('link-lines'))
    expect(stacked.at(-1)).toBe('events-points')
    expect(stackRank('co-pods--0')).toBeGreaterThan(stackRank('co-pou--0'))
    expect(stackRank('co-wells--0')).toBeGreaterThan(stackRank('co-pou-linked'))
    expect(isPointLayer('usgs-gauges--0')).toBe(true)
    expect(isPointLayer('id-pods--0')).toBe(true)
    expect(isPointLayer('id-fish--0')).toBe(true)
    expect(isPointLayer('blm-access--0')).toBe(false)
    expect(isPointLayer('water-disputes--0')).toBe(true)
    expect(isPointLayer('infra-substations--0')).toBe(true)
    expect(isPointLayer('infra-asr-towers--0')).toBe(true)
    expect(isPointLayer('infra-fire-stations--0')).toBe(true)
    expect(isPointLayer('infra-hospitals--0')).toBe(true)
    expect(isPointLayer('infra-airports--0')).toBe(true)
    expect(isPointLayer('infra-cell-towers--0')).toBe(true)
    expect(isPointLayer('infra-transmission--0')).toBe(false)
    expect(isPointLayer('pa-oil-gas--0')).toBe(true)
    expect(isPointLayer('ny-oil-gas--0')).toBe(true)
    expect(isPointLayer('epa-superfund--0')).toBe(true)
    expect(isPointLayer('epa-brownfields--0')).toBe(true)
    expect(isPointLayer('epa-echo--0')).toBe(true)
    expect(isPointLayer('id-pou--0')).toBe(false)
    expect(stackRank('usgs-gauges--0')).toBe(stackRank('id-pods--0'))
  })

  it('keeps every infrastructure pin in the click query even when published() is false', () => {
    expect(POINT_PICK_ALWAYS_VIEWPORT_IDS).toEqual(expect.arrayContaining([
      'infra-substations',
      'infra-fire-stations',
      'infra-hospitals',
      'infra-airports',
      'infra-cell-towers',
      'infra-asr-towers',
    ]))
    const ids = collectActivePointLayerIds({
      layers: [
        { id: 'infra-substations', state: 'US', ready: false },
        { id: 'infra-fire-stations', state: 'US', ready: false },
        { id: 'infra-hospitals', state: 'US', ready: false },
        { id: 'infra-airports', state: 'US', ready: false },
        { id: 'infra-cell-towers', state: 'US', ready: false },
        { id: 'infra-asr-towers', state: 'US', ready: false },
      ],
      alwaysIds: [],
      inViewport: () => true,
      published: () => false,
    })
    expect(ids).toEqual(expect.arrayContaining([
      'infra-substations',
      'infra-fire-stations',
      'infra-hospitals',
      'infra-airports',
      'infra-cell-towers',
      'infra-asr-towers',
    ]))
  })
})
