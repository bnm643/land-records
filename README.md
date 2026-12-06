# Land Records

A discovery map of public land and farm records. The map is a way to find a published record and open it at the agency. It is not a legal or current source of record, and it is not legal advice.

**Live map:** [land-records.pages.dev](https://land-records.pages.dev)

## Run

```bash
npm install
npm run dev       # local map
npm test          # unit tests
npm run build     # static site in dist/
npm run preview   # serve dist/
```

`npm run build` typechecks, writes `dist/`, and checks that the public bundle is only the map.

## Using the map

Search by water-right number statewide, or by owner or well after choosing a basin. A place name or a basin number or name flies the map there. Click a feature for the published fields, the official Idaho Department of Water Resources record, and a link to this view. Clicking a diversion that sits on a place of use selects the diversion. Selecting a place of use lists and draws its source diversions.

The address bar stores the center, zoom, basemap, visible layers, basin, and selected record. Copy link copies that address.

Basemap choices are streets, satellite, and terrain. Layer checkboxes match the legend, including record counts.

## Data

Idaho layers were fetched from IDWR feature services on 2026-12-02:

| Layer | Records | File |
| --- | ---: | --- |
| Administrative basins | 53 | `public/data/id-basins.geojson` |
| Points of diversion | 274,042 | `public/data/tiles/id-pods.pmtiles` |
| Places of use | 219,754 | `public/data/tiles/id-pou.pmtiles` (not in git; about 100 MB) |
| Wells | 209,760 | `public/data/tiles/id-wells.pmtiles` |

Owner and right-holder names are shown as IDWR published them. The layer registry records that choice. Washington and New Mexico records are not loaded; their agency terms restrict commercial use or redistribution.

Each feature links to the IDWR water-right report or the well-document search. Basin names are filled in only where the IDWR district index states them. District accounting summaries and USGS streamflow charts are loaded when you ask for them, from the Water District accounting pages and the USGS Water Data APIs.

Conservation easements, public-land ownership, and BLM grazing allotments are optional layers, off until toggled. Their source, version, and download date are in `public/data/land-meta.json` and on the map (attribution and “as of”). The Idaho clip, built 2026-12-06:

| Layer | Records | File |
| --- | ---: | --- |
| Conservation easements (NCED, as of 2022-05-31) | 8,124 | `id-easements.pmtiles`, 5,406,342 bytes |
| Public land (PAD-US 4.1, as of 2025-03-31) | 1,655 | `id-public-land.pmtiles`, 17,494,248 bytes |
| Grazing allotments (BLM, downloaded 2026-12-06) | 2,067 | `id-grazing.pmtiles`, 8,973,066 bytes |

The PMTiles are not in git. Build them, then upload to R2 with the other archives:

```bash
python3 -m pip install shapely
python3 scripts/etl/fetch_nced.py --state ID
python3 scripts/etl/fetch_padus.py --state ID
python3 scripts/etl/fetch_blm_grazing.py --state ID
```

`STATE=ID bash scripts/etl/build_land_tiles.sh` rebuilds the three archives from the GeoJSONL extracts without downloading again. Another state is the same commands with a different postal code. See [scripts/etl/README.md](scripts/etl/README.md).

IDWR publishes the spatial layers as a public service and states that the department and the State of Idaho assume no legal responsibility for accuracy or completeness. USGS streamflow is United States government work. This repository does not add a separate license to those records. Verify a record with the agency linked on it.

Vector tiles are built with [tippecanoe](https://github.com/felt/tippecanoe). The places-of-use archive is gitignored because it is too large for git and for a Cloudflare Pages file. See [scripts/deploy/CLOUDFLARE.md](scripts/deploy/CLOUDFLARE.md) for the Pages and R2 commands. The Pages project is `land-records`, at <https://land-records.pages.dev>. Tiles are on the R2 bucket `land-records-tiles`. Copy `.env.example` to `.env` so a local build requests them from that public origin.

```bash
npm install
npm run build
npx wrangler pages deploy dist --project-name land-records
```

That deploy is complete only after the tile archives are on R2 and the build used `VITE_TILE_BASE`. The deploy document has the upload commands. Do not add a Worker.

## Map state

A shared link looks like:

`https://land-records.pages.dev/#lat=43.61500&lng=-116.20200&z=11.00&base=satellite&layers=id-basins,id-pods&basin=63&sel=id-pods:63-10752`

The hash is read with `URLSearchParams` after the `#` is removed. Static hosting does not need a rewrite rule.

## Activity feeds

Notices are JSON Lines described in `docs/events-contract.md`. The build checks them and writes a log per basin plus Atom feeds. Recent activity stays hidden when there is no log. Email alerts are not part of this version.

```bash
python3 scripts/etl/build_events.py --input path/to/events.jsonl
python3 -m unittest discover -s scripts/etl -p 'test_build_events.py'
```

`fixtures/events/example.jsonl` is a labeled EXAMPLE file for tests and local preview. Do not publish it as an agency record. Run the event build before `npm run build` when a log should be in the site.
