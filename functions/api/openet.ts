/**
 * OpenET proxy. The key stays in the Pages environment as OPENET_API_KEY.
 * OPENET_KV caches a place-of-use year and counts the daily budget.
 * When that binding is missing, lookups still run, without a cache or a counter.
 * The key is never logged and never returned.
 */

import { openEtDailyLimit, parseOpenEtRequest, resolveOpenEt } from '../../src/openet.ts'

type KvBinding = {
  get(key: string): Promise<string | null>
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
}

type Env = {
  OPENET_API_KEY?: string
  OPENET_DAILY_LIMIT?: string
  OPENET_KV?: KvBinding
}

type Context = {
  request: Request
  env: Env
}

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
}
const MAX_BODY = 32_768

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

export async function onRequestPost(context: Context): Promise<Response> {
  const raw = await context.request.text()
  if (raw.length > MAX_BODY) return json({ available: false, reason: 'rejected' }, 400)
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return json({ available: false, reason: 'rejected' }, 400)
  }
  const request = parseOpenEtRequest(body)
  if (!request) return json({ available: false, reason: 'rejected' }, 400)
  const day = new Date().toISOString().slice(0, 10)
  const ipHash = await shortHash(clientIp(context.request) || 'unknown')
  const result = await resolveOpenEt({
    request,
    key: context.env.OPENET_API_KEY,
    kv: context.env.OPENET_KV,
    dailyLimit: openEtDailyLimit(context.env.OPENET_DAILY_LIMIT),
    day,
    ipHash,
  })
  return json(result)
}
