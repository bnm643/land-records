import { filterCatalog, layerCatalog, curtailmentRecords } from './catalog'
import { queryCurtailment } from './curtailment'
import { errorResponse, jsonResponse, optionsResponse, textResponse } from './http'
import { llmsTxt } from './llms'
import { openApiSpec } from './openapi'
import { parseWaterRightParams, runWaterRightLookup } from './waterRight'
import { parseWhatsHereParams, runWhatsHere, type LayerQuerier } from './whatsHere'
import {
  attachPaymentResponse,
  verifyAndSettle,
  type X402Env,
} from './x402'
import type { TileEnv } from './pmtiles'

export interface Env extends X402Env, TileEnv {
  SITE_BASE_URL?: string
}

export interface AppDeps {
  fetchImpl?: typeof fetch
  queryLayer?: LayerQuerier
}

const PRICES = {
  whatsHere: { usd: '0.01', atomic: '10000', description: 'Point lookup of land, parcel, water, and curtailment records' },
  curtailment: { usd: '0.005', atomic: '5000', description: 'Curtailment and administrative order search' },
  waterRight: { usd: '0.01', atomic: '10000', description: 'Water right lookup with official record link' },
} as const

function originOf(request: Request): string {
  return new URL(request.url).origin
}

function overview(origin: string) {
  const catalog = layerCatalog()
  return {
    name: 'Open Land Records API',
    version: 'v1',
    description: catalog.tagline,
    disclaimer: catalog.disclaimer,
    payment: {
      protocol: 'x402',
      scheme: 'exact',
      network: 'base',
      networkCaip: 'eip155:8453',
      asset: 'USDC',
      assetAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    },
    pricing: [
      { path: '/v1/whats-here', priceUsd: PRICES.whatsHere.usd, atomic: PRICES.whatsHere.atomic },
      { path: '/v1/curtailment', priceUsd: PRICES.curtailment.usd, atomic: PRICES.curtailment.atomic },
      { path: '/v1/water-right', priceUsd: PRICES.waterRight.usd, atomic: PRICES.waterRight.atomic },
      { path: '/v1/layers', priceUsd: '0', atomic: '0' },
      { path: '/v1/health', priceUsd: '0', atomic: '0' },
    ],
    links: {
      llms: `${origin}/llms.txt`,
      openapi: `${origin}/openapi.json`,
      layers: `${origin}/v1/layers`,
      health: `${origin}/v1/health`,
    },
  }
}

async function requirePayment(
  request: Request,
  env: Env,
  deps: AppDeps,
  amount: string,
  description: string,
): Promise<{ ok: true; header: string } | { ok: false; response: Response }> {
  const result = await verifyAndSettle({
    request,
    env,
    resource: request.url,
    description,
    amountAtomic: amount,
    fetchImpl: deps.fetchImpl,
  })
  if (!result.ok) return result
  return { ok: true, header: result.header }
}

export async function handleRequest(request: Request, env: Env, deps: AppDeps = {}): Promise<Response> {
  if (request.method === 'OPTIONS') return optionsResponse()
  if (request.method !== 'GET') return errorResponse(405, 'Method not allowed')

  const url = new URL(request.url)
  const origin = originOf(request)
  const path = url.pathname.replace(/\/+$/, '') || '/'

  if (path === '/') return jsonResponse(overview(origin))
  if (path === '/v1/health') {
    return jsonResponse({
      ok: true,
      layers: layerCatalog().layers.length,
      curtailmentOrders: curtailmentRecords().length,
    })
  }
  if (path === '/v1/layers') {
    const layers = filterCatalog(url.searchParams.get('state'), url.searchParams.get('group'))
    return jsonResponse({
      count: layers.length,
      filters: {
        state: url.searchParams.get('state'),
        group: url.searchParams.get('group'),
      },
      layers,
    })
  }
  if (path === '/llms.txt') return textResponse(llmsTxt(origin))
  if (path === '/openapi.json') return jsonResponse(openApiSpec(origin))

  if (path === '/v1/whats-here') {
    const parsed = parseWhatsHereParams(url)
    if (!parsed.ok) return errorResponse(400, parsed.error)
    const paid = await requirePayment(request, env, deps, PRICES.whatsHere.atomic, PRICES.whatsHere.description)
    if (!paid.ok) return paid.response
    const body = await runWhatsHere(env, parsed.query, deps.queryLayer)
    return attachPaymentResponse(jsonResponse(body), paid.header)
  }

  if (path === '/v1/curtailment') {
    const latRaw = url.searchParams.get('lat')
    const lonRaw = url.searchParams.get('lon')
    let lat: number | null = null
    let lon: number | null = null
    if (latRaw != null || lonRaw != null) {
      lat = Number(latRaw)
      lon = Number(lonRaw)
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return errorResponse(400, 'lat/lon must be valid coordinates when provided')
      }
    }
    const status = url.searchParams.get('status')
    if (status && !['active', 'seasonal', 'stayed', 'historical'].includes(status)) {
      return errorResponse(400, 'status must be active, seasonal, stayed, or historical')
    }
    const paid = await requirePayment(request, env, deps, PRICES.curtailment.atomic, PRICES.curtailment.description)
    if (!paid.ok) return paid.response
    const body = queryCurtailment({
      state: url.searchParams.get('state'),
      status,
      lat,
      lon,
      includeGeometry: url.searchParams.get('include_geometry') === 'true',
    })
    return attachPaymentResponse(jsonResponse(body), paid.header)
  }

  if (path === '/v1/water-right') {
    const parsed = parseWaterRightParams(url)
    if (!parsed.ok) return errorResponse(400, parsed.error)
    const paid = await requirePayment(request, env, deps, PRICES.waterRight.atomic, PRICES.waterRight.description)
    if (!paid.ok) return paid.response
    const body = await runWaterRightLookup(env, parsed.query)
    return attachPaymentResponse(jsonResponse(body), paid.header)
  }

  return errorResponse(404, 'Not found')
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await handleRequest(request, env)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Internal error'
      return errorResponse(500, message)
    }
  },
}
