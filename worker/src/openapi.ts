import { CAIP_BASE, USDC_BASE, payToAddress, type X402Env } from './x402'
import { bazaarExtension } from './discovery'

export function openApiSpec(origin: string, env: X402Env = {}) {
  const payTo = payToAddress(env)
  const paid402 = {
    description: 'Payment required. Pay USDC on Base with the x402 exact scheme, then retry with X-PAYMENT or PAYMENT-SIGNATURE.',
    headers: {
      'PAYMENT-REQUIRED': { schema: { type: 'string' }, description: 'Base64-encoded x402 payment requirements' },
    },
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/PaymentRequired' },
      },
    },
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Open Land Records API',
      version: '1.0.0',
      description:
        'Structured land, parcel, water-right, and curtailment records for AI agents. Discovery is free. Spatial lookups use HTTP 402 and settle in USDC on Base.',
      contact: { name: 'Open Land Records', url: 'https://openlandrecords.org/' },
      'x-guidance':
        'Free discovery: GET /v1/layers for the layer catalog, GET /sample for example responses, GET /.well-known/x402 for paid resource URLs, and MCP at /mcp. ' +
        'Paid lookups: GET /v1/whats-here?lat=&lon= ($0.01), GET /v1/curtailment ($0.005), GET /v1/water-right?state=&id= ($0.01), GET /v1/parcel-dossier?lat=&lon= ($0.05). ' +
        'An unpaid GET on a paid path returns HTTP 402 with extensions.bazaar; retry with X-PAYMENT or PAYMENT-SIGNATURE.',
    },
    'x-discovery': { ownershipProofs: [payTo] },
    'x-agentcash-guidance': {
      llmsTxtUrl: `${origin}/llms.txt`,
      wellKnownUrl: `${origin}/.well-known/x402`,
      mcpUrl: `${origin}/mcp`,
      sampleUrl: `${origin}/sample`,
      layersUrl: `${origin}/v1/layers`,
    },
    servers: [{ url: origin }],
    paths: {
      '/': {
        get: {
          'x-auth': { mode: 'none' },
          summary: 'Service overview',
          responses: { '200': { description: 'Pricing table and discovery links' } },
        },
      },
      '/v1/health': {
        get: {
          'x-auth': { mode: 'none' },
          summary: 'Health and record counts',
          responses: {
            '200': {
              description: 'Service health',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Health' } } },
            },
          },
        },
      },
      '/v1/layers': {
        get: {
          'x-auth': { mode: 'none' },
          summary: 'Layer catalog',
          parameters: [
            { name: 'state', in: 'query', schema: { type: 'string' }, example: 'CO' },
            { name: 'group', in: 'query', schema: { type: 'string' }, example: 'water' },
          ],
          responses: {
            '200': {
              description: 'Filterable catalog of published layers',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/LayerCatalog' } } },
            },
          },
        },
      },
      '/llms.txt': {
        get: {
          'x-auth': { mode: 'none' },
          summary: 'Plain-text agent guide',
          responses: { '200': { description: 'llms.txt', content: { 'text/plain': { schema: { type: 'string' } } } } },
        },
      },
      '/openapi.json': {
        get: {
          'x-auth': { mode: 'none' },
          summary: 'OpenAPI document',
          responses: { '200': { description: 'This document' } },
        },
      },
      '/.well-known/x402': {
        get: {
          'x-auth': { mode: 'none' },
          summary: 'x402 resource list',
          description: 'Paid resource URLs, ownership proof, and discovery links. Also served at /.well-known/x402.json.',
          responses: { '200': { description: 'x402 discovery document' } },
        },
      },
      '/sample': {
        get: {
          'x-auth': { mode: 'none' },
          summary: 'Free example responses',
          responses: { '200': { description: 'Example paid-lookup responses. Not a paid SKU.' } },
        },
      },
      '/mcp': {
        post: {
          summary: 'MCP Streamable HTTP endpoint (JSON-RPC)',
          description: 'Free tools: layers, health, sample. Paid tools: whats_here, curtailment, water_right, parcel_dossier (same x402 prices).',
          responses: { '200': { description: 'JSON-RPC response' } },
        },
      },
      '/v1/whats-here': {
        get: {
          summary: 'What is at a coordinate',
          description: 'Paid lookup. $0.01 USDC (10000 atomic units).',
          security: [{ x402: [] }],
          'x-auth': { mode: 'x402' },
          'x-payment-info': {
            protocols: [{ x402: { scheme: 'exact', network: CAIP_BASE, asset: USDC_BASE, payTo, amount: '10000' } }],
            price: { mode: 'fixed', currency: 'USD', amount: '0.01' },
            network: CAIP_BASE,
            asset: USDC_BASE,
            payTo,
          },
          'x-bazaar': bazaarExtension('/v1/whats-here').bazaar,
          parameters: [
            { name: 'lat', in: 'query', required: true, schema: { type: 'number' }, example: 38.4783 },
            { name: 'lon', in: 'query', required: true, schema: { type: 'number' }, example: -107.8762 },
            { name: 'groups', in: 'query', schema: { type: 'string' }, example: 'water,ownership' },
            { name: 'layers', in: 'query', schema: { type: 'string' }, example: 'co-pou,co-pods,co-parcels' },
            { name: 'radius_m', in: 'query', schema: { type: 'number', default: 250 } },
          ],
          responses: {
            '200': {
              description: 'Matched features, curtailments, and attributions',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/WhatsHere' } } },
            },
            '400': { description: 'Invalid coordinates or radius' },
            '402': paid402,
          },
        },
      },
      '/v1/curtailment': {
        get: {
          summary: 'Curtailment and administrative orders',
          description: 'Paid lookup. $0.005 USDC (5000 atomic units).',
          security: [{ x402: [] }],
          'x-auth': { mode: 'x402' },
          'x-payment-info': {
            protocols: [{ x402: { scheme: 'exact', network: CAIP_BASE, asset: USDC_BASE, payTo, amount: '5000' } }],
            price: { mode: 'fixed', currency: 'USD', amount: '0.005' },
            network: CAIP_BASE,
            asset: USDC_BASE,
            payTo,
          },
          'x-bazaar': bazaarExtension('/v1/curtailment').bazaar,
          parameters: [
            { name: 'state', in: 'query', schema: { type: 'string' }, example: 'UT' },
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'seasonal', 'stayed', 'historical'] } },
            { name: 'lat', in: 'query', schema: { type: 'number' }, example: 38.5733 },
            { name: 'lon', in: 'query', schema: { type: 'number' }, example: -109.5498 },
            { name: 'include_geometry', in: 'query', schema: { type: 'boolean' } },
          ],
          responses: {
            '200': {
              description: 'Normalized curtailment records',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/CurtailmentResponse' } } },
            },
            '402': paid402,
          },
        },
      },
      '/v1/water-right': {
        get: {
          summary: 'Water right lookup',
          description: 'Paid lookup. $0.01 USDC (10000 atomic units).',
          security: [{ x402: [] }],
          'x-auth': { mode: 'x402' },
          'x-payment-info': {
            protocols: [{ x402: { scheme: 'exact', network: CAIP_BASE, asset: USDC_BASE, payTo, amount: '10000' } }],
            price: { mode: 'fixed', currency: 'USD', amount: '0.01' },
            network: CAIP_BASE,
            asset: USDC_BASE,
            payTo,
          },
          'x-bazaar': bazaarExtension('/v1/water-right').bazaar,
          parameters: [
            { name: 'state', in: 'query', required: true, schema: { type: 'string' }, example: 'CO' },
            { name: 'id', in: 'query', required: true, schema: { type: 'string' }, example: '4100545' },
            { name: 'lat', in: 'query', schema: { type: 'number' }, example: 38.4783 },
            { name: 'lon', in: 'query', schema: { type: 'number' }, example: -107.8762 },
          ],
          responses: {
            '200': {
              description: 'Official record link, matching curtailments, and nearby POU/POD features',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/WaterRight' } } },
            },
            '400': { description: 'Missing state or id' },
            '402': paid402,
          },
        },
      },
      '/v1/parcel-dossier': {
        get: {
          summary: 'Composite parcel dossier',
          description: 'Paid lookup. $0.05 USDC (50000 atomic units). Includes energyAndConnectivity (nearest substation and transmission line, BLM mineral leases, FCC ASR towers, broadband availability when the public source responds), USDA NRCS Soil Data Access SSURGO soils (map unit, farmland class, capability class, NCCPI, drainage, hydric rating), and EPA Superfund, brownfield, and ECHO environmental risk within about 2 miles. Partial sections are returned when an upstream source times out; a soils timeout is marked unavailable.',
          security: [{ x402: [] }],
          'x-auth': { mode: 'x402' },
          'x-payment-info': {
            protocols: [{ x402: { scheme: 'exact', network: CAIP_BASE, asset: USDC_BASE, payTo, amount: '50000' } }],
            price: { mode: 'fixed', currency: 'USD', amount: '0.05' },
            network: CAIP_BASE,
            asset: USDC_BASE,
            payTo,
          },
          'x-bazaar': bazaarExtension('/v1/parcel-dossier').bazaar,
          parameters: [
            { name: 'lat', in: 'query', required: true, schema: { type: 'number' }, example: 38.4783 },
            { name: 'lon', in: 'query', required: true, schema: { type: 'number' }, example: -107.8762 },
          ],
          responses: {
            '200': {
              description: 'Structured property dossier with source attribution on every section, including EPA environmental risk',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ParcelDossier' } } },
            },
            '400': { description: 'Invalid coordinates' },
            '402': paid402,
          },
        },
      },
    },
    components: {
      schemas: {
        Health: {
          type: 'object',
          required: ['ok', 'layers', 'curtailmentOrders'],
          properties: {
            ok: { type: 'boolean' },
            layers: { type: 'integer' },
            curtailmentOrders: { type: 'integer' },
          },
        },
        PaymentRequired: {
          type: 'object',
          required: ['x402Version', 'accepts'],
          properties: {
            x402Version: { type: 'integer' },
            error: { type: 'string' },
            accepts: {
              type: 'array',
              items: {
                type: 'object',
                required: ['scheme', 'network', 'maxAmountRequired', 'asset', 'payTo', 'resource', 'description', 'mimeType', 'maxTimeoutSeconds'],
                properties: {
                  scheme: { type: 'string', const: 'exact' },
                  network: { type: 'string', examples: ['base', 'eip155:8453'] },
                  maxAmountRequired: { type: 'string', examples: ['10000'] },
                  asset: { type: 'string', examples: ['0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'] },
                  payTo: { type: 'string' },
                  resource: { type: 'string' },
                  description: { type: 'string' },
                  mimeType: { type: 'string' },
                  maxTimeoutSeconds: { type: 'integer' },
                },
              },
            },
          },
        },
        LayerCatalog: {
          type: 'object',
          properties: {
            count: { type: 'integer' },
            layers: { type: 'array', items: { $ref: '#/components/schemas/Layer' } },
          },
        },
        Layer: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            label: { type: 'string' },
            group: { type: 'string' },
            state: { type: ['string', 'null'] },
            bbox: { type: ['array', 'null'], items: { type: 'number' } },
            type: { type: 'string' },
            source: { type: ['string', 'null'] },
            minzoom: { type: ['number', 'null'] },
            maxzoom: { type: ['number', 'null'] },
          },
        },
        WhatsHere: {
          type: 'object',
          properties: {
            coordinates: { type: 'object' },
            queriedLayers: { type: 'array', items: { type: 'string' } },
            skippedLayers: { type: 'array' },
            matches: { type: 'object' },
            curtailments: { type: 'array' },
            attributions: { type: 'array' },
          },
        },
        CurtailmentResponse: {
          type: 'object',
          properties: {
            count: { type: 'integer' },
            records: { type: 'array' },
          },
        },
        WaterRight: {
          type: 'object',
          properties: {
            state: { type: 'string' },
            id: { type: 'string' },
            officialRecord: { type: ['string', 'null'] },
            curtailments: { type: 'array' },
            matches: { type: 'object' },
          },
        },
        ParcelDossier: {
          type: 'object',
          properties: {
            coordinates: { type: 'object' },
            parcel: { type: 'object' },
            publicLand: { type: 'object' },
            water: { type: 'object' },
            flood: { type: 'object' },
            soils: {
              type: 'object',
              properties: {
                status: { type: 'string', enum: ['ok', 'empty', 'unavailable', 'error'] },
                source: { type: 'string' },
                officialRecord: { type: 'string' },
                records: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      mapUnitKey: { type: 'string' },
                      mapUnitSymbol: { type: 'string' },
                      mapUnitName: { type: 'string' },
                      farmlandClass: { type: 'string' },
                      capabilityClass: { type: 'string' },
                      nccpiOverall: { type: ['number', 'null'] },
                      nccpiCorn: { type: ['number', 'null'] },
                      nccpiSmallGrains: { type: ['number', 'null'] },
                      drainageClass: { type: 'string' },
                      hydricRating: { type: 'string' },
                      name: { type: 'string' },
                      key: { type: 'string' },
                    },
                  },
                },
              },
            },
            wetlands: { type: 'object' },
            dams: { type: 'object' },
            incentives: { type: 'object' },
            infrastructure: { type: 'object' },
            energyAndConnectivity: { type: 'object' },
            environmentalRisk: { type: 'object' },
            partial: { type: 'boolean' },
          },
        },
      },
      securitySchemes: {
        x402: {
          type: 'apiKey',
          in: 'header',
          name: 'X-PAYMENT',
          description: 'Base64-encoded x402 payment payload. PAYMENT-SIGNATURE is also accepted.',
        },
      },
    },
  }
}
