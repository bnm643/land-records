import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  KINDS,
  STATUSES,
  geometryCentroid,
  normalizeGeometry,
  parseDesignatedAreas,
  parseLinkedFilings,
  parseMonthDayYear,
  parsePriorityCutoff,
  parseUrlDate,
  continuingOrderWaterRightIds,
  uniqueWaterRightIds,
  waterRightIdsFromText,
} from '../scripts/collect-curtailment-id.mjs'

type CurtailmentRecord = {
  id: string
  state: string
  basin: string
  title: string
  kind: string
  status: string
  priorityCutoff: string | null
  effectiveDate: string | null
  callingRight: string | null
  affectedSummary: string
  mitigationNote: string | null
  agency: string
  sourceUrl: string
  waterRightIds: string[]
  geometry: { type: string; coordinates: unknown }
  centroid: [number, number]
}

const dataset = JSON.parse(readFileSync('public/data/curtailment-id.json', 'utf8')) as {
  version: number
  state: string
  generatedAt: string
  sources: Array<{ name: string; url: string }>
  records: CurtailmentRecord[]
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

describe('Idaho curtailment parsers', () => {
  it('reads month-day-year dates and junior-to priority cutoffs', () => {
    expect(parseMonthDayYear('Final Order — May 14, 2026')).toBe('2026-05-14')
    expect(parsePriorityCutoff('Junior to October 11, 1900')).toBe('1900-10-11')
    expect(parsePriorityCutoff('no cutoff stated')).toBeNull()
  })

  it('prefers the IDWR filename date over a priority date in the title', () => {
    expect(parseUrlDate('https://idwr.idaho.gov/wp-content/uploads/2025/08/CM-DC-2010-001-20260514-Final-Order.pdf')).toBe('2026-05-14')
    expect(parseUrlDate('https://idwr.idaho.gov/wp-content/uploads/2026/08/CM-DC-2010-001-08042026-Cities-Petition.pdf')).toBe('2026-08-04')
    const html = `
      <li><a href="https://idwr.idaho.gov/wp-content/uploads/2025/08/CM-DC-2010-001-20260514-Final-Order-Curtailing-Ground-Water-Rights-Junior-to-October-11-1900.pdf">Final Order Curtailing Ground Water Rights Junior to October 11, 1900</a>—May 14, 2026</li>
      <li><a href="https://idwr.idaho.gov/wp-content/uploads/2025/08/CM-DC-2010-001-20260724-Order-Rescinding-2026-Curtailment-of-DOE-WR-NO.-34-10901.pdf">Order Rescinding 2026 Curtailment of DOE Water Right No. 34-10901</a>—July 24, 2026</li>
    `
    const filings = parseLinkedFilings(html)
    expect(filings).toHaveLength(2)
    expect(filings[0]).toMatchObject({
      title: 'Final Order Curtailing Ground Water Rights Junior to October 11, 1900',
      date: '2026-05-14',
    })
    expect(filings[1].date).toBe('2026-07-24')
  })

  it('keeps currently designated CGWA/GWMA rows and drops rescinded areas', () => {
    const html = `
      <table>
        <tr><th>Area</th><th>Date Designated</th><th>Hydrographs</th></tr>
        <tr>
          <td><strong>Blue Gulch</strong><p>The Blue Gulch CGWA was declared on December 9, 1970.</p>
          <a href="https://idwr.idaho.gov/wp-content/uploads/sites/2/legal/orders/1970/19701209-Order-Establishing-Blue-Gulch-CGWA.pdf">Order Establishing the Blue Gulch Critical Groundwater Area</a></td>
          <td class="column-2">December 9, 1970</td>
          <td class="column-3">Hydrographs</td>
        </tr>
        <tr><th>Area</th><th>Date Designated</th><th>Date Rescinded</th></tr>
        <tr>
          <td><strong>American Falls</strong><p>The American Falls GWMA was designated on August 3, 2001.</p></td>
          <td class="column-2">August 3, 2001</td>
          <td class="column-3">November 2, 2016</td>
        </tr>
      </table>
    `
    const areas = parseDesignatedAreas(html)
    expect(areas.map(area => area.name)).toEqual(['Blue Gulch'])
    expect(areas[0].designated).toBe('1970-12-09')
    expect(areas[0].orderUrl).toContain('19701209-Order-Establishing-Blue-Gulch-CGWA.pdf')
  })

  it('keeps listed Idaho water-right numbers and drops truncated IDs', () => {
    expect(waterRightIdsFromText('Rights 34-10901, 35-0, and 36-07210A')).toEqual(['34-10901', '36-07210A'])
    expect(uniqueWaterRightIds(['36-07210', '36-7210', '36-07427'])).toEqual(['36-07210', '36-07427'])
  })

  it('drops rights a continuing order only mentions as rescinded', () => {
    const dec15 = [
      'On July 24, 2026, the Director issued the Order Rescinding 2026 Curtailment of',
      'DOE Water Right No. 34-10901; Order Denying Request for Hearing ("July 24 Order"). The',
      'Director rescinded the Curtailment Order solely as to the United States Department of Energy',
      'Water Right No. 34-10901 because the DOE had joined the Big Lost River Ground Water District.',
      'As of May 12, 2026, the Department split Water Right No. 35-2205E into Water',
      'Right Nos. 35-2205E and 35-14955.',
      'IT IS FURTHER ORDERED that Attachment A to the May 14, 2026 Curtailment Order',
      'is hereby amended to account for the split of Water Right No. 35-2205E, through the inclusion',
      'of Water Right No. 35-14955.',
    ].join('\n')
    expect(waterRightIdsFromText(dec15)).toEqual(['34-10901', '35-2205E', '35-14955'])
    expect(continuingOrderWaterRightIds(dec15)).toEqual(['35-2205E', '35-14955'])
    // A right named as rescinded in background but mentioned as curtailed elsewhere is kept.
    expect(continuingOrderWaterRightIds(dec15 + '\nWater Right No. 34-10901 remains subject to curtailment.'))
      .toEqual(['34-10901', '35-2205E', '35-14955'])
  })

  it('rounds GeoJSON rings and computes a centroid inside Idaho', () => {
    const geometry = normalizeGeometry({
      type: 'Polygon',
      coordinates: [[
        [-113.123456, 43.987654],
        [-113.023456, 43.987654],
        [-113.023456, 43.887654],
        [-113.123456, 43.887654],
        [-113.123456, 43.987654],
      ]],
    })
    expect(geometry?.type).toBe('Polygon')
    expect(geometry?.coordinates[0][0]).toEqual([-113.12346, 43.98765])
    const centroid = geometryCentroid(geometry)
    expect(centroid?.[0]).toBeGreaterThan(-114)
    expect(centroid?.[1]).toBeGreaterThan(43)
  })
})

describe('public/data/curtailment-id.json', () => {
  it('publishes the shared Idaho curtailment schema from official IDWR sources', () => {
    expect(dataset.version).toBe(1)
    expect(dataset.state).toBe('ID')
    expect(dataset.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(dataset.sources.length).toBeGreaterThan(5)
    expect(dataset.sources.every(source => /idaho\.gov/i.test(source.url))).toBe(true)
    expect(dataset.records.length).toBeGreaterThanOrEqual(50)
    expect(statSync('public/data/curtailment-id.json').size).toBeLessThan(2 * 1024 * 1024)
  })

  it('keeps every record official, uniquely identified, and mapped in Idaho', () => {
    const ids = new Set<string>()
    for (const record of dataset.records) {
      expect(record.id.startsWith('id-idwr-')).toBe(true)
      expect(ids.has(record.id)).toBe(false)
      ids.add(record.id)
      expect(record.state).toBe('ID')
      expect(record.agency).toBe('IDWR')
      expect(KINDS).toContain(record.kind)
      expect(STATUSES).toContain(record.status)
      expect(record.sourceUrl).toMatch(/^https:\/\/([a-z0-9.-]+\.)?idaho\.gov\//i)
      expect(record.affectedSummary.length).toBeGreaterThan(20)
      if (record.priorityCutoff) expect(record.priorityCutoff).toMatch(DATE)
      if (record.effectiveDate) expect(record.effectiveDate).toMatch(DATE)
      expect(['Point', 'Polygon', 'MultiPolygon']).toContain(record.geometry.type)
      expect(record.centroid[0]).toBeGreaterThan(-118)
      expect(record.centroid[0]).toBeLessThan(-111)
      expect(record.centroid[1]).toBeGreaterThan(41.9)
      expect(record.centroid[1]).toBeLessThan(49.1)
      for (const right of record.waterRightIds) {
        expect(right).toMatch(/^\d{2}-\d{4,5}[A-Z]?$/)
      }
    }
  })

  it('includes the current SWC curtailment, Basin 34 actions, CGWAs, GWMAs, and mitigation districts', () => {
    const byId = Object.fromEntries(dataset.records.map(record => [record.id, record]))
    expect(byId['id-idwr-swc-delivery-call-cm-dc-2010-001']?.priorityCutoff).toBe('1900-10-11')
    expect(byId['id-idwr-swc-curtailment-2026-05-14']?.status).toBe('active')
    expect(byId['id-idwr-swc-curtailment-continuing-2026-12-15']?.status).toBe('active')
    expect(byId['id-idwr-swc-curtailment-continuing-2026-12-15']?.waterRightIds).not.toContain('34-10901')
    expect(byId['id-idwr-swc-curtailment-continuing-2026-12-15']?.waterRightIds).toContain('35-14955')
    expect(byId['id-idwr-swc-delivery-call-cm-dc-2010-001']?.waterRightIds).not.toContain('34-10901')
    expect(byId['id-idwr-wd34-doe-34-10901-curtailment-rescinded']?.waterRightIds).toContain('34-10901')
    expect(byId['id-idwr-wd34-measurement-curtailment-2018']?.status).toBe('historical')
    expect(byId['id-idwr-basin34-cgwa-petition-dismissed']?.effectiveDate).toBe('2017-06-23')
    expect(byId['id-idwr-acgws-expansion-big-lost']?.basin).toMatch(/Basin 34/)
    expect(byId['id-idwr-rangen-2011-delivery-call']?.priorityCutoff).toBe('1962-07-13')
    expect(byId['id-idwr-blue-lakes-clear-springs-2010']?.sourceUrl).toContain('Amend-Final-Order-Re-Seasonal-Vari')
    expect(dataset.records.filter(record => record.id.startsWith('id-idwr-cgwa-'))).toHaveLength(8)
    expect(dataset.records.filter(record => record.id.startsWith('id-idwr-gwma-')).length).toBeGreaterThanOrEqual(12)
    expect(dataset.records.filter(record => record.kind === 'mitigation_zone').length).toBeGreaterThanOrEqual(12)
    expect(byId['id-idwr-mitigation-big-lost-river-ground-water-district']?.kind).toBe('mitigation_zone')
    expect(dataset.records.some(record => /American Falls Groundwater Management Area/i.test(record.title))).toBe(false)
  })
})
