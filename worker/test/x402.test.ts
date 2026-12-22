import { describe, expect, it } from 'vitest'
import { handleRequest } from '../src/index'
import { encodePayment, mockFacilitator, TEST_ENV } from './helpers'

describe('x402 payment middleware', () => {
  it('returns a standards-shaped 402 challenge', async () => {
    const response = await handleRequest(
      new Request('https://api.example/v1/whats-here?lat=38.4783&lon=-107.8762'),
      TEST_ENV,
    )
    expect(response.status).toBe(402)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(response.headers.get('Access-Control-Expose-Headers')).toContain('X-PAYMENT-RESPONSE')
    expect(response.headers.get('Access-Control-Expose-Headers')).toContain('PAYMENT-REQUIRED')
    expect(response.headers.get('PAYMENT-REQUIRED')).toBeTruthy()
    const body = await response.json() as {
      x402Version: number
      accepts: Array<Record<string, unknown>>
    }
    expect(body.x402Version).toBe(1)
    expect(body.accepts[0]).toMatchObject({
      scheme: 'exact',
      network: 'base',
      maxAmountRequired: '10000',
      asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      payTo: '0x56877Dc8ebe46EE425B4BbDAB0a76f7DeCB9dDbF',
      mimeType: 'application/json',
      maxTimeoutSeconds: 60,
    })
    expect(body.accepts.some(item => item.network === 'eip155:8453')).toBe(true)
    expect(String(body.accepts[0].resource)).toContain('/v1/whats-here')
  })

  it('prices curtailment at 5000 atomic units', async () => {
    const response = await handleRequest(new Request('https://api.example/v1/curtailment?state=UT'), TEST_ENV)
    const body = await response.json() as { accepts: Array<{ maxAmountRequired: string }> }
    expect(response.status).toBe(402)
    expect(body.accepts[0].maxAmountRequired).toBe('5000')
  })

  it('verifies and settles a valid payment', async () => {
    const response = await handleRequest(
      new Request('https://api.example/v1/curtailment?state=UT&status=active', {
        headers: { 'X-PAYMENT': encodePayment() },
      }),
      TEST_ENV,
      { fetchImpl: mockFacilitator() },
    )
    expect(response.status).toBe(200)
    const header = response.headers.get('X-PAYMENT-RESPONSE')
    expect(header).toBeTruthy()
    const settle = JSON.parse(atob(header!)) as { success: boolean; transaction: string }
    expect(settle.success).toBe(true)
    expect(settle.transaction).toBe('0x1234')
    const body = await response.json() as { count: number }
    expect(body.count).toBeGreaterThan(0)
  })

  it('accepts PAYMENT-SIGNATURE as well as X-PAYMENT', async () => {
    const response = await handleRequest(
      new Request('https://api.example/v1/curtailment?state=OR', {
        headers: { 'PAYMENT-SIGNATURE': encodePayment() },
      }),
      TEST_ENV,
      { fetchImpl: mockFacilitator() },
    )
    expect(response.status).toBe(200)
  })

  it('rejects an invalid payment', async () => {
    const response = await handleRequest(
      new Request('https://api.example/v1/curtailment?state=UT', {
        headers: { 'X-PAYMENT': encodePayment() },
      }),
      TEST_ENV,
      { fetchImpl: mockFacilitator({ verify: false }) },
    )
    expect(response.status).toBe(402)
    const body = await response.json() as { error: string }
    expect(body.error).toMatch(/verification failed/i)
  })

  it('rejects a malformed payment header', async () => {
    const response = await handleRequest(
      new Request('https://api.example/v1/water-right?state=CO&id=4100545', {
        headers: { 'X-PAYMENT': 'not-valid-base64-json' },
      }),
      TEST_ENV,
      { fetchImpl: mockFacilitator() },
    )
    expect(response.status).toBe(402)
  })
})
