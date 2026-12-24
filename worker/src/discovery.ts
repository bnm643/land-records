import { CAIP_BASE, USDC_BASE, payToAddress, type X402Env } from './x402'

export const PAID_ROUTES = {
  '/v1/whats-here': {
    name: 'whats_here',
    usd: '0.01',
    atomic: '10000',
    description:
      'Point lookup: land, parcel, public-land, grazing, water-right place-of-use and point-of-diversion features, and active curtailment polygons at a latitude/longitude. $0.01 USDC on Base.',
    queryParams: { lat: '38.4783', lon: '-107.8762', groups: 'water,ownership', layers: '', radius_m: '250' },
    outputSchema: {
      type: 'object',
      properties: {
        coordinates: { type: 'object', properties: { lat: { type: 'number' }, lon: { type: 'number' } } },
        radiusM: { type: 'number' },
        states: { type: 'array', items: { type: 'string' } },
        queriedLayers: { type: 'array', items: { type: 'string' } },
        skippedLayers: { type: 'array' },
        matches: { type: 'object' },
        matchesByCategory: { type: 'object' },
        curtailments: { type: 'array' },
        attributions: { type: 'array' },
        errors: { type: 'array' },
        disclaimer: { type: 'string' },
      },
      required: ['coordinates', 'queriedLayers', 'matches', 'curtailments', 'attributions'],
    },
    outputExample: {
      coordinates: { lat: 38.4783, lon: -107.8762 },
      radiusM: 250,
      states: ['CO'],
      queriedLayers: ['co-pou', 'co-pods', 'co-parcels'],
      skippedLayers: [],
      matches: { 'co-parcels': [{ layerId: 'co-parcels', distanceM: 0, properties: { pid: 'R001' } }] },
      matchesByCategory: {},
      curtailments: [],
      attributions: ['Colorado Division of Water Resources'],
      errors: [],
      disclaimer: 'Discovery service. Verify every record with the publishing agency.',
    },
  },
  '/v1/curtailment': {
    name: 'curtailment',
    usd: '0.005',
    atomic: '5000',
    description:
      'Curtailment and administrative water orders, filterable by state, status (active, seasonal, stayed, historical), or a point inside the order area. $0.005 USDC on Base.',
    queryParams: { state: 'UT', status: 'active', lat: '', lon: '', include_geometry: 'false' },
    outputSchema: {
      type: 'object',
      properties: {
        count: { type: 'integer' },
        filters: { type: 'object' },
        records: { type: 'array', items: { type: 'object' } },
      },
      required: ['count', 'filters', 'records'],
    },
    outputExample: {
      count: 1,
      filters: { state: 'UT', status: 'active', lat: null, lon: null },
      records: [{ id: 'example-order', state: 'UT', status: 'active', title: 'Example curtailment order' }],
    },
  },
  '/v1/water-right': {
    name: 'water_right',
    usd: '0.01',
    atomic: '10000',
    description:
      'Water right lookup by state and right id: official agency record link, matching curtailment orders, and place-of-use / point-of-diversion features when lat/lon are given. $0.01 USDC on Base.',
    queryParams: { state: 'CO', id: '4100545', lat: '38.4783', lon: '-107.8762' },
    outputSchema: {
      type: 'object',
      properties: {
        state: { type: 'string' },
        id: { type: 'string' },
        coordinates: { type: ['object', 'null'] },
        statesAtPoint: { type: 'array', items: { type: 'string' } },
        officialRecord: { type: ['string', 'null'] },
        officialRecordFromPou: { type: ['string', 'null'] },
        curtailments: { type: 'array' },
        queriedLayers: { type: 'array' },
        matches: { type: 'object' },
        notes: { type: 'array' },
        disclaimer: { type: 'string' },
      },
      required: ['state', 'id', 'officialRecord', 'curtailments', 'matches'],
    },
    outputExample: {
      state: 'CO',
      id: '4100545',
      coordinates: { lat: 38.4783, lon: -107.8762 },
      statesAtPoint: ['CO'],
      officialRecord: 'https://dwr.state.co.us/',
      officialRecordFromPou: 'https://dwr.state.co.us/',
      curtailments: [],
      queriedLayers: ['co-pou', 'co-pods'],
      matches: { pou: [], pod: [] },
      notes: [],
      disclaimer: 'Discovery service. Verify every record with the publishing agency.',
    },
  },
  '/v1/parcel-dossier': {
    name: 'parcel_dossier',
    usd: '0.05',
    atomic: '50000',
    description:
      'Composite property dossier at a latitude/longitude: parcel, owner, and acreage from published tiles or live parcel services, public-land status, nearby water rights and wells, FEMA flood zone, SSURGO soils with NCCPI, nearest infrastructure, NWI wetlands, NID dams, federal incentive tracts, energyAndConnectivity, and EPA environmental risk (Superfund NPL, brownfields, and ECHO facilities within about 2 miles). Each section carries source attribution. $0.05 USDC on Base.',
    queryParams: { lat: '38.4783', lon: '-107.8762' },
    outputSchema: {
      type: 'object',
      properties: {
        coordinates: { type: 'object', properties: { lat: { type: 'number' }, lon: { type: 'number' } } },
        states: { type: 'array', items: { type: 'string' } },
        parcel: { type: 'object' },
        publicLand: { type: 'object' },
        water: { type: 'object' },
        flood: { type: 'object' },
        soils: { type: 'object' },
        wetlands: { type: 'object' },
        dams: { type: 'object' },
        incentives: { type: 'object' },
        infrastructure: { type: 'object' },
        energyAndConnectivity: { type: 'object' },
        environmentalRisk: { type: 'object' },
        partial: { type: 'boolean' },
        disclaimer: { type: 'string' },
      },
      required: ['coordinates', 'parcel', 'publicLand', 'water', 'flood', 'soils', 'partial'],
    },
    outputExample: {
      coordinates: { lat: 38.4783, lon: -107.8762 },
      states: ['CO'],
      parcel: {
        status: 'ok',
        source: 'Colorado parcel records',
        officialRecord: 'https://openlandrecords.org/',
        records: [{ parcelId: 'R001', owner: 'Example Owner', acres: '12.4', county: 'Montrose' }],
      },
      publicLand: { status: 'empty', source: 'PAD-US', officialRecord: 'https://www.usgs.gov/', records: [] },
      water: { status: 'ok', source: 'Colorado Division of Water Resources', officialRecord: 'https://dwr.state.co.us/', records: [] },
      flood: { status: 'ok', source: 'Federal Emergency Management Agency National Flood Hazard Layer', officialRecord: 'https://msc.fema.gov/portal/home', records: [{ zone: 'X', subtype: '', id: '' }] },
      soils: {
        status: 'ok',
        source: 'U.S. Department of Agriculture SSURGO',
        officialRecord: 'https://websoilsurvey.nrcs.usda.gov/app/',
        records: [{
          mapUnitKey: '123456',
          mapUnitSymbol: 'ExA',
          mapUnitName: 'Example loam',
          farmlandClass: 'Farmland of statewide importance',
          capabilityClass: '3e',
          nccpiOverall: 0.42,
          nccpiCorn: 0.38,
          nccpiSmallGrains: 0.45,
          drainageClass: 'Well drained',
          hydricRating: '0% hydric · group B',
          name: 'Example loam',
          key: '123456',
        }],
      },
      wetlands: { status: 'empty', source: 'U.S. Fish and Wildlife Service National Wetlands Inventory', officialRecord: 'https://www.fws.gov/program/national-wetlands-inventory', records: [] },
      dams: { status: 'empty', source: 'U.S. Army Corps of Engineers National Inventory of Dams', officialRecord: 'https://nid.sec.usace.army.mil/', records: [] },
      incentives: { status: 'empty', source: 'HUD Opportunity Zones, DOE IRA Energy Communities, and SBA HUBZones', officialRecord: 'https://www.cdfifund.gov/opportunity-zones', records: [] },
      infrastructure: { status: 'ok', source: 'HIFLD / EIA', officialRecord: 'https://atlas.eia.gov/', records: [] },
      environmentalRisk: {
        status: 'ok',
        source: 'U.S. Environmental Protection Agency SEMS NPL, ACRES brownfields, and ECHO facilities',
        officialRecord: 'https://www.epa.gov/superfund/search-superfund-sites-where-you-live',
        radiusMiles: 2,
        superfundSites: { count: 0, nearest: [] },
        brownfieldSites: { count: 1, nearest: [{ name: 'Example Brownfield', id: '110000000002', distanceMiles: 0.42 }] },
        echoFacilities: { count: 1, nearest: [{ name: 'Example Facility', registryId: '110000000003', activeViolations: true, quartersInNoncompliance: 2, distanceMiles: 0.18 }] },
      },
      partial: false,
      disclaimer: 'Discovery service. Verify every record with the publishing agency.',
    },
  },
} as const

export type PaidPath = keyof typeof PAID_ROUTES

export function isPaidPath(path: string): path is PaidPath {
  return path in PAID_ROUTES
}

const BAZAAR_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: {
    input: {
      type: 'object',
      properties: {
        type: { type: 'string', const: 'http' },
        method: { type: 'string', enum: ['GET', 'HEAD'] },
        queryParams: { type: 'object', additionalProperties: { type: 'string' } },
        headers: { type: 'object', additionalProperties: { type: 'string' } },
      },
      required: ['type', 'method'],
      additionalProperties: false,
    },
    output: {
      type: 'object',
      properties: {
        type: { type: 'string' },
        example: { type: 'object' },
        schema: { type: 'object' },
      },
    },
  },
  required: ['input'],
}

/** Bazaar discovery extension for a paid route, same shape as other x402 shops publish on their 402s. */
export function bazaarExtension(path: PaidPath) {
  const route = PAID_ROUTES[path]
  return {
    bazaar: {
      info: {
        input: {
          type: 'http',
          method: 'GET',
          queryParams: { ...route.queryParams },
        },
        output: {
          type: 'json',
          example: route.outputExample,
          schema: route.outputSchema,
        },
      },
      schema: BAZAAR_SCHEMA,
    },
  }
}

export function wellKnownX402(origin: string, env: X402Env) {
  const resources = (Object.keys(PAID_ROUTES) as PaidPath[]).map(path => `${origin}${path}`)
  return {
    version: 1,
    resources,
    ownershipProofs: [payToAddress(env)],
    openapi: `${origin}/openapi.json`,
    wellKnown: `${origin}/.well-known/x402`,
    llmsTxt: `${origin}/llms.txt`,
    mcp: `${origin}/mcp`,
    sample: `${origin}/sample`,
    site: 'https://openlandrecords.org/',
    extra: {
      resourceCount: resources.length,
      network: CAIP_BASE,
      asset: USDC_BASE,
      pricing: (Object.keys(PAID_ROUTES) as PaidPath[]).map(path => ({
        resource: `${origin}${path}`,
        priceUsd: PAID_ROUTES[path].usd,
        amountAtomic: PAID_ROUTES[path].atomic,
      })),
    },
    instructions:
      'An unpaid GET of each resource returns HTTP 402 with an x402 challenge (PAYMENT-REQUIRED header and JSON body) carrying extensions.bazaar input and output metadata. ' +
      'Settlement is USDC on Base (eip155:8453), exact scheme. Retry with the X-PAYMENT or PAYMENT-SIGNATURE header. ' +
      'Probes without query parameters still receive the 402 challenge; missing or invalid parameters return HTTP 400 only after payment, and are not charged. ' +
      `Free discovery: ${origin}/openapi.json, ${origin}/llms.txt, ${origin}/v1/layers, ${origin}/sample, and MCP at ${origin}/mcp.`,
  }
}

export function sampleResponse(origin: string) {
  return {
    example: true,
    comment: 'Free example responses for the paid lookups. HTTP 200. Not a paid SKU.',
    howToUse: [
      `Free layer catalog: GET ${origin}/v1/layers?state=CO&group=water (HTTP 200).`,
      `GET ${origin}/v1/whats-here?lat=38.4783&lon=-107.8762 ($0.01).`,
      `GET ${origin}/v1/curtailment?state=UT&status=active ($0.005).`,
      `GET ${origin}/v1/water-right?state=CO&id=4100545&lat=38.4783&lon=-107.8762 ($0.01).`,
      `GET ${origin}/v1/parcel-dossier?lat=38.4783&lon=-107.8762 ($0.05).`,
    ],
    samples: Object.fromEntries(
      (Object.keys(PAID_ROUTES) as PaidPath[]).map(path => [
        path,
        { priceUsd: PAID_ROUTES[path].usd, example: PAID_ROUTES[path].outputExample },
      ]),
    ),
  }
}

export function robotsTxt(origin: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    '',
    '# MITNC-1.0 reserves rights against Anthropic crawlers and training systems.',
    'User-agent: ClaudeBot',
    'Disallow: /',
    '',
    'User-agent: anthropic-ai',
    'Disallow: /',
    '',
    'User-agent: Claude-Web',
    'Disallow: /',
    '',
    `# llms.txt: ${origin}/llms.txt`,
    `# OpenAPI: ${origin}/openapi.json`,
    `# x402 resources: ${origin}/.well-known/x402`,
    '',
  ].join('\n')
}

export const DISCOVERY_LINK =
  '</llms.txt>; rel="llms-txt"; type="text/plain", </openapi.json>; rel="service-desc"; type="application/json", </.well-known/x402>; rel="describedby"; type="application/json"'
