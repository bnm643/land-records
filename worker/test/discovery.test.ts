import { describe, expect, it } from 'vitest'
import { handleRequest } from '../src/index'
import { encodePayment, mockFacilitator, TEST_ENV } from './helpers'

const ORIGIN = 'https://api.example'

describe('x402 discovery surfaces', () => {
  it('serves /.well-known/x402 and /.well-known/x402.json with the paid resources', async () => {
    for (const path of ['/.well-known/x402', '/.well-known/x402.json']) {
      const response = await handleRequest(new Request(ORIGIN + path), TEST_ENV)
      expect(response.status).toBe(200)
      expect(response.headers.get('Link')).toContain('rel="llms-txt"')
      const body = await response.json() as { version: number; resources: string[]; ownershipProofs: string[] }
      expect(body.version).toBe(1)
      expect(body.resources).toEqual([
        ORIGIN + '/v1/whats-here',
        ORIGIN + '/v1/curtailment',
        ORIGIN + '/v1/water-right',
        ORIGIN + '/v1/parcel-dossier',
      ])
      expect(body.ownershipProofs).toEqual([TEST_ENV.X402_PAY_TO])
    }
  })

  it('returns 402 with bazaar metadata for unpaid probes without query parameters', async () => {
    for (const [path, atomic] of [['/v1/whats-here', '10000'], ['/v1/curtailment', '5000'], ['/v1/water-right', '10000'], ['/v1/parcel-dossier', '50000']]) {
      const response = await handleRequest(new Request(ORIGIN + path), TEST_ENV)
      expect(response.status).toBe(402)
      const body = await response.json() as {
        resource: { url: string }
        accepts: Array<{ resource: string; maxAmountRequired: string }>
        extensions: { bazaar: { info: { input: { method: string }; output: { schema: unknown } }; schema: unknown } }
      }
      expect(body.accepts.length).toBeGreaterThan(0)
      expect(body.accepts[0].maxAmountRequired).toBe(atomic)
      expect(body.accepts[0].resource).toBe(ORIGIN + path)
      expect(body.resource.url).toBe(ORIGIN + path)
      expect(body.extensions.bazaar.info.input.method).toBe('GET')
      expect(body.extensions.bazaar.info.output.schema).toBeTruthy()
      const header = response.headers.get('PAYMENT-REQUIRED')
      const decoded = JSON.parse(atob(header!)) as { x402Version: number; extensions: { bazaar: unknown } }
      expect(decoded.x402Version).toBe(2)
      expect(decoded.extensions.bazaar).toBeTruthy()
    }
  })

  it('answers HEAD probes on paid routes with 402', async () => {
    const response = await handleRequest(new Request(ORIGIN + '/v1/whats-here', { method: 'HEAD' }), TEST_ENV)
    expect(response.status).toBe(402)
  })

  it('declares x-payment-info, security, and ownership proofs in OpenAPI', async () => {
    const response = await handleRequest(new Request(ORIGIN + '/openapi.json'), TEST_ENV)
    const spec = await response.json() as {
      'x-discovery': { ownershipProofs: string[] }
      paths: Record<string, { get: Record<string, unknown> }>
    }
    expect(spec['x-discovery'].ownershipProofs).toEqual([TEST_ENV.X402_PAY_TO])
    for (const path of ['/v1/whats-here', '/v1/curtailment', '/v1/water-right', '/v1/parcel-dossier']) {
      const op = spec.paths[path].get as { 'x-payment-info': { price: { amount: string } }; security: unknown; responses: Record<string, unknown> }
      expect(op['x-payment-info'].price.amount).toMatch(/^0.0/)
      expect(op.security).toEqual([{ x402: [] }])
      expect(op.responses['402']).toBeTruthy()
    }
  })

  it('serves free sample, robots.txt, and MCP discovery', async () => {
    const sample = await handleRequest(new Request(ORIGIN + '/sample'), TEST_ENV)
    expect(sample.status).toBe(200)
    const robots = await handleRequest(new Request(ORIGIN + '/robots.txt'), TEST_ENV)
    expect(robots.status).toBe(200)
    expect(await robots.text()).toContain('/.well-known/x402')

    const list = await handleRequest(new Request(ORIGIN + '/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    }), TEST_ENV)
    const listed = await list.json() as { result: { tools: Array<{ name: string }> } }
    expect(listed.result.tools.map(t => t.name)).toEqual(['layers', 'health', 'sample', 'whats_here', 'curtailment', 'water_right', 'parcel_dossier'])

    const unpaidCall = await handleRequest(new Request(ORIGIN + '/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'curtailment', arguments: { state: 'UT' } } }),
    }), TEST_ENV)
    const called = await unpaidCall.json() as { result: { _meta: { httpStatus: number } } }
    expect(called.result._meta.httpStatus).toBe(402)

    const paidCall = await handleRequest(new Request(ORIGIN + '/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'curtailment', arguments: { state: 'UT', x_payment: encodePayment() } } }),
    }), TEST_ENV, { fetchImpl: mockFacilitator() })
    const paid = await paidCall.json() as { result: { _meta: { httpStatus: number } } }
    expect(paid.result._meta.httpStatus).toBe(200)
  })
})

describe('x402 v2 PAYMENT-REQUIRED header', () => {
  it('uses CAIP-2 network and amount on every accepts entry', async () => {
    const response = await handleRequest(new Request('https://api.example/v1/curtailment'), TEST_ENV)
    const decoded = JSON.parse(atob(response.headers.get('PAYMENT-REQUIRED')!)) as {
      accepts: Array<{ network: string; amount?: string }>
    }
    expect(decoded.accepts.length).toBeGreaterThan(0)
    for (const accept of decoded.accepts) {
      expect(accept.network).toBe('eip155:8453')
      expect(accept.amount).toBe('5000')
    }
  })
})
