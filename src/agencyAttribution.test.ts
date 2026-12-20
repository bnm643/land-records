import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  agenciesForState,
  recordAgencyAttribution,
  scopeAttribution,
  stateAgencyLine,
} from './agencyAttribution'

const states = JSON.parse(readFileSync('public/data/states.json', 'utf8')).states as Array<{
  id: string
  name: string
  agency: string
}>
const layers = JSON.parse(readFileSync('public/data/layers.json', 'utf8')).layers as Array<{
  id: string
  state?: string
  attribution?: string
  ready?: boolean
}>

const montana = states.find(state => state.id === 'MT')!
const curtailment = layers.find(layer => layer.id === 'water-curtailment')!

describe('agency attribution', () => {
  it('keeps the full multi-state curtailment list out of a Montana citation', () => {
    expect(curtailment.attribution).toContain('Idaho Department of Water Resources')
    expect(curtailment.attribution).toContain('California Department of Water Resources')
    expect(scopeAttribution(curtailment.attribution || '', montana)).toBe(
      'Montana Department of Natural Resources and Conservation',
    )
    expect(recordAgencyAttribution(curtailment, 'MT', states)).toBe(
      'Montana Department of Natural Resources and Conservation',
    )
    expect(recordAgencyAttribution(curtailment, 'MT', states)).not.toContain('Idaho Department of Water Resources')
    expect(recordAgencyAttribution(curtailment, 'MT', states)).not.toContain('Colorado Division of Water Resources')
  })

  it('lists only the selected state’s water agencies for What’s here', () => {
    const line = stateAgencyLine('MT', states, layers)
    expect(line).toContain('Montana Department of Natural Resources and Conservation')
    expect(line).toContain('Montana Bureau of Mines and Geology')
    expect(line).not.toContain('Idaho Department of Water Resources')
    expect(line).not.toContain('Utah Division of Water Rights')
    expect(line).not.toContain('California State Water Resources Control Board')
    expect(agenciesForState('ID', states, layers)).toEqual([
      'Idaho Department of Water Resources',
      'Idaho water adjudications',
    ])
    expect(agenciesForState('CA', states, layers)).toEqual([
      'California State Water Resources Control Board',
      'California Department of Water Resources',
    ])
  })

  it('keeps a single-state water record on that state’s catalog agency', () => {
    const pods = layers.find(layer => layer.id === 'mt-pods')!
    expect(recordAgencyAttribution(pods, 'MT', states)).toBe(
      'Montana Department of Natural Resources and Conservation',
    )
  })
})
