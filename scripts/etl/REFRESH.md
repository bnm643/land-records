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
| Utah water and parcels | `python3 scripts/etl/fetch_ut_water.py --refresh-ids` and `python3 scripts/etl/fetch_ut_parcels.py --refresh-ids`, then `bash scripts/etl/build_ut_tiles.sh` | `data/etl-work/ut/`, `ut-*.pmtiles`, `public/data/search/ut-*.json`, `public/data/links/ut-*.json`, `public/data/ut-areas.json` | Weekly, Monday 02:00. The Division rebuilds nightly; `--refresh-ids` picks up new object ids |
| Montana water, wells, parcels | `python3 scripts/etl/fetch_mt_water.py --refresh-ids`, `python3 scripts/etl/fetch_mt_wells.py --refresh-ids`, `python3 scripts/etl/fetch_mt_parcels.py --refresh-ids`, then `bash scripts/etl/build_mt_tiles.sh` | `data/etl-work/mt/`, `mt-*.pmtiles`, search and link files, `public/data/mt-areas.json` | Weekly, Monday 04:00 |
| Public land, grazing, easements | `python3 scripts/etl/fetch_padus.py --state XX`, `fetch_blm_grazing.py --state XX`, `fetch_nced.py --state XX`, then `STATE=XX bash scripts/etl/build_land_tiles.sh` | `data/etl-work/land/`, `public/data/tiles/{state}-public-land.pmtiles`, `-grazing.pmtiles`, `-easements.pmtiles` | Monthly, first Sunday 02:00. PAD-US is slower; quarterly is enough for that one source |
| Sage-grouse and winter range | `python3 scripts/etl/fetch_wildlife_habitat.py` | Tiles for Idaho, Colorado, Montana, and Utah only | When BLM publishes a new habitat file |
| Plant hardiness | `python3 scripts/etl/build_hardiness.py` | `public/data/phzm-2023.geojson` | When USDA publishes a new zone map |

`XX` is `ID`, `CO`, `UT`, `MT`, `WY`, `OR`, or `NV`. The land scripts already take a postal code. Wyoming, Oregon, and Nevada were not in the monthly run.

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
- Parcels, about 370,100: `https://gis2.statelands.wyo.gov/arcgis/rest/services/basesde/Parcels2024/FeatureServer/0`

```bash
python3 scripts/etl/fetch_wy_water.py --refresh-ids
python3 scripts/etl/fetch_wy_parcels.py --refresh-ids
bash scripts/etl/build_wy_tiles.sh
```

Outputs: `data/etl-work/wy/wy-wells.geojsonl`, `wy-springs.geojsonl`, `wy-parcels.geojsonl`, search and link files for wells and springs, `public/data/tiles/wy-wells.pmtiles`, `wy-springs.pmtiles`, `wy-parcels.pmtiles`.

There is no area file. No official statewide surface point, place of use, or water-division polygon was found. The field that mixes cubic feet per second and gallons per minute is not copied. Parcel mailing addresses and the situs line are not requested. Owner names are.

Cadence: monthly, first Sunday 05:00, for permits and parcels together. The hosted permits are a compiled extract, not a nightly database. If a later visit shows the service editing daily, move the permits to the Tuesday water window and leave parcels monthly.

Land layers for all three states use the commands in the table above.

## No cron

These layers are requested for the current map view. A download would not make them more current.

- Hunting units and private-land access for every state, including Oregon wildlife management units, Oregon Access and Habitat, Oregon wildlife areas, Nevada hunt units, Nevada wildlife management areas, Wyoming elk hunt areas, Wyoming walk-in areas, Wyoming hunter management areas, Wyoming public access areas, Wyoming walk-in fishing, Colorado walk-in access, Montana fishing access sites, Idaho fishing and boating access sites, Utah wildlife management areas, and BLM public access easements
- Flood zones, soils, streams, waterbodies, canals, PLSS, BLM surface management, gauges
- Imagery and elevation

Nevada wildlife management areas are requested for the current view. A Nevada private-land walk-in service is absent. Idaho and Colorado have no statewide parcel layer. Sage-grouse habitat and winter range are not registered for Wyoming, Oregon, or Nevada: the habitat script only clips Idaho, Colorado, Montana, and Utah, and the seasonal-range services were not confirmed as a winter-only layer. Do not add them to cron until that script grows a checked source for those states.
