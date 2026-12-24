import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { aboutDocument, aboutPlainText, type AboutInput, type AboutLayerRef } from './aboutPage'
import { MISSING_COUNTIES_NOTE } from './countyCoverage'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as AboutInput & { layers: AboutLayerRef[] }
const states = JSON.parse(readFileSync('public/data/states.json', 'utf8')).states as AboutInput['states']
const disputes = JSON.parse(readFileSync('public/data/disputes.json', 'utf8')) as {
  sources?: Array<{ title?: string; url?: string }>
  records?: Array<{ state?: string }>
}
const input: AboutInput = {
  layers: registry.layers,
  states,
  groups: registry.groups,
  namePolicy: registry.namePolicy,
  disputeSources: (disputes.sources || [])
    .filter(source => source.title && source.url)
    .map(source => ({ title: String(source.title), url: String(source.url) })),
}
const layers = registry.layers
const doc = aboutDocument(input)
const text = aboutPlainText(doc)

describe('about reference copy', () => {
  it('opens with what the map is and one section per published data type', () => {
    expect(text).toContain('Open Land Records is a free viewer of public land, parcel, and water records')
    expect(doc.sections.map(section => section.title)).toEqual([
      'Published layers',
      'Map styles',
      'Points of diversion',
      'Places of use',
      'Wells',
      'Administrative areas',
      'Disputes',
      'Curtailment and calls',
      'Transfers and filings',
      'Tax lots and assessor',
      'Parcels',
      'Public land',
      'Grazing allotments',
      'State trust leases',
      'Conservation easements',
      'Land managers',
      'Hunting units',
      'Public access',
      'Sage-grouse habitat',
      'Wildlife and field access',
      'Winter range',
      'Streams, waterbodies, and canals',
      'Stream gauges',
      'Infrastructure and utilities',
      'Natural resources',
      'Zoning',
      'Field overlays',
      'Flood zones',
      'Dams',
      'EPA environmental sites',
      'Federal incentive tracts',
      'Soils',
      'Township and section',
      'Weather',
      'Elevation',
      'Estimated plant water use',
      'Names',
      'Published accounting',
    ])
    expect(text).toContain('A click can request the map-unit name, capability class, and NCCPI')
    expect(text).toContain('where water is taken')
    expect(text).toContain('where water may be used')
    expect(text).toContain("The number is the state's basin or water-district code.")
    expect(text).toContain('priority date and priority year')
    expect(text).toContain('Tax Lots / Assessor starts off')
    expect(text).toContain('A first load turns no data layers on, and every sidebar group starts collapsed.')
    expect(text).toContain('The layer starts off. Turn it on, or pick Water & Curtailment.')
    const inventory = (doc.sections.find(section => section.title === 'Published layers')?.paragraphs || []).join('\n')
    expect(inventory).toContain('Hunting & Wildlife:')
    expect(inventory).toContain('Sage-grouse habitat')
    expect(inventory).toContain('winter range')
    expect(inventory).not.toContain('Hunting & access:')
    expect(inventory).not.toMatch(/^Sage-grouse habitat:/m)
    expect(inventory).not.toMatch(/^Winter range:/m)
  })

  it('states the Idaho winter-range gap and the Idaho-only transfer feed', () => {
    expect(text).toContain('Idaho winter range is absent')
    expect(text).toContain('signed-in agency users')
    expect(text).toContain('Transfer applications are listed for Idaho')
    expect(text).toContain('Colorado decreed-right transfers are absent')
    expect(text).toContain('Montana transfers are absent')
    expect(text).toContain('Utah filings are absent')
  })

  it('lists every registry dataset link and the map-style services', () => {
    const hrefs = new Set(doc.sources.map(source => source.href))
    for (const layer of layers) {
      if (layer.ready === false) continue
      const href = layer.sourceUrl || ''
      if (!href.startsWith('https://') || href.includes('{')) continue
      expect(hrefs.has(href), layer.id).toBe(true)
    }
    expect(hrefs.has('https://gis.blm.gov/natl/rest/services/lands/BLM_Natl_SMA_Cached_with_PriUnk/MapServer')).toBe(true)
    expect(hrefs.has('https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer')).toBe(true)
    expect(hrefs.has('https://openet-api.org/raster/timeseries/polygon')).toBe(true)
    expect(hrefs.has('https://research.idwr.idaho.gov/apps/waterrights/querynewtransfers/Home/DownloadExcel')).toBe(true)
    expect(hrefs.has('https://idwr.idaho.gov/legal-matters/curtailments/')).toBe(true)
    expect(hrefs.has('https://dwr.state.co.us/Tools/AdministrativeCalls')).toBe(true)
    expect(doc.sources.some(source => source.href === 'https://idwr.idaho.gov/legal-matters/curtailments/' && source.publisher === 'Idaho Department of Water Resources' && source.dataset === 'Curtailment notices and orders')).toBe(true)
    expect(text).toContain('Curtailment and call marks')
    expect(text).toContain(layers.find(layer => layer.id === 'water-curtailment')?.attribution || '')
    expect(doc.sources.every(source => source.publisher && source.dataset && source.href.startsWith('https://'))).toBe(true)
  })

  it('stays free of contrast framing, questions, and maintainer identity', () => {
    expect(text).not.toMatch(/it'?s not/i)
    expect(text).not.toMatch(/\bnot (a|an|the|every)\b/i)
    expect(text).not.toMatch(/rather than|instead of/i)
    expect(text).toContain(MISSING_COUNTIES_NOTE)
    expect(text.replaceAll(MISSING_COUNTIES_NOTE, '')).not.toMatch(/\?/)
    expect(text).not.toMatch(/\bbnm\b/i)
    expect(text).not.toMatch(/\/home\//)
  })

  it('stays in sync with the live registry, including Idaho disputes and every active state and layer', () => {
    const disputesSection = doc.sections.find(section => section.title === 'Disputes')
    const disputeText = (disputesSection?.paragraphs || []).join(' ')
    expect(disputeText).toContain('Idaho')
    expect(disputeText).toContain('Montana')
    expect(disputeText).toContain('Nevada')
    const disputeLayer = layers.find(layer => layer.id === 'water-disputes')
    for (const id of (disputeLayer?.state || '').split(',').map(part => part.trim()).filter(Boolean)) {
      const name = (states || []).find(state => state.id === id)?.name || id
      expect(disputeText, id).toContain(name)
    }
    const liveDisputeStates = [...new Set((disputes.records || []).map(record => record.state).filter(Boolean))]
    expect(liveDisputeStates).toContain('ID')
    for (const id of liveDisputeStates) {
      const name = (states || []).find(state => state.id === id)?.name || id
      expect(disputeText, `dispute record ${id}`).toContain(name)
    }
    for (const state of states || []) {
      if (state.ready === false) continue
      expect(text, state.id).toContain(state.name)
    }
    for (const layer of layers) {
      if (layer.ready === false) continue
      expect(text, layer.id).toContain(layer.title)
    }
    const curtailment = layers.find(layer => layer.id === 'water-curtailment')
    const curtailmentText = (doc.sections.find(section => section.title === 'Curtailment and calls')?.paragraphs || []).join(' ')
    for (const id of (curtailment?.state || '').split(',').map(part => part.trim()).filter(Boolean)) {
      const name = (states || []).find(state => state.id === id)?.name || id
      expect(curtailmentText, id).toContain(name)
    }
    expect(text).toContain('Parcels are published for')
    expect(text).toContain('Colorado')
  })

  it('states the MITNC-1.0 project license', () => {
    expect(text).toContain('MITNC-1.0 (MIT + NO CLAUDE)')
    expect(text).toContain('https://github.com/the-shop/mitnc')
    expect(text).toContain('/LICENSE')
  })
})
