import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { slopeLegendVisible } from './elevation'
import { applyGroupCheck, groupCheckDom, groupCheckState } from './groupToggle'
import { layerChecked } from './layerDefaults'
import { parseShare, serializeShare } from './share'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  groups: Array<{ id: string; title: string }>
  layers: Array<{ id: string; title: string; group?: string; defaultOn?: boolean }>
}

describe('imagery group checkbox', () => {
  it('starts unchecked when shaded terrain, slope, and hardiness are off', () => {
    const terrain = registry.layers.filter(item => item.group === 'terrain')
    expect(terrain.map(item => item.title)).toEqual(expect.arrayContaining([
      'Shaded terrain',
      'Slope',
      'Slope aspect',
      'Elevation contours',
      'Plant hardiness zones',
      'Slope angle shading',
      'USGS Topo overlay',
    ]))
    expect(registry.groups.find(group => group.id === 'terrain')?.title).toBe('Elevation')
    const checks = terrain.map(item => layerChecked(item.defaultOn === true, undefined, item.id))
    expect(checks.length).toBeGreaterThanOrEqual(7)
    expect(checks.every(on => on === false)).toBe(true)
    const box = { checked: true, indeterminate: false }
    applyGroupCheck(box, checks)
    expect(box).toEqual({ checked: false, indeterminate: false })
    expect(groupCheckState(checks)).toBe('off')
  })

  it('is mixed when only some overlays are on and on only when all are on', () => {
    const mixed = { checked: true, indeterminate: false }
    applyGroupCheck(mixed, [false, true, false])
    expect(mixed).toEqual({ checked: false, indeterminate: true })
    expect(groupCheckDom('mixed')).toEqual({ checked: false, indeterminate: true })
    const on = { checked: false, indeterminate: true }
    applyGroupCheck(on, [true, true, true])
    expect(on).toEqual({ checked: true, indeterminate: false })
  })

  it('shows the slope legend only while slope is on', () => {
    expect(slopeLegendVisible(false)).toBe(false)
    expect(slopeLegendVisible(true)).toBe(true)
  })
})

describe('overlay opacity in the share link', () => {
  it('round-trips percents and drops an empty list', () => {
    const hash = serializeShare({
      opacity: { 'usgs-slope': 20, 'usgs-hillshade': 140, 'bad id': 10 },
    })
    expect(parseShare(hash).opacity).toEqual({ 'usgs-hillshade': 100, 'usgs-slope': 20 })
    expect(parseShare('#op=usgs-slope:0,nope,usda-phzm:62').opacity).toEqual({
      'usda-phzm': 62,
      'usgs-slope': 0,
    })
    expect(serializeShare({ layers: ['usgs-slope'] })).not.toContain('op=')
    expect(parseShare(serializeShare({ opacity: {} })).opacity).toBeUndefined()
  })
})
