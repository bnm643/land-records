import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  parseDroughtHtml,
  parseYakimaHtml,
  validateDataset,
} from '../scripts/collect-curtailment-wa.mjs'
import { CURTAILMENT_STATES, parseCurtailmentIndex } from './curtailment'

const DATA_PATH = 'public/data/curtailment-wa.json'
const MAX_BYTES = 2.5 * 1024 * 1024

describe('Washington curtailment parsers', () => {
  it('reads the 2026 statewide drought declaration dates', () => {
    const parsed = parseDroughtHtml(`
      <p>Washington declared drought on April 8, 2026.</p>
      <p>This order shall remain in effect through April 7, 2027.</p>
      <p>all watersheds in the State of Washington are hereby under a drought emergency.</p>
    `)
    expect(parsed.declared).toBe(true)
    expect(parsed.effectiveDate).toBe('2026-04-08')
    expect(parsed.throughDate).toBe('2027-04-07')
    expect(parsed.statewide).toBe(true)
  })

  it('reads the Yakima junior priority cutoff from the official basin page', () => {
    const parsed = parseYakimaHtml(`
      <p>Junior water rights (priority date newer than May 10, 1905)</p>
      <p>In this fourth consecutive drought year in the Yakima River Basin, surface water right holders are again facing periods where they must reduce or stop water use.</p>
    `)
    expect(parsed.juniorCutoff).toBe('1905-05-10')
    expect(parsed.droughtYear).toBe(true)
    expect(parsed.pageMentionsRestrictions).toBe(true)
  })
})

describe('curtailment-wa.json', () => {
  it('matches the shared curtailment schema and includes Washington records', () => {
    const dataset = JSON.parse(readFileSync(DATA_PATH, 'utf8'))
    expect(validateDataset(dataset)).toEqual([])
    expect(dataset.state).toBe('WA')
    expect(dataset.records.length).toBeGreaterThan(3)
    expect(dataset.records.some((record: { id: string }) => record.id === 'wa-ecology-drought-2026')).toBe(true)
    expect(dataset.records.some((record: { id: string }) => record.id.includes('yakima'))).toBe(true)
    expect(dataset.records.some((record: { id: string }) => record.id.includes('isf'))).toBe(true)
    expect(statSync(DATA_PATH).size).toBeLessThan(MAX_BYTES)
    const parsed = parseCurtailmentIndex(dataset)
    expect(parsed.length).toBe(dataset.records.length)
    expect(parsed.every(record => record.state === 'WA')).toBe(true)
    expect(CURTAILMENT_STATES).toContain('WA')
  })
})
