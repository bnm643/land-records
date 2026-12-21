import { describe, expect, it, vi } from 'vitest'
import {
  addressKindLabel,
  arcgisUrl,
  geocodeAddress,
  geocodeDetailed,
  looksLikeAddress,
  parseArcgisCandidates,
  parseProxyHits,
} from './addressSearch'
import { parseCensus } from '../functions/api/geocode'

const BOZEMAN = {
  candidates: [
    { address: '1234 W Main St, Bozeman, Montana, 59715', location: { x: -111.0543, y: 45.6791 }, score: 100, attributes: { Addr_type: 'PointAddress' } },
    { address: '1234 E Main St, Bozeman, Montana, 59715', location: { x: -111.019, y: 45.6785 }, score: 98.01, attributes: { Addr_type: 'StreetAddress' } },
    { address: 'Main St, Somewhere', location: { x: -111, y: 45 }, score: 60, attributes: { Addr_type: 'StreetName' } },
    { address: 'Bozeman Pass Rest Area', location: { x: -110.9, y: 45.7 }, score: 99, attributes: { Addr_type: 'POI' } },
  ],
}

function okJson(body: unknown) {
  return { ok: true, json: async () => body }
}

describe('looksLikeAddress', () => {
  it('accepts street addresses with and without a state', () => {
    expect(looksLikeAddress('1234 W Main St, Bozeman')).toBe(true)
    expect(looksLikeAddress('1234 W Main St Bozeman MT')).toBe(true)
    expect(looksLikeAddress('960 NW Bond St, Bend, OR')).toBe(true)
    expect(looksLikeAddress('205 Bales Creek Trail, Kila')).toBe(true)
    expect(looksLikeAddress('42 Elk Meadow Road')).toBe(true)
  })
  it('accepts a street name with a town', () => {
    expect(looksLikeAddress('Bales Creek Trail, Kila')).toBe(true)
  })
  it('rejects water rights, coordinates, owners and plain places', () => {
    expect(looksLikeAddress('63-1234')).toBe(false)
    expect(looksLikeAddress('76LJ30157414')).toBe(false)
    expect(looksLikeAddress('45.679, -111.054')).toBe(false)
    expect(looksLikeAddress('Bozeman')).toBe(false)
    expect(looksLikeAddress('Smith Family Trust')).toBe(false)
    expect(looksLikeAddress('T3N R5E Sec 12')).toBe(false)
    expect(looksLikeAddress('12')).toBe(false)
  })
})

describe('parseArcgisCandidates', () => {
  it('keeps strong address candidates and drops weak or unusable ones', () => {
    const hits = parseArcgisCandidates(BOZEMAN, 5, ['address', 'street', 'place'])
    expect(hits.map(hit => hit.label)).toEqual([
      '1234 W Main St, Bozeman, Montana, 59715',
      '1234 E Main St, Bozeman, Montana, 59715',
    ])
    expect(hits[0]).toMatchObject({ lat: 45.6791, lon: -111.0543, kind: 'address', zoom: 17 })
  })
  it('zooms wider for a street name or a town', () => {
    const hits = parseArcgisCandidates({
      candidates: [
        { address: 'Bond St, Bend, Oregon', location: { x: -121.3, y: 44.06 }, score: 100, attributes: { Addr_type: 'StreetName' } },
        { address: 'Bend, Oregon', location: { x: -121.31, y: 44.05 }, score: 100, attributes: { Addr_type: 'Locality' } },
      ],
    })
    expect(hits.map(hit => [hit.kind, hit.zoom])).toEqual([['street', 15], ['place', 12]])
  })
  it('survives junk', () => {
    expect(parseArcgisCandidates(null)).toEqual([])
    expect(parseArcgisCandidates({ candidates: 'no' })).toEqual([])
    expect(parseArcgisCandidates({ candidates: [{ address: 'x' }] })).toEqual([])
  })
})

describe('parseProxyHits and parseCensus', () => {
  it('maps Census matches to label and coordinates', () => {
    const rows = parseCensus({ result: { addressMatches: [{ matchedAddress: '960 NW BOND ST, BEND, OR, 97703', coordinates: { x: -121.31, y: 44.058 } }, { matchedAddress: 'bad' }] } })
    expect(rows).toEqual([{ label: '960 NW BOND ST, BEND, OR, 97703', lat: 44.058, lon: -121.31 }])
    expect(parseProxyHits({ hits: rows })[0]).toMatchObject({ kind: 'address', zoom: 17, lat: 44.058 })
    expect(parseCensus({})).toEqual([])
  })
})

describe('arcgisUrl', () => {
  it('builds a keyless US query biased to the map center', () => {
    const url = new URL(arcgisUrl('205 Elk Rd, Bozeman', { lat: 45.7, lon: -111.1 }))
    expect(url.hostname).toBe('geocode.arcgis.com')
    expect(url.searchParams.get('SingleLine')).toBe('205 Elk Rd, Bozeman')
    expect(url.searchParams.get('countryCode')).toBe('USA')
    expect(url.searchParams.get('location')).toBe('-111.1000,45.7000')
    expect(url.searchParams.has('token')).toBe(false)
  })
})

describe('geocodeAddress', () => {
  it('returns ArcGIS hits without touching the proxy', async () => {
    const fetchImpl = vi.fn(async () => okJson(BOZEMAN))
    const hits = await geocodeAddress('1234 W Main St Bozeman MT', { fetchImpl, kinds: ['address', 'street', 'place'] })
    expect(hits).toHaveLength(2)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
  it('falls back to the proxy when ArcGIS fails', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.startsWith('/api/geocode')) return okJson({ hits: [{ label: '960 NW BOND ST, BEND, OR', lat: 44.058, lon: -121.31 }] })
      throw new Error('network down')
    })
    const hits = await geocodeAddress('960 NW Bond St, Bend', { fetchImpl })
    expect(hits.map(hit => hit.label)).toEqual(['960 NW BOND ST, BEND, OR'])
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })
  it('falls back when ArcGIS finds nothing usable', async () => {
    const fetchImpl = vi.fn(async (url: string) => okJson(url.startsWith('/api/geocode') ? { hits: [{ label: 'A', lat: 1, lon: 2 }] } : { candidates: [] }))
    expect(await geocodeAddress('1 Nowhere Rd, Bend', { fetchImpl })).toHaveLength(1)
  })
  it('times out a hung geocoder and returns an empty list instead of hanging', async () => {
    const fetchImpl = (_url: string, init?: { signal?: AbortSignal }) => new Promise<never>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
    })
    const started = Date.now()
    expect(await geocodeAddress('960 NW Bond St, Bend', { fetchImpl, timeoutMs: 30 })).toEqual([])
    expect(Date.now() - started).toBeLessThan(1500)
  })
  it('stops at once when the caller aborts', async () => {
    const controller = new AbortController()
    const fetchImpl = vi.fn((_url: string, init?: { signal?: AbortSignal }) => new Promise<never>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
    }))
    const pending = geocodeAddress('960 NW Bond St, Bend', { fetchImpl, signal: controller.signal, timeoutMs: 5000 })
    controller.abort()
    expect(await pending).toEqual([])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
  it('ignores blank input', async () => {
    const fetchImpl = vi.fn()
    expect(await geocodeAddress('   ', { fetchImpl })).toEqual([])
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})

describe('places, counties and landmarks', () => {
  const FLATHEAD = {
    candidates: [
      { address: 'Gallatin County, Montana', location: { x: -111.17, y: 45.54 }, score: 100, attributes: { Addr_type: 'Locality', Type: 'County' } },
      { address: 'Gallatin County, Montana', location: { x: -111.171, y: 45.541 }, score: 100, attributes: { Addr_type: 'Locality', Type: 'County' } },
      { address: 'Bozeman Hot Springs', location: { x: -111.188, y: 45.66 }, score: 100, attributes: { Addr_type: 'POI', Type: 'Spring' } },
      { address: 'Bozeman, Montana', location: { x: -111.04, y: 45.68 }, score: 100, attributes: { Addr_type: 'Locality', Type: 'City' } },
    ],
  }
  it('collapses duplicates and zooms out for a county', () => {
    const hits = parseArcgisCandidates(FLATHEAD)
    expect(hits.map(hit => hit.label)).toEqual(['Gallatin County, Montana', 'Bozeman Hot Springs', 'Bozeman, Montana'])
    expect(hits[0].zoom).toBeLessThan(11)
    expect(hits[1]).toMatchObject({ kind: 'landmark', zoom: 13 })
    expect(hits[2]).toMatchObject({ kind: 'place', zoom: 12 })
  })
  it('filters by kind', () => {
    expect(parseArcgisCandidates(FLATHEAD, 5, ['landmark']).map(hit => hit.kind)).toEqual(['landmark'])
  })
  it('skips the street proxy for a town lookup', async () => {
    const fetchImpl = vi.fn(async () => okJson({ candidates: [] }))
    const out = await geocodeDetailed('Nowhereville', { fetchImpl, kinds: ['place', 'landmark'] })
    expect(out).toEqual({ hits: [], failed: false })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})

describe('geocodeDetailed failure reporting', () => {
  it('says failed when both sources are down, and not when they simply find nothing', async () => {
    const down = vi.fn(async () => { throw new Error('offline') })
    expect(await geocodeDetailed('1 Elk Rd, Bend', { fetchImpl: down })).toEqual({ hits: [], failed: true })
    const empty = vi.fn(async () => okJson({ candidates: [], hits: [] }))
    expect(await geocodeDetailed('1 Elk Rd, Bend', { fetchImpl: empty })).toEqual({ hits: [], failed: false })
  })
  it('is not failed when only ArcGIS is down and the proxy answers', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.startsWith('/api/geocode')) return okJson({ hits: [] })
      throw new Error('offline')
    })
    expect((await geocodeDetailed('1 Elk Rd, Bend', { fetchImpl })).failed).toBe(false)
  })
})

describe('labels and service worker', () => {
  it('labels each kind', () => {
    expect(addressKindLabel('address')).toBe('Address')
    expect(addressKindLabel('street')).toBe('Street')
    expect(addressKindLabel('place')).toBe('Place')
    expect(addressKindLabel('landmark')).toBe('Landmark')
  })
  it('keeps the geocoder out of the service-worker cache', async () => {
    const { readFileSync } = await import('node:fs')
    const sw = readFileSync('public/sw.js', 'utf8')
    expect(sw).toMatch(/LIVE_HOSTS = \[[^\]]*'geocode\.arcgis\.com'/)
  })
})
