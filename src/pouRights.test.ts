import { describe, expect, it } from 'vitest'
import { pairPlaceRights, placeRightSummary, placeRightsArePaired } from './pouRights'

const senior = {
  wr: '47-1100',
  pd: '1891-04-12',
  y: 1891,
  cfs: 1.2,
  af: 80,
  st: 'Licensed',
}

const junior = {
  wr: '47-2200',
  pd: '1956-06-01',
  y: 1956,
  cfs: 8.5,
  af: 410,
  st: 'Decreed',
}

describe('multi-right place of use pairing', () => {
  it('keeps an older senior right paired with its own smaller rate and volume', () => {
    const rows = pairPlaceRights(
      {
        wr: senior.wr,
        wrs: `${senior.wr},${junior.wr}`,
        n: 2,
        pd: junior.pd,
        y: junior.y,
        cfs: junior.cfs,
        af: junior.af,
        st: junior.st,
      },
      {
        hits: [
          { wr: senior.wr, pd: senior.pd, y: senior.y },
          { wr: junior.wr, pd: junior.pd, y: junior.y },
        ],
        quantities: {
          [senior.wr]: { cfs: senior.cfs, af: senior.af },
          [junior.wr]: { cfs: junior.cfs, af: junior.af },
        },
        pods: [
          { wr: senior.wr, pd: senior.pd, y: senior.y, cfs: senior.cfs, af: senior.af, st: senior.st },
          { wr: junior.wr, pd: junior.pd, y: junior.y, cfs: junior.cfs, af: junior.af, st: junior.st },
        ],
      },
    )
    expect(placeRightsArePaired(rows)).toBe(true)
    expect(rows).toEqual([
      { wr: senior.wr, pd: senior.pd, y: senior.y, cfs: senior.cfs, af: senior.af, st: senior.st },
      { wr: junior.wr, pd: junior.pd, y: junior.y, cfs: junior.cfs, af: junior.af, st: junior.st },
    ])
    expect(rows[0].pd).not.toBe(junior.pd)
    expect(rows[0].cfs).not.toBe(junior.cfs)
    expect(rows[1].pd).not.toBe(senior.pd)
    expect(rows[1].af).not.toBe(senior.af)
    expect(placeRightSummary(rows[0])).toContain('1891-04-12')
    expect(placeRightSummary(rows[0])).toContain('1.2 cfs')
    expect(placeRightSummary(rows[0])).not.toContain('8.5')
    expect(placeRightSummary(rows[1])).toContain('1956-06-01')
    expect(placeRightSummary(rows[1])).toContain('8.5 cfs')
    expect(placeRightSummary(rows[1])).not.toContain('1891-04-12')
  })

  it('does not copy a mixed tile stamp onto every right on the polygon', () => {
    const rows = pairPlaceRights({
      wr: senior.wr,
      wrs: `${senior.wr},${junior.wr}`,
      n: 2,
      pd: senior.pd,
      y: senior.y,
      cfs: junior.cfs,
      af: junior.af,
      st: junior.st,
    })
    expect(rows[0]).toMatchObject({ wr: senior.wr, pd: null, cfs: null, af: null, st: null })
    expect(rows[1]).toMatchObject({ wr: junior.wr, pd: null, cfs: null, af: null, st: null })
    expect(rows[0].cfs).not.toBe(junior.cfs)
    expect(rows[1].pd).not.toBe(senior.pd)
  })
})
