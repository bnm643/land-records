import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  TRUST_LEASE_LAYER_ID,
  isTrustLeaseLayer,
  trustLeaseDetailRows,
  trustLeaseOfficialHref,
  trustLeaseSpotLabel,
} from './trustLeases'

const dataDir = new URL('../public/data/trust-leases/', import.meta.url)
const geojson = JSON.parse(readFileSync(new URL('trust_land_leases.geojson', dataDir), 'utf8')) as {
  features: Array<{ geometry: unknown; properties: Record<string, string | number> }>
}

function row(rows: Array<{ label: string; value: string }>, label: string) {
  return rows.find(item => item.label === label)?.value
}

describe('trust lease details', () => {
  it('shows a Montana agreement as an open bid', () => {
    const rows = trustLeaseDetailRows({
      state: 'MT', county: 'Beaverhead', lease_id: 'AG-1030', status: 'open_for_bid', acres_total: '640', acres_grazing: '640',
      acres_ag: '0', aums: '154', bid_deadline: '2027-01-28', expiration_year: '2027', plss_legal: 'T15S R10W Sec 16 ALL',
      geometry_precision: 'state_trust_parcels_in_section', fetched_at_utc: '2026-12-21T18:31:14Z',
    })
    expect(row(rows, 'State')).toBe('Montana')
    expect(row(rows, 'Agreement number')).toBe('AG-1030')
    expect(row(rows, 'Status')).toBe('Open for bid')
    expect(row(rows, 'Acres')).toBe('640')
    expect(row(rows, 'Grazing acres')).toBeUndefined()
    expect(row(rows, 'Agricultural acres')).toBeUndefined()
    expect(row(rows, 'AUMs')).toBe('154')
    expect(row(rows, 'Bid deadline')).toBe('Jan 28, 2027')
    expect(row(rows, 'Lease expires')).toBe('2027')
    expect(row(rows, 'Posted by')).toBe('Montana DNRC Trust Land Management')
  })

  it('shows Nebraska rental and buyout in dollars', () => {
    const rows = trustLeaseDetailRows({
      state: 'NE', county: 'Antelope', lease_id: '112023', status: 'auctioned', acres_total: '80', expiration_date: '2026-12-31',
      auction_date: '2026-11-05', min_bid_or_rental: '19940.5', improvement_buyout: '630', geometry_precision: 'whole_section',
    })
    expect(row(rows, 'Lease number')).toBe('112023')
    expect(row(rows, 'Annual rental (sale ad)')).toBe('$19,940.50')
    expect(row(rows, 'Improvement buyout')).toBe('$630')
    expect(row(rows, 'Auction date')).toBe('Nov 5, 2026')
    expect(row(rows, 'Lease expires')).toBe('Dec 31, 2026')
    expect(row(rows, 'Outline')).toBe('Whole section, not the leased part')
  })

  it('leaves out missing values and never reads a name field', () => {
    const rows = trustLeaseDetailRows({ state: 'UT', lease_id: 'GP20623-26', status: 'past', lessee: 'Someone', permittee: 'Someone Else' })
    expect(rows.map(item => item.label)).toEqual(['State', 'Permit number', 'Status', 'Posted by'])
    expect(JSON.stringify(rows)).not.toContain('Someone')
  })

  it('links only to state agency pages over https', () => {
    expect(trustLeaseOfficialHref({ source_url: 'https://belf.nebraska.gov/leaseexp/antelope/antelopeexp.html' })).toContain('belf.nebraska.gov')
    expect(trustLeaseOfficialHref({ source_url: 'https://dnrc.mt.gov/TrustLand/x.pdf' })).toContain('dnrc.mt.gov')
    expect(trustLeaseOfficialHref({ source_url: 'https://gis.trustlands.utah.gov/applications/Grazing_Renewals/26GPRenewals.html' })).toContain('trustlands.utah.gov')
    expect(trustLeaseOfficialHref({ source_url: 'http://dnrc.mt.gov/x' })).toBe('')
    expect(trustLeaseOfficialHref({ source_url: 'https://evil.example/mt.gov' })).toBe('')
    expect(trustLeaseOfficialHref({})).toBe('')
  })

  it('labels the inspect list entry', () => {
    expect(trustLeaseSpotLabel({ state: 'MT', lease_id: 'AG-1', status: 'open_for_bid' }, 'State Trust Leases'))
      .toEqual({ label: 'Agreement AG-1', detail: 'Montana · Open for bid' })
    expect(isTrustLeaseLayer(TRUST_LEASE_LAYER_ID)).toBe(true)
    expect(isTrustLeaseLayer('mt-grazing')).toBe(false)
  })
})

describe('published trust lease data', () => {
  it('holds Montana, Nebraska, and Utah only', () => {
    const states = new Set(geojson.features.map(feature => feature.properties.state))
    expect([...states].sort()).toEqual(['MT', 'NE', 'UT'])
    expect(geojson.features.length).toBeGreaterThan(1500)
    expect(geojson.features.every(feature => feature.geometry)).toBe(true)
    const meta = JSON.parse(readFileSync(new URL('meta.json', dataDir), 'utf8'))
    expect(meta.states_included).toEqual(['MT', 'NE', 'UT'])
    expect(JSON.stringify(meta.counts_by_state)).not.toContain('AZ')
    expect(meta.validation.ok).toBe(true)
  })

  it('has no name-like fields', () => {
    const keys = new Set(geojson.features.flatMap(feature => Object.keys(feature.properties)))
    for (const key of keys) {
      expect(key).not.toMatch(/lessee|permittee|incumbent|owner|tenant|customer|applicant|holder|operator|rancher|company|(^|_)names?($|_)/i)
    }
  })

  it('is registered once, in the grazing group, with no Arizona', () => {
    const registry = JSON.parse(readFileSync(new URL('../public/data/layers.json', import.meta.url), 'utf8')) as {
      layers: Array<{ id: string; group?: string; state: string; names: string; dataPath: string | null; defaultOn: boolean; kind: string }>
    }
    const layers = registry.layers.filter(layer => layer.id === TRUST_LEASE_LAYER_ID)
    expect(layers).toHaveLength(1)
    expect(layers[0]).toMatchObject({ group: 'grazing', state: 'MT,NE,UT', names: 'hide', defaultOn: false, kind: 'geojson' })
    expect(layers[0].dataPath).toBe('/data/trust-leases/trust_land_leases.geojson')
    expect(registry.layers.some(layer => layer.id === 'az-trust-leases')).toBe(false)
  })
})
