import { describe, expect, it } from 'vitest'
import { handleRequest } from '../src/index'
import { queryCurtailment } from '../src/curtailment'
import { parseWhatsHereParams, runWhatsHere } from '../src/whatsHere'
import { encodePayment, mockFacilitator, TEST_ENV } from './helpers'
import { curtailmentRecords } from '../src/catalog'
import { rightIdsMatch, waterRightIdsFromProperties } from '../src/pmtiles'

describe('paid query endpoints', () => {
  it('filters curtailment records by state, status, and point', () => {
    const utah = queryCurtailment({ state: 'UT' })
    expect(utah.count).toBeGreaterThan(0)
    expect(utah.records.every(row => row.state === 'UT')).toBe(true)

    const seasonal = queryCurtailment({ status: 'seasonal' })
    expect(seasonal.records.every(row => row.status === 'seasonal')).toBe(true)

    const sample = curtailmentRecords().find(record => record.state === 'UT')
    expect(sample).toBeTruthy()
    const atPoint = queryCurtailment({ lat: sample!.centroid[1], lon: sample!.centroid[0] })
    expect(atPoint.count).toBeGreaterThan(0)
    expect(atPoint.records.some(row => row.id === sample!.id)).toBe(true)

    const moab = queryCurtailment({ lat: 38.5733, lon: -109.5498 })
    expect(moab.filters.lat).toBe(38.5733)
  })

  it('validates whats-here coordinates', async () => {
    const missing = parseWhatsHereParams(new URL('https://api.example/v1/whats-here'))
    expect(missing.ok).toBe(false)
    const bad = parseWhatsHereParams(new URL('https://api.example/v1/whats-here?lat=99&lon=-107.8762'))
    expect(bad.ok).toBe(false)
    const ok = parseWhatsHereParams(new URL('https://api.example/v1/whats-here?lat=38.4783&lon=-107.8762'))
    expect(ok.ok).toBe(true)

    const unpaid = await handleRequest(new Request('https://api.example/v1/whats-here?lat=38.4783'), TEST_ENV)
    expect(unpaid.status).toBe(402)

    let facilitatorCalled = false
    const paidInvalid = await handleRequest(
      new Request('https://api.example/v1/whats-here?lat=38.4783', { headers: { 'X-PAYMENT': encodePayment() } }),
      TEST_ENV,
      { fetchImpl: (async () => { facilitatorCalled = true; return new Response('{}') }) as typeof fetch },
    )
    expect(paidInvalid.status).toBe(400)
    expect(facilitatorCalled).toBe(false)
  })

  it('returns a structured whats-here response from mocked tiles', async () => {
    const body = await runWhatsHere(
      TEST_ENV,
      { lat: 38.4783, lon: -107.8762, radiusM: 250 },
      async layer => ({
        layerId: layer.id,
        tiles: [{ z: 13, x: 1, y: 1 }],
        features: layer.id === 'co-parcels'
          ? [{
              layerId: layer.id,
              title: layer.title,
              group: layer.group,
              geometryType: 'Polygon',
              distanceM: 0,
              properties: { pid: 'R001', o: 'Example Owner' },
              attribution: layer.attribution,
              officialRecord: layer.officialRecord,
            }]
          : [],
      }),
    )
    expect(body.coordinates).toEqual({ lat: 38.4783, lon: -107.8762 })
    expect(Array.isArray(body.queriedLayers)).toBe(true)
    expect((body.queriedLayers as string[]).some(id => id.startsWith('co-'))).toBe(true)
    expect(body.matches).toBeTruthy()
    expect(body.disclaimer).toBeTruthy()
  })

  it('serves a paid whats-here response after settlement', async () => {
    const response = await handleRequest(
      new Request('https://api.example/v1/whats-here?lat=38.4783&lon=-107.8762&layers=co-parcels', {
        headers: { 'X-PAYMENT': encodePayment() },
      }),
      TEST_ENV,
      {
        fetchImpl: mockFacilitator(),
        queryLayer: async layer => ({
          layerId: layer.id,
          tiles: [],
          features: [{
            layerId: layer.id,
            title: layer.title,
            group: layer.group,
            geometryType: 'Polygon',
            distanceM: 0,
            properties: { pid: 'R001' },
            attribution: layer.attribution,
            officialRecord: layer.officialRecord,
          }],
        }),
      },
    )
    expect(response.status).toBe(200)
    const body = await response.json() as { matches: Record<string, unknown[]>; queriedLayers: string[] }
    expect(body.queriedLayers).toContain('co-parcels')
    expect(body.matches['co-parcels']?.length).toBe(1)
  })

  it('matches Colorado structure IDs from sid and wrs fields', () => {
    const ids = waterRightIdsFromProperties({ sid: '4100545', wrs: '4100545' })
    expect(ids.some(id => rightIdsMatch(id, '4100545'))).toBe(true)
  })

  it('looks up a Colorado water right after payment', async () => {
    const response = await handleRequest(
      new Request('https://api.example/v1/water-right?state=CO&id=4100545', {
        headers: { 'X-PAYMENT': encodePayment() },
      }),
      TEST_ENV,
      { fetchImpl: mockFacilitator() },
    )
    expect(response.status).toBe(200)
    const body = await response.json() as { officialRecord: string; id: string; notes: string[] }
    expect(body.id).toBe('4100545')
    expect(body.officialRecord).toContain('4100545')
    expect(body.notes.length).toBeGreaterThan(0)
  })
})
