import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  KINDS,
  STATES,
  STATUSES,
  parseNvOrdersHtml,
  parseOwrdStatusHtml,
  parseUsDate,
  simplifyGeometry,
  validateDataset,
} from '../scripts/collect-curtailment-west.mjs'

const DATA_PATH = 'public/data/curtailment-west.json'
const MAX_BYTES = 2.5 * 1024 * 1024

interface CurtailmentRecord {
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

interface CurtailmentDataset {
  version: number
  state: string
  generatedAt: string
  sources: Array<{ name: string; url: string }>
  records: CurtailmentRecord[]
}

const dataset = JSON.parse(readFileSync(DATA_PATH, 'utf8')) as CurtailmentDataset

describe('western curtailment parsers', () => {
  it('reads the latest regulated OWRD watermaster rows and drops lifted calls', () => {
    const html = `
      <h2>Watermaster District 4 - Upper John Day Basin Status</h2>
      <table>
        <tr><th>Last Update</th><th>Area</th><th>Description</th><th>Status</th><th>Water use regulated off back to, and including, this priority date</th></tr>
        <tr><td>7/16/2026</td><td>Indian Creek near Prairie City, OR</td><td>Priority now @ 1865</td><td>Regulated/Monitoring</td><td>12/31/1865</td></tr>
        <tr><td>9/11/2026</td><td>Cottonwood Creek nr Monument, OR</td><td>Priority regulation is now lifted due to recent rains</td><td>Monitoring</td><td>9/9/2026</td></tr>
        <tr><td>6/24/2026</td><td>Indian Creek near Prairie City, OR</td><td>older row</td><td>Regulated/Monitoring</td><td>12/31/1874</td></tr>
      </table>`
    const parsed = parseOwrdStatusHtml(html, 4)
    expect(parsed.basin).toBe('Upper John Day Basin')
    expect(parsed.rows).toHaveLength(1)
    expect(parsed.rows[0].area).toBe('Indian Creek near Prairie City, OR')
    expect(parsed.rows[0].priority).toBe('12/31/1865')
    expect(parseUsDate(parsed.rows[0].priority)).toBe('1865-12-31')
  })

  it('returns no rows when OWRD reports no regulatory actions', () => {
    const parsed = parseOwrdStatusHtml('<h2>Watermaster District 2 - Status</h2><p>No Regulatory Actions Found</p>', 2)
    expect(parsed.rows).toEqual([])
  })

  it('reads Nevada State Engineer curtailment and CMA orders from the official list', () => {
    const html = `
      <table>
        <tr><th>Order Number</th><th>Order Date</th><th>Basin</th><th>Type</th></tr>
        <tr><td>1339</td><td>2025-05-04</td><td>099</td><td>Curtailment</td></tr>
        <tr><td>1332</td><td>2022-10-12</td><td>153</td><td>Critical Management Area</td></tr>
        <tr><td>1293A</td><td>2018-07-12</td><td>162</td><td>Relinquishment</td></tr>
        <tr><td>1344</td><td>2026-09-04</td><td>089</td><td>Measuring Devices</td></tr>
      </table>`
    const orders = parseNvOrdersHtml(html)
    expect(orders.map(order => order.order)).toEqual(['1339', '1332', '1293A', '1344'])
    expect(orders.filter(order => /curtailment|critical management area|relinquishment/i.test(order.type))).toHaveLength(3)
  })

  it('simplifies polygons to closed WGS84 rings', () => {
    const geometry = simplifyGeometry({
      type: 'Polygon',
      coordinates: [[
        [-117.123456, 43.123456],
        [-117.123450, 43.200000],
        [-117.000000, 43.200000],
        [-117.000000, 43.123456],
        [-117.123456, 43.123456],
      ]],
    }, 0.0001)
    expect(geometry?.type).toBe('Polygon')
    const ring = (geometry as { coordinates: number[][][] }).coordinates[0]
    expect(ring[0]).toEqual(ring[ring.length - 1])
    expect(ring[0][0]).toBe(-117.12346)
  })
})

describe('curtailment-west.json', () => {
  it('matches the shared western curtailment schema', () => {
    expect(validateDataset(dataset)).toEqual([])
    expect(dataset.version).toBe(1)
    expect(dataset.state).toBe('WEST')
    expect(Date.parse(dataset.generatedAt)).not.toBeNaN()
    expect(dataset.sources.length).toBeGreaterThan(4)
    for (const source of dataset.sources) {
      expect(source.url).toMatch(/^https:\/\//)
    }
  })

  it('covers all five western states with official agency records', () => {
    const byState = Object.fromEntries(STATES.map(state => [state, dataset.records.filter(record => record.state === state)]))
    expect(byState.OR.length).toBeGreaterThan(10)
    expect(byState.NV.length).toBeGreaterThan(3)
    expect(byState.UT.length).toBeGreaterThan(2)
    expect(byState.MT.length).toBeGreaterThan(20)
    expect(byState.WY.length).toBe(3)
    expect(dataset.records.some(record => record.id.includes('harney'))).toBe(true)
    expect(dataset.records.some(record => record.id.includes('butter'))).toBe(true)
    expect(dataset.records.some(record => record.basin.includes('Diamond Valley'))).toBe(true)
    expect(dataset.records.some(record => record.basin.includes('Pahrump'))).toBe(true)
    expect(dataset.records.some(record => record.id.includes('beryl'))).toBe(true)
    expect(dataset.records.some(record => record.id.includes('parowan'))).toBe(true)
    expect(dataset.records.some(record => record.id === 'wy-seo-control-la')).toBe(true)
  })

  it('keeps unique ids, allowed enums, official URLs, and compact geometry', () => {
    const ids = new Set<string>()
    for (const record of dataset.records) {
      expect(ids.has(record.id)).toBe(false)
      ids.add(record.id)
      expect(STATES).toContain(record.state)
      expect(KINDS).toContain(record.kind)
      expect(STATUSES).toContain(record.status)
      expect(record.sourceUrl).toMatch(/^https:\/\//)
      expect(record.affectedSummary.length).toBeGreaterThan(40)
      expect(['Point', 'Polygon', 'MultiPolygon']).toContain(record.geometry.type)
      expect(record.centroid).toHaveLength(2)
      expect(record.centroid[0]).toBeGreaterThan(-125)
      expect(record.centroid[0]).toBeLessThan(-104)
      expect(record.centroid[1]).toBeGreaterThan(35)
      expect(record.centroid[1]).toBeLessThan(49.5)
      if (record.priorityCutoff) expect(record.priorityCutoff).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      if (record.effectiveDate) expect(record.effectiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
    expect(statSync(DATA_PATH).size).toBeLessThan(MAX_BYTES)
  })
})
