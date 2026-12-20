/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CURTAILMENT_KINDS,
  CURTAILMENT_LAYER_ID,
  CURTAILMENT_PATHS,
  appendCurtailmentChips,
  basinCode,
  curtailmentChips,
  curtailmentCollection,
  curtailmentDetailRows,
  curtailmentsForInspect,
  inspectFromFeature,
  juniorToCutoff,
  loadCurtailmentCatalog,
  parseCurtailmentIndex,
  parseCurtailmentSources,
  recordFromProperties,
  type CurtailmentRecord,
} from './curtailment'

const polygon: CurtailmentRecord['geometry'] = {
  type: 'Polygon',
  coordinates: [[
    [-114.4, 42.5],
    [-114.1, 42.5],
    [-114.1, 42.8],
    [-114.4, 42.8],
    [-114.4, 42.5],
  ]],
}

function record(extra: Partial<CurtailmentRecord> = {}): CurtailmentRecord {
  return {
    id: 'id-swc-1900',
    state: 'ID',
    basin: '34',
    title: 'ESPA groundwater curtailment',
    kind: 'curtailment_order',
    status: 'active',
    priorityCutoff: '1900-10-11',
    effectiveDate: '2026-05-14',
    callingRight: 'Surface Water Coalition',
    affectedSummary: 'Junior groundwater rights in the ESPA area of common groundwater supply.',
    mitigationNote: 'Approved mitigation plans stay in effect.',
    agency: 'Idaho Department of Water Resources',
    sourceUrl: 'https://idwr.idaho.gov/legal-matters/swc-delivery-call/',
    waterRightIds: ['36-1234'],
    geometry: polygon,
    centroid: [-114.25, 42.65],
    ...extra,
  }
}

const fixture = {
  version: 1,
  state: 'ID',
  generatedAt: '2026-12-20T00:00:00Z',
  sources: [{ name: 'Idaho Department of Water Resources curtailment orders', url: 'https://idwr.idaho.gov/legal-matters/curtailments/' }],
  records: [record()],
}

describe('curtailment catalog', () => {
  it('reads a valid record and drops incomplete rows', () => {
    const parsed = parseCurtailmentIndex({
      records: [
        record(),
        { id: 'bad', title: 'Missing geometry' },
        { ...record({ id: 'odd' }), kind: 'notice' },
      ],
    })
    expect(parsed).toHaveLength(1)
    expect(parsed[0].id).toBe('id-swc-1900')
    expect(parseCurtailmentSources(fixture)[0].url).toContain('idwr.idaho.gov')
    expect(CURTAILMENT_KINDS).toContain(parsed[0].kind)
  })

  it('loads the state files in parallel and ignores a missing file', async () => {
    const fetcher = (async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('curtailment-id.json')) {
        return new Response(JSON.stringify(fixture), { status: 200 })
      }
      return new Response('missing', { status: 404 })
    }) as typeof fetch
    const catalog = await loadCurtailmentCatalog(fetcher)
    expect(catalog.records.map(item => item.id)).toEqual(['id-swc-1900'])
    expect(catalog.sources).toHaveLength(1)
    expect(CURTAILMENT_PATHS).toEqual([
      '/data/curtailment-id.json',
      '/data/curtailment-co.json',
      '/data/curtailment-west.json',
      '/data/curtailment-az.json',
      '/data/curtailment-wa.json',
      '/data/curtailment-nm.json',
      '/data/curtailment-ca.json',
    ])
  })

  it('turns records into map features with state and basin codes', () => {
    const collection = curtailmentCollection([record({ basin: 'Basin 34' })])
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0].properties.st).toBe('ID')
    expect(collection.features[0].properties.b).toBe(34)
    expect(collection.features[0].geometry.type).toBe('Polygon')
    expect(basinCode('WD 7')).toBe(7)
  })
})

describe('curtailment matching', () => {
  it('marks a named water right and a junior right inside an active area', () => {
    const named = curtailmentsForInspect([record()], inspectFromFeature({ wr: '36-1234', b: 34, pd: '1880-01-01' }, { state: 'ID' }))
    expect(named.map(item => item.id)).toEqual(['id-swc-1900'])
    const junior = curtailmentsForInspect(
      [record({ waterRightIds: [] })],
      inspectFromFeature({ wr: '36-9999', b: 34, pd: '1955-06-01' }, { state: 'ID', lon: -114.25, lat: 42.65 }),
    )
    expect(junior.map(item => item.id)).toEqual(['id-swc-1900'])
    const senior = curtailmentsForInspect(
      [record({ waterRightIds: [] })],
      inspectFromFeature({ wr: '36-1', b: 34, pd: '1890-01-01' }, { state: 'ID', lon: -114.25, lat: 42.65 }),
    )
    expect(senior).toEqual([])
    expect(juniorToCutoff(inspectFromFeature({ y: 1955 }), '1900-10-11')).toBe(true)
    expect(juniorToCutoff(inspectFromFeature({ y: 1890 }), '1900-10-11')).toBe(false)
  })

  it('leaves a historical order off the junior-date badge', () => {
    const hits = curtailmentsForInspect(
      [record({ status: 'historical', waterRightIds: [] })],
      inspectFromFeature({ wr: '36-9999', b: 34, pd: '1955-06-01' }, { state: 'ID', lon: -114.25, lat: 42.65 }),
    )
    expect(hits).toEqual([])
  })
})

describe('curtailment chips and details', () => {
  it('renders a compact Curtailment / Call chip in the dispute chip style', () => {
    const host = document.createElement('div')
    appendCurtailmentChips(host, curtailmentChips([record()]))
    const chip = host.querySelector('.dispute-chip')
    expect(chip?.className).toContain('curtailment-chip')
    expect(chip?.querySelector('strong')?.textContent).toBe('Curtailment / Call')
    expect(chip?.textContent).toContain('ESPA groundwater curtailment')
    expect(chip?.querySelector('a')?.textContent).toBe('Official order')
    expect(chip?.querySelector('a')?.getAttribute('href')).toContain('idwr.idaho.gov')
  })

  it('lists the order fields used in the detail panel', () => {
    const rows = curtailmentDetailRows(record())
    expect(rows.map(row => row[0])).toEqual([
      'Title',
      'Agency',
      'Status',
      'Kind',
      'Priority-date cutoff',
      'Effective date',
      'Calling right',
      'Affected rights',
      'Mitigation',
      'Basin',
    ])
    expect(recordFromProperties([record()], { id: 'id-swc-1900-mark' })?.title).toBe('ESPA groundwater curtailment')
  })
})

describe('curtailment layer registry', () => {
  const layers = JSON.parse(readFileSync('public/data/layers.json', 'utf8')).layers as Array<{
    id: string
    title: string
    group?: string
    defaultOn?: boolean
    lazy?: boolean
    legend?: Array<{ label: string }>
  }>

  it('registers Curtailment & Calls beside Disputes', () => {
    const ids = layers.map(layer => layer.id)
    expect(ids.indexOf(CURTAILMENT_LAYER_ID)).toBe(ids.indexOf('water-disputes') + 1)
    const layer = layers.find(item => item.id === CURTAILMENT_LAYER_ID)
    expect(layer?.title).toBe('Curtailment & Calls')
    expect(layer?.group).toBe('water')
    expect(layer?.defaultOn).toBe(false)
    expect(layer?.lazy).toBe(true)
    expect(layer?.legend?.map(item => item.label)).toEqual([
      'Curtailment order',
      'Priority call',
      'Mitigation zone',
      'Critical groundwater area',
    ])
  })
})
