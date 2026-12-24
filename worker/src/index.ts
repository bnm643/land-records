import { filterCatalog, layerCatalog, curtailmentRecords } from './catalog'
import { queryCurtailment } from './curtailment'
import {
  DISCOVERY_LINK,
  PAID_ROUTES,
  bazaarExtension,
  isPaidPath,
  robotsTxt,
  sampleResponse,
  wellKnownX402,
  type PaidPath,
} from './discovery'
import { handleEventsRequest, isEventsPath } from './events'
import type { EventStore } from './eventStore'
import { errorResponse, jsonResponse, optionsResponse, textResponse } from './http'
import { llmsTxt } from './llms'
import { handleMcp, mcpDescriptor } from './mcp'
import { openApiSpec } from './openapi'
import { parseParcelDossierParams, runParcelDossier } from './parcelDossier'
import { parseWaterRightParams, runWaterRightLookup } from './waterRight'
import { parseWhatsHereParams, runWhatsHere, type LayerQuerier } from './whatsHere'
import {
  attachPaymentResponse,
  readPaymentHeader,
  verifyAndSettle,
  type X402Env,
} from './x402'
import type { TileEnv } from './pmtiles'

export interface Env extends X402Env, TileEnv {
  SITE_BASE_URL?: string
  MAP_EVENTS?: D1Database
  EVENTS_ADMIN_TOKEN?: string
}

export interface AppDeps {
  fetchImpl?: typeof fetch
  queryLayer?: LayerQuerier
  eventStore?: EventStore
  now?: () => number
}

const PRICES = {
  whatsHere: { usd: '0.01', atomic: '10000', description: 'Point lookup of land, parcel, water, and curtailment records' },
  curtailment: { usd: '0.005', atomic: '5000', description: 'Curtailment and administrative order search' },
  waterRight: { usd: '0.01', atomic: '10000', description: 'Water right lookup with official record link' },
  parcelDossier: { usd: '0.05', atomic: '50000', description: 'Composite parcel dossier from official land, water, hazard, soil, infrastructure, wetland, dam, incentive, energy, and EPA environmental risk sources' },
} as const

const PRICE_FOR_PATH: Record<PaidPath, { atomic: string; description: string }> = {
  '/v1/whats-here': PRICES.whatsHere,
  '/v1/curtailment': PRICES.curtailment,
  '/v1/water-right': PRICES.waterRight,
  '/v1/parcel-dossier': PRICES.parcelDossier,
}

function originOf(request: Request): string {
  return new URL(request.url).origin
}

function withDiscoveryLinks(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set('Link', DISCOVERY_LINK)
  return new Response(response.body, { status: response.status, headers })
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
      { path: '/v1/parcel-dossier', priceUsd: PRICES.parcelDossier.usd, atomic: PRICES.parcelDossier.atomic },
      { path: '/v1/layers', priceUsd: '0', atomic: '0' },
      { path: '/v1/health', priceUsd: '0', atomic: '0' },
      { path: '/sample', priceUsd: '0', atomic: '0' },
    ],
    resourceCount: Object.keys(PAID_ROUTES).length,
    links: {
      llms: `${origin}/llms.txt`,
      openapi: `${origin}/openapi.json`,
      wellKnown: `${origin}/.well-known/x402`,
      mcp: `${origin}/mcp`,
      sample: `${origin}/sample`,
      layers: `${origin}/v1/layers`,
      health: `${origin}/v1/health`,
      site: 'https://openlandrecords.org/',
    },
  }
}

async function requirePayment(
  request: Request,
  env: Env,
  deps: AppDeps,
  path: PaidPath,
): Promise<{ ok: true; header: string } | { ok: false; response: Response }> {
  const price = PRICE_FOR_PATH[path]
  const result = await verifyAndSettle({
    request,
    env,
    resource: request.url,
    description: price.description,
    amountAtomic: price.atomic,
    fetchImpl: deps.fetchImpl,
    challenge: {
      resourceUrl: `${originOf(request)}${path}`,
      extensions: bazaarExtension(path),
    },
  })
  if (!result.ok) return result
  return { ok: true, header: result.header }
}

function parseCurtailment(url: URL):
  | { ok: true; query: { state: string | null; status: string | null; lat: number | null; lon: number | null; includeGeometry: boolean } }
  | { ok: false; error: string } {
  const latRaw = url.searchParams.get('lat')
  const lonRaw = url.searchParams.get('lon')
  let lat: number | null = null
  let lon: number | null = null
  if (latRaw != null || lonRaw != null) {
    lat = Number(latRaw)
    lon = Number(lonRaw)
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return { ok: false, error: 'lat/lon must be valid coordinates when provided' }
    }
  }
  const status = url.searchParams.get('status')
  if (status && !['active', 'seasonal', 'stayed', 'historical'].includes(status)) {
    return { ok: false, error: 'status must be active, seasonal, stayed, or historical' }
  }
  return {
    ok: true,
    query: {
      state: url.searchParams.get('state'),
      status,
      lat,
      lon,
      includeGeometry: url.searchParams.get('include_geometry') === 'true',
    },
  }
}

export async function handleRequest(request: Request, env: Env, deps: AppDeps = {}): Promise<Response> {
  const url = new URL(request.url)
  const origin = originOf(request)
  const path = url.pathname.replace(/\/+$/, '') || '/'

  if (isEventsPath(path)) return handleEventsRequest(request, env, deps, path)

  if (request.method === 'OPTIONS') return optionsResponse()

  if (path === '/mcp') {
    if (request.method === 'GET') return jsonResponse(mcpDescriptor(origin))
    if (request.method === 'POST') {
      const out = await handleMcp(request, origin, inner => handleRequest(inner, env, deps))
      if (out.length === 0) return new Response(null, { status: 202, headers: { 'Access-Control-Allow-Origin': '*' } })
      return jsonResponse(out.length === 1 ? out[0] : out)
    }
    return errorResponse(405, 'Method not allowed')
  }

  // Discovery probes may use HEAD; answer like GET without a body.
  const isHead = request.method === 'HEAD'
  if (request.method !== 'GET' && !isHead) return errorResponse(405, 'Method not allowed')
  const response = await routeGet(isHead ? new Request(request.url, { headers: request.headers }) : request, env, deps, url, origin, path)
  if (!isHead) return response
  return new Response(null, { status: response.status, headers: response.headers })
}

async function routeGet(
  request: Request,
  env: Env,
  deps: AppDeps,
  url: URL,
  origin: string,
  path: string,
): Promise<Response> {
  if (path === '/') return withDiscoveryLinks(jsonResponse(overview(origin)))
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
  if (path === '/llms.txt') return withDiscoveryLinks(textResponse(llmsTxt(origin)))
  if (path === '/openapi.json') return withDiscoveryLinks(jsonResponse(openApiSpec(origin, env)))
  if (path === '/.well-known/x402' || path === '/.well-known/x402.json') {
    return withDiscoveryLinks(jsonResponse(wellKnownX402(origin, env)))
  }
  if (path === '/sample') return jsonResponse(sampleResponse(origin))
  if (path === '/robots.txt') return textResponse(robotsTxt(origin))

  if (isPaidPath(path)) {
    // Unauthenticated probes always reach the 402 challenge, even without query parameters,
    // so discovery crawlers can index the route. Parameter checks run only for paying requests,
    // before verification or settlement, so an invalid paid request is never charged.
    if (!readPaymentHeader(request)) {
      const unpaid = await requirePayment(request, env, deps, path)
      return unpaid.ok ? errorResponse(500, 'Unexpected payment state') : unpaid.response
    }

    if (path === '/v1/whats-here') {
      const parsed = parseWhatsHereParams(url)
      if (!parsed.ok) return errorResponse(400, parsed.error)
      const paid = await requirePayment(request, env, deps, path)
      if (!paid.ok) return paid.response
      const body = await runWhatsHere(env, parsed.query, deps.queryLayer)
      return attachPaymentResponse(jsonResponse(body), paid.header)
    }

    if (path === '/v1/curtailment') {
      const parsed = parseCurtailment(url)
      if (!parsed.ok) return errorResponse(400, parsed.error)
      const paid = await requirePayment(request, env, deps, path)
      if (!paid.ok) return paid.response
      return attachPaymentResponse(jsonResponse(queryCurtailment(parsed.query)), paid.header)
    }

    if (path === '/v1/parcel-dossier') {
      const parsed = parseParcelDossierParams(url)
      if (!parsed.ok) return errorResponse(400, parsed.error)
      const paid = await requirePayment(request, env, deps, path)
      if (!paid.ok) return paid.response
      const body = await runParcelDossier(env, parsed.query, { queryLayer: deps.queryLayer, fetchImpl: deps.fetchImpl })
      return attachPaymentResponse(jsonResponse(body), paid.header)
    }

    const parsed = parseWaterRightParams(url)
    if (!parsed.ok) return errorResponse(400, parsed.error)
    const paid = await requirePayment(request, env, deps, path)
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
