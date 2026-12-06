import { describe, expect, it } from 'vitest'
import { allowedRequestHost, parseHostnameList, validateContact } from '../functions/lib/contactValidate.ts'

describe('validateContact', () => {
  it('requires a message', () => {
    expect(validateContact({ message: '   ' }).ok).toBe(false)
    expect(validateContact({ message: '' }).ok).toBe(false)
  })

  it('accepts a plain message with optional name and email', () => {
    const result = validateContact({
      name: '  Alex  ',
      email: 'alex@example.com',
      message: 'The parcels layer looks off in this area.',
    })
    expect(result).toEqual({
      ok: true,
      fields: {
        name: 'Alex',
        email: 'alex@example.com',
        message: 'The parcels layer looks off in this area.',
      },
    })
  })

  it('rejects a bad email and overlong fields', () => {
    expect(validateContact({ email: 'not-an-email', message: 'Hello' }).ok).toBe(false)
    expect(validateContact({ name: 'x'.repeat(121), message: 'Hello' }).ok).toBe(false)
    expect(validateContact({ message: 'x'.repeat(4001) }).ok).toBe(false)
  })

  it('rejects control characters', () => {
    expect(validateContact({ name: 'A\nB', message: 'Hello' }).ok).toBe(false)
  })
})

describe('allowedRequestHost', () => {
  const allowed = parseHostnameList('land-records.pages.dev')

  it('accepts a matching origin and rejects others', () => {
    const ok = new Request('https://land-records.pages.dev/api/contact', {
      headers: { Origin: 'https://land-records.pages.dev' },
    })
    const bad = new Request('https://land-records.pages.dev/api/contact', {
      headers: { Origin: 'https://example.com' },
    })
    expect(allowedRequestHost(ok, allowed)).toBe(true)
    expect(allowedRequestHost(bad, allowed)).toBe(false)
  })

  it('fails closed when no hosts are configured', () => {
    const req = new Request('https://land-records.pages.dev/api/contact', {
      headers: { Origin: 'https://land-records.pages.dev' },
    })
    expect(allowedRequestHost(req, parseHostnameList(''))).toBe(false)
  })
})
