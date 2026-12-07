import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  plssClickLabel,
  plssLevel,
  plssLevelsToLoad,
  plssPartHint,
  plssMapLabel,
  plssPointLabel,
  plssPointUrl,
  plssQueryUrl,
  plssToGeoJSON,
} from './plss'

const township = {
  PLSSID: 'ID080030N0370E0',
  TWNSHPNO: '003',
  TWNSHPFRAC: '0',
  TWNSHPDIR: 'N',
  RANGENO: '037',
  RANGEFRAC: '0',
  RANGEDIR: 'E',
  PRINMER: 'Boise Meridian',
  PRINMERCD: '08',
}

describe('PLSS labels', () => {
  it('reads a township from the published fields', () => {
    expect(plssMapLabel(township, 'township')).toBe('T3N R37E')
    expect(plssClickLabel(township)).toBe('T3N R37E, Boise Meridian')
  })

  it('builds the section line from the township id when the section layer has no meridian', () => {
    const section = { PLSSID: 'ID080030N0370E0', FRSTDIVNO: '14', FRSTDIVTXT: 'Section', FRSTDIVTYP: 'SN' }
    expect(plssMapLabel(section, 'section')).toBe('14')
    expect(plssClickLabel(section)).toBe('T3N R37E Sec 14, Boise Meridian')
  })

  it('keeps a half-township fraction and a non-section division', () => {
    expect(plssClickLabel({
      PLSSID: 'CO060070S0690W0',
      TWNSHPNO: '007',
      TWNSHPFRAC: '2',
      TWNSHPDIR: 'S',
      RANGENO: '069',
      RANGEFRAC: '0',
      RANGEDIR: 'W',
      PRINMER: '6th Meridian',
      FRSTDIVNO: '5',
      FRSTDIVTXT: 'Lot',
    })).toBe('T7½S R69W Lot 5, 6th Meridian')
  })

  it('asks for sections only when the view is close and small', () => {
    expect(plssLevel(8, 1)).toBeNull()
    expect(plssLevel(10, 2)).toBe('township')
    expect(plssLevel(10, 4)).toBeNull()
    expect(plssLevel(12, 0.4)).toBe('section')
    expect(plssLevel(13, 2)).toBe('township')
    expect(plssLevelsToLoad(10, 0.4, { township: true, section: true })).toEqual(['township'])
    expect(plssLevelsToLoad(13, 0.4, { township: true, section: true })).toEqual(['township', 'section'])
    expect(plssLevelsToLoad(13, 0.4, { township: false, section: true })).toEqual(['section'])
    expect(plssPartHint('section', 10, 0.4, true, true)).toBe('Zoom in to see these lines.')
    expect(plssPartHint('section', 13, 0.4, true, true)).toBe('')
  })

  it('queries the township and section layers and drops a truncated page', () => {
    expect(plssQueryUrl('township', -112, 43, -111, 44)).toContain('/MapServer/1/query?')
    expect(plssQueryUrl('section', -112, 43, -111, 44)).toContain('/MapServer/2/query?')
    expect(plssPointUrl(-111.9, 43.6)).toContain('geometryType=esriGeometryPoint')
    const geo = plssToGeoJSON({
      features: [{
        attributes: { ...township, FRSTDIVNO: '14', FRSTDIVTXT: 'Section' },
        geometry: { rings: [[[-112, 43], [-111.9, 43], [-111.9, 43.1], [-112, 43.1]]] },
      }],
    }, 'section')
    expect(geo.features).toHaveLength(1)
    expect(geo.features[0].properties).toMatchObject({
      kind: 'section',
      label: '14',
      plss: 'T3N R37E Sec 14, Boise Meridian',
    })
    const ring = (geo.features[0].geometry as { coordinates: number[][][] }).coordinates[0]
    expect(ring[0]).toEqual(ring[ring.length - 1])
    expect(plssToGeoJSON({ exceededTransferLimit: true, features: [{ attributes: township, geometry: { rings: [[[0, 0], [1, 0], [1, 1]]] } }] }, 'township').features).toEqual([])
  })

  it('prefers a section when a point query returns one', () => {
    expect(plssPointLabel({
      features: [
        { attributes: { PLSSID: 'ID080030N0370E0', FRSTDIVNO: '2', FRSTDIVTXT: 'Lot', FRSTDIVTYP: 'LT' } },
        { attributes: { PLSSID: 'ID080030N0370E0', FRSTDIVNO: '14', FRSTDIVTXT: 'Section', FRSTDIVTYP: 'SN' } },
      ],
    })).toBe('T3N R37E Sec 14, Boise Meridian')
  })

  it('is an off-by-default layer in Land & reference', () => {
    const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
      groups: Array<{ id: string; title: string }>
      layers: Array<{ id: string; defaultOn: boolean; group: string; sourceLayer: string }>
    }
    const layer = registry.layers.find(item => item.id === 'plss-grid')
    expect(layer).toMatchObject({ defaultOn: false, group: 'reference', sourceLayer: 'plss' })
    expect(registry.groups.find(group => group.id === 'reference')?.title).toBe('Land & reference')
  })
})
