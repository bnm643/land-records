import { describe, expect, it } from 'vitest'
import { onRequestGet } from '../functions/api/nid'

describe('NID Pages proxy', () => {
  it('rejects a missing envelope', async () => {
    const response = await onRequestGet({ request: new Request('https://openlandrecords.org/api/nid') })
    expect(response.status).toBe(400)
  })
})
