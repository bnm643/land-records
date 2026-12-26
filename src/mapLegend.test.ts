import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { layerMenuTitle, mapLegendSections, sidebarNote, type LegendLayer } from './mapLegend'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as { layers: LegendLayer[] }

function byId(id: string): LegendLayer {
  const layer = registry.layers.find(item => item.id === id)
  if (!layer) throw new Error(`missing ${id}`)
  return layer
}

function section(id: string) {
  const found = mapLegendSections(registry.layers, new Set([id]))[0]
  if (!found) throw new Error(`no section for ${id}`)
  return found
}

describe('on-map legend', () => {
  it('lists only layers that are on, in registry order', () => {
    const sections = mapLegendSections(registry.layers, new Set(['id-pods', 'id-pou', 'blm-sma', 'id-wells']))
    expect(sections.map(item => item.id)).toEqual(['id-pou', 'id-pods', 'id-wells', 'blm-sma'])
    expect(sections.find(item => item.id === 'id-pou')?.entries.map(entry => entry.label)).toEqual(['Place of use'])
    expect(sections.find(item => item.id === 'id-pods')?.title).toBe('Points of diversion')
    expect(sections.find(item => item.id === 'id-pods')?.entries.map(entry => entry.label)).toEqual([
      'Surface diversion',
      'Groundwater diversion (well)',
    ])
  })

  it('builds the land manager key when that imagery is on', () => {
    const land = section('blm-sma')
    expect(land.title).toBe('Land manager')
    expect(land.single).toBe(false)
    expect(land.entries.map(entry => entry.label)).toEqual([
      'Bureau of Land Management',
      'U.S. Forest Service',
      'State',
      'Private',
    ])
    expect(land.notes).toEqual(['Bureau of Land Management'])
    expect(land.entries.map(entry => entry.swatch.color)).toEqual(['#fee67a', '#cceac6', '#b3e3ef', '#ffffff'])
  })

  it('uses one public-land heading and the same entries in every state', () => {
    const ids = ['id-public-land', 'co-public-land', 'mt-public-land', 'ut-public-land', 'wy-public-land', 'or-public-land', 'nv-public-land', 'az-public-land', 'nm-public-land']
    const labels = ids.map(id => section(id).entries.map(entry => entry.label))
    expect(new Set(labels.map(item => item.join('|'))).size).toBe(1)
    for (const id of ids) {
      expect(section(id).title).toBe('Public land')
      expect(layerMenuTitle(byId(id))).toBe('Public land')
    }
    expect(labels[0]).toContain('Bureau of Land Management')
    expect(labels[0]).toContain('Forest Service')
  })

  it('names each state water boundary and keeps one outline', () => {
    const ids = ['id-basins', 'co-districts', 'ut-areas', 'mt-basins', 'or-basins', 'nv-basins', 'az-basins', 'wa-basins', 'nm-basins', 'ca-basins']
    const sections = ids.map(id => section(id))
    expect(sections.map(item => item.entries[0].label)).toEqual([
      'Administrative basin',
      'Water district',
      'Water right area',
      'Administrative basin',
      'Administrative basin',
      'Administrative basin',
      'Administrative basin',
      'Water resource inventory area',
      'Declared underground water basin',
      'Hydrologic region',
    ])
    expect(new Set(sections.map(item => item.entries[0].swatch.color)).size).toBe(1)
    expect(sections.every(item => item.entries[0].swatch.shape === 'outline')).toBe(true)
  })

  it('keeps each state hunting category and one outline color', () => {
    const ids = ['id-gmu', 'co-gmu', 'mt-hunt', 'ut-gmu', 'or-wmu', 'nv-hunt', 'wy-elk', 'az-gmu', 'wa-gmu', 'nm-gmu', 'ca-deer']
    const sections = ids.map(id => section(id))
    expect(sections.map(item => item.entries[0].label)).toEqual([
      'Game management unit',
      'Game management unit',
      'Hunting district',
      'Mule deer unit',
      'Wildlife management unit',
      'Hunt unit',
      'Elk hunt area',
      'Game management unit',
      'Game management unit',
      'Game management unit',
      'Deer hunt zone',
    ])
    expect(new Set(sections.map(item => item.entries[0].swatch.color)).size).toBe(1)
    expect(sections.every(item => item.entries[0].swatch.shape === 'outline')).toBe(true)
    expect(layerMenuTitle(byId('mt-hunt'))).toBe('Hunting districts')
    expect(layerMenuTitle(byId('ut-gmu'))).toBe('Mule deer units')
    expect(layerMenuTitle(byId('pa-game-lands'))).toBe('State Game Lands')
    expect(layerMenuTitle(byId('pa-state-forests'))).toBe('State forests')
    expect(layerMenuTitle(byId('ma-open-space'))).toBe('Open space')
  })

  it('keeps one legend entry and one color for each access program', () => {
    expect(section('id-access').entries[0].label).toBe('Access Yes!')
    expect(section('co-trust').entries[0].label).toBe('State trust land access')
    expect(section('co-walkin').entries[0].label).toBe('Walk-in access')
    expect(section('mt-block').entries[0].label).toBe('Block Management')
    expect(section('mt-fas').entries[0].label).toBe('Fishing access site')
    expect(section('or-access').entries[0].label).toBe('Access and Habitat')
    expect(section('or-wildlife').entries[0].label).toBe('Wildlife area')
    expect(section('wy-walkin').entries[0].label).toBe('Walk-in hunting')
    expect(section('wy-hma').entries[0].label).toBe('Hunter management area')
    expect(section('wy-paa').entries[0].label).toBe('Public access area')
    expect(section('wy-wif').entries[0].label).toBe('Walk-in fishing')
    expect(section('nv-wma').entries[0].label).toBe('Wildlife management area')
    expect(section('ut-wma').entries[0].label).toBe('Wildlife management area')
    expect(section('az-wma').entries[0].label).toBe('Wildlife area')
    expect(section('az-trust').entries[0].label).toBe('State Trust Land')
    expect(section('id-fish').entries[0].label).toBe('Fishing and boating access')
    expect(section('blm-access').entries[0].label).toBe('Public access easement')
    expect(section('wa-access').entries[0].label).toBe('Private lands hunting access')
    expect(section('wa-wla').entries[0].label).toBe('WDFW managed land')
    expect(section('wa-dnr').entries[0].label).toBe('DNR managed land')
    const off = mapLegendSections(registry.layers, new Set())
    expect(off.some(item => item.id === 'nv-wma')).toBe(false)
    const colors = [
      'id-access', 'co-trust', 'co-walkin', 'mt-block', 'mt-fas', 'or-access', 'or-wildlife',
      'wy-walkin', 'wy-hma', 'wy-paa', 'wy-wif', 'nv-wma', 'ut-wma', 'id-fish', 'blm-access',
      'az-wma', 'az-trust',
    ].map(id => section(id).entries[0].swatch.color)
    expect(new Set(colors).size).toBe(colors.length)
  })

  it('uses the species name for winter range and the same color in each state', () => {
    for (const species of ['mule-deer', 'elk', 'pronghorn', 'moose']) {
      const ids = [`co-winter-${species}`, `mt-winter-${species}`, `ut-winter-${species}`]
      const sections = ids.map(id => section(id))
      expect(new Set(sections.map(item => item.entries[0].label)).size).toBe(1)
      expect(new Set(sections.map(item => item.entries[0].swatch.color)).size).toBe(1)
      expect(sections[0].entries[0].label).toMatch(/winter range/i)
    }
    expect(registry.layers.some(layer => layer.id.startsWith('id-winter'))).toBe(false)
  })

  it('keeps Idaho important sage-grouse habitat and omits it where a state does not publish it', () => {
    expect(section('id-sage-grouse').entries.map(entry => entry.label)).toEqual([
      'Priority habitat',
      'General habitat',
      'Important habitat',
    ])
    for (const id of ['co-sage-grouse', 'mt-sage-grouse', 'ut-sage-grouse']) {
      expect(section(id).entries.map(entry => entry.label)).toEqual(['Priority habitat', 'General habitat'])
      expect(section(id).title).toBe('Sage-grouse habitat')
    }
  })

  it('shares well, grazing, and easement labels', () => {
    for (const id of ['id-wells', 'co-wells', 'ut-wells', 'mt-wells', 'wy-wells', 'or-wells', 'nv-wells', 'az-wells', 'wa-wells', 'nm-wells']) {
      expect(layerMenuTitle(byId(id))).toBe('Domestic wells')
      expect(section(id).entries[0].label).toBe('Domestic well')
      expect(section(id).entries[0].swatch.color).toBe('#8e44ad')
    }
    for (const id of ['id-grazing', 'co-grazing', 'mt-grazing', 'ut-grazing', 'wy-grazing', 'or-grazing', 'nv-grazing', 'az-grazing', 'wa-grazing']) {
      expect(layerMenuTitle(byId(id))).toBe('Grazing allotments')
    }
    for (const id of ['id-easements', 'co-easements', 'mt-easements', 'ut-easements', 'wy-easements', 'or-easements', 'nv-easements', 'az-easements', 'wa-easements']) {
      expect(layerMenuTitle(byId(id))).toBe('Conservation easements')
    }
  })

  it('leaves definitions out of the legend and out of the sidebar', () => {
    const pou = section('id-pou')
    expect(pou.notes).toEqual([])
    expect(JSON.stringify(pou)).not.toContain('water right is allowed')
    expect(sidebarNote(byId('id-pou'))).toBe('')
    expect(sidebarNote(byId('id-pods'))).toBe('')
    expect(sidebarNote(byId('id-public-land'))).toBe('')
    expect(sidebarNote(byId('id-easements'))).toBe('')
    expect(sidebarNote(byId('nfhl-flood'))).toBe('')
    expect(sidebarNote(byId('ssurgo-soils'))).toBe('')
    expect(sidebarNote(byId('usgs-hillshade'))).toBe('')
    expect(section('usgs-aspect').title).toBe('Slope aspect')
    expect(section('usgs-aspect').columns).toBe(2)
    expect(section('usgs-aspect').entries.map(entry => entry.label)).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'])
    expect(section('usgs-contours').title).toBe('Elevation contours')
    expect(section('usgs-contours').entries.map(entry => entry.label)).toEqual(['Contour'])
    expect(sidebarNote(byId('id-sage-grouse'))).toBe('')
    expect(sidebarNote(byId('co-winter-elk'))).toBe('')
    expect(sidebarNote(byId('id-access'))).toBe('')
    expect(sidebarNote(byId('co-trust'))).toBe('')
    expect(sidebarNote(byId('mt-block'))).toBe('')
    expect(sidebarNote(byId('usda-phzm'))).toBe('')
    const canals = section('nhd-canals')
    expect(canals.notes).toEqual([])
    expect(canals.entries.map(entry => entry.label)).toEqual(['Canal or ditch', 'Pipeline'])
    expect(sidebarNote(byId('nhd-canals'))).toBe('Appears from zoom 11. Names appear as you zoom in.')
    expect(sidebarNote(byId('nhd-canals'))).not.toMatch(/pipeline/i)
    expect(sidebarNote(byId('usgs-gauges'))).toBe('In this view, from about zoom 7.')
    expect(sidebarNote(byId('id-gmu'))).toBe('The number shows as you zoom in.')
    expect(sidebarNote(byId('or-wmu'))).toBe('The number shows as you zoom in.')
    expect(section('wy-springs').title).toBe('Spring permits')
    expect(section('wy-springs').title).not.toBe('Points of diversion')
  })

  it('keys open court cases and filed protests, and leaves protest windows off the marks', () => {
    const disputes = section('water-disputes')
    expect(disputes.title).toBe('Disputes')
    expect(disputes.entries.map(entry => entry.label)).toEqual(['Open Water Court case', 'Filed protest'])
    expect(disputes.entries.map(entry => entry.swatch.color)).toEqual(['#b45309', '#9f1239'])
    expect(disputes.notes).toEqual(['Open court cases and filed protests. Protest windows stay on the notice.'])
    expect(sidebarNote(byId('water-disputes'))).toBe('Appears from zoom 6.')
    expect(byId('water-disputes').defaultOn).toBe(false)
  })

  it('keys curtailment orders, priority calls, and groundwater zones', () => {
    const curtailment = section('water-curtailment')
    expect(curtailment.title).toBe('Curtailment & Calls')
    expect(curtailment.entries.map(entry => entry.label)).toEqual([
      'Curtailment order',
      'Priority call',
      'Mitigation zone',
      'Critical groundwater area',
    ])
    expect(curtailment.entries.map(entry => entry.swatch.color)).toEqual(['#b91c1c', '#d97706', '#0f766e', '#1d4ed8'])
    expect(curtailment.notes).toEqual([])
    expect(sidebarNote(byId('water-curtailment'))).toBe('')
    expect(byId('water-curtailment').defaultOn).toBe(false)
  })

  it('lists Sage-grouse habitat once when two states publish the same key', () => {
    const sections = mapLegendSections(registry.layers, new Set(['co-sage-grouse', 'mt-sage-grouse', 'ut-sage-grouse']))
    expect(sections.filter(item => item.title === 'Sage-grouse habitat')).toHaveLength(1)
    expect(sections.find(item => item.title === 'Sage-grouse habitat')?.entries.map(entry => entry.label)).toEqual([
      'Priority habitat',
      'General habitat',
    ])
  })

  it('lists a Key layer even when it has no swatches, and hides an empty selection', () => {
    const plss = mapLegendSections(registry.layers, new Set(['plss-grid']))
    expect(plss).toHaveLength(1)
    expect(plss[0]?.title).toBeTruthy()
    expect(plss[0]?.entries).toEqual([])
    expect(mapLegendSections(registry.layers, new Set())).toEqual([])
  })
})
