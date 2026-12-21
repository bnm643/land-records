export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-PAYMENT, PAYMENT-SIGNATURE, Authorization',
  'Access-Control-Expose-Headers': 'X-PAYMENT-RESPONSE, PAYMENT-REQUIRED, PAYMENT-RESPONSE',
  'Access-Control-Max-Age': '86400',
}

export function withCors(headers?: HeadersInit): Headers {
  const out = new Headers(headers)
  for (const [key, value] of Object.entries(CORS_HEADERS)) out.set(key, value)
  return out
}

export function jsonResponse(body: unknown, status = 200, headers?: HeadersInit): Response {
  const out = withCors(headers)
  if (!out.has('Content-Type')) out.set('Content-Type', 'application/json; charset=utf-8')
  return new Response(JSON.stringify(body, null, 2), { status, headers: out })
}

export function textResponse(body: string, status = 200, contentType = 'text/plain; charset=utf-8'): Response {
  const out = withCors({ 'Content-Type': contentType })
  return new Response(body, { status, headers: out })
}

export function optionsResponse(): Response {
  return new Response(null, { status: 204, headers: withCors() })
}

export function errorResponse(status: number, error: string, extra?: Record<string, unknown>): Response {
  return jsonResponse({ error, ...extra }, status)
}
