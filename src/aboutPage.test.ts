import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { aboutDocument, aboutPlainText, type AboutLayerRef } from './aboutPage'
import { MISSING_COUNTIES_NOTE } from './countyCoverage'

const layers = JSON.parse(readFileSync('public/data/layers.json', 'utf8')).layers as AboutLayerRef[]
const doc = aboutDocument(layers)
const text = aboutPlainText(doc)

describe('about reference copy', () => {
  it('opens with what the map is and one section per published data type', () => {
    expect(text).toContain('Open Land Records is a free viewer of public land, parcel, and water records')
    expect(doc.sections.map(section => section.title)).toEqual([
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
      'Conservation easements',
      'Land managers',
      'Hunting units',
      'Public access',
      'Sage-grouse habitat',
      'Winter range',
      'Streams, waterbodies, and canals',
      'Stream gauges',
      'Field overlays',
      'Flood zones',
      'Soils',
      'Township and section',
      'Elevation',
      'Estimated plant water use',
      'Names',
      'Published accounting',
    ])
    expect(text).toContain('where water is taken')
    expect(text).toContain('where water may be used')
    expect(text).toContain("The number is the state's basin or water-district code.")
    expect(text).toContain('priority date and priority year')
    expect(text).toContain('Tax Lots / Assessor starts off')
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

  it('states the MITNC-1.0 project license', () => {
    expect(text).toContain('MITNC-1.0 (MIT + NO CLAUDE)')
    expect(text).toContain('https://github.com/the-shop/mitnc')
    expect(text).toContain('/LICENSE')
  })
})
