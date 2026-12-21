import { jsonResponse } from './http'

export const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'
export const DEFAULT_PAY_TO = '0xf59621FC406D266e18f314Ae18eF0a33b8401004'
export const DEFAULT_FACILITATOR = 'https://facilitator.payai.network'
export const DEFAULT_NETWORK = 'base'
export const CAIP_BASE = 'eip155:8453'

export interface PaymentRequirements {
  scheme: 'exact'
  network: string
  maxAmountRequired: string
  asset: string
  payTo: string
  resource: string
  description: string
  mimeType: string
  maxTimeoutSeconds: number
  extra: {
    name: string
    version: string
    networkCaip: string
  }
}

export interface PaymentRequiredBody {
  x402Version: number
  error: string
  resource?: { url: string; description: string; mimeType: string }
  accepts: PaymentRequirements[]
  extensions?: Record<string, unknown>
}

export interface ChallengeOptions {
  /** Resource URL without query string, used for discovery. Defaults to the request URL. */
  resourceUrl?: string
  extensions?: Record<string, unknown>
}

export interface SettleResult {
  success: boolean
  transaction?: string
  network?: string
  payer?: string
  errorReason?: string
}

export interface X402Env {
  X402_PAY_TO?: string
  X402_FACILITATOR_URL?: string
  X402_NETWORK?: string
}

export function payToAddress(env: X402Env): string {
  return (env.X402_PAY_TO || DEFAULT_PAY_TO).trim()
}

export function facilitatorUrl(env: X402Env): string {
  return (env.X402_FACILITATOR_URL || DEFAULT_FACILITATOR).replace(/\/$/, '')
}

export function paymentNetwork(env: X402Env): string {
  return (env.X402_NETWORK || DEFAULT_NETWORK).trim() || DEFAULT_NETWORK
}

export function buildRequirements(
  env: X402Env,
  resource: string,
  description: string,
  amountAtomic: string,
): PaymentRequirements {
  return {
    scheme: 'exact',
    network: paymentNetwork(env),
    maxAmountRequired: amountAtomic,
    asset: USDC_BASE,
    payTo: payToAddress(env),
    resource,
    description,
    mimeType: 'application/json',
    maxTimeoutSeconds: 60,
    extra: {
      name: 'USD Coin',
      version: '2',
      networkCaip: CAIP_BASE,
    },
  }
}

export function paymentRequiredBody(
  env: X402Env,
  resource: string,
  description: string,
  amountAtomic: string,
  error: string,
  challenge: ChallengeOptions = {},
): PaymentRequiredBody {
  const canonical = challenge.resourceUrl || resource
  const v1 = buildRequirements(env, canonical, description, amountAtomic)
  const v2: PaymentRequirements = { ...v1, network: CAIP_BASE }
  return {
    x402Version: 1,
    error,
    resource: { url: canonical, description, mimeType: 'application/json' },
    accepts: [v1, v2],
    ...(challenge.extensions ? { extensions: challenge.extensions } : {}),
  }
}

function encodeBase64Json(value: unknown): string {
  const json = JSON.stringify(value)
  const bytes = new TextEncoder().encode(json)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function decodeBase64Json(raw: string): unknown {
  const trimmed = raw.trim()
  if (trimmed.startsWith('{')) return JSON.parse(trimmed)
  const binary = atob(trimmed)
  const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes))
}

export function paymentRequiredResponse(
  env: X402Env,
  resource: string,
  description: string,
  amountAtomic: string,
  error: string,
  extraHeaders?: HeadersInit,
  challenge: ChallengeOptions = {},
): Response {
  const body = paymentRequiredBody(env, resource, description, amountAtomic, error, challenge)
  const headers = new Headers(extraHeaders)
  // x402 v2 header: CAIP-2 network and `amount` on every accepts entry.
  const v2Accepts = body.accepts
    .filter(item => item.network === CAIP_BASE)
    .map(item => ({ ...item, amount: item.maxAmountRequired }))
  headers.set('PAYMENT-REQUIRED', encodeBase64Json({ ...body, x402Version: 2, accepts: v2Accepts.length ? v2Accepts : body.accepts }))
  return jsonResponse(body, 402, headers)
}

export function readPaymentHeader(request: Request): string | null {
  return request.headers.get('X-PAYMENT') || request.headers.get('PAYMENT-SIGNATURE')
}

export function parsePaymentPayload(header: string): Record<string, unknown> {
  const parsed = decodeBase64Json(header)
  if (!parsed || typeof parsed !== 'object') throw new Error('Payment payload must be a JSON object')
  return parsed as Record<string, unknown>
}

function networksCompatible(payloadNetwork: unknown, required: string): boolean {
  const value = String(payloadNetwork || '').trim().toLowerCase()
  if (!value) return false
  const aliases = new Set(['base', 'eip155:8453', required.toLowerCase(), CAIP_BASE])
  return aliases.has(value)
}

async function postFacilitator(
  fetchImpl: typeof fetch,
  url: string,
  body: unknown,
): Promise<Record<string, unknown>> {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  })
  const text = await response.text()
  let parsed: Record<string, unknown> = {}
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {}
  } catch {
    parsed = { error: text || `Facilitator HTTP ${response.status}` }
  }
  if (!response.ok && parsed.isValid !== false && parsed.success !== false) {
    parsed.isValid = false
    parsed.success = false
    parsed.invalidReason = parsed.invalidReason || parsed.errorReason || parsed.error || `Facilitator HTTP ${response.status}`
    parsed.errorReason = parsed.errorReason || parsed.invalidReason
  }
  return parsed
}

export async function verifyAndSettle(options: {
  request: Request
  env: X402Env
  resource: string
  description: string
  amountAtomic: string
  fetchImpl?: typeof fetch
  challenge?: ChallengeOptions
}): Promise<{ ok: true; settle: SettleResult; header: string } | { ok: false; response: Response }> {
  const { request, env, resource, description, amountAtomic } = options
  const challenge = options.challenge ?? {}
  const fetchImpl = options.fetchImpl ?? fetch
  const header = readPaymentHeader(request)
  if (!header) {
    return {
      ok: false,
      response: paymentRequiredResponse(
        env,
        resource,
        description,
        amountAtomic,
        'X-PAYMENT header is required',
        undefined,
        challenge,
      ),
    }
  }

  let payload: Record<string, unknown>
  try {
    payload = parsePaymentPayload(header)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid payment header'
    return {
      ok: false,
      response: paymentRequiredResponse(env, resource, description, amountAtomic, `Invalid payment payload: ${message}`, undefined, challenge),
    }
  }

  const requirements = buildRequirements(env, resource, description, amountAtomic)
  if (payload.scheme && payload.scheme !== 'exact') {
    return {
      ok: false,
      response: paymentRequiredResponse(env, resource, description, amountAtomic, 'Payment scheme must be exact', undefined, challenge),
    }
  }
  if (payload.network && !networksCompatible(payload.network, requirements.network)) {
    return {
      ok: false,
      response: paymentRequiredResponse(
        env,
        resource,
        description,
        amountAtomic,
        'Payment network must be Base (base / eip155:8453)',
        undefined,
        challenge,
      ),
    }
  }

  const facilitator = facilitatorUrl(env)
  const envelope = {
    x402Version: typeof payload.x402Version === 'number' ? payload.x402Version : 1,
    paymentPayload: payload,
    paymentRequirements: requirements,
  }

  let verify: Record<string, unknown>
  try {
    verify = await postFacilitator(fetchImpl, `${facilitator}/verify`, envelope)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Facilitator verify failed'
    return {
      ok: false,
      response: paymentRequiredResponse(env, resource, description, amountAtomic, `Payment verification failed: ${message}`, undefined, challenge),
    }
  }

  if (verify.isValid !== true) {
    const reason = String(verify.invalidReason || verify.errorReason || verify.error || 'payment_invalid')
    return {
      ok: false,
      response: paymentRequiredResponse(env, resource, description, amountAtomic, `Payment verification failed: ${reason}`, undefined, challenge),
    }
  }

  let settle: Record<string, unknown>
  try {
    settle = await postFacilitator(fetchImpl, `${facilitator}/settle`, envelope)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Facilitator settle failed'
    return {
      ok: false,
      response: paymentRequiredResponse(env, resource, description, amountAtomic, `Payment settlement failed: ${message}`, undefined, challenge),
    }
  }

  if (settle.success !== true) {
    const reason = String(settle.errorReason || settle.invalidReason || settle.error || 'settlement_failed')
    return {
      ok: false,
      response: paymentRequiredResponse(env, resource, description, amountAtomic, `Payment settlement failed: ${reason}`, undefined, challenge),
    }
  }

  const result: SettleResult = {
    success: true,
    transaction: String(settle.transaction || ''),
    network: String(settle.network || requirements.network),
    payer: String(settle.payer || verify.payer || ''),
  }
  return { ok: true, settle: result, header: encodeBase64Json(result) }
}

export function attachPaymentResponse(response: Response, paymentHeader: string): Response {
  const headers = new Headers(response.headers)
  headers.set('X-PAYMENT-RESPONSE', paymentHeader)
  headers.set('PAYMENT-RESPONSE', paymentHeader)
  headers.set('Access-Control-Allow-Origin', '*')
  headers.set('Access-Control-Expose-Headers', 'X-PAYMENT-RESPONSE, PAYMENT-REQUIRED, PAYMENT-RESPONSE')
  return new Response(response.body, { status: response.status, headers })
}
