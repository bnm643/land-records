# ETL

Statewide Idaho (the public map) is separate from the older Basin 34 extracts below.

```bash
python3 scripts/etl/fetch_idwr_statewide.py   # writes data/etl-work/*.geojsonl and public/data/search
python3 scripts/etl/fetch_accounting.py       # workbook discovery plus WaterServices history
bash scripts/etl/build_tiles.sh               # tippecanoe, right→diversion lookups, then public/data/layers.json
```

`build_tiles.sh` writes `public/data/links/p{basin}.json` (every diversion for a water right) and `public/data/links/u{basin}.json` (a point on each place of use). The map loads one basin at a time when a record is selected. Rebuild those files whenever the extract changes. Tiles do not have to be rebuilt for the lines to work if the lookups match the current tiles.

Flood zones, soils, streams, and waterbodies are not extracts. `context_layers.py` registers them on `layers.json`, and the map requests FEMA NFHL, NRCS SSURGO, and USGS NHDPlus HR for the current view. No `ETL_WORKERS` job and no PMTiles file is required for them. A national download would be several gigabytes to tens of gigabytes for flood zones, about 60 GB for gSSURGO, and tens to hundreds of gigabytes for NHDPlus HR. Watershed names come from the USGS Watershed Boundary Dataset HUC12 service the same way.

Diversion rate and annual volume are `public/data/links/q{basin}.json`. The place-of-use service does not publish them. The point service does, as `OverallMaxDiversionRate` (cfs) and `OverallMaxDiversionVolume` (acre-feet). The popup reads the lookup, so the current tiles do not have to be rebuilt for those two fields to show. `fetch_idwr_statewide.py` now copies the volume onto each point as `af`. The next `bash scripts/etl/build_tiles.sh` after a fresh fetch puts `af` on the point tiles as well. Until then:

```bash
python3 scripts/etl/build_right_quantities.py --from-service --out public/data/links
```

If the GeoJSONL scratch is gone but the PMTiles archives are still on disk, rebuild the lookups from the tiles (this does not write a `.pmtiles` file):

```bash
node scripts/etl/build_right_links_from_tiles.mjs public/data/tiles/id-pods.pmtiles public/data/tiles/id-pou.pmtiles
```

Colorado is the same public map with a second state. The CDSS REST cache lives in `data/etl-work/cdss/` (gitignored). Net amounts become diversion points. Well permits are a separate layer, and permit contact names are not copied. Irrigated parcels are the newest Division irrigated-lands layer. A parcel links to a diversion by structure WDID (`SW_WDIDn`, and `GW_IDn` only when `GW_TYPEn` is `WDID`).

```bash
node scripts/etl/fetch_cdss.mjs          # co-pods, co-wells, search, and co-p link files
python3 scripts/etl/fetch_cdss_pou.py    # co-districts.geojson and co-pou-raw.geojsonl
node scripts/etl/fetch_cdss.mjs --pou    # co-pou.geojsonl and co-u link files
bash scripts/etl/build_co_tiles.sh       # co-pods, co-wells, co-pou PMTiles, then layers.json
python3 scripts/etl/fetch_nced.py --state CO
python3 scripts/etl/fetch_padus.py --state CO
python3 scripts/etl/fetch_blm_grazing.py --state CO
```

Search and link files are `public/data/search/co-p{district}.json`, `co-w{district}.json`, and `public/data/links/co-p{district}.json`, `co-u{district}.json`. They do not replace the Idaho `p{basin}.json` files. `co-*.pmtiles` is gitignored. Upload and rebuild commands are in `scripts/deploy/CLOUDFLARE.md`.

Utah and Montana follow the same shape. Downloads page by object id and resume from `data/etl-work/`. A re-run skips record ids already written. `--refresh-ids` refetches object ids after a nightly rebuild and still skips record ids in `seen.txt`. Do not page with `resultOffset`. Counts below were queried 2026-12-06. Sizes are estimates for a full run on a Linux box with `python3`, `tippecanoe`, and `curl`.

```bash
python3 scripts/etl/fetch_ut_water.py --areas-only
python3 scripts/etl/fetch_ut_water.py
python3 scripts/etl/fetch_ut_parcels.py
bash scripts/etl/build_ut_tiles.sh
python3 scripts/etl/fetch_nced.py --state UT
python3 scripts/etl/fetch_padus.py --state UT
python3 scripts/etl/fetch_blm_grazing.py --state UT
STATE=UT bash scripts/etl/build_land_tiles.sh

python3 scripts/etl/fetch_mt_water.py --areas-only
python3 scripts/etl/fetch_mt_water.py
python3 scripts/etl/fetch_mt_wells.py
python3 scripts/etl/fetch_mt_parcels.py
bash scripts/etl/build_mt_tiles.sh
python3 scripts/etl/fetch_nced.py --state MT
python3 scripts/etl/fetch_padus.py --state MT
python3 scripts/etl/fetch_blm_grazing.py --state MT
STATE=MT bash scripts/etl/build_land_tiles.sh
```

| Layer | Source count | GeoJSONL | PMTiles | Runtime |
| --- | ---: | --- | --- | --- |
| Utah points of diversion | 415,370 | 100–140 MB | 50–90 MB | 30–60 min |
| Utah irrigation places of use | 67,292 | 80–200 MB | 25–70 MB | 40–90 min |
| Utah well logs | 96,122 | 20–35 MB | 12–25 MB | 15–30 min |
| Utah water-right areas | 51 | under 1 MB | (GeoJSON) | under a minute |
| Utah parcels | 1,602,275 | 4–8 GB | 400 MB–1.2 GB | 4–10 hours, plus 1–3 hours for the LIR join |
| Montana points of diversion | 600,533 | 180–280 MB | 60–120 MB | 40–90 min |
| Montana places of use | 1,905,863 | 6–15 GB | 0.5–2 GB | 6–14 hours |
| Montana administrative basins | 85 | under 1 MB | (GeoJSON) | under a minute |
| Montana GWIC wells | 332,165 | 60–100 MB | 25–50 MB | 20–40 min |
| Montana parcels | 921,278 | 3–8 GB | 250 MB–1 GB | 3–8 hours |

National land layers are about the Colorado sizes (easements ~8 MB, grazing ~8 MB, public land ~22 MB of PMTiles). The first state pays for the national download; the second state reuses the cache. About 1–2 hours per state.

`ut-*.pmtiles` and `mt-*.pmtiles` are gitignored. Search files are `public/data/search/ut-p{area}.json` and `mt-p{basin}.json` (Montana basin codes look like `76L`). Link files are `public/data/links/ut-p{area}.json`, `ut-u{area}.json`, `mt-p{basin}.json`, and `mt-u{basin}.json`.

Utah owner names are on the Division's diversion and well-log services. They are copied. Phone numbers are not. The UGRC statewide parcel service and all 29 Land Information Record services have no owner-name column, so a Utah parcel shows parcel id, acres when the LIR has them, county, and the county record link. An owner is shown only if a later source field appears. The irrigation place-of-use service is the statewide polygon layer; a full non-irrigation place-of-use polygon service was not on the public Division endpoint (the small `DWR_POU_VIEW` is a few hundred features).

Montana owner names are the DNRC `OWNERS` field and the cadastral `OwnerName` field. Mailing addresses, phone numbers, emails, and permit contact persons are not copied. GWIC wells link to the site summary and do not carry an owner, a depth, or a static water level on that layer. Hazards and soils have no layer yet; the group stays hidden until one is registered.

Wyoming, Oregon, Nevada, Arizona, Washington, New Mexico, and California use the same resumable download. Commands, inputs, outputs, and a proposed collect-host schedule are in `scripts/etl/REFRESH.md`. Nothing in that file is installed as cron.

```bash
python3 scripts/etl/fetch_or_water.py --areas-only
python3 scripts/etl/fetch_or_water.py
bash scripts/etl/build_or_tiles.sh

python3 scripts/etl/fetch_nv_water.py --areas-only
python3 scripts/etl/fetch_nv_water.py
bash scripts/etl/build_nv_tiles.sh

python3 scripts/etl/fetch_wy_water.py
python3 scripts/etl/fetch_wy_parcels.py
bash scripts/etl/build_wy_tiles.sh

python3 scripts/etl/fetch_az_water.py --areas-only
python3 scripts/etl/fetch_az_water.py
bash scripts/etl/build_az_tiles.sh
python3 scripts/etl/fetch_wa_water.py --areas-only
python3 scripts/etl/fetch_wa_water.py
python3 scripts/etl/fetch_wa_parcels.py
bash scripts/etl/build_wa_tiles.sh
python3 scripts/etl/fetch_nm_water.py --areas-only
python3 scripts/etl/fetch_nm_water.py
bash scripts/etl/build_nm_tiles.sh
python3 scripts/etl/fetch_ca_water.py --areas-only
python3 scripts/etl/fetch_ca_water.py
bash scripts/etl/build_ca_tiles.sh

python3 scripts/etl/fetch_nced.py --state OR
python3 scripts/etl/fetch_padus.py --state OR
python3 scripts/etl/fetch_blm_grazing.py --state OR
STATE=OR bash scripts/etl/build_land_tiles.sh
```

Repeat the land commands with `NV`, `WY`, `AZ`, `WA`, `NM`, and `CA`. Oregon and Nevada have no parcel layer: Oregon tax lots are published under county viewing agreements and have no owner-name field, and Nevada county parcel GIS is restricted by NRS 250. Wyoming has no surface-water point or place-of-use service and no official water-division polygon, so those layers are not registered. Spring permits are a separate layer and are not labeled as every point of diversion. Arizona has no statewide place-of-use polygon service: ADWR publishes filing and statement-of-claimant places of use as cadastral points. Arizona parcels stay unloaded: the AZGeo statewide cache publishes a situs address and no owner-name column, and the ADWR county parcel service omits several counties. California places of use stay off because CalWATRS lists those records without shapes. California owner parcels stay off because no verified free statewide owner-parcel service exists.

New Mexico points of diversion come from the public OSE WATERS FeatureServer. Groundwater points with a published well depth are also written to the well layer. A statewide place-of-use polygon service was not on the public OSE endpoints. RGIS has no statewide parcel layer, the OSE parcel folder requires a token, and the University of New Mexico parcel service is a campus extract, so New Mexico parcels are not collected. Owner names are the published first and last name. Mailing addresses and contact names are not requested.

From the 2026-12-06 HydroBase extract: 173,309 net-amount rows, 167,449 diversion points (2,367 carry both a cfs rate and an acre-foot volume), 646,307 well permits, and 78 water districts. The irrigated-lands inventory is 66,525 parcels; 66,513 of them list a structure WDID, so the diversion and the place of use are linked. Twelve parcels have no structure id and stay on the map without a link. The Colorado land layers are 7,417 conservation easements, 7,912 PAD-US fee parcels, and 2,402 BLM grazing allotments.

National land layers (conservation easements, PAD-US fee, BLM grazing) are a separate step. `--state` is a postal code. This map publishes `ID`, `CO`, `UT`, `MT`, `WY`, `OR`, `NV`, `AZ`, `WA`, `NM`, and `CA`. Each script downloads the national source, clips to that state, simplifies, writes `public/data/land-meta.json`, and builds PMTiles with the same tippecanoe flags as `build_tiles.sh`. The archives are gitignored. `shapely` is required. `tippecanoe` and `ogr2ogr` (GDAL) are required for tiles and the Census clip polygon.

```bash
python3 -m pip install shapely
python3 scripts/etl/fetch_nced.py --state ID
python3 scripts/etl/fetch_padus.py --state ID
python3 scripts/etl/fetch_blm_grazing.py --state ID
STATE=ID bash scripts/etl/build_land_tiles.sh   # rebuild tiles from GeoJSONL, no download
python3 -m unittest discover -s scripts/etl -p 'test_land_layers.py'
```

Sage-grouse habitat and big-game winter range are a separate step. The script downloads free, redistributable polygons, clips sage-grouse habitat to each state, and writes PMTiles. Archives are gitignored. `scripts/etl/wildlife_reasons.json` records the source, license, feature count, and any state that was left out.

```bash
python3 scripts/etl/fetch_wildlife_habitat.py
```

Do not pass these layers through `write_layer_registry.py`. That script rebuilds `layers.json` from the water and land extracts. This script only inserts the wildlife rows.

`id-pou.pmtiles` is larger than the Pages per-file limit and is gitignored. `VITE_TILE_BASE` prefixes every tile path, so the deploy uploads all three archives to R2. See `scripts/deploy/CLOUDFLARE.md`.

`build_tiles.sh` runs `dedupe_pou.py` before the places-of-use tiles so identical field shapes become one feature.

Activity notices are a separate step. `build_events.py` reads JSON Lines that match `docs/events-contract.md` and writes `public/data/events/` plus `public/feeds/`. Those directories are gitignored.

Area feeds read `public/data/changes/recent.json`, built from free dated filings. Transfer applicant names from the public workbook are included. Other owner and contact names are not:

```bash
node scripts/etl/build_changes.mjs
```

# ETL / Data Processing for Basin 34 Water Transparency (Phase 0)

This folder contains scripts and instructions to produce the versioned, basin-filtered GeoJSON files committed to `public/data/`.

**Core principle (per approved plan):** Pre-process once (or periodically). Commit clean WGS84 GeoJSON + manifest. Client is fast and self-contained. All steps documented for reproducibility and auditability. Always surface "as of" dates and direct source links.

## Key Data Sources (public, no login)

- IDWR feature services (primary for PODs, Wells):
  - WaterRightPods: https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/WaterRightPods/FeatureServer/0
    - Filter: `WaterDistrictNumber='34' OR BasinNumber=34`
  - Wells: https://gis.idwr.idaho.gov/hosting/rest/services/Groundwater/Wells/FeatureServer/0
    - Filter: `BasinNumber=34 OR CountyName IN ('Butte','Custer')`
  - Hub downloads: https://data-idwr.hub.arcgis.com/ (search "points of diversion", "WaterRightPods", "wells")

- USGS NWIS (gages + historical for flow extent):
  - 13127000 (below Mackay Res) – primary context
  - 13132500 (near Arco) – **critical for downstream extent proxy** (record since 1946; large drop in flow reaching this gage post-1980)
  - 13132565 (above Big Lost River Sinks near Howe)
  - 13132535 (Lincoln Blvd near Atomic City)
  - Others: 13120000, 13130300, etc.
  - NWIS: https://waterdata.usgs.gov/ (daily values, statistics pages)
  - API examples: https://waterservices.usgs.gov/nwis/dv/?format=json&sites=13132500&startDT=2000-01-01&endDT=2025-01-01&parameterCd=00060

- NHD / WBD: USGS National Map Downloader, HUC 17040218 (Big Lost). IDWR 2016 update for Big Lost subbasin (canals/ditches).

- Supporting for future / context:
  - WD34 accounting: https://idwr.idaho.gov/wr-administration/water-rights-accounting/wd34/
  - Big Lost project page ZIPs (ditch rider logs 2015-2018, BLRID storage 2015-2019): https://idwr.idaho.gov/hydrologic-projects/big-lost-river-basin/
  - USGS SIR 2021-5078 series + IDWR 2024 groundwater update (gage table, seepage, budgets).

**Coordinate note:** Most IDWR data is IDTM83 (EPSG:8826). Always reproject to 4326 (WGS84) for web.

## Recommended Workflow (MVP)

1. **Acquire** (manual or scripted):
   - Use QGIS + "Add ArcGIS REST Server" or browser "query" on the feature services (add `?where=WaterDistrictNumber='34'&outFields=*&f=geojson` or use pagination).
   - Or hub "Download" as shapefile/GeoJSON, then filter.
   - For NHD: National Map Downloader (select WBD + NHD Flowlines for HUC 17040218).
   - For gage summaries (flow extent): Visit individual NWIS pages (e.g. 13132500 statistics) or use the dv API for selected periods; compute simple presence (days > 0 or >5 cfs) per water year or era. Or use published tables from IDWR 2024 update PDF (Table 1 has periods of record + notes on flow at Arco).

2. **Filter & process** (Python preferred for GIS):
   - geopandas + fiona + pyproj + shapely (or requests + manual pagination for services).
   - Filter to WD34/Basin (attr first, spatial clip fallback to HUC or rough bbox ~ -114.3 to -113.0, 43.4 to 44.2).
   - Reproject 4326.
   - Drop heavy fields; keep key ones listed in plan (WaterRightNumber, Source, PriorityDate, site_no, etc.).
   - Simplify lines (0.0001 deg tolerance typical).
   - For flow extent: Create or augment a small `flow-extent-indicators.geojson` (or augment nhd-flowlines) with `era`, `proxy_description`, `bounding_gages: ["13132500", ...]`, `source` fields. Use NHD mainstem clipped to relevant segments.

3. **Validate & manifest**:
   - Run basic checks (bbox, row counts, required fields present, sample properties).
   - Update `public/data/manifest.json` with counts, asOf dates, source URLs, notes.
   - Commit the resulting GeoJSONs.

4. **Update app**:
   - Layers are loaded via `fetch('/data/xxx.geojson')` in `src/data.ts` (PODs, wells, POU, reaches, mainstem + riparian for the new-ground proxy) and `src/map/staticLayers.ts` (boundary, riparian, canals, gages, mainstem + sinks, reaches).

## Commands

All scripts are pure stdlib (urllib + json) — no venv/pip/geopandas required (they directly query the public services, write the extracts and update the manifest).

```bash
cd /path/to/basin34-water-transparency
python3 scripts/etl/fetch_idwr_pods_wells.py   # PODs, wells, POU (IDWR)
python3 scripts/etl/fetch_nwi_riparian.py      # FWS NWI riparian polygons
python3 scripts/etl/fetch_nhd_mainstem.py      # Big Lost mainstem + sinks (NHD)
python3 scripts/etl/fetch_wd34_accounting.py   # WD34 storage-results tables (as published)
python3 scripts/etl/simplify_geometries.py    # Douglas-Peucker POU/NWI/canals for map FPS
```

`fetch_nhd_mainstem.py` fetches the NHD HR flowlines named "Big Lost River" and tags each segment `above-moore` / `below-moore` (split at the **Moore diversion**, USGS 13132100 — the only derived field, used for the "then vs now" styling), plus the terminal sinks playa/marsh polygons (waterbody fcodes 36100/46600) near Howe.

Note: the FWS NWI *Riparian* dataset was never mapped along the lower channel (Arco → sinks: zero polygons) — a real coverage gap, not an ETL bug. The NHD mainstem layer carries the corridor story through that stretch.

Current committed extracts: `wd34-pods.geojson` (7,066), `wd34-wells.geojson` (4,323), `wd34-pou.geojson` (5,786), `nwi-riparian.geojson` (1,128), `nhd-mainstem.geojson` (348), `nhd-sinks.geojson` (50), plus separately produced `nhd-canals-pipelines.geojson` (718), `wd34-admin-reaches.geojson` (6), `basin-boundary.geojson`, `gages.geojson` (5) and `flow-extent-indicators.geojson` (2, kept only as a fallback for the mainstem layer). `wd34-admin-reaches.geojson` is **manually digitized** (no refresh script) — treat it as a maintained overlay, not an ETL product.

For other layers (NHD, custom reaches, gage summaries), add scripts following the same pattern. Re-run the main script when you want fresh public extracts. WD34 storage-results are copied by `fetch_wd34_accounting.py` (daily delivery/loss columns + named canals, values as published). Ditch rider logs / a shutoff roster remain future work if those tables become public.

Keep this README + the root README in sync with actual steps and data vintage.

**Neutrality note:** All processing must preserve source attribution. Never add interpretive fields. "as of" and direct links are mandatory in manifest + UI.

## Nightly activity collectors

`event-collectors/` holds IDWR collectors for the public activity log (transfers, new applications, permits, legal notices). They write JSON Lines that match `docs/events-contract.md`. Run them with `scripts/etl/run_nightly_events.sh` on the collect host (recommended: 06:15 America/Boise, not during the 19:45–21:30 data-shop window). The first permit run seeds a seen-id list and emits no historical permits. Do not publish `fixtures/events/example.jsonl`.

Area activity, including those filings and the other dated notices, is built with `node --experimental-strip-types scripts/etl/build_activity.ts`. Run it weekly, and again after the nightly event build. It does not install a cron job. See [docs/activity.md](../../docs/activity.md).

## Idaho and Colorado owner parcels

Idaho owner parcels are not statewide. They come from four county open services
(Bingham, Blaine, Bonneville Parcel_Viewer, Jefferson Assessor/Property_Information)
plus the ITS Parcels Public counties (owner names where published; Ada and
Lincoln are boundaries only). Twenty more counties from the 2026-12-23 free
county sweep are downloaded by `fetch_county_expansion.py`. Clark is
boundaries only. Do not use IDL WhiteStar or the IDWR parcel service.

  ETL_WORKERS=6 python3 scripts/etl/fetch_id_parcels.py
  ETL_WORKERS=6 python3 scripts/etl/fetch_county_expansion.py
  python3 scripts/etl/merge_parcel_expansion.py --state ID
  bash scripts/etl/build_id_parcel_tiles.sh

Colorado uses the official OIT Public Parcels aggregate (owner names only).
A full run is about 2.6 million parcels and can take several hours.
Costilla, Las Animas, Mineral, and Montrose are added from county services.
Chaffee, Delta, and Phillips stay out until their license flags are reviewed.

  ETL_WORKERS=6 python3 scripts/etl/fetch_co_parcels.py
  ETL_WORKERS=6 python3 scripts/etl/fetch_county_expansion.py --only costilla,las-animas,mineral,montrose
  python3 scripts/etl/merge_parcel_expansion.py --state CO
  bash scripts/etl/build_co_parcel_tiles.sh

Mailing addresses, phones, emails, and values are not copied. Attribution for
Colorado is the OIT statement required by the service. Run `python3 scripts/etl/pii_scan.py`
on the GeoJSONL before building tiles.

The deploy uploads `public/data/tiles/id-parcels.pmtiles`. Idaho parcels are on.
Colorado parcels are on. The deploy uploads `public/data/tiles/co-parcels.pmtiles`, built from owner names cleaned by `scrub_owner_text` in `scripts/etl/state_fields.py`: a street address, including one glued to a trust date, a care-of mailbox, a mail stop, a phone, or an email in the owner field is dropped and the published name, including trust names, is kept. After any refresh, run `python3 scripts/etl/pii_scan.py` on the GeoJSONL and on a decoded tile before upload.
Wyoming parcels are on. The deploy uploads `public/data/tiles/wy-parcels.pmtiles`, built from owner names cleaned by `wy_parcel_owner` in `scripts/etl/state_fields.py`: a street address, care-of mailbox, phone, or email in the owner field is dropped and the published name, including trust names, is kept. After any refresh, run `python3 scripts/etl/scrub_owners.py data/etl-work/wy/wy-parcels.geojsonl` and audit the decoded tile before upload.

Texas owner parcels are the official free TxGIO StratMap Land Parcels statewide zip (253 of 254 counties; Donley is absent). Prefer that bulk download over county REST pages. The mapper keeps owner name, parcel id, county, acres, source, and geometry id. Mailing addresses, situs lines, phones, emails, care-of names, and assessed values are not copied.

  python3 scripts/etl/fetch_tx_parcels.py
  bash scripts/etl/build_tx_parcel_tiles.sh
  python3 -m unittest test_tx_parcels.py

The deploy uploads `public/data/tiles/tx-parcels.pmtiles`. After any refresh, run `python3 scripts/etl/pii_scan.py` on the GeoJSONL and on a decoded tile before upload.

## State trust leases (Montana, Nebraska, Utah)

`scripts/etl/trust_leases/` is a self-contained, zero-inference pipeline for school-trust grazing and agricultural lease tracts. It reads the state land office postings, joins geometry, strips and checks for names, and writes `public/data/trust-leases/` (combined GeoJSON, CSV, grazing-rate table, `meta.json`). Lease and agreement numbers are kept; no lessee or permittee names are read or published.

```bash
python3 scripts/etl/trust_leases/scripts/refresh_trust_leases.py --out public/data/trust-leases
python3 scripts/etl/register_trust_leases.py     # one State Trust Leases layer in the Grazing & conservation group
python3 -m unittest discover -s scripts/etl/trust_leases/tests
```

Arizona is held out until a full land department table is placed in `scripts/etl/trust_leases/manual_inputs/az/`. The weekly timer is in `scripts/etl/trust_leases/deploy/`.
