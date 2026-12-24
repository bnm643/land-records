# Refresh schedule (proposal)

This is the list to add next to the collects that already run on the collect host. It is not installed. Do not add crontab entries from this file until that host is ready for the extra jobs. Times are America/Boise, the same zone as the nightly IDWR event collectors, and they stay out of the 19:45–21:30 data-shop window.

Each water job resumes. A second run skips record ids already in `seen.txt`. Pass `--refresh-ids` when the agency may have reissued object ids. Do not page with `resultOffset`.

Tiles are gitignored. After a tile build, upload the new `public/data/tiles/*.pmtiles` the same way the existing states are uploaded, then run `python3 scripts/etl/finalize_registry.py` on a checkout that has those archives so the panel drops `ready: false`. This document does not deploy.

## Already collected

| Job | Command | Output | Cadence |
| --- | --- | --- | --- |
| Idaho water rights | `python3 scripts/etl/fetch_idwr_statewide.py` then `bash scripts/etl/build_tiles.sh` | `data/etl-work/*.geojsonl`, `public/data/search/`, `public/data/links/p*.json` and `u*.json`, `public/data/tiles/id-*.pmtiles` | Weekly, Sunday 02:00 |
| Idaho accounting | `python3 scripts/etl/fetch_accounting.py` | WaterServices history for districts 01, 11, 34, 63, 65 | Daily during irrigation season, 05:30 |
| Idaho events | `scripts/etl/run_nightly_events.sh` | `public/data/events/` and `public/feeds/` | Daily 06:15. The first permit run seeds seen ids and emits no history |
| Colorado water | `node scripts/etl/fetch_cdss.mjs` then `python3 scripts/etl/fetch_cdss_pou.py` then `node scripts/etl/fetch_cdss.mjs --pou` then `bash scripts/etl/build_co_tiles.sh` | `data/etl-work/cdss/`, `co-pods` / `co-wells` / `co-pou` tiles, `public/data/search/co-*.json`, `public/data/links/co-*.json` | Weekly, Sunday 03:30 |
| Utah water and parcels | `python3 scripts/etl/fetch_ut_water.py --refresh-ids` and `python3 scripts/etl/fetch_ut_parcels.py`, then `bash scripts/etl/build_ut_tiles.sh` and `bash scripts/etl/build_ut_parcel_tiles.sh` | `data/etl-work/ut/`, `ut-*.pmtiles`, `public/data/search/ut-*.json`, `public/data/links/ut-*.json`, `public/data/ut-areas.json` | Weekly, Monday 02:00. Parcels come from UGRC Open SGID, with the statewide FeatureServer as fallback |
| Montana water, wells, parcels | `python3 scripts/etl/fetch_mt_water.py --refresh-ids`, `python3 scripts/etl/fetch_mt_wells.py --refresh-ids`, `python3 scripts/etl/fetch_mt_parcels.py`, then `bash scripts/etl/build_mt_tiles.sh` and `bash scripts/etl/build_mt_parcel_tiles.sh` | `data/etl-work/mt/`, `mt-*.pmtiles`, search and link files, `public/data/mt-areas.json` | Weekly, Monday 04:00. Parcels come from the MSDI statewide File Geodatabase, with the Cadastral FeatureServer as fallback |
| Public land, grazing, easements | `python3 scripts/etl/fetch_padus.py --state XX`, `fetch_blm_grazing.py --state XX`, `fetch_nced.py --state XX`, then `STATE=XX bash scripts/etl/build_land_tiles.sh` | `data/etl-work/land/`, `public/data/tiles/{state}-public-land.pmtiles`, `-grazing.pmtiles`, `-easements.pmtiles` | Monthly, first Sunday 02:00. PAD-US is slower; quarterly is enough for that one source |
| Sage-grouse and winter range | `python3 scripts/etl/fetch_wildlife_habitat.py` | Tiles for Idaho, Colorado, Montana, and Utah only | When BLM publishes a new habitat file |
| Plant hardiness | `python3 scripts/etl/build_hardiness.py` | `public/data/phzm-2023.geojson` | When USDA publishes a new zone map |

`XX` is `ID`, `CO`, `UT`, `MT`, `WY`, `OR`, `NV`, `AZ`, `WA`, `NM`, or `CA`. The land scripts already take a postal code. Wyoming, Oregon, Nevada, Arizona, Washington, New Mexico, and California were not in the monthly run.

## New collects

Counts were queried 2026-12-08.

### Oregon

Input services, no key:

- Points of diversion, layer 0, about 200,800: `https://gis.wrd.state.or.us/server/rest/services/dynamic/Water_Rights_Query_Including_Muni_WGS84/FeatureServer/0`
- Places of use, layer 1, about 111,500, same service
- Well reports, about 598,000: `https://gis.wrd.state.or.us/server/rest/services/dynamic/Well_Reports_Query_WGS84/FeatureServer/0`
- Administrative basins, 18: `https://gis.wrd.state.or.us/server/rest/services/adm/Administrative_Boundaries_WGS84/FeatureServer/2`

```bash
python3 scripts/etl/fetch_or_water.py --areas-only
python3 scripts/etl/fetch_or_water.py --refresh-ids
bash scripts/etl/build_or_tiles.sh
```

Outputs: `public/data/or-areas.json`, `public/data/or-basins.geojson`, `data/etl-work/or/*.geojsonl`, `public/data/search/or-*.json`, `public/data/links/or-*.json`, `public/data/tiles/or-pods.pmtiles`, `or-pou.pmtiles`, `or-wells.pmtiles`.

Owner names are the company, or first and last name. Well-site streets and driller names are not requested. Tax lots are not collected.

Cadence: weekly, Tuesday 02:00. Basin outlines change rarely; `--areas-only` can stay on the monthly land Sunday.

### Nevada

The Division says the GIS is refreshed from the permit database every business day. It is not the permit file.

- Points of diversion, about 111,100, and the owners table on layer 1: `https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Water_Rights_Points_of_Diversion/FeatureServer`
- Places of use, about 37,400: `https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Water_Rights_Places_of_Use/FeatureServer/0`
- Hydrographic basins, 256 polygons: `https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Basins_State_Engineer_Admin_Boundaries/FeatureServer/0`
- Well driller reports, about 146,400: `https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Well_Driller_Reports/FeatureServer/0`

```bash
python3 scripts/etl/fetch_nv_water.py --areas-only
python3 scripts/etl/fetch_nv_water.py --refresh-ids
bash scripts/etl/build_nv_tiles.sh
```

Outputs: `public/data/nv-areas.json`, `public/data/nv-basins.geojson`, `data/etl-work/nv/*.geojsonl`, `public/data/search/nv-*.json`, `public/data/links/nv-*.json`, `public/data/tiles/nv-pods.pmtiles`, `nv-pou.pmtiles`, `nv-wells.pmtiles`.

Current owner names are owner type C or B. Original-only owners are skipped. Addresses are not on the owners table. Well-log owner addresses and contractor fields are not requested. County parcels are not collected (NRS 250).

Cadence: weekly, Tuesday 04:00, with `--refresh-ids`. A business-day pull would track the Division more closely and is optional once the weekly job has finished once. The owners table is downloaded with the points.

### Wyoming

The State Geological Survey hosts State Engineer permits compiled from e-Permit. The groundwater layer was described as compiled on 2026-08-13.

- Groundwater permits, about 222,500. These are the well layer: `https://portal.wsgs.wyo.gov/ags/rest/services/Hosted/Groundwater_Right_Permits/FeatureServer/1`
- Spring permits, about 9,900. Not every surface diversion: `https://portal.wsgs.wyo.gov/ags/rest/services/Hosted/Spring_Permits__WY_State_Engineer_s_Office_/FeatureServer/0`
- Parcels, about 373,700: `https://services3.arcgis.com/r0iJ85SKZ4zAzz3P/arcgis/rest/services/Wyoming_Parcels_for_2026/FeatureServer/0`

```bash
python3 scripts/etl/fetch_wy_water.py --refresh-ids
python3 scripts/etl/fetch_wy_parcels.py
bash scripts/etl/build_wy_tiles.sh
bash scripts/etl/build_wy_parcel_tiles.sh
```

Outputs: `data/etl-work/wy/wy-wells.geojsonl`, `wy-springs.geojsonl`, `wy-parcels.geojsonl`, search and link files for wells and springs, `public/data/tiles/wy-wells.pmtiles`, `wy-springs.pmtiles`, `wy-parcels.pmtiles`.

There is no area file. No official statewide surface point, place of use, or water-division polygon was found. The field that mixes cubic feet per second and gallons per minute is not copied. Parcel mailing addresses and the situs line are not requested. Owner names are.

Cadence: monthly, first Sunday 05:00, for permits and parcels together. The hosted permits are a compiled extract, not a nightly database. If a later visit shows the service editing daily, move the permits to the Tuesday water window and leave parcels monthly.

### Arizona

Counts were queried 2026-12-20. Public services, no key.

- Wells 55 registry, about 241,800: `https://services.arcgis.com/C34zQ7veRS0V1t04/ArcGIS/rest/services/Well_Registry_2024/FeatureServer/0`
- Surface-water filing points of diversion, about 99,800: `https://services.arcgis.com/C34zQ7veRS0V1t04/ArcGIS/rest/services/Filing_POD/FeatureServer/0`
- Statement-of-claimant diversion points, about 108,200: `https://services.arcgis.com/C34zQ7veRS0V1t04/ArcGIS/rest/services/Statement_of_Claimant/FeatureServer/0`
- Filing places of use, about 132,600, published as cadastral points: `https://services.arcgis.com/C34zQ7veRS0V1t04/ArcGIS/rest/services/FilingPOU/FeatureServer/0`
- Groundwater basins, 52: `https://azwatermaps.azwater.gov/arcgis/rest/services/Groundwater_Basin_2025/FeatureServer/0`
- AMA and INA polygons, 11: `https://azwatermaps.azwater.gov/arcgis/rest/services/General/AMA_and_INA_2024/FeatureServer/0`

```bash
python3 scripts/etl/fetch_az_water.py --areas-only
python3 scripts/etl/fetch_az_water.py --refresh-ids
bash scripts/etl/build_az_tiles.sh
node scripts/collect-curtailment-az.mjs
```

Outputs: `public/data/az-areas.json`, `public/data/az-basins.geojson`, `public/data/az-ama.geojson`, `data/etl-work/az/*.geojsonl`, `public/data/search/az-*.json`, `public/data/links/az-*.json`, `public/data/tiles/az-pods.pmtiles`, `az-wells.pmtiles`, `public/data/curtailment-az.json`.

Statewide place-of-use polygons are not published. Filing POU points are downloaded for search and are not tiled as polygons. Well mailing addresses, filing mailing addresses, and driller license numbers are not requested. Owner names are the published well owner and filing applicant.

The AZGeo statewide parcel cache has about 3.2 million polygons, a parcel number, a place name, and a situs address, and no owner-name column. The ADWR county parcel service omits several counties. Parcels are not collected.

Cadence: weekly, Wednesday 02:00, with `--refresh-ids`. AMA and INA outlines change rarely; `--areas-only` can stay on the monthly land Sunday. Curtailment context is the AMA and INA collector.

Land layers for Wyoming, Oregon, Nevada, and Arizona use the commands in the table above.

### Washington

Counts were queried 2026-12-20. Public services, no key:

- Surface points of diversion, about 36,500: `https://gis.ecology.wa.gov/serverext/rest/services/Authoritative/WR/MapServer/1`
- Active places of use, about 162,000: `https://gis.ecology.wa.gov/serverext/rest/services/WR/Water_Resources_Map_Service/MapServer/197`
- Well reports, about 1,187,000: `https://gis.ecology.wa.gov/serverext/rest/services/WR/Well_Construction_Web_Map_Service/MapServer/16`
- WRIA boundaries, 62: `https://gis.ecology.wa.gov/serverext/rest/services/Authoritative/ECY/MapServer/11`
- Parcels, about 3,321,900, all 39 counties: `https://services.arcgis.com/jsIt88o09Q0r1j8h/arcgis/rest/services/Current_Parcels/FeatureServer/0`

```bash
python3 scripts/etl/fetch_wa_water.py --areas-only
python3 scripts/etl/fetch_wa_water.py --refresh-ids
python3 scripts/etl/fetch_wa_parcels.py --refresh-ids
bash scripts/etl/build_wa_tiles.sh
node scripts/collect-curtailment-wa.mjs
```

Outputs: `public/data/wa-areas.json`, `public/data/wa-basins.geojson`, `data/etl-work/wa/*.geojsonl`, `public/data/search/wa-*.json`, `public/data/links/wa-*.json`, `public/data/tiles/wa-pods.pmtiles`, `wa-pou.pmtiles`, `wa-wells.pmtiles`, `wa-parcels.pmtiles`, `public/data/curtailment-wa.json`.

Ecology Category 1 GIS data can be shared publicly with attribution. Party names and well-report owner names are copied. Mailing lines, well-site streets, parcel situs, phones, and emails are not requested. Groundwater device-point layers on the public map service publish a location id without the water-right document, so the diversion extract uses the surface WaterDiversionsNHD layer. The public parcel layer has no owner-name column; ownership sits on a GeoPortal service that requires a state account. All 39 counties appear on the 2026 parcel layer.

Cadence: weekly, Wednesday 02:00 for water and wells. Parcels monthly, first Sunday 06:00. Curtailment, drought, and instream-flow closures: daily during irrigation season, 05:45.

Land layers for Wyoming, Oregon, Nevada, and Washington use the commands in the table above.

### New Mexico

Counts were queried 2026-12-20. Public services, no key:

- Points of diversion, about 281,000, including wells, surface declarations, and surface permits: `https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services/Points_of_Diversion/FeatureServer/0`
- Declared underground water basins, 40 polygons: `https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services/OSE_declared_gw_basin_dissolve/FeatureServer/0`
- Groundwater points with `depth_well>0` are written to the well layer from the same POD service

```bash
python3 scripts/etl/fetch_nm_water.py --areas-only
python3 scripts/etl/fetch_nm_water.py --refresh-ids
bash scripts/etl/build_nm_tiles.sh
node scripts/collect-curtailment-nm.mjs
```

Outputs: `public/data/nm-areas.json`, `public/data/nm-basins.geojson`, `data/etl-work/nm/*.geojsonl`, `public/data/search/nm-*.json`, `public/data/links/nm-*.json`, `public/data/tiles/nm-pods.pmtiles`, `nm-wells.pmtiles`, `public/data/curtailment-nm.json`.

A statewide place-of-use polygon service was not on the public OSE endpoints. Owner names are first and last name. Mailing addresses, contact names, phones, and emails are not requested. The NMWRRS reporting system is the official record lookup and is not downloaded. Parcels are not collected: RGIS has no statewide property lines, the OSE parcel folder requires a token, and the University of New Mexico parcel layer covers the campus.

Cadence: weekly, Tuesday 06:00, with `--refresh-ids`. Basin outlines change rarely; `--areas-only` can stay on the monthly land Sunday.

Land layers for New Mexico use the commands in the table above.

### California

Counts were queried 2026-12-20. No API key.

- Points of diversion, about 64,000: `https://gispublic.waterboards.ca.gov/arcgis/rest/services/Water_Rights/Points_of_Diversion/FeatureServer/0`
- POD attributes table, about 67,200: same service, layer 2. Paged by `CORE_POD_ID` because the table has no `OBJECTID`
- CalWATRS geospatial relationships, weekly ZIP with priority date, claim type, subtype, and face value: `https://publish.data.ca.gov/dataset/calwatrs-geospatial`
- Well completion reports, about 1,113,500: `https://utility.arcgis.com/usrsvcs/servers/c074ca40fd684e41babd776eebefd009/rest/services/Environment/i07_WellCompletionReports/MapServer/0`
- Hydrologic regions, 10 names: `https://gis.water.ca.gov/arcgis/rest/services/boundaries/i03_Hydrologic_Regions/FeatureServer/0`
- Bulletin 118 groundwater basins, 515: `https://gis.water.ca.gov/arcgis/rest/services/Geoscientific/i08_B118_CA_GroundwaterBasins/FeatureServer/0`

```bash
python3 scripts/etl/fetch_ca_water.py --areas-only
python3 scripts/etl/fetch_ca_water.py --refresh-ids
bash scripts/etl/build_ca_tiles.sh
node scripts/collect-curtailment-ca.mjs
```

Outputs: `public/data/ca-areas.json`, `public/data/ca-basins.geojson`, `public/data/ca-gw-basins.geojson`, `data/etl-work/ca/*.geojsonl`, `public/data/search/ca-*.json`, `public/data/links/ca-*.json`, `public/data/tiles/ca-pods.pmtiles`, `ca-wells.pmtiles`, `public/data/curtailment-ca.json`.

Owner names are the eWRIMS first and last name, or the CalWATRS claim name. Parcel numbers, well-site streets, cities, APNs, and driller names are not requested. Places of use stay off: CalWATRS lists those records without shapes. Owner parcels stay off: California publishes no verified free statewide owner-parcel service.

Cadence: weekly, Wednesday 02:00, with `--refresh-ids`. Hydrologic regions change rarely; `--areas-only` can stay on the monthly land Sunday. Curtailment pages and the critically-overdrafted basin layer are collected with the curtailment script.

Land layers for Wyoming, Oregon, Nevada, and California use the commands in the table above.

## No cron

These layers are requested for the current map view. A download would not make them more current.

- Hunting units and private-land access for every state, including Oregon wildlife management units, Oregon Access and Habitat, Oregon wildlife areas, Nevada hunt units, Nevada wildlife management areas, Wyoming elk hunt areas, Wyoming walk-in areas, Wyoming hunter management areas, Wyoming public access areas, Wyoming walk-in fishing, Arizona game management units, Arizona wildlife areas, Arizona State Trust Land, Colorado walk-in access, Montana fishing access sites, Idaho fishing and boating access sites, Utah wildlife management areas, Washington game management units, Washington private-lands hunting access, Washington WDFW managed lands, Washington DNR managed lands, New Mexico game management units, New Mexico State Land Office trust land and hunting access points, California deer hunt zones, California wildlife areas, California ecological reserves, California public access lands, and BLM public access easements
- Flood zones, soils, streams, waterbodies, canals, PLSS, BLM surface management, gauges
- Imagery and elevation

Nevada wildlife management areas are requested for the current view. A Nevada private-land walk-in service is absent. Idaho and Colorado have no statewide parcel layer. Sage-grouse habitat and winter range are not registered for Wyoming, Oregon, Nevada, or New Mexico: the habitat script only clips Idaho, Colorado, Montana, and Utah, and the seasonal-range services were not confirmed as a winter-only layer. Do not add them to cron until that script grows a checked source for those states.
