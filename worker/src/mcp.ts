import { PAID_ROUTES, type PaidPath } from './discovery'

interface RpcRequest {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: Record<string, unknown>
}

const PAYMENT_PROP = {
  x_payment: {
    type: 'string',
    description: 'Optional x402 payment payload (base64 JSON) forwarded as the X-PAYMENT header.',
  },
}

function toolDefs(origin: string) {
  const paid = (Object.keys(PAID_ROUTES) as PaidPath[]).map(path => {
    const route = PAID_ROUTES[path]
    const props: Record<string, unknown> = { ...PAYMENT_PROP }
    for (const key of Object.keys(route.queryParams)) {
      props[key] = { type: 'string', description: `Query parameter ${key}${route.queryParams[key as keyof typeof route.queryParams] ? ` (example ${route.queryParams[key as keyof typeof route.queryParams]})` : ''}.` }
    }
    return {
      name: route.name,
      description: `GET ${origin}${path} — $${route.usd} USDC on Base. ${route.description} An unpaid call returns the HTTP 402 x402 challenge. Not a new SKU.`,
      inputSchema: { type: 'object', properties: props, additionalProperties: false },
      annotations: { readOnlyHint: true },
    }
  })
  const free = [
    ['layers', `Free catalog of published layers. GET ${origin}/v1/layers. Optional state and group filters.`, { state: { type: 'string' }, group: { type: 'string' } }],
    ['health', `Free health check. GET ${origin}/v1/health.`, {}],
    ['sample', `Free example responses for the paid lookups. GET ${origin}/sample.`, {}],
  ] as const
  return [
    ...free.map(([name, description, properties]) => ({
      name,
      description,
      inputSchema: { type: 'object', properties, additionalProperties: false },
      annotations: { readOnlyHint: true },
    })),
    ...paid,
  ]
}

export function mcpDescriptor(origin: string) {
  return {
    mcp: true,
    url: `${origin}/mcp`,
    transport: 'streamable-http',
    protocolVersion: '2025-03-26',
    tools: toolDefs(origin).length,
    paidGets: Object.keys(PAID_ROUTES),
    freeTools: ['layers', 'health', 'sample'],
  }
}

function rpcResult(id: RpcRequest['id'], result: unknown) {
  return { jsonrpc: '2.0', id: id ?? null, result }
}

function rpcError(id: RpcRequest['id'], code: number, message: string) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } }
}

const TOOL_PATHS: Record<string, string> = {
  layers: '/v1/layers',
  health: '/v1/health',
  sample: '/sample',
  whats_here: '/v1/whats-here',
  curtailment: '/v1/curtailment',
  water_right: '/v1/water-right',
  parcel_dossier: '/v1/parcel-dossier',
}

async function callTool(
  origin: string,
  name: string,
  args: Record<string, unknown>,
  dispatch: (request: Request) => Promise<Response>,
) {
  const path = TOOL_PATHS[name]
  if (!path) return null
  const url = new URL(path, origin)
  const headers = new Headers()
  for (const [key, value] of Object.entries(args)) {
    if (value == null || value === '') continue
    if (key === 'x_payment') headers.set('X-PAYMENT', String(value))
    else url.searchParams.set(key, String(value))
  }
  const response = await dispatch(new Request(url, { headers }))
  const text = await response.text()
  let structured: unknown = text
  try {
    structured = JSON.parse(text)
  } catch {
    // keep text
  }
  const paymentRequired = response.headers.get('PAYMENT-REQUIRED')
  return {
    content: [{ type: 'text', text }],
    structuredContent: typeof structured === 'object' && structured ? structured : undefined,
    isError: response.status >= 400 && response.status !== 402,
    _meta: {
      httpStatus: response.status,
      ...(paymentRequired ? { 'x402/paymentRequired': paymentRequired } : {}),
    },
  }
}

export async function handleMcp(
  request: Request,
  origin: string,
  dispatch: (request: Request) => Promise<Response>,
): Promise<unknown[]> {
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return [rpcError(null, -32700, 'Parse error')]
  }
  const batch = Array.isArray(payload) ? payload : [payload]
  const out: unknown[] = []
  for (const item of batch as RpcRequest[]) {
    const method = item?.method || ''
    if (item?.id === undefined && method.startsWith('notifications/')) continue
    if (method === 'initialize') {
      out.push(rpcResult(item.id, {
        protocolVersion: '2025-03-26',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'open-land-records-api', version: '1.0.0' },
        instructions: `Open Land Records API. Free tools: layers, health, sample. Paid tools (x402, USDC on Base): whats_here $0.01, curtailment $0.005, water_right $0.01, parcel_dossier $0.05. Discovery: ${origin}/.well-known/x402`,
      }))
    } else if (method === 'ping') {
      out.push(rpcResult(item.id, {}))
    } else if (method === 'tools/list') {
      out.push(rpcResult(item.id, { tools: toolDefs(origin) }))
    } else if (method === 'tools/call') {
      const name = String(item.params?.name || '')
      const args = (item.params?.arguments || {}) as Record<string, unknown>
      const result = await callTool(origin, name, args, dispatch)
      out.push(result ? rpcResult(item.id, result) : rpcError(item.id, -32602, `Unknown tool: ${name}`))
    } else {
      out.push(rpcError(item.id, -32601, `Method not found: ${method}`))
    }
  }
  return out
}
