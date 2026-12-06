# Land Records

**Live map:** [land-records.pages.dev](https://land-records.pages.dev)

![A selected place of use with a line to its point of diversion](docs/pou-to-pod.png)

Click a place of use to see the water right and where it's diverted.

A multi-state map of public land and water records. It finds a published record and opens it at the agency.

## Run

```bash
npm install
npm run dev
npm test
npm run build
```

## Using the map

Pick a state, then an area. Search by water-right number, owner, area, or place. Each layer toggle carries its color. Satellite imagery includes a year slider for the Esri World Imagery Wayback archive, from 2014 to now. Activity, when a feed is published, lists notices for the selected area. Agency text, dates, and terms are under About & sources.

A shared link keeps the center, zoom, basemap, layers, state, area, and selected record.

## Layers and sources

State names, agencies, and field labels live in `public/data/states.json`. Layers live in `public/data/layers.json`.

| Layer | Source |
| --- | --- |
| Places of use, points of diversion, wells, administrative areas | The state water agency. `ID` uses IDWR. `CO` uses CDSS for diversions, irrigated parcels, well permits, and districts. |
| Conservation easements | National Conservation Easement Database |
| Public land | PAD-US |
| Grazing allotments | Bureau of Land Management |
| Published accounting | The state water agency, where a workbook is published |
| Streamflow | U.S. Geological Survey |

A water-right popup shows diversion rate in cubic feet per second and annual volume in acre-feet. Place-of-use polygons do not carry those fields. The map joins them from `public/data/links/q{area}.json`.

## Build a state

Water records for postal code `ID`:

```bash
python3 scripts/etl/fetch_idwr_statewide.py
bash scripts/etl/build_tiles.sh
python3 scripts/etl/build_right_quantities.py --from-service --out public/data/links
```

The quantity lookup is enough for the rate and volume to show. The next tile build also stores annual volume on the point tiles. See [scripts/etl/README.md](scripts/etl/README.md).

National land layers use the same postal code:

```bash
python3 -m pip install shapely
python3 scripts/etl/fetch_nced.py --state ID
python3 scripts/etl/fetch_padus.py --state ID
python3 scripts/etl/fetch_blm_grazing.py --state ID
STATE=ID bash scripts/etl/build_land_tiles.sh
```

Utah and Montana use the same national-land commands with `UT` or `MT`. Their water-right and parcel extracts are:

```bash
python3 scripts/etl/fetch_ut_water.py
python3 scripts/etl/fetch_ut_parcels.py
bash scripts/etl/build_ut_tiles.sh
python3 scripts/etl/fetch_mt_water.py
python3 scripts/etl/fetch_mt_wells.py
python3 scripts/etl/fetch_mt_parcels.py
bash scripts/etl/build_mt_tiles.sh
```

Expected sizes, runtimes, and the fields those scripts leave out are in [scripts/etl/README.md](scripts/etl/README.md). Parcel and place-of-use archives are large. They are gitignored. Upload them the same way as the Idaho and Colorado tiles.

Another state is the same land-layer commands with a different postal code. Add its water records and a row in `public/data/states.json`.

Large tile archives are not in git. They go to R2. The Pages project is `land-records`. See [scripts/deploy/CLOUDFLARE.md](scripts/deploy/CLOUDFLARE.md).

```bash
npm run build
npx wrangler pages deploy dist --project-name land-records
```

Activity notices:

```bash
python3 scripts/etl/build_events.py --input path/to/events.jsonl
```
