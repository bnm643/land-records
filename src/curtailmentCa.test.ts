import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  KINDS,
  STATES,
  STATUSES,
  parseScottStatus,
  parseShastaStatus,
  simplifyGeometry,
  validateDataset,
} from '../scripts/collect-curtailment-ca.mjs'
import { parseCurtailmentIndex } from './curtailment'

const DATA_PATH = 'public/data/curtailment-ca.json'
const MAX_BYTES = 2.5 * 1024 * 1024

interface CurtailmentRecord {
  id: string
  state: string
  basin: string
  title: string
  kind: string
  status: string
  sourceUrl: string
  affectedSummary: string
  geometry: { type: string }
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

describe('California curtailment parsers', () => {
  it('reads the official Scott River curtailment status', () => {
    const parsed = parseScottStatus(`
      <p>Scott River Watershed: On July 2, 2026, the waterboard issued Addendum 1 to Order WR 2026-0008-DWR,
      conditionally suspending curtailments for groundwater rights in attachment A to the Order.</p>
      <p>Curtailments are still in effect for all water rights in the Scott River Watershed.</p>
    `)
    expect(parsed.active).toBe(true)
    expect(parsed.status).toBe('active')
    expect(parsed.summary).toContain('Scott River watershed')
    expect(parsed.mitigation).toContain('WR 2026-0008-DWR')
  })

  it('reads the official Shasta River suspension', () => {
    const parsed = parseShastaStatus(`
      <p>Shasta River Watershed Curtailment Status: On November 20, 2026, the State Waterboard issued
      Addendum 7 suspending all curtailments in the Shasta River watershed.</p>
      <p>large livestock diversions may be possible in the Shasta River watersheds as of November 20, 2026</p>
    `)
    expect(parsed.status).toBe('stayed')
    expect(parsed.summary).toContain('Addendum 7')
    expect(parsed.mitigation).toContain('November 20, 2026')
  })

  it('simplifies polygons to closed WGS84 rings', () => {
    const geometry = simplifyGeometry({
      type: 'Polygon',
      coordinates: [[
        [-122.123456, 41.123456],
        [-122.123450, 41.200000],
        [-122.000000, 41.200000],
        [-122.000000, 41.123456],
        [-122.123456, 41.123456],
      ]],
    }, 0.0001)
    expect(geometry?.type).toBe('Polygon')
    const ring = (geometry as { coordinates: number[][][] }).coordinates[0]
    expect(ring[0]).toEqual(ring[ring.length - 1])
    expect(ring[0][0]).toBe(-122.12346)
  })
})

describe('curtailment-ca.json', () => {
  it('matches the shared California curtailment schema', () => {
    expect(validateDataset(dataset)).toEqual([])
    expect(dataset.version).toBe(1)
    expect(dataset.state).toBe('CA')
    expect(Date.parse(dataset.generatedAt)).not.toBeNaN()
    expect(dataset.sources.length).toBeGreaterThan(3)
    for (const source of dataset.sources) {
      expect(source.url).toMatch(/^https:\/\//)
    }
  })

  it('covers critically overdrafted basins and watershed curtailments', () => {
    expect(dataset.records.some(record => record.id.startsWith('ca-dwr-cod-'))).toBe(true)
    expect(dataset.records.some(record => record.id === 'ca-swrcb-scott-curtailment')).toBe(true)
    expect(dataset.records.some(record => record.id === 'ca-swrcb-shasta-curtailment')).toBe(true)
    expect(dataset.records.filter(record => record.kind === 'critical_groundwater_area').length).toBeGreaterThan(15)
    const parsed = parseCurtailmentIndex(dataset)
    expect(parsed.length).toBe(dataset.records.length)
    expect(parsed.every(record => record.state === 'CA')).toBe(true)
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
      expect(record.centroid[0]).toBeLessThan(-114)
      expect(record.centroid[1]).toBeGreaterThan(32)
      expect(record.centroid[1]).toBeLessThan(42.1)
    }
    expect(statSync(DATA_PATH).size).toBeLessThan(MAX_BYTES)
  })
})
