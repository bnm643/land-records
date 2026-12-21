import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BOUNDARY_SOURCES,
  boundaryAtPoint,
  boundaryModeLabel,
  boundarySourcesForStates,
  filterBoundaryChoices,
  parseBoundaryChoices,
} from './smartFeedBoundaries'

function load(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'))
}

describe('smart feed published boundaries', () => {
  it('offers only sources that exist for the states in view', () => {
    expect(boundarySourcesForStates(['MT']).map(source => source.path)).toEqual(['/data/mt-basins.geojson'])
    expect(boundarySourcesForStates(['WY'])).toEqual([])
    expect(boundarySourcesForStates(['ID']).map(source => source.unit)).toEqual(['basin', 'county'])
    expect(boundaryModeLabel(boundarySourcesForStates(['MT']))).toBe('Pick basin')
    expect(boundaryModeLabel(boundarySourcesForStates(['CO']))).toBe('Pick district / county')
    expect(BOUNDARY_SOURCES.every(source => source.path.startsWith('/data/'))).toBe(true)
  })

  it('reads Montana basins and finds the Gallatin River basin near Bozeman', () => {
    const source = BOUNDARY_SOURCES.find(item => item.state === 'MT' && item.unit === 'basin')
    if (!source) throw new Error('Montana basin source missing')
    const choices = parseBoundaryChoices(load('public/data/mt-basins.geojson'), source)
    expect(choices.length).toBeGreaterThan(10)
    const gallatin = choices.find(choice => /gallatin/i.test(choice.label))
    expect(gallatin).toBeTruthy()
    const hit = boundaryAtPoint(choices, -111.043, 45.677)
    expect(hit?.label.toLowerCase()).toContain('gallatin')
    expect(filterBoundaryChoices(choices, 'gallatin').some(choice => choice.key === gallatin?.key)).toBe(true)
  })

  it('reads Oregon basins near Bend and Idaho counties without inventing missing states', () => {
    const oregon = BOUNDARY_SOURCES.find(item => item.state === 'OR' && item.unit === 'basin')
    const idahoCounties = BOUNDARY_SOURCES.find(item => item.state === 'ID' && item.unit === 'county')
    if (!oregon || !idahoCounties) throw new Error('boundary source missing')
    const basins = parseBoundaryChoices(load('public/data/or-basins.geojson'), oregon)
    const deschutes = boundaryAtPoint(basins, -121.315, 44.058)
    expect(deschutes?.label.toLowerCase()).toContain('deschutes')
    const counties = parseBoundaryChoices(load('public/data/county-coverage.geojson'), idahoCounties)
    expect(counties.every(choice => choice.state === 'ID')).toBe(true)
    expect(counties.some(choice => choice.label === 'Twin Falls County')).toBe(true)
    expect(boundarySourcesForStates(['UT']).map(source => source.unit)).toEqual(['area'])
  })

  it('offers Great Plains basins and districts from the published extracts', () => {
    expect(boundarySourcesForStates(['TX']).map(source => source.path)).toEqual([
      '/data/tx-basins.geojson',
      '/data/tx-districts.geojson',
      '/data/tx-edwards.geojson',
    ])
    expect(boundarySourcesForStates(['OK']).map(source => source.unit)).toEqual(['basin'])
    expect(boundarySourcesForStates(['KS']).map(source => source.unit)).toEqual(['district'])
    expect(boundarySourcesForStates(['NE']).map(source => source.unit)).toEqual(['district', 'area'])
    expect(boundarySourcesForStates(['MN']).map(source => source.path)).toEqual(['/data/mn-districts.geojson'])
    expect(boundarySourcesForStates(['ND']).map(source => source.path)).toEqual(['/data/nd-aquifers.geojson'])
    expect(boundarySourcesForStates(['SD'])).toEqual([])
    expect(boundarySourcesForStates(['FL']).map(source => source.path)).toEqual(['/data/fl-districts.geojson'])
    const texas = BOUNDARY_SOURCES.find(item => item.state === 'TX' && item.unit === 'basin')
    if (!texas) throw new Error('Texas basin source missing')
    const basins = parseBoundaryChoices(load('public/data/tx-basins.geojson'), texas)
    expect(basins.length).toBe(23)
    expect(basins.some(choice => /brazos/i.test(choice.label))).toBe(true)
    const kansas = BOUNDARY_SOURCES.find(item => item.state === 'KS' && item.unit === 'district')
    if (!kansas) throw new Error('Kansas district source missing')
    const districts = parseBoundaryChoices(load('public/data/ks-districts.geojson'), kansas)
    expect(districts.length).toBe(5)
    const minnesota = BOUNDARY_SOURCES.find(item => item.state === 'MN' && item.unit === 'district')
    if (!minnesota) throw new Error('Minnesota district source missing')
    const watersheds = parseBoundaryChoices(load('public/data/mn-districts.geojson'), minnesota)
    expect(watersheds.length).toBe(64)
    expect(watersheds.some(choice => /rice creek/i.test(choice.label))).toBe(true)
  })
})
