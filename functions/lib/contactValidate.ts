/** Shared validation for the public contact form. No destinations live here. */

export const MAX_NAME = 120
export const MAX_EMAIL = 200
export const MAX_MESSAGE = 4000

export type ContactInput = {
  name?: unknown
  email?: unknown
  message?: unknown
}

export type ContactFields = {
  name: string
  email: string
  message: string
}

export type ContactError = 'missing_message' | 'too_long' | 'invalid_email'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function asTrimmed(value: unknown, max: number): string | null {
  if (value == null) return ''
  if (typeof value !== 'string') return null
  const text = value.replace(/\r\n/g, '\n').trim()
  if (text.length > max) return null
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) return null
  return text
}

export function validateContact(input: ContactInput): { ok: true; fields: ContactFields } | { ok: false; error: ContactError } {
  const name = asTrimmed(input.name ?? '', MAX_NAME)
  const email = asTrimmed(input.email ?? '', MAX_EMAIL)
  const message = asTrimmed(input.message ?? '', MAX_MESSAGE)
  if (name == null || email == null || message == null) return { ok: false, error: 'too_long' }
  if (!message) return { ok: false, error: 'missing_message' }
  if (email && !EMAIL_RE.test(email)) return { ok: false, error: 'invalid_email' }
  if (email.includes('\n') || name.includes('\n')) return { ok: false, error: 'invalid_email' }
  return { ok: true, fields: { name, email, message } }
}

export function parseHostnameList(value: string | undefined): Set<string> {
  return new Set(
    (value ?? '')
      .split(',')
      .map(item => item.trim().toLowerCase())
      .filter(Boolean),
  )
}

export function allowedRequestHost(request: Request, allowed: Set<string>): boolean {
  if (allowed.size === 0) return false
  const hostOf = (value: string | null): string => {
    if (!value) return ''
    try {
      const url = value.includes('://') ? new URL(value) : new URL(`https://${value}`)
      return url.hostname.toLowerCase()
    } catch {
      return ''
    }
  }
  const originHost = hostOf(request.headers.get('Origin'))
  if (originHost) return allowed.has(originHost)
  const refererHost = hostOf(request.headers.get('Referer'))
  if (refererHost) return allowed.has(refererHost)
  const urlHost = hostOf(request.headers.get('Host'))
  return Boolean(urlHost && allowed.has(urlHost))
}
