import { describe, expect, it } from 'vitest'
import { dossierFromSpotRows, formatDossierSummary } from './dossierSummary'

describe('dossier summary', () => {
  it('formats owner, acres, rights, curtailment, and agency links', () => {
    const text = formatDossierSummary({
      title: "What's here",
      place: '43.73500, -113.36700',
      owner: 'Example Ranch LLC',
      acres: '160',
      manager: 'Private',
      rights: [{ id: '37-1234', priority: '1884-06-01', cfs: '2.4', af: '480' }],
      curtailment: 'Active. Junior to 1900-10-11.',
      disputes: ['Protest 2026-04'],
      flood: 'Zone X',
      soil: 'Power silt loam',
      elevation: '4,812 ft',
      links: [{ label: 'Official record', href: 'https://example.test/right' }],
    })
    expect(text).toContain("What's here")
    expect(text).toContain('Owner: Example Ranch LLC')
    expect(text).toContain('Acres: 160')
    expect(text).toContain('Surface manager: Private')
    expect(text).toContain('37-1234 · priority 1884-06-01 · 2.4 cfs · 480 AF')
    expect(text).toContain('Curtailment: Active. Junior to 1900-10-11.')
    expect(text).toContain('Disputes: Protest 2026-04')
    expect(text).toContain('Flood: Zone X')
    expect(text).toContain('Soils: Power silt loam')
    expect(text).toContain('Elevation: 4,812 ft')
    expect(text).toContain('Official record: https://example.test/right')
  })

  it('builds facts from What\'s here rows', () => {
    const facts = dossierFromSpotRows('43.61500, -116.20200', [
      { heading: 'Parcel', label: 'Example Ranch LLC', detail: 'Parcel 12 · 80 acres' },
      { heading: 'Land manager', label: 'Private', detail: 'Bureau of Land Management map' },
      { heading: 'Water', label: '63-100', detail: 'Source Creek' },
      { heading: 'Flood zone', label: 'Zone AE', detail: 'FLOODWAY' },
      { heading: 'Soils', label: 'Power silt loam', detail: 'Map unit 12' },
    ], { elevation: '2,700 ft', curtailment: 'No active curtailment at this point.' })
    const text = formatDossierSummary(facts)
    expect(facts.owner).toBe('Example Ranch LLC')
    expect(facts.acres).toBe('80')
    expect(facts.manager).toBe('Private')
    expect(text).toContain('Owner: Example Ranch LLC')
    expect(text).toContain('63-100')
    expect(text).toContain('Elevation: 2,700 ft')
  })

  it('omits empty fields', () => {
    expect(formatDossierSummary({ title: 'Record' })).toBe('Record')
  })
})
