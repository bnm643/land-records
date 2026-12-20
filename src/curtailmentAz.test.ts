import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  AREA_NOTES,
  KINDS,
  STATES,
  STATUSES,
  areaKind,
  recordFromFeature,
  validateDataset,
} from '../scripts/collect-curtailment-az.mjs'

const DATA_PATH = 'public/data/curtailment-az.json'
const MAX_BYTES = 2.5 * 1024 * 1024

const dataset = JSON.parse(readFileSync(DATA_PATH, 'utf8')) as {
  version: number
  state: string
  generatedAt: string
  sources: Array<{ name: string; url: string }>
  records: Array<{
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
    effectiveDate: string | null
  }>
}

describe('Arizona AMA and INA parsing', () => {
  it('reads AMA and INA names from the published basin label', () => {
    expect(areaKind('PHOENIX AMA')).toBe('AMA')
    expect(areaKind('HARQUAHALA INA')).toBe('INA')
    expect(areaKind('GILA BEND')).toBe('')
    expect(AREA_NOTES.PHX.title).toContain('Phoenix')
    expect(AREA_NOTES.DOU.effectiveDate).toBe('2022-12-01')
    expect(AREA_NOTES.WIL.effectiveDate).toBe('2025-01-08')
    expect(AREA_NOTES.RAN.effectiveDate).toBe('2026-01-09')
  })

  it('builds a critical groundwater record from an official AMA polygon', () => {
    const record = recordFromFeature({
      properties: { BASIN_NAME: 'PHOENIX AMA', NAME_ABBR: 'PHX' },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [-112.4, 33.2],
          [-111.8, 33.2],
          [-111.8, 33.7],
          [-112.4, 33.7],
          [-112.4, 33.2],
        ]],
      },
    })
    expect(record).toMatchObject({
      id: 'az-adwr-ama-phx',
      state: 'AZ',
      basin: 'PHX',
      kind: 'critical_groundwater_area',
      status: 'active',
    })
    expect(record?.sourceUrl).toMatch(/^https:\/\//)
    expect(recordFromFeature({ properties: { NAME_ABBR: 'ZZZ' }, geometry: { type: 'Polygon', coordinates: [] } })).toBeNull()
  })
})

describe('curtailment-az.json', () => {
  it('matches the shared curtailment schema and covers every published AMA and INA', () => {
    expect(validateDataset(dataset)).toEqual([])
    expect(dataset.version).toBe(1)
    expect(dataset.state).toBe('AZ')
    expect(Date.parse(dataset.generatedAt)).not.toBeNaN()
    expect(dataset.records).toHaveLength(11)
    expect(dataset.records.every(record => record.state === 'AZ')).toBe(true)
    expect(dataset.records.every(record => KINDS.includes(record.kind))).toBe(true)
    expect(dataset.records.every(record => STATUSES.includes(record.status))).toBe(true)
    expect(dataset.records.some(record => record.id === 'az-adwr-ama-phx')).toBe(true)
    expect(dataset.records.some(record => record.id === 'az-adwr-ina-hua')).toBe(true)
    expect(dataset.records.some(record => record.id === 'az-adwr-ama-ran')).toBe(true)
    for (const record of dataset.records) {
      expect(STATES).toContain(record.state)
      expect(record.sourceUrl).toMatch(/^https:\/\//)
      expect(record.affectedSummary.length).toBeGreaterThan(40)
      expect(['Polygon', 'MultiPolygon']).toContain(record.geometry.type)
      expect(record.centroid[0]).toBeGreaterThan(-115)
      expect(record.centroid[0]).toBeLessThan(-109)
      expect(record.centroid[1]).toBeGreaterThan(31)
      expect(record.centroid[1]).toBeLessThan(37.1)
      if (record.effectiveDate) expect(record.effectiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
    expect(statSync(DATA_PATH).size).toBeLessThan(MAX_BYTES)
  })
})
