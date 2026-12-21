export function llmsTxt(origin: string): string {
  return `# Open Land Records API

Structured land, parcel, water-right, and curtailment records for AI agents.
This is a discovery service. Verify every record with the publishing agency.

Base URL: ${origin}

## Free discovery

- GET ${origin}/
  Service overview, pricing, and links.
- GET ${origin}/v1/health
  JSON health: ok, layer count, curtailment order count.
- GET ${origin}/v1/layers?state=CO&group=water
  Catalog of published layers (id, title, group, state, bbox, type, source, zoom).
- GET ${origin}/llms.txt
  This guide.
- GET ${origin}/openapi.json
  OpenAPI 3.1 document.

## Paid lookups (x402, USDC on Base)

Pay with the x402 exact scheme. USDC on Base:
- scheme: exact
- network: base (eip155:8453)
- asset: 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913
- amount: 6-decimal atomic units

Call a paid endpoint with no payment header to receive HTTP 402 and an accepts payload.
Retry with header X-PAYMENT or PAYMENT-SIGNATURE (base64 JSON payment payload).
Successful settlement returns header X-PAYMENT-RESPONSE.

### GET /v1/whats-here  — $0.01 (10000)

Required: lat, lon
Optional: groups, layers, radius_m (default 250)

Example:
${origin}/v1/whats-here?lat=38.4783&lon=-107.8762&groups=water,ownership

Returns coordinates, queried vs skipped layers, matched PMTiles features grouped by layer and category, active curtailment polygons containing the point, and official attributions.

### GET /v1/curtailment  — $0.005 (5000)

Optional: state, status=active|seasonal|stayed|historical, lat, lon, include_geometry=true

Example:
${origin}/v1/curtailment?state=UT&status=active
${origin}/v1/curtailment?lat=38.5733&lon=-109.5498

### GET /v1/water-right  — $0.01 (10000)

Required: state, id
Optional: lat, lon (needed to search place-of-use and point-of-diversion tiles)

Example:
${origin}/v1/water-right?state=CO&id=4100545&lat=38.4783&lon=-107.8762

## Notes

- Tile archives are read from the public R2 origin. No database is hosted.
- Default what's-here queries prioritize water, parcel, public-land, grazing, and infrastructure layers and report skipped layers when the query cap is reached.
- CORS is open for agent and browser clients.
`
}
