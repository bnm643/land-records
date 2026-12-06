import { describe, expect, it } from 'vitest'
import { parseWaybackConfig, waybackTileUrl, waybackYears } from './wayback'

describe('wayback years', () => {
  const releases = parseWaybackConfig({
    10: { itemTitle: 'World Imagery (Wayback 2014-02-20)' },
    20: { itemTitle: 'World Imagery (Wayback 2014-10-01)' },
    30: { itemTitle: 'World Imagery (Wayback 2024-06-12)' },
    skip: { itemTitle: 'no date here' },
  })

  it('keeps the latest release in each year', () => {
    expect(waybackYears(releases)).toEqual([
      { year: 2014, release: releases[1] },
      { year: 2024, release: releases[2] },
    ])
  })

  it('builds a worldwide tile template for that release', () => {
    expect(waybackTileUrl(20)).toContain('/tile/20/{z}/{y}/{x}')
  })
})
