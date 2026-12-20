# Land Records

**Live map:** [land-records.pages.dev](https://land-records.pages.dev)

![A selected place of use with a line to its point of diversion](docs/pou-to-pod.png)

Click a place of use to see the water right and where it's diverted.

A multi-state map of public land and water records for 11 western states: Idaho, Colorado, Utah, Montana, Wyoming, Oregon, Nevada, Arizona, Washington, New Mexico, and California. It finds a published record and opens it at the agency.

## Run

```bash
npm install
npm run dev
npm test
npm run build
```

## Using the map

Pick a state at the top of the panel. The basin or water-area menu sits under Water, and it shows while Water layers or the Water & Curtailment preset are on. Search by water-right number, owner, area, or place. Each layer toggle carries its color, and an on-map key lists the legend for the layers that are on. State borders outline all 11 states. Satellite imagery includes a year slider for the Esri World Imagery Wayback archive, from 2014 to now. Star a right or a place to keep it in the Starred list in this browser. Disputes and Curtailment / Calls start off so those polygons do not cover the rest of the map.

A shared link keeps the center, zoom, basemap, layers, state, area, selected record, and an open What's here report.

### Field use

- **Phone layout.** On a narrow screen the map fills the page. The layer and search panel is a collapsed bottom sheet. Layers and My location are floating buttons.
- **My location.** One tap centers the map on the device's GPS position and keeps a blue dot on the live location, including when the phone has no cell service.
- **Offline.** The Offline button saves the current map view, or a chosen box and zoom range, for field use. It stores basemap tiles and the active state's record files in this browser, shows the estimated size first, and can cancel or delete a saved area. A small Offline badge appears when the device has no network. Live agency layers pause with a short note.
- **What's here dossier.** Click or tap a point to see the rights, tax lot, parcel, unit, and area records there. Copy summary puts a plain-text version on the clipboard. Print / Save PDF opens the print dialog. An open What's here report is part of the shared link.
- **Priority date.** A place-of-use or point-of-diversion popup shows the priority date and priority year first, on desktop and on a phone. When a place-of-use polygon omits that date, the map joins it from the linked water-right record.
- **View presets.** Four one-click layer sets: Water & Curtailment, Ownership & Parcels, Hunting & Access, and Due Diligence. Presets match layers by id and source, so every state is included.
- **Unified search.** One typeahead box takes a water-right number, owner, area, place, or a pasted latitude and longitude.
- **Priority cutoff filter.** For a state and area with an active curtailment, the priority cutoff highlights rights junior to the cutoff date on the map.

### Waypoints

The Waypoints button opens a drawer of pins kept in this browser (up to 2,000). Pin map center adds one at the center. Drop pin adds one where you click or tap. Right-click or a long press also drops one. Each waypoint has a title, notes, a category, a color, and latitude and longitude, with Copy coordinates and a Google Maps link.

Categories: Gate, Headgate / Water, Camp, Glassing / Stand, Trailhead, Fence / Hazard, Wildlife / Sign, Parking, and Custom. Show pins turns the markers on and off, and Category filters the list. Export GPX and Export GeoJSON download the list. Import reads `.gpx`, `.geojson`, and `.json` files. The older single pin is copied into the list the first time the drawer loads. Nothing is uploaded.

### Water-right dispute and curtailment chips

A water-right popup lists filed disputes and a protest window as separate chips. A court case or a protested permit is a filed record. A protest window is only the published deadline to object.

The popup also shows a Curtailment / Call chip when the right is named on a curtailment order or call, or when an active order has a priority-date cutoff and the right is junior to it. The cutoff date is in the chip and in the details.

### Area activity

The Area activity button opens a feed of dated notices for the state and area you picked. Watch an area — a basin, a district, or a radius of 1, 3, 5, or 10 miles — and subscribe to its Atom or RSS feed at `/api/feed`. That feed is area activity: the water-right changes plus the other dated notices. No account and no email. What counts as new is a dated filing where the public source has one: Idaho application listing dates, well construction dates, and transfer received dates; Colorado well-permit action dates; Montana application issue dates. Idaho permits are dated by priority date because that service has no issue date. Colorado decreed-right transfers and Utah filings are not in the feed, and the picker says so. The notice catalog covers Idaho, Colorado, Utah, and Montana. Wyoming, Oregon, and Nevada have no activity feed yet. Agency text, dates, and terms are under About & sources.

The same notices are static files:

| Path | What it is |
| --- | --- |
| `/data/activity/notices.json` | Every notice in the catalog |
| `/data/activity/ID.json`, `CO.json`, `UT.json`, `MT.json` | One state |
| `/data/activity/ID.xml` and `ID.rss` (and the same for `CO`, `UT`, `MT`) | Atom and RSS for that state |
| `/data/activity/all.xml` and `all.rss` | All four states |
| `/data/activity/index.json` | Those paths |
| `/api/feed` | The Watch an area subscription, filtered by state, area, or radius |

Refresh with `node --experimental-strip-types scripts/etl/build_activity.ts`. Run it weekly, and again after the nightly IDWR event build. Nothing is scheduled in cron. Sources that were not collected are listed in `notices.json` under `notAdded` and in [docs/activity.md](docs/activity.md).

## Layers and sources

State names, agencies, and field labels live in `public/data/states.json`. Layers live in `public/data/layers.json`.

| State | Agency | Water records on the map |
| --- | --- | --- |
| `ID` Idaho | Idaho Department of Water Resources (IDWR) | Basins, places of use, points of diversion, wells |
| `CO` Colorado | Division of Water Resources (CDSS) | Districts, places of use, points of diversion, wells |
| `UT` Utah | Division of Water Rights | Areas, places of use, points of diversion, wells |
| `MT` Montana | Department of Natural Resources and Conservation (DNRC) | Basins, places of use, points of diversion, wells |
| `WY` Wyoming | State Engineer's Office (SEO) | Wells and springs. No statewide point-of-diversion or place-of-use service |
| `OR` Oregon | Water Resources Department (OWRD) | Basins, places of use, points of diversion, wells |
| `NV` Nevada | Division of Water Resources (NDWR) | Basins, places of use, points of diversion, wells |
| `AZ` Arizona | Arizona Department of Water Resources (ADWR) | 52 groundwater basins and 11 Active Management Area and Irrigation Non-Expansion Area outlines. Wells 55 registry (about 241,800), surface-water filing points (about 99,800), and statement-of-claimant points (about 108,200). Places of use are cadastral points only, with no statewide polygons |
| `WA` Washington | Washington State Department of Ecology | 62 Water Resource Inventory Areas. Surface diversions (about 36,500), active places of use (about 162,000), and well reports (about 1,187,000) |
| `NM` New Mexico | Office of the State Engineer (OSE) | 40 declared underground water basins. WATERS points of diversion and wells with a published depth. No statewide place-of-use polygon service |
| `CA` California | State Water Resources Control Board (SWRCB) and Department of Water Resources (DWR) | 10 hydrologic regions. eWRIMS points of diversion (about 64,000) with CalWATRS priority date, claim type, and face value, and DWR well completion reports (about 1,113,500). Places of use stay off because CalWATRS lists them without shapes |

Counts for Arizona, Washington, New Mexico, and California were queried on 2026-12-20. Their water-right point, well, place-of-use, and parcel layers, and their public land, grazing, and easement layers, are registered but marked not ready in `public/data/layers.json` until the PMTiles archives are built and uploaded. The administrative areas, hunting and access layers, and curtailment records for these four states work without those archives.

| Layer | Source |
| --- | --- |
| Public land, grazing allotments | PAD-US and the Bureau of Land Management. All 11 states |
| Conservation easements | National Conservation Easement Database. All 11 states |
| Parcels (owner names where the source publishes them) | `ID`: Idaho counties and the Idaho Office of Information Technology Services (not statewide). `CO`: State of Colorado Office of Information Technology (twenty counties are not in the aggregate). `WY`: Wyoming Office of State Lands and Investments. `MT`: Montana State Library and Department of Revenue. `UT`: Utah Geospatial Resource Center (no owner names). Mailing addresses are not copied. `WA`: WaTech Current Parcels, all 39 counties, geometry only, because owner names sit behind a state account (tile archive not built yet). `AZ`, `NM`, and `CA` have no parcel layer: the AZGeo cache has no owner-name column, New Mexico has no clean statewide parcel service, and California has no verified free statewide owner-parcel service |
| Tax Lots / Assessor | Open public cadastral attributes, off until turned on. `MT`, `UT`, `WA`, and `WY` are statewide. `ID`, `CO`, and `OR` are county-gated or participating-county lots. `AZ` is geometry and parcel number. `NV`, `NM`, and `CA` have no open statewide assessor feed. The popup shows parcel id, acres, assessed land and improvement values, tax class, and public owner or situs where the source publishes them. Mailing addresses, phones, and emails stay out. What's here asks for the tax lot at the point even when the layer is off |
| PLSS township, range, and section | Bureau of Land Management, CadNSDI / National PLSS. Public domain |
| Annual evapotranspiration | OpenET Ensemble, when `OPENET_API_KEY` is set on the Pages project. A place of use asks for it with Show water use. Monthly mean ET for the latest complete calendar year, in inches and acre-feet. Results are cached in `OPENET_KV` by place id and year. Omitted when the key is unset |
| Stream gauges | U.S. Geological Survey NWIS active streamflow sites for the current view |
| Published accounting | Idaho Water District 34, in the details panel when a click is in that district |
| Hillshade, slope, aspect, contours, point elevation, and on-demand LiDAR | U.S. Geological Survey 3D Elevation Program (public domain). This map does not host the tiles or a point cloud |
| Plant hardiness zones | USDA Plant Hardiness Zone Map (2023) from USDA ARS and PRISM Climate Group, Oregon State University. Half-zones clipped to Idaho, Colorado, Utah, and Montana. Not the official USDA map |
| Disputes | Montana DNRC Water Court cases, Nevada permits with status ready for action, protested, Idaho basin adjudication hearings, filed objections, and open contested subcases, and active IDWR contested cases that name a matching water right. `ID`, `MT`, `NV`. Owner names are omitted |
| Curtailment & Calls | Curtailment orders, priority calls, mitigation zones, and critical groundwater areas from the published state files: IDWR, Colorado DWR, Utah Division of Water Rights, Montana DNRC, Oregon WRD, Nevada DWR, the Wyoming State Engineer, the Arizona Department of Water Resources (Active Management Areas and Irrigation Non-Expansion Areas), Washington Ecology (drought declaration, Yakima Basin curtailment, instream-flow closures), the New Mexico Office of the State Engineer (Active Water Resource Management basins, critical management areas, closure areas), and the California State Water Board (Scott River and Shasta River curtailment, critically overdrafted basins). All 11 states. Owner names are omitted |
| Surface management | Bureau of Land Management (public domain). Surface manager only. It is not a survey and it is not the mineral estate |

A water-right popup shows diversion rate in cubic feet per second and annual volume in acre-feet. Place-of-use polygons do not carry those fields. The map joins them from `public/data/links/q{area}.json`.

### Hunting and public access

These are in the Hunting & access group and start off. Units and access polygons are requested from the publishing agency for the current view. The statewide files are not downloaded. A unit line is not the legal description. A polygon or line is not permission to enter.

| State | Layers |
| --- | --- |
| `ID` | Game management units, Access Yes!, Fishing and boating access (Idaho Fish and Game) |
| `CO` | Game management units, State trust land access, Walk-in access (Colorado Parks and Wildlife) |
| `MT` | Hunting districts, Block Management, Fishing access sites (Montana Fish, Wildlife & Parks) |
| `UT` | Mule deer units, Wildlife management areas (Utah Division of Wildlife Resources) |
| `WY` | Elk hunt areas, Walk-in hunting, Hunter management areas, Public access areas, Walk-in fishing (Wyoming Game and Fish Department) |
| `OR` | Wildlife management units, Access and Habitat, Wildlife areas (Oregon Department of Fish and Wildlife) |
| `NV` | Hunt units, Wildlife management areas (Nevada Department of Wildlife) |
| `AZ` | Game management units, Wildlife areas (Arizona Game and Fish Department), State Trust Land (Arizona State Land Department) |
| `WA` | Game management units, Private lands hunting access, WDFW managed lands (Washington Department of Fish and Wildlife), DNR managed lands (Washington Department of Natural Resources) |
| `NM` | Game management units (New Mexico Department of Wildlife), State trust land access and State trust land hunting access (State Land Office) |
| `CA` | Deer hunt zones, Wildlife areas, Ecological reserves, Public access lands (California Department of Fish and Wildlife) |
| All 11 | Land manager (BLM Surface Management Agency cached map, including private land) |
| US | Public access easements (BLM MAPLand public access data, easements where the right is public access) |

Sage-grouse habitat (BLM) covers `ID`, `CO`, `MT`, `UT`. Winter range covers `CO`, `MT`, `UT`, with mule deer, elk, pronghorn, and moose layers from each state wildlife agency. What's here asks for the unit and the land manager at the point even when those layers are off.

### Field overlays

Wildfires, SNOTEL snowpack, the U.S. Drought Monitor, Forest Service motor vehicle use roads and trails, Bureau of Land Management routes, wetlands, and Forest Service range maps sit in the Field overlays group. Each layer starts off. The map requests the current view from the publishing agency.

| Layer | Source |
| --- | --- |
| Wildfires | National Interagency Fire Center historic perimeters, colored by burn age, plus current WFIGS perimeters and incidents |
| SNOTEL snowpack | USDA Natural Resources Conservation Service stations, with daily snow water equivalent and snow depth |
| U.S. Drought Monitor | Current D0–D4 drought shading from the National Drought Mitigation Center |
| Forest roads and trails | USDA Forest Service Motor Vehicle Use Map, with seasonal open dates on click |
| BLM routes | Bureau of Land Management Ground Transportation Linear Features, motorized, limited, and non-motorized |
| Wetlands | U.S. Fish and Wildlife Service National Wetlands Inventory |
| Forest Service range | Allotments, pastures, and range improvements. Permittee identifiers are omitted |

### Flood zones, soils, streams, terrain

Flood zones, soils, and streams are drawn from the publishing agency when you turn the layer on or ask what's at a point. The national archives are not downloaded.

Terrain adds a USGS 3D Elevation Program hillshade and optional slope, slope aspect, and elevation contour layers. All start off. What's here also asks the USGS elevation point service for feet at that point and the 3DEP ImageServer for aspect degrees, and leaves a line out if that service does not answer. Fetch LiDAR asks The National Map for published 1-meter GeoTIFF DEMs and LAZ point clouds at the clicked spot.

| Layer | Service | What the map requests |
| --- | --- | --- |
| Flood zones | FEMA National Flood Hazard Layer, MapServer layer 28 | Raster tiles for the view, and an identify call for the clicked point |
| Soils | NRCS SSURGO WMS, `mapunitpoly` | Raster tiles for the view, and GetFeatureInfo for the clicked point |
| Streams and waterbodies | USGS NHDPlus HR, flowlines (layer 3) and waterbodies (layer 9) | Tile queries from about zoom 9. Loaded features stay on the map while you pan and zoom |
| PLSS sections | BLM CadNSDI / National PLSS, township layer 1 and section layer 2 | A view query. Township lines from about zoom 9, section lines and numbers from about zoom 12. Off until Land & reference is turned on |
| Watershed context | USGS Watershed Boundary Dataset, HUC12 | The HUC at a water right and at a pinned place |
| Hillshade | USGS National Map shaded relief, from the 3D Elevation Program | Cached tiles for the view, drawn under the other layers. Off until Terrain is turned on |
| Slope | USGS 3DEP Elevation ImageServer, Slope Map | Raster tiles for the view. Off until Slope is turned on |
| Slope aspect | USGS 3DEP Elevation ImageServer, Aspect Map | Raster tiles for the view. Off until Slope aspect is turned on |
| Elevation contours | USGS 3DEP Elevation ImageServer, Contour 25 and preset foot intervals | Raster tiles for the view, drawn under parcels and water rights. Off until Elevation contours is turned on |
| Elevation | USGS Elevation Point Query Service | Feet at a What's here point. The line is omitted if the service does not answer |
| Aspect | USGS 3DEP Elevation ImageServer, Aspect Degrees | Degrees and compass direction at a What's here point. The line is omitted if the service does not answer |
| LiDAR products | USGS The National Map Access API | On-demand list of published 1-meter GeoTIFF DEMs and LAZ / LPC point clouds, with official download links. Nothing is stored here |

A full national copy is large: the FEMA flood-hazard layer is several gigabytes to tens of gigabytes, gSSURGO soils are on the order of 60 GB, and NHDPlus HR is tens to hundreds of gigabytes. No command on the build machine is required for these four. The map asks the service. Existing state extracts still use the commands in [scripts/etl/README.md](scripts/etl/README.md).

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

Utah, Montana, Wyoming, Oregon, Nevada, Arizona, Washington, New Mexico, and California use the same national-land commands with their postal code. Their water-right and parcel extracts are:

```bash
python3 scripts/etl/fetch_ut_water.py
python3 scripts/etl/fetch_ut_parcels.py
bash scripts/etl/build_ut_tiles.sh
python3 scripts/etl/fetch_mt_water.py
python3 scripts/etl/fetch_mt_wells.py
python3 scripts/etl/fetch_mt_parcels.py
bash scripts/etl/build_mt_tiles.sh
python3 scripts/etl/fetch_wy_water.py
python3 scripts/etl/fetch_wy_parcels.py
bash scripts/etl/build_wy_tiles.sh
python3 scripts/etl/fetch_or_water.py
bash scripts/etl/build_or_tiles.sh
python3 scripts/etl/fetch_nv_water.py
bash scripts/etl/build_nv_tiles.sh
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
```

Arizona publishes surface-water places of use as cadastral points, so statewide place-of-use polygons are absent. California places of use stay off. Arizona, New Mexico, and California parcels are not collected. Owner parcels for Idaho and Colorado:

```bash
ETL_WORKERS=6 python3 scripts/etl/fetch_id_parcels.py
ETL_WORKERS=6 python3 scripts/etl/fetch_co_parcels.py
```

Owner names are cleaned before tiling (street addresses, care-of lines, and similar text are dropped). Run `python3 scripts/etl/pii_scan.py` before publishing parcel tiles.

Expected sizes, runtimes, and the fields those scripts leave out are in [scripts/etl/README.md](scripts/etl/README.md). Parcel and place-of-use archives are large. They are gitignored. Upload them the same way as the Idaho and Colorado tiles.

Another state is the same land-layer commands with a different postal code. Add its water records and a row in `public/data/states.json`.

### Disputes and curtailment

These two layers are static JSON in `public/data/` and are refreshed by scripts:

```bash
python3 scripts/etl/fetch_disputes.py          # public/data/disputes.json, disputes.geojson
node scripts/collect-curtailment-id.mjs        # public/data/curtailment-id.json
node scripts/collect-curtailment-co.mjs        # public/data/curtailment-co.json
node scripts/collect-curtailment-west.mjs      # public/data/curtailment-west.json (UT, MT, OR, NV, WY)
node scripts/collect-curtailment-az.mjs        # public/data/curtailment-az.json
node scripts/collect-curtailment-wa.mjs        # public/data/curtailment-wa.json
node scripts/collect-curtailment-nm.mjs        # public/data/curtailment-nm.json
node scripts/collect-curtailment-ca.mjs        # public/data/curtailment-ca.json
```

`fetch_disputes.py` reads Montana DNRC WRQS cases, Nevada ready-for-action protested permits, Idaho basin adjudication dockets and subcase reports (SRBA, CSRBA, PRBA, CFPRBA, BRBA), and IDWR contested cases. The curtailment collectors read live agency pages, PDFs, and ArcGIS layers and copy dates, priority cutoffs, and polygons from them. Nothing is inferred when the official text is silent. Both layers stay a snapshot until the scripts are run again. Nothing is scheduled in cron.

## Deploy

Large tile archives are not in git. They go to R2. The Pages project is `land-records`. See [scripts/deploy/CLOUDFLARE.md](scripts/deploy/CLOUDFLARE.md).

```bash
npm run build
npx wrangler pages deploy dist --project-name land-records
```

The build serves `/LICENSE` as plain text and drops the private extracts from `dist/`.

Activity notices:

```bash
python3 scripts/etl/build_events.py --input path/to/events.jsonl
```

## License

The code in this repository is under the MIT + NO CLAUDE License (`MITNC-1.0`). See [LICENSE](LICENSE). Public records and map layers from agencies and other providers stay under their own terms, listed under About & sources in the app.
