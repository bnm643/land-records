/**
 * Public contact form. Verifies Turnstile, rate-limits, then relays the
 * message. Destination and sender come from environment secrets, never
 * from this file. If email sending is not configured, messages are stored
 * in the CONTACT_KV binding.
 */

import {
  allowedRequestHost,
  parseHostnameList,
  validateContact,
} from '../lib/contactValidate.ts'

type EmailSender = {
  send: (message: Record<string, unknown>) => Promise<{ messageId?: string }>
}

type Env = {
  TURNSTILE_SECRET?: string
  TURNSTILE_SITEKEY?: string
  TURNSTILE_HOSTNAMES?: string
  CONTACT_TO?: string
  CONTACT_FROM?: string
  CONTACT_KV?: KVNamespace
  EMAIL?: EmailSender
}

type Context = {
  request: Request
  env: Env
}

const ACTION = 'contact'
const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
}
const MAX_BODY = 16_384
const PER_IP_HOUR = 8
const GLOBAL_DAY = 200
const SUBJECT_PREFIX = '[land-records contact]'

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS })
}

function clientIp(request: Request): string {
  const cf = request.headers.get('CF-Connecting-IP') || ''
  const fwd = (request.headers.get('X-Forwarded-For') || '').split(',')[0]?.trim() || ''
  return cf || fwd || ''
}

async function shortHash(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
}

async function verifyTurnstile(env: Env, token: unknown, ip: string): Promise<boolean> {
  const secret = env.TURNSTILE_SECRET || ''
  const hostnames = parseHostnameList(env.TURNSTILE_HOSTNAMES)
  if (!secret || hostnames.size === 0) return false
  if (typeof token !== 'string' || token.length === 0 || token.length > 2048) return false
  let result: { success?: boolean; action?: string; hostname?: string }
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        secret,
        response: token,
        ...(ip ? { remoteip: ip } : {}),
      }),
    })
    if (!response.ok) return false
    result = await response.json() as { success?: boolean; action?: string; hostname?: string }
  } catch {
    return false
  }
  const hostname = (result.hostname || '').toLowerCase()
  return Boolean(result.success && result.action === ACTION && hostname && hostnames.has(hostname))
}

async function bump(kv: KVNamespace, key: string, limit: number, ttl: number): Promise<boolean> {
  const current = Number((await kv.get(key)) || '0')
  if (!Number.isFinite(current) || current >= limit) return false
  await kv.put(key, String(current + 1), { expirationTtl: ttl })
  return true
}

function messageText(fields: { name: string; email: string; message: string }, when: string): string {
  const name = fields.name || '(not given)'
  const email = fields.email || '(not given)'
  return `A message was sent from the land-records map.\n\nReceived: ${when}\nName: ${name}\nEmail: ${email}\n\nMessage:\n${fields.message}\n`
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

async function sendEmail(env: Env, fields: { name: string; email: string; message: string }, when: string): Promise<boolean> {
  const to = (env.CONTACT_TO || '').trim()
  const from = (env.CONTACT_FROM || '').trim()
  if (!to || !from || !env.EMAIL) return false
  const subject = `${SUBJECT_PREFIX} ${fields.name || 'Message'}`
  const text = messageText(fields, when)
  const payload: Record<string, unknown> = {
    to,
    from: { email: from, name: 'Open Land Records' },
    subject,
    text,
    html: `<pre style="font-family:system-ui,sans-serif;white-space:pre-wrap">${escapeHtml(text)}</pre>`,
  }
  if (fields.email) payload.replyTo = fields.email
  try {
    await env.EMAIL.send(payload)
    return true
  } catch {
    return false
  }
}

export async function onRequestGet(context: Context): Promise<Response> {
  const sitekey = (context.env.TURNSTILE_SITEKEY || '').trim()
  if (!sitekey) return json({ ok: false }, 503)
  return json({ ok: true, sitekey })
}

export async function onRequestPost(context: Context): Promise<Response> {
  const { request, env } = context
  if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405)
  const allowed = parseHostnameList(env.TURNSTILE_HOSTNAMES)
  if (!allowedRequestHost(request, allowed)) return json({ ok: false, error: 'forbidden' }, 403)

  const ip = clientIp(request)
  if (!env.CONTACT_KV) return json({ ok: false, error: 'unavailable' }, 503)

  const hour = new Date().toISOString().slice(0, 13)
  const day = hour.slice(0, 10)
  const ipKey = `rl:ip:${await shortHash(ip || 'unknown')}:${hour}`
  const globalKey = `rl:all:${day}`
  if (!(await bump(env.CONTACT_KV, ipKey, PER_IP_HOUR, 2 * 60 * 60))) {
    return json({ ok: false, error: 'rate' }, 429)
  }
  if (!(await bump(env.CONTACT_KV, globalKey, GLOBAL_DAY, 26 * 60 * 60))) {
    return json({ ok: false, error: 'rate' }, 429)
  }

  let body: Record<string, unknown>
  const raw = await request.text()
  if (raw.length > MAX_BODY) return json({ ok: false, error: 'too_long' }, 413)
  try {
    body = JSON.parse(raw) as Record<string, unknown>
  } catch {
    return json({ ok: false, error: 'invalid' }, 400)
  }

  const checked = validateContact(body)
  if (!checked.ok) return json({ ok: false, error: checked.error }, 400)

  const token = body.token ?? body['cf-turnstile-response']
  if (!(await verifyTurnstile(env, token, ip))) {
    return json({ ok: false, error: 'forbidden' }, 403)
  }

  const when = new Date().toISOString()
  const id = crypto.randomUUID()
  const emailed = await sendEmail(env, checked.fields, when)
  const record = {
    id,
    received: when,
    name: checked.fields.name,
    email: checked.fields.email,
    message: checked.fields.message,
    emailed,
  }
  await env.CONTACT_KV.put(`msg:${when}:${id}`, JSON.stringify(record), {
    expirationTtl: 60 * 60 * 24 * 180,
  })
  return json({ ok: true })
}
