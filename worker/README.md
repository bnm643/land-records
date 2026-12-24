# Open Land Records API (x402 Worker)

Prototype Cloudflare Worker that lets AI agents query structured land, parcel, water-right, and curtailment records. Discovery is free. Spatial lookups use HTTP 402 and settle in USDC on Base. Tile archives stay on the public R2 origin, so this Worker does not host a database.

## Endpoints

| Path | Price | Purpose |
| --- | --- | --- |
| `GET /` | free | Overview, pricing, discovery links |
| `GET /v1/health` | free | `{ ok, layers, curtailmentOrders }` |
| `GET /v1/layers` | free | Catalog from `public/data/layers.json` (`?state=&group=`) |
| `GET /llms.txt` | free | Agent guide |
| `GET /openapi.json` | free | OpenAPI 3.1 |
| `GET /v1/whats-here` | $0.01 | Point lookup against PMTiles + curtailment polygons |
| `GET /v1/curtailment` | $0.005 | Curtailment search (`state`, `status`, optional `lat`/`lon`) |
| `GET /v1/water-right` | $0.01 | Water-right lookup (`state`, `id`, optional `lat`/`lon`) |
| `GET /v1/parcel-dossier` | $0.05 | Composite parcel, public-land, water, flood, soils, infrastructure, wetlands, dams, incentive, and energy/connectivity dossier (`lat`, `lon`) |
| `POST /events` | free | First-party anonymous map interaction beacon from `https://openlandrecords.org` |
| `GET /events/summary` | admin | Human vs bot traffic digest. Requires `Authorization: Bearer $EVENTS_ADMIN_TOKEN`. |

Example paid query (Montrose, Colorado):

```
/v1/whats-here?lat=38.4783&lon=-107.8762
/v1/water-right?state=CO&id=4100545&lat=38.4783&lon=-107.8762
/v1/parcel-dossier?lat=38.4783&lon=-107.8762
```

## Payment

Unpaid calls to paid endpoints return HTTP 402 with an x402 `accepts` payload (`scheme: exact`, `network: base` / `eip155:8453`, Base USDC). Retry with `X-PAYMENT` or `PAYMENT-SIGNATURE`. The Worker calls the configured facilitator `/verify` then `/settle`.

## Configuration

| Variable | Default |
| --- | --- |
| `TILE_BASE_URL` | `https://pub-3b137df492f0441da681070e77bf4091.r2.dev` |
| `SITE_BASE_URL` | `https://openlandrecords.org` |
| `X402_PAY_TO` | `0x56877Dc8ebe46EE425B4BbDAB0a76f7DeCB9dDbF` |
| `X402_FACILITATOR_URL` | `https://facilitator.payai.network` |
| `TILES` | optional R2 bucket binding |
| `MAP_EVENTS` | D1 database `olr-map-events` for anonymous map events |
| `EVENTS_ADMIN_TOKEN` | secret for `GET /events/summary` |

Layer metadata and `public/data/curtailment-west.json` are bundled at build time.

## Develop

```bash
cd worker
npm install
npm test
npx wrangler deploy --dry-run
```

Map analytics stores compact events in D1. Create the database once, paste the returned id into `wrangler.toml`, apply migrations, and set the admin token before deploy:

```bash
npx wrangler d1 create olr-map-events
npx wrangler d1 migrations apply olr-map-events --remote --config wrangler.toml
npx wrangler secret put EVENTS_ADMIN_TOKEN --config wrangler.toml
```

Daily digest:

```bash
EVENTS_ADMIN_TOKEN=... node ../scripts/olr-traffic-summary.mjs --days 1
EVENTS_ADMIN_TOKEN=... node ../scripts/olr-traffic-summary.mjs --days 7 --json
```

The default facilitator `https://facilitator.payai.network` supports Base mainnet (`base` / `eip155:8453`) and needs no API key. The `extra.name` in payment requirements is `USD Coin`, the EIP-712 domain name of USDC on Base.
