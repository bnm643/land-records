import type { Env } from '../src/index'

export const TEST_ENV: Env = {
  TILE_BASE_URL: 'https://pub-3b137df492f0441da681070e77bf4091.r2.dev',
  SITE_BASE_URL: 'https://openlandrecords.org',
  X402_PAY_TO: '0xf59621FC406D266e18f314Ae18eF0a33b8401004',
  X402_FACILITATOR_URL: 'https://facilitator.test',
  X402_NETWORK: 'base',
}

export function encodePayment(payload: Record<string, unknown> = {}): string {
  const body = {
    x402Version: 1,
    scheme: 'exact',
    network: 'base',
    payload: {
      signature: '0xabc',
      authorization: {
        from: '0x857b06519E91e3A54538791bDbb0E22373e36b66',
        to: '0xf59621FC406D266e18f314Ae18eF0a33b8401004',
        value: '10000',
        validAfter: '1',
        validBefore: '9999999999',
        nonce: '0x01',
      },
    },
    ...payload,
  }
  return btoa(JSON.stringify(body))
}

export function mockFacilitator(options?: { verify?: boolean; settle?: boolean }): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/verify')) {
      const ok = options?.verify !== false
      return new Response(JSON.stringify(ok ? { isValid: true, payer: '0x857b06519E91e3A54538791bDbb0E22373e36b66' } : { isValid: false, invalidReason: 'insufficient_funds' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    if (url.endsWith('/settle')) {
      const ok = options?.settle !== false
      return new Response(
        JSON.stringify(
          ok
            ? {
                success: true,
                transaction: '0x1234',
                network: 'base',
                payer: '0x857b06519E91e3A54538791bDbb0E22373e36b66',
              }
            : { success: false, errorReason: 'settlement_failed', transaction: '', network: 'base', payer: '' },
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    return new Response('not found', { status: 404 })
  }) as typeof fetch
}

/** Minimal Mapbox Vector Tile encoder for tests. */
export function encodeTestTile(features: Array<{
  type: 1 | 2 | 3
  geometry: number[]
  tags?: Record<string, string | number>
}>): Uint8Array {
  const keys: string[] = []
  const values: Array<string | number> = []
  const keyIndex = (key: string) => {
    const existing = keys.indexOf(key)
    if (existing >= 0) return existing
    keys.push(key)
    return keys.length - 1
  }
  const valueIndex = (value: string | number) => {
    const existing = values.findIndex(item => item === value)
    if (existing >= 0) return existing
    values.push(value)
    return values.length - 1
  }

  const chunks: number[] = []
  const writeVarint = (n: number, out: number[] = chunks) => {
    let value = n >>> 0
    while (value > 0x7f) {
      out.push((value & 0x7f) | 0x80)
      value >>>= 7
    }
    out.push(value)
  }
  const writeKey = (field: number, wire: number, out: number[] = chunks) => writeVarint((field << 3) | wire, out)
  const writeBytes = (field: number, bytes: number[], out: number[] = chunks) => {
    writeKey(field, 2, out)
    writeVarint(bytes.length, out)
    out.push(...bytes)
  }
  const writeString = (field: number, value: string, out: number[] = chunks) => {
    writeBytes(field, [...new TextEncoder().encode(value)], out)
  }

  const layer: number[] = []
  const writeLayerVarint = (n: number) => writeVarint(n, layer)
  const writeLayerKey = (field: number, wire: number) => writeLayerVarint((field << 3) | wire)
  const writeLayerBytes = (field: number, bytes: number[]) => {
    writeLayerKey(field, 2)
    writeLayerVarint(bytes.length)
    layer.push(...bytes)
  }

  writeLayerBytes(1, [...new TextEncoder().encode('test')])
  writeLayerKey(5, 0)
  writeLayerVarint(4096)
  writeLayerKey(15, 0)
  writeLayerVarint(2)

  for (const feature of features) {
    const feat: number[] = []
    const writeFeatVarint = (n: number) => writeVarint(n, feat)
    const tags: number[] = []
    for (const [key, value] of Object.entries(feature.tags || {})) {
      tags.push(keyIndex(key), valueIndex(value))
    }
    if (tags.length) {
      feat.push((2 << 3) | 2)
      writeFeatVarint(tags.length)
      feat.push(...tags)
    }
    feat.push((3 << 3) | 0)
    writeFeatVarint(feature.type)
    feat.push((4 << 3) | 2)
    writeFeatVarint(feature.geometry.length)
    feat.push(...feature.geometry)
    writeLayerBytes(2, feat)
  }
  for (const key of keys) writeLayerBytes(3, [...new TextEncoder().encode(key)])
  for (const value of values) {
    const val: number[] = []
    if (typeof value === 'string') {
      val.push((1 << 3) | 2)
      const bytes = [...new TextEncoder().encode(value)]
      writeVarint(bytes.length, val)
      val.push(...bytes)
    } else {
      val.push((4 << 3) | 0)
      writeVarint(value, val)
    }
    writeLayerBytes(4, val)
  }

  writeBytes(3, layer)
  return Uint8Array.from(chunks)
}

export function zigzag(n: number): number {
  return (n << 1) ^ (n >> 31)
}

export function command(id: number, count: number): number {
  return (id & 0x7) | (count << 3)
}
