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

Pick a state, then an area. Search by water-right number, owner, area, or place. Each layer toggle carries its color. Satellite imagery includes a year slider for the Esri World Imagery Wayback archive, from 2014 to now. Area activity opens a feed of dated notices for the state and area you picked. Star a right or a place to keep it in the Starred list in this browser. Watch an area — a basin, a district, or a radius of 1, 3, 5, or 10 miles — and subscribe to its Atom or RSS feed at `/api/feed`. That feed is area activity: the water-right changes plus the other dated notices. No account and no email. What counts as new is a dated filing where the public source has one: Idaho application listing dates, well construction dates, and transfer received dates; Colorado well-permit action dates; Montana application issue dates. Idaho permits are dated by priority date because that service has no issue date. Colorado decreed-right transfers and Utah filings are not in the feed, and the picker says so. Agency text, dates, and terms are under About & sources.

A shared link keeps the center, zoom, basemap, layers, state, area, selected record, and an open What's here report.

## Area activity

The map button opens the feed. The same notices are static files:

| Path | What it is |
| --- | --- |
| `/data/activity/notices.json` | Every notice in the catalog |
| `/data/activity/ID.json`, `CO.json`, `UT.json`, `MT.json` | One state |
| `/data/activity/ID.xml` and `ID.rss` (and the same for `CO`, `UT`, `MT`) | Atom and RSS for that state |
| `/data/activity/all.xml` and `all.rss` | All four states |
| `/data/activity/index.json` | Those paths |
| `/api/feed` | The Watch an area subscription, filtered by state, area, or radius |

Refresh with `node --experimental-strip-types scripts/etl/build_activity.ts`. Run it weekly, and again after the nightly IDWR event build. Nothing is scheduled in cron. Sources that were not collected are listed in `notices.json` under `notAdded` and in [docs/activity.md](docs/activity.md).

Flood zones, soils, and streams are drawn from the publishing agency when you turn the layer on or ask what's at a point. The national archives are not downloaded.

Terrain adds a USGS 3D Elevation Program hillshade and an optional slope layer. Both start off. What's here also asks the USGS elevation point service for feet at that point and leaves the line out if it does not answer.

| Layer | Service | What the map requests |
| --- | --- | --- |
| Flood zones | FEMA National Flood Hazard Layer, MapServer layer 28 | Raster tiles for the view, and an identify call for the clicked point |
| Soils | NRCS SSURGO WMS, `mapunitpoly` | Raster tiles for the view, and GetFeatureInfo for the clicked point |
| Streams and waterbodies | USGS NHDPlus HR, flowlines (layer 3) and waterbodies (layer 9) | Tile queries from about zoom 9. Loaded features stay on the map while you pan and zoom |
| PLSS sections | BLM CadNSDI / National PLSS, township layer 1 and section layer 2 | A view query. Township lines from about zoom 9, section lines and numbers from about zoom 12. Off until Land & reference is turned on |
| Watershed context | USGS Watershed Boundary Dataset, HUC12 | The HUC at a water right and at a pinned place |
| Hillshade | USGS National Map shaded relief, from the 3D Elevation Program | Cached tiles for the view, drawn under the other layers. Off until Terrain is turned on |
| Slope | USGS 3DEP Elevation ImageServer, Slope Map | Raster tiles for the view. Off until Slope is turned on |
| Elevation | USGS Elevation Point Query Service | Feet at a What's here point. The line is omitted if the service does not answer |
| Game management units | Idaho Fish and Game Hunting MapServer layer 3; Colorado Parks and Wildlife CPWAdminData feature 6; Montana Fish, Wildlife & Parks hunting districts layer 11 (deer, elk, and mountain lion); Utah Division of Wildlife Resources mule deer wildlife management units | Outlines and unit numbers for the current view, from about zoom 5. Off until Hunting & access is turned on. What's here asks for the unit at the point even when the layer is off |
| Public access | Idaho Fish and Game Access Yes! (active areas); Colorado Parks and Wildlife state trust lands (`PropType` STL); Montana Fish, Wildlife & Parks Block Management | Colored areas for the current view, from about zoom 7. Off until the layer is turned on |
| Surface management | Bureau of Land Management Surface Management Agency cached map, including private land | Colored tiles for who manages the surface: BLM, Forest Service, state, or private. A click asks the map service for the manager. What's here asks even when the layer is off |

A full national copy is large: the FEMA flood-hazard layer is several gigabytes to tens of gigabytes, gSSURGO soils are on the order of 60 GB, and NHDPlus HR is tens to hundreds of gigabytes. No command on the build machine is required for these four. The map asks the service. Existing state extracts still use the commands in [scripts/etl/README.md](scripts/etl/README.md).

## Layers and sources

State names, agencies, and field labels live in `public/data/states.json`. Layers live in `public/data/layers.json`.

| Layer | Source |
| --- | --- |
| Places of use, points of diversion, wells, administrative areas | The state water agency. `ID` uses IDWR. `CO` uses CDSS for diversions, irrigated parcels, well permits, and districts. |
| Conservation easements | National Conservation Easement Database |
| Public land | PAD-US |
| Grazing allotments | Bureau of Land Management |
| PLSS township, range, and section | Bureau of Land Management, CadNSDI / National PLSS. Public domain |
| Annual evapotranspiration | OpenET Ensemble, when `OPENET_API_KEY` is set on the Pages project. A place of use asks for it with Show water use. Monthly mean ET for the latest complete calendar year, in inches and acre-feet. Results are cached in `OPENET_KV` by place id and year. Omitted when the key is unset |
| Stream gauges | U.S. Geological Survey NWIS active streamflow sites for the current view |
| Published accounting | Idaho Water District 34, in the details panel when a click is in that district |
| Hillshade, slope, and point elevation | U.S. Geological Survey 3D Elevation Program (public domain). This map does not host the tiles or a point cloud |
| Hunting units | Idaho Fish and Game; Colorado Parks and Wildlife; Montana Fish, Wildlife & Parks; Utah Division of Wildlife Resources. Each agency publishes the layer for public use. A unit line is not the legal description |
| Public access areas | Idaho Fish and Game Access Yes!; Colorado Parks and Wildlife State Trust Lands; Montana Fish, Wildlife & Parks Block Management. A polygon is not permission to enter |
| Surface management | Bureau of Land Management (public domain). Surface manager only. It is not a survey and it is not the mineral estate |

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

## License

The code in this repository is under the MIT + NO CLAUDE License (`MITNC-1.0`). See [LICENSE](LICENSE). Public records and map layers from agencies and other providers stay under their own terms, listed under About & sources in the app.
