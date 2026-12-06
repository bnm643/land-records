/**
 * OpenET proxy. The key stays in the Pages environment as OPENET_API_KEY.
 * When that variable is unset, the map omits evapotranspiration.
 */

import { completeOpenEt, parseOpenEtRequest, planOpenEt } from '../../src/openet.ts'

type Env = {
  OPENET_API_KEY?: string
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
  const planned = planOpenEt(request, context.env.OPENET_API_KEY)
  if (planned.kind === 'result') return json(planned.result)
  try {
    const upstream = await fetch(planned.plan.url, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        authorization: context.env.OPENET_API_KEY || '',
        'content-type': 'application/json',
      },
      body: JSON.stringify(planned.plan.body),
      signal: AbortSignal.timeout(20_000),
    })
    if (!upstream.ok) return json({ available: false, reason: 'upstream' })
    return json(completeOpenEt(await upstream.json(), planned.plan))
  } catch {
    return json({ available: false, reason: 'upstream' })
  }
}
