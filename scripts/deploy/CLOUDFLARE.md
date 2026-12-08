# Cloudflare Pages deploy

The public site is the static `dist/` directory from `npm run build`. This file is not uploaded. A Worker is not part of the deploy.

The Pages project is `land-records`. The hostname is `https://land-records.pages.dev`. A custom domain can replace that hostname later. When it does, update the canonical URL, Open Graph image URL, `public/robots.txt`, and `public/sitemap.xml` to the new origin, then rebuild.

`index.html` is indexable. Do not add a `noindex` tag back.

## Cost

Pages static assets are $0 with unlimited requests. R2 Standard storage is $0.015 per GB-month, with a free tier of 10 GB-month, 1 million Class A operations, and 10 million Class B operations. Egress is free. The map does not use a Worker. The first paid dollar would be the Workers Paid minimum of $5 per month, and only if a Worker is added later. Search runs in the browser against per-basin JSON files.

## Credentials

This environment does not have `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID`. Do not invent either. Create a token that can edit Cloudflare Pages and R2, then export it in the shell without printing it. `npx wrangler pages deploy` will also prompt for a login if those variables are unset.

## Why the tiles go to R2

`public/data/tiles/id-pou.pmtiles` is about 100 MB. Pages rejects a file over 25 MiB, and that archive is gitignored. `id-pods.pmtiles` is about 24.5 MiB and `id-wells.pmtiles` is about 23.2 MiB. If `VITE_TILE_BASE` is set, it prefixes every tile path, so every archive the map requests has to be on that origin, including the land-layer tiles (`id-easements`, `id-public-land`, `id-grazing`) once those layers are built. Leave it unset only for a local preview that still has the files under `public/data/tiles/`.

## Commands

Build once so the archives are in `dist/` for the upload. The places-of-use file has to be on disk at `public/data/tiles/id-pou.pmtiles` for that first build to copy it.

```bash
npm install
npm run build
npx wrangler r2 bucket create land-records-tiles
npx wrangler r2 object put land-records-tiles/data/tiles/id-pods.pmtiles --file dist/data/tiles/id-pods.pmtiles --content-type application/octet-stream
npx wrangler r2 object put land-records-tiles/data/tiles/id-pou.pmtiles --file dist/data/tiles/id-pou.pmtiles --content-type application/octet-stream
npx wrangler r2 object put land-records-tiles/data/tiles/id-wells.pmtiles --file dist/data/tiles/id-wells.pmtiles --content-type application/octet-stream
npx wrangler r2 object put land-records-tiles/data/tiles/id-easements.pmtiles --file dist/data/tiles/id-easements.pmtiles --content-type application/octet-stream
npx wrangler r2 object put land-records-tiles/data/tiles/id-public-land.pmtiles --file dist/data/tiles/id-public-land.pmtiles --content-type application/octet-stream
npx wrangler r2 object put land-records-tiles/data/tiles/id-grazing.pmtiles --file dist/data/tiles/id-grazing.pmtiles --content-type application/octet-stream
npx wrangler r2 object put land-records-tiles/data/tiles/co-pods.pmtiles --file dist/data/tiles/co-pods.pmtiles --content-type application/octet-stream
npx wrangler r2 object put land-records-tiles/data/tiles/co-wells.pmtiles --file dist/data/tiles/co-wells.pmtiles --content-type application/octet-stream
npx wrangler r2 object put land-records-tiles/data/tiles/co-pou.pmtiles --file dist/data/tiles/co-pou.pmtiles --content-type application/octet-stream
npx wrangler r2 object put land-records-tiles/data/tiles/co-easements.pmtiles --file dist/data/tiles/co-easements.pmtiles --content-type application/octet-stream
npx wrangler r2 object put land-records-tiles/data/tiles/co-public-land.pmtiles --file dist/data/tiles/co-public-land.pmtiles --content-type application/octet-stream
npx wrangler r2 object put land-records-tiles/data/tiles/co-grazing.pmtiles --file dist/data/tiles/co-grazing.pmtiles --content-type application/octet-stream
npx wrangler r2 bucket cors set land-records-tiles --file scripts/deploy/r2-cors.json
```

The bucket's public origin is `https://pub-3b137df492f0441da681070e77bf4091.r2.dev` (no trailing slash). `scripts/deploy/r2-cors.json` allows `GET` and `HEAD` from any origin, allows the `Range` header, and exposes `Content-Length`, `Content-Range`, `ETag`, and `Accept-Ranges`. Rebuild so the map requests that origin, then remove the archives from the Pages upload:

```bash
VITE_TILE_BASE=https://pub-3b137df492f0441da681070e77bf4091.r2.dev npm run build
rm -f dist/data/tiles/*.pmtiles
npx wrangler pages deploy dist --project-name land-records
```

`VITE_TILE_BASE` is a public origin, not a secret. Search JSON, the Idaho basin outline, and the Colorado district outline stay in `dist/` and deploy with Pages. Colorado archives (`co-pods`, `co-wells`, `co-pou`, `co-easements`, `co-public-land`, `co-grazing`) are gitignored and use the same bucket, the same rebuild, and the same `rm` before `pages deploy`. Build them with `bash scripts/etl/build_co_tiles.sh` and the three `--state CO` land fetchers before the upload.

USGS values are fetched by the browser from `api.waterdata.usgs.gov`. That host already sends `access-control-allow-origin: *`. No Worker is required.

Activity logs are static files. Build them before `npm run build` when there is a collector log. See `docs/events-contract.md`. The area-activity catalog is committed under `public/data/activity/` and is separate from the gitignored event log. Rebuild it with `node --experimental-strip-types scripts/etl/build_activity.ts`. See `docs/activity.md`. `functions/feeds/right/[id].js` answers `/feeds/right/<id>.xml` when that static file is not in `dist/`. `wrangler pages deploy dist`, run from the repo root, includes `functions/`. Email alerts are not part of this version.

## OpenET

`functions/api/openet.ts` reads `OPENET_API_KEY` from the Pages environment. Set it as a secret, not in git:

```bash
npx wrangler pages secret put OPENET_API_KEY --project-name land-records
```

The OpenET raster API is free with a registered key and a quota. This project does not ship a key. A place of use shows **Show water use (OpenET)** and calls the function only after that press. The function asks for Ensemble monthly evapotranspiration for the latest complete calendar year and converts millimeters to inches and acre-feet. The request sends the place-of-use ring when it is small enough; otherwise the function samples the point. When `OPENET_API_KEY` is unset, the function returns `available: false` and the panel keeps the button. No R2 upload is required for the PLSS grid or for OpenET. The grid is queried from the BLM CadNSDI map service in the browser.

Cache and the daily budget use a KV namespace bound as `OPENET_KV` in `wrangler.jsonc`, the same pattern as `CONTACT_KV`. Create it before deploy and paste the returned id over `REPLACE_WITH_OPENET_KV_NAMESPACE_ID`:

```bash
npx wrangler kv namespace create OPENET_KV
```

Successful answers are stored under `et:<place id>:<year>` for about 365 days. A global counter allows `OPENET_DAILY_LIMIT` upstream calls per UTC day (default 50). Each IP allows 10 per UTC day. Set the limit as a Pages variable when 50 is not the right budget:

```bash
npx wrangler pages secret put OPENET_DAILY_LIMIT --project-name land-records
```

`OPENET_DAILY_LIMIT` is a number, not a key. When the budget is spent, the function returns `available: false` and `reason: busy`. If `OPENET_KV` is not bound, lookups still run, without a cache and without the counters. The function never logs or returns `OPENET_API_KEY`.
