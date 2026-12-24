import { describe, expect, it } from 'vitest'
import layersCatalog from '../../public/data/layers.json'
import { handleRequest } from '../src/index'
import { TEST_ENV } from './helpers'

const LAYER_COUNT = layersCatalog.layers.length

describe('free discovery endpoints', () => {
  it('returns the service overview', async () => {
    const response = await handleRequest(new Request('https://api.example/'), TEST_ENV)
    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    const body = await response.json() as { pricing: unknown[]; links: Record<string, string> }
    expect(body.links.llms).toContain('/llms.txt')
    expect(body.links.openapi).toContain('/openapi.json')
    expect(body.pricing.length).toBeGreaterThan(3)
  })

  it('returns health counts', async () => {
    const response = await handleRequest(new Request('https://api.example/v1/health'), TEST_ENV)
    const body = await response.json() as { ok: boolean; layers: number; curtailmentOrders: number }
    expect(body).toEqual({ ok: true, layers: LAYER_COUNT, curtailmentOrders: expect.any(Number) })
    expect(body.curtailmentOrders).toBeGreaterThan(0)
  })

  it('lists and filters the published layer catalog', async () => {
    const all = await handleRequest(new Request('https://api.example/v1/layers'), TEST_ENV)
    const allBody = await all.json() as { count: number; layers: Array<{ id: string; title: string; group: string; type: string }> }
    expect(allBody.count).toBe(LAYER_COUNT)
    expect(allBody.layers.some(layer => layer.id === 'nj-parcels')).toBe(true)
    expect(allBody.layers.some(layer => layer.id === 'pa-oil-gas')).toBe(true)
    expect(allBody.layers[0]).toMatchObject({
      id: expect.any(String),
      title: expect.any(String),
      label: expect.any(String),
      group: expect.any(String),
      type: expect.any(String),
    })

    const water = await handleRequest(new Request('https://api.example/v1/layers?state=CO&group=water'), TEST_ENV)
    const waterBody = await water.json() as { layers: Array<{ id: string; state: string | null; group: string }> }
    expect(waterBody.layers.length).toBeGreaterThan(0)
    expect(waterBody.layers.every(layer => layer.group === 'water')).toBe(true)
    expect(waterBody.layers.some(layer => layer.id === 'co-pou')).toBe(true)
  })

  it('serves llms.txt with payment details and Montrose examples', async () => {
    const response = await handleRequest(new Request('https://api.example/llms.txt'), TEST_ENV)
    const text = await response.text()
    expect(response.headers.get('Content-Type')).toContain('text/plain')
    expect(text).toContain('/v1/whats-here')
    expect(text).toContain('/v1/parcel-dossier')
    expect(text).toContain('38.4783')
    expect(text).toContain('-107.8762')
    expect(text).toContain('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913')
    expect(text).toContain('X-PAYMENT')
  })

  it('serves a valid OpenAPI 3.1 document', async () => {
    const response = await handleRequest(new Request('https://api.example/openapi.json'), TEST_ENV)
    const spec = await response.json() as { openapi: string; paths: Record<string, unknown> }
    expect(spec.openapi).toBe('3.1.0')
    for (const path of ['/', '/v1/health', '/v1/layers', '/llms.txt', '/openapi.json', '/v1/whats-here', '/v1/curtailment', '/v1/water-right', '/v1/parcel-dossier']) {
      expect(spec.paths[path]).toBeTruthy()
    }
    const paid = spec.paths['/v1/whats-here'] as { get: { responses: Record<string, unknown> } }
    expect(paid.get.responses['402']).toBeTruthy()
  })
})
