import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BOUNDARIES_ONLY,
  MISSING_COUNTIES_NOTE,
  NOT_PUBLISHED,
  OWNERS_SHOWN,
  coverageDetailRows,
  coverageFilters,
  coveragePaint,
  coverageVisible,
  indexCoverage,
  parcelGapNote,
  parcelOverCounty,
  withCountyCoverageBeforeParcels,
} from './countyCoverage'

const coverage = JSON.parse(readFileSync('public/data/county-coverage.json', 'utf8')) as {
  counties: Array<{ state: string; county: string; status: string; reason: string; parcels?: number }>
}
const geojson = JSON.parse(readFileSync('public/data/county-coverage.geojson', 'utf8')) as {
  features: Array<{ properties: { state: string; county: string; status: string; reason: string } }>
}

describe('coverage status display', () => {
  it('draws nothing, a light tint, or a hatch from the published status', () => {
    expect(coveragePaint(OWNERS_SHOWN)).toBe('none')
    expect(coveragePaint(BOUNDARIES_ONLY)).toBe('tint')
    expect(coveragePaint(NOT_PUBLISHED)).toBe('hatch')
    expect(coveragePaint('something else')).toBe('none')
  })

  it('shows the county, the status, and the reason as written', () => {
    expect(coverageDetailRows({
      state: 'CO',
      county: 'Cheyenne',
      status: NOT_PUBLISHED,
      reason: 'County charges for its parcel file ($800)',
      parcels: 0,
      phone: '307-555-0100',
      email: 'assessor@example.com',
    })).toEqual([
      { label: 'County', value: 'Cheyenne County' },
      { label: 'Status', value: NOT_PUBLISHED },
      { label: 'Reason', value: 'County charges for its parcel file ($800)' },
    ])
  })

  it('leaves an owners-shown county off the explainer', () => {
    expect(coverageDetailRows({
      state: 'CO',
      county: 'Adams',
      status: OWNERS_SHOWN,
      reason: '',
    })).toBeNull()
  })

  it('uses each county status from the coverage file and does not invent a reason', () => {
    const paints = { [OWNERS_SHOWN]: 'none', [BOUNDARIES_ONLY]: 'tint', [NOT_PUBLISHED]: 'hatch' } as const
    expect(coverage.counties.length).toBeGreaterThan(0)
    for (const row of coverage.counties) {
      expect(coveragePaint(row.status), `${row.state} ${row.county}`).toBe(paints[row.status as keyof typeof paints])
      const shown = coverageDetailRows(row)
      if (row.status === OWNERS_SHOWN) {
        expect(shown).toBeNull()
      } else {
        expect(shown?.map(item => item.label)).toEqual(row.reason ? ['County', 'Status', 'Reason'] : ['County', 'Status'])
        expect(shown?.find(item => item.label === 'Status')?.value).toBe(row.status)
        expect(shown?.find(item => item.label === 'Reason')?.value).toBe(row.reason || undefined)
        expect(JSON.stringify(shown)).not.toMatch(/phone|email|@|Main St/i)
      }
    }
  })

  it('matches the geojson status and reason to the coverage file', () => {
    const index = indexCoverage(coverage.counties)
    expect(geojson.features.length).toBe(coverage.counties.length)
    for (const feature of geojson.features) {
      const props = feature.properties
      const row = index.get(`${props.state}|${props.county}`.toLowerCase())
      expect(row, `${props.state} ${props.county}`).toBeTruthy()
      expect(props.status).toBe(row?.status)
      expect(props.reason).toBe(row?.reason)
    }
  })

  it('adds the JSON reason on a boundary-only parcel that has no owner', () => {
    const index = indexCoverage(coverage.counties)
    const ada = coverage.counties.find(row => row.state === 'ID' && row.county === 'Ada')
    expect(ada?.status).toBe(BOUNDARIES_ONLY)
    expect(parcelGapNote(index, 'ID', 'Ada', '')).toBe(ada?.reason)
    expect(parcelGapNote(index, 'ID', 'Ada County', '')).toBe(ada?.reason)
    expect(parcelGapNote(index, 'ID', 'Ada', 'Example Owner')).toBe('')
    expect(parcelGapNote(index, 'CO', 'Adams', '')).toBe('')
  })

  it('shows coverage only while Idaho or Colorado parcels are on', () => {
    expect(coverageVisible('ID', true)).toBe(true)
    expect(coverageVisible('CO', true)).toBe(true)
    expect(coverageVisible('ID', false)).toBe(false)
    expect(coverageVisible('UT', true)).toBe(false)
    expect(coverageVisible('MT', true)).toBe(false)
    const filters = coverageFilters('CO')
    expect(JSON.stringify(filters)).toContain(NOT_PUBLISHED)
    expect(JSON.stringify(filters)).toContain(BOUNDARIES_ONLY)
    expect(JSON.stringify(filters)).not.toContain(OWNERS_SHOWN)
  })

  it('keeps the missing-counties note ready for the legend and About', () => {
    expect(MISSING_COUNTIES_NOTE.startsWith('Why are some counties missing?')).toBe(true)
    expect(MISSING_COUNTIES_NOTE).toContain('do not publish parcel data online')
  })
})

describe('click priority', () => {
  it('prefers a parcel when the county polygon is also under the pointer', () => {
    expect(parcelOverCounty([
      { kind: 'county', item: 'County placeholder' },
      { kind: 'parcel', item: 'gid-1' },
      { kind: 'other', item: 'public land' },
    ])).toBe('gid-1')
  })

  it('prefers another real layer over the county placeholder when no parcel is there', () => {
    expect(parcelOverCounty([
      { kind: 'county', item: 'County placeholder' },
      { kind: 'other', item: 'public land' },
    ])).toBe('public land')
    expect(parcelOverCounty([
      { kind: 'other', item: 'public land' },
      { kind: 'county', item: 'County placeholder' },
    ])).toBe('public land')
    expect(parcelOverCounty([{ kind: 'other', item: 'public land' }])).toBe('public land')
  })

  it('still prefers a parcel over both another layer and the county placeholder', () => {
    expect(parcelOverCounty([
      { kind: 'other', item: 'public land' },
      { kind: 'county', item: 'County placeholder' },
      { kind: 'parcel', item: 'gid-2' },
    ])).toBe('gid-2')
  })

  it('uses the county placeholder only when it is the only hit', () => {
    expect(parcelOverCounty([{ kind: 'county', item: 'County placeholder' }])).toBe('County placeholder')
    expect(parcelOverCounty([])).toBeNull()
  })

  it('places the coverage draw under parcel layers', () => {
    const order = withCountyCoverageBeforeParcels([
      { id: 'id-public-land', sourceLayer: 'publicland' },
      { id: 'ut-parcels', sourceLayer: 'parcels' },
      { id: 'id-parcels', sourceLayer: 'parcels' },
      { id: 'id-pods', sourceLayer: 'pods' },
    ])
    const ids = order.map(item => item === 'county-coverage' ? item : item.id)
    expect(ids).toEqual([
      'id-public-land',
      'county-coverage',
      'ut-parcels',
      'id-parcels',
      'id-pods',
    ])
  })
})

describe('Idaho and Colorado parcel registration', () => {
  const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
    layers: Array<Record<string, unknown>>
  }

  it('registers both parcel layers like Utah and Montana, with owner names and no mailing fields', () => {
    const utah = registry.layers.find(layer => layer.id === 'ut-parcels')
    const idaho = registry.layers.find(layer => layer.id === 'id-parcels')
    const colorado = registry.layers.find(layer => layer.id === 'co-parcels')
    expect(idaho).toMatchObject({
      title: 'Parcels',
      state: 'ID',
      group: 'ownership',
      sourceLayer: 'parcels',
      tilePath: '/data/tiles/id-parcels.pmtiles',
      defaultOn: false,
      names: 'show',
      officialRecord: '{doc}',
      attribution: 'Idaho counties and the Idaho Office of Information Technology Services',
    })
    expect(colorado).toMatchObject({
      title: 'Parcels',
      state: 'CO',
      group: 'ownership',
      sourceLayer: 'parcels',
      tilePath: '/data/tiles/co-parcels.pmtiles',
      defaultOn: false,
      names: 'show',
      officialRecord: '{doc}',
      attribution: 'State of Colorado Office of Information Technology, GIS Team',
    })
    expect(idaho?.styles).toEqual(utah?.styles)
    expect(colorado?.styles).toEqual(utah?.styles)
    expect(idaho?.ready).not.toBe(false)
    expect(colorado?.ready).toBe(true)
    const wyoming = registry.layers.find(layer => layer.id === 'wy-parcels')
    expect(wyoming?.ready).not.toBe(false)
    const texas = registry.layers.find(layer => layer.id === 'tx-parcels')
    expect(texas).toMatchObject({
      title: 'Parcels',
      state: 'TX',
      group: 'ownership',
      sourceLayer: 'parcels',
      tilePath: '/data/tiles/tx-parcels.pmtiles',
      defaultOn: false,
      names: 'show',
      attribution: 'Texas Geographic Information Office StratMap Land Parcels',
    })
    expect(texas?.styles).toEqual(utah?.styles)
    expect(JSON.stringify(texas)).not.toMatch(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i)
    const blob = JSON.stringify({ idaho, colorado })
    expect(blob).not.toMatch(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i)
    expect(blob).not.toMatch(/\b\d{3}-\d{3}-\d{4}\b/)
  })

  it('registers Montana, Utah, and Wyoming statewide parcel archives', () => {
    const montana = registry.layers.find(layer => layer.id === 'mt-parcels')
    const utah = registry.layers.find(layer => layer.id === 'ut-parcels')
    const wyoming = registry.layers.find(layer => layer.id === 'wy-parcels')
    expect(montana).toMatchObject({
      tilePath: '/data/tiles/mt-parcels.pmtiles',
      sourceLayer: 'parcels',
      count: 921439,
      bytes: 248883369,
    })
    expect(utah).toMatchObject({
      tilePath: '/data/tiles/ut-parcels.pmtiles',
      sourceLayer: 'parcels',
      count: 1605612,
      bytes: 165696567,
    })
    expect(wyoming).toMatchObject({
      tilePath: '/data/tiles/wy-parcels.pmtiles',
      sourceLayer: 'parcels',
      sourceUrl: 'https://services3.arcgis.com/r0iJ85SKZ4zAzz3P/arcgis/rest/services/Wyoming_Parcels_for_2026/FeatureServer/0',
      count: 372434,
      bytes: 89057157,
    })
    expect(montana?.ready).not.toBe(false)
    expect(utah?.ready).not.toBe(false)
    expect(wyoming?.ready).not.toBe(false)
  })
})
