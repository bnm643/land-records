import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  KINDS,
  STATES,
  STATUSES,
  awrmBasinName,
  parseAwrmPage,
  simplifyGeometry,
  validateDataset,
} from '../scripts/collect-curtailment-nm.mjs'

const DATA_PATH = 'public/data/curtailment-nm.json'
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

describe('New Mexico curtailment parsers', () => {
  it('reads the official AWRM priority basin names from the agency page', () => {
    const html = `
      <h2>Priority Basins</h2>
      <ul>
        <li>Lower Pecos River Basin</li>
        <li>Lower Rio Grande Basin</li>
        <li>Middle Rio Grande Basin</li>
        <li>Nambe-Pojoaque-Tesuque Basin</li>
        <li>Rio Chama Basin</li>
        <li>Rio Gallinas Basin</li>
        <li>San Juan River Basin</li>
        <li>Upper Mimbres Basin</li>
      </ul>`
    expect(parseAwrmPage(html)).toEqual([
      'Lower Pecos River Basin',
      'Lower Rio Grande Basin',
      'Middle Rio Grande Basin',
      'Nambe-Pojoaque-Tesuque Basin',
      'Rio Chama Basin',
      'Rio Gallinas Basin',
      'San Juan River Basin',
      'Upper Mimbres Basin',
    ])
    expect(awrmBasinName('6', 'NPT')).toBe('Nambe-Pojoaque-Tesuque Basin')
    expect(awrmBasinName('4', 'Mimbres')).toBe('Upper Mimbres Basin')
  })

  it('simplifies polygons to closed WGS84 rings', () => {
    const geometry = simplifyGeometry({
      type: 'Polygon',
      coordinates: [[
        [-106.123456, 35.123456],
        [-106.123450, 35.200000],
        [-106.000000, 35.200000],
        [-106.000000, 35.123456],
        [-106.123456, 35.123456],
      ]],
    }, 0.0001)
    expect(geometry?.type).toBe('Polygon')
    const ring = (geometry as { coordinates: number[][][] }).coordinates[0]
    expect(ring[0]).toEqual(ring[ring.length - 1])
    expect(ring[0][0]).toBe(-106.12346)
  })
})

describe('curtailment-nm.json', () => {
  it('matches the shared New Mexico curtailment schema', () => {
    expect(validateDataset(dataset)).toEqual([])
    expect(dataset.version).toBe(1)
    expect(dataset.state).toBe('NM')
    expect(Date.parse(dataset.generatedAt)).not.toBeNaN()
    expect(dataset.sources.length).toBeGreaterThan(2)
    for (const source of dataset.sources) {
      expect(source.url).toMatch(/^https:\/\//)
    }
  })

  it('covers AWRM basins and critical management or closure areas', () => {
    expect(dataset.records.some(record => record.id.includes('awrm'))).toBe(true)
    expect(dataset.records.some(record => record.kind === 'priority_call')).toBe(true)
    expect(dataset.records.some(record => record.kind === 'critical_groundwater_area')).toBe(true)
    expect(dataset.records.some(record => /Estancia/i.test(record.basin) || /Estancia/i.test(record.title))).toBe(true)
    expect(dataset.records.filter(record => record.id.includes('awrm')).length).toBeGreaterThan(5)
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
      expect(record.centroid[0]).toBeGreaterThan(-109.2)
      expect(record.centroid[0]).toBeLessThan(-102.9)
      expect(record.centroid[1]).toBeGreaterThan(31.2)
      expect(record.centroid[1]).toBeLessThan(37.1)
      if (record.priorityCutoff) expect(record.priorityCutoff).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      if (record.effectiveDate) expect(record.effectiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
    expect(statSync(DATA_PATH).size).toBeLessThan(MAX_BYTES)
  })
})
