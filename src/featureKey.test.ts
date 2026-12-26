import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { featureKey, featureKeyFromRegistry, type KeyLayer } from './featureKey'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as { layers: KeyLayer[] }

function layer(id: string): KeyLayer {
  const found = registry.layers.find(item => item.id === id)
  if (!found) throw new Error(`missing ${id}`)
  return found
}

describe('clicked polygon color key', () => {
  it('labels purple priority sage-grouse habitat from the map key', () => {
    const key = featureKey(layer('mt-sage-grouse'), { cls: 'phma', label: 'Priority habitat' })
    expect(key?.color).toBe('#6d28d9')
    expect(key?.label).toBe('Sage-grouse habitat — Priority habitat')
    expect(featureKey(layer('co-sage-grouse'), { cls: 'ghma' })?.color).toBe('#3f6212')
  })

  it('labels public land managers with the drawn fill color', () => {
    const forest = featureKey(layer('mt-public-land'), { mgr: 'USFS', mname: 'Forest Service' })
    expect(forest?.color).toBe('#2f6f4e')
    expect(forest?.label).toBe('Forest Service')
    const blm = featureKey(layer('co-public-land'), { mgr: 'BLM' })
    expect(blm?.color).toBe('#c4a35a')
    expect(blm?.label).toBe('Bureau of Land Management')
  })

  it('labels water rights, grazing, flood, fire, and critical habitat', () => {
    expect(featureKey(layer('mt-pou'), { wr: '41B 123' })?.label).toBe('Place of use')
    expect(featureKey(layer('mt-pou'), { wr: '41B 123' })?.color).toBe('#6fcf8a')
    expect(featureKey(layer('mt-grazing'), { name: 'Home Allotment' })?.color).toBe('#d97706')
    expect(featureKey(layer('mt-grazing'), { name: 'Home Allotment' })?.label).toBe('Montana grazing allotments — Home Allotment')
    expect(featureKey(layer('nfhl-flood'), { zone: 'AE' })?.color).toBe('#38bdf8')
    expect(featureKey(layer('nfhl-flood'), { zone: 'AE' })?.label).toBe('Flood zones — Zone AE')
    expect(featureKey(layer('usfws-critical-habitat'), { name: 'Bull Trout' })?.label).toBe('Critical habitat — Bull Trout')
    const recent = featureKey(layer('nifc-fires'), { FIRE_YEAR_INT: new Date().getFullYear() })
    expect(recent?.color).toBe('#ea580c')
    expect(recent?.label).toBe('Wildfire burn scars — Burned this year or last year')
  })

  it('reads the same swatch from the registry by layer id', () => {
    const key = featureKeyFromRegistry(registry.layers, 'mt-hunt', { unit: '301' })
    expect(key?.color).toBe('#9a3412')
    expect(key?.label).toBe('Hunting districts — Unit 301')
  })

  it('shows the actual hunt unit instead of repeating the program name', () => {
    expect(featureKey(layer('id-gmu'), { unit: '50', label: '50', program: 'Game management unit' })?.label)
      .toBe('Game management units — Unit 50')
    expect(featureKey(layer('co-gmu'), { unit: '44', name: 'Eagle' })?.label)
      .toBe('Game management units — Unit 44 · Eagle')
    expect(featureKey(layer('id-gmu'), { program: 'Game management unit' })?.label)
      .toBe('Game management units')
  })

  it('paints the clicked EPA ECHO facility with its red, orange, or green pin color', () => {
    const echo = layer('epa-echo')
    const snc = featureKey(echo, {
      name: 'AMERICAN ROCKY MOUNTAINEER 36 ST YARD',
      violation: 'snc',
      snc: 'Y',
      compliance: 'Significant Violation',
    })
    expect(snc?.color).toBe('#b91c1c')
    expect(snc?.label).toBe('ECHO facility with significant violation — AMERICAN ROCKY MOUNTAINEER 36 ST YARD')
    const nc = featureKey(echo, {
      name: 'DENVER INDUSTRIAL SALES & SERVICES CO',
      violation: 'nc',
      snc: 'N',
      compliance: 'Violation Identified',
      quartersNc: '12',
    })
    expect(nc?.color).toBe('#d97706')
    expect(nc?.label).toBe('ECHO facility with recent noncompliance — DENVER INDUSTRIAL SALES & SERVICES CO')
    const clean = featureKey(echo, {
      name: 'EXHIBITS INC.',
      violation: 'clean',
      snc: 'N',
      compliance: 'No Violation Identified',
      quartersNc: '0',
    })
    expect(clean?.color).toBe('#0f766e')
    expect(clean?.label).toBe('ECHO facility in compliance — EXHIBITS INC.')
    expect(featureKey(echo, {
      FAC_CURR_SNC_FLG: 'N',
      FAC_CURR_COMPLIANCE_STATUS: 'No Violation Identified',
      FAC_QTRS_IN_NC: 0,
      FAC_NAME: 'EXHIBITS INC.',
    })?.color).toBe('#0f766e')
  })

  it('names the SSURGO map unit instead of the generic soil legend label', () => {
    expect(featureKey(layer('ssurgo-soils'), {
      muname: 'Beaverell loam, 0 to 2 percent slopes',
      mukey: '155467',
      capability: '6s',
      nccpi: 0.139,
    })?.label).toBe('Soils — Beaverell loam, 0 to 2 percent slopes · 6s · NCCPI 0.139')
    expect(featureKey(layer('ssurgo-soils'), { mukey: '155467' })?.label).toBe('Soils — Map unit 155467')
  })
})
