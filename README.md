# Open Land Records

Open-source map of United States land, parcel, water, terrain, weather, and field records. Federal layers follow the viewport. State parcel and water feeds load where a free public service or tile archive is published.

**Live app:** [https://openlandrecords.org](https://openlandrecords.org)

This is a discovery map. Each record links to the publishing agency. It is not a survey, a legal opinion, or the system of record.

![Gallatin Valley, Montana, on satellite with places of use, diversions, parcels, and public land](docs/screenshots/desktop-hero-gallatin.png)

Gallatin Valley, Montana: satellite default, collapsed layer groups, and water and land overlays. Parcels follow the Public land colors by owner, with private parcels in white-slate outlines. Search sits in the header. **3D**, **Map**, and **Weather** stack on the right. **Field tools** is a floating button at the bottom-left of the map.

## What it maps

The sidebar is the layer catalog, grouped by topic. Groups start collapsed. A **+** on a sidebar row adds that layer to the **Key**, which opens by default and holds the working stack of active layers. The Key can hide a layer without dropping it, or remove it. The map follows the view: pan, zoom, search, or My location loads the federal and state layers for every state that intersects the view.

### Water rights and the source-to-place trace

Places of use, points of diversion, and wells draw from statewide tile archives where those archives are ready: Idaho, Colorado, Montana, Utah, Oregon, and Nevada. Wyoming publishes wells and spring permits. Live well or diversion points cover Nebraska, Texas, Oklahoma, Kansas, South Dakota, Iowa, and Minnesota. Arizona, Washington, New Mexico, and California water tiles are registered and not yet published.

Click a place of use, diversion, or canal to open the **Water path (public records)** card. The four stages are Source → Diversion → Conveyance → Place of use. Missing stages stay labeled as not in the published record. Directional connector lines draw the published path on the map.

![Water path card and connector lines for a Gallatin Valley ditch right](docs/screenshots/desktop-water-path-gallatin.png)

Gallatin Valley, Montana: a diversion click with the four-stage water path and two connector lines to its two places of use.

A water-right popup shows priority date and priority year first. Diversion rate and annual volume appear when the source publishes them. Curtailment / Calls and Disputes start off. Stream gauges, NHD streams, waterbodies, canals, and **Springs & Seeps** are requested for the current view. All start off. Streams are drawn as perennial, intermittent (dashed), or ephemeral (dotted). A stream click lists the name, flow class, stream order, and reach code, and marks a headwater reach. A waterbody click lists the name, type (lake or pond, reservoir, playa, ice mass, or swamp or marsh), surface area, and elevation. A spring click names the spring or seep. USGS watershed boundaries (HUC-8, HUC-10, and HUC-12) are also in Water.

### Parcels, tax lots, and public land

| Layer | Coverage |
| --- | --- |
| Parcels | Ready tile archives: Idaho (participating counties), Colorado, Montana, Utah, Wyoming, and Texas (TxGIO StratMap statewide owner parcels, 253 of 254 counties). Live statewide services include Wisconsin, Minnesota, Indiana, Ohio, North Carolina, Virginia, New York, Pennsylvania, Nebraska, North Dakota, New Jersey, Maryland, Delaware, West Virginia, Vermont, New Hampshire, Maine, Massachusetts, Connecticut, Florida, Arkansas, Tennessee, Nevada, Arizona, and California. Washington parcel tiles are registered and not yet published. |
| Opportunity Zones, IRA energy communities, HUBZones | Official HUD, DOE, and SBA tract polygons for the current view. |
| Tax lots / assessor | Open assessor attributes from zoom 13. Mailing addresses, phones, and emails are stripped. |
| Public land | PAD-US tile archives ready for Idaho, Colorado, Utah, Montana, Wyoming, Oregon, and Nevada. Other states request PAD-US for the current view. |
| Land managers | BLM Surface Management Agency as a translucent overlay on the current map style, including private land. Surface manager only. |
| PLSS | Township, range, and section grid for the current view. Off until Land & reference is turned on. |

Parcels and tax lots are colored by ownership at every zoom level, using the Public land palette: USFS green, BLM tan, and State blue, with private parcels in crisp white-slate outlines.

Owner names appear only where the source publishes them.

### Weather, snow, and climate

Weather layers start off. Nothing is requested until a layer is switched on.

- Live NEXRAD radar, GOES satellite clouds, NWS watches and warnings, and live wind
- NOAA NOHRSC snow depth and snow-water equivalent
- 1991–2020 PRISM average annual precipitation and NCEI average annual snowfall

The **Weather** control on the map opens radar, clouds, warnings, wind, snow depth, and SWE, with playback for radar and clouds. Radar playback steps through the last 3 hours, 24 hours, or 7 days. The current frame stays on screen until the next frame has loaded, Pause holds the visible frame, and dragging the time slider shows the final time selected.

### Terrain and USGS 3DEP LiDAR

Elevation layers start off. **Map** holds shaded terrain, slope, slope aspect, elevation contours, slope angle shading, the USGS Topo overlay, and the live **1m LiDAR (USGS 3DEP)** overlay, with Hillshade or Slope. **Fetch LiDAR files** lists published 1-meter GeoTIFF DEMs and LAZ/LPC point clouds, with official download links. Nothing is stored here.

![NOHRSC snow depth and 1 m LiDAR hillshade on Grand Mesa, Colorado](docs/screenshots/desktop-terrain-snow-grand-mesa.png)

Grand Mesa, Colorado: live NOHRSC snow depth over 1 m USGS 3DEP hillshade, with the Key ramp.

The 1m LiDAR Hillshade overlay uses USGS pre-cached tiles, and Slope uses 512 px tiles, so both draw quickly. A click on the overlay opens a decluttered right panel; the raw USGS 1m LiDAR file downloads sit in a collapsed footer at the bottom of that panel.

### Soils, hazards, hunting, wildlife, and infrastructure

- **Soils.** USDA SSURGO for the current view. A click shows the map-unit name, capability class, and NCCPI (overall, corn, and small grains) where published.
- **Hazards.** FEMA flood zones, U.S. Army Corps of Engineers dams, EPA Superfund, Brownfields, and ECHO facilities, NIFC / WFIGS wildfire perimeters, the U.S. Drought Monitor, USGS quaternary faults, earthquakes from the past week (M2.5+), LANDFIRE fire fuel models, the wildland-urban interface, NOAA wildfire smoke plumes, and VIIRS satellite fire hotspots. ECHO facilities are green with no current violation, orange with recent noncompliance, and red with a significant violation. The detail panel keeps the clicked facility's color and explains its EPA compliance status.
- **Federal incentive tracts.** HUD Opportunity Zones, DOE IRA energy communities, and SBA HUBZones, in Ownership.
- **Hunting & wildlife.** State hunt units and access layers where published, plus sage-grouse habitat, winter range, migration corridors, critical habitat, wetlands, forest roads, BLM routes, Forest Service and BLM wilderness, BLM wilderness study areas, inventoried roadless areas, Forest Service recreation sites and trailheads, and National Forest System trails. A unit line is not a legal description, and a polygon is not permission to enter.
- **Grazing & conservation.** Allotments, conservation easements, rangeland cover (RAP 2025), BLM wild horse and burro herd management areas, and cropland type (USDA CDL 2025). Ready archives cover Idaho, Colorado, Utah, Montana, Wyoming, Oregon, and Nevada.
- **Infrastructure.** Electric transmission lines and yellow clickable substations, with Key swatches drawn in the same shapes as the map, natural gas pipelines, rail, cell towers, FCC antenna structures, broadband availability, mobile LTE and 5G coverage, airports, fire stations, and hospitals. A click on a substation, fire station, hospital, airport, cell tower, or antenna structure opens a facility detail panel. Lines and broadband blocks open What's here.
- **Natural resources.** BLM unpatented mining claims in the western states, split-estate mineral rights under National Forest surface, BLM oil and gas leases, Forest Service timber harvest, and live oil and gas wells in the states that publish them, including Pennsylvania and West Virginia.
- **Field overlays.** SNOTEL snowpack, Forest Service range, and state feedlot layers where published.

Wells are labeled **Domestic wells**, and groundwater diversion wells are labeled **Groundwater diversion (well)**.

What's here asks the publishing agency for the clicked point even when a layer is off.

### Field tools: GPX, KML, KMZ, and GeoJSON

**Field tools** opens from the bottom-left map button into a floating panel. **Import GPX / KML / GeoJSON** reads waypoints, tracks, and area shapes exported from onX, Gaia GPS, BaseMap, HuntStand, Garmin, or Google Earth, including KMZ. A file can also be dropped onto the map. Waypoints use 30 original icons matched to the icon types those apps use. A track click shows its distance, and an area shape shows its acreage and perimeter. Imports stay in this browser across reloads and are never uploaded. **Export GPX** and **Export GeoJSON** write them back out. The panel also holds pin tools, waypoints, and area activity. **Save pin** in What's here stores the temporary click pin here.

## Using the map

The map starts on satellite and labels, with no data layers. **Reset layers** restores that view.

- **Search** accepts a water-right number, owner, area, place name, state name, street address, or a pasted latitude and longitude.
- **Views** turn on a matching set: Water & Curtailment, Ownership & Parcels, Hunting & Wildlife, Due Diligence, and Infrastructure. A preset keeps the current satellite, streets, or topo style. Land managers, when included, stay a translucent overlay.
- **Layers at this spot** is a section-grouped mini-Key on every polygon click. Swatches match the sidebar sections. Hover keeps the polygon's true color.
- **Key.** Active polygon layers are listed in draw order. **↑ Top** on a polygon row moves that layer to the top of the stack, and hovering a row spotlights that layer on the map. Points draw above lines, and lines above polygons.
- **What's here** opens for a click on bare ground or a stack of records. Copy summary puts a plain-text dossier on the clipboard. Print / Save PDF opens the print dialog.
- **Smart Feeds** saves a named watch area in this browser: a pin with a 5, 15, 25, or 50 mile radius, a drawn polygon, or a published boundary. Topics include disputes, curtailments, water transfers, development notices, and wildfire. Zoning agendas stay labeled as coming soon. Checks use published records. Export writes GeoJSON plus a JSON or RSS spec.
- **Copy link** keeps the center, zoom, basemap, layers, selected record, and an open What's here report. `?state=MT` still flies to that state on first load.
- Satellite imagery includes a year slider for the Esri World Imagery Wayback archive, from 2014 to the current mosaic.

![Layers at this spot mini-Key on overlapping Montana polygons](docs/screenshots/desktop-layers-at-spot-montana.png)

Gallatin Valley, Montana: a click through overlapping place-of-use, parcel, and hunting-district polygons, with the section-grouped mini-Key.

The site is an installable PWA. On a narrow screen the layer panel is a bottom sheet. Offline saves a chosen map area in this browser. Waypoints stay in `localStorage` and are never uploaded.

## API and x402

The map is free. Programmatic access for agents and developers is served at [https://api.openlandrecords.org](https://api.openlandrecords.org). The **API** button in the map header, or `#api`, opens the **API & x402** window, which lists the endpoints, prices, and discovery links.

Discovery is free: the service overview, `/v1/health`, the layer catalog at `/v1/layers`, [llms.txt](https://api.openlandrecords.org/llms.txt), the [OpenAPI document](https://api.openlandrecords.org/openapi.json), the [x402 manifest](https://api.openlandrecords.org/.well-known/x402), [free sample responses](https://api.openlandrecords.org/sample), and an MCP server at `https://api.openlandrecords.org/mcp`.

Paid lookups use x402: pay per call in USDC on Base, with no accounts or API keys. An unpaid GET returns HTTP 402 with the payment requirements. Retry with an `X-PAYMENT` or `PAYMENT-SIGNATURE` header.

| Endpoint | Parameters | Price |
| --- | --- | --- |
| `GET /v1/parcel-dossier` | `lat`, `lon` | $0.05 USDC |
| `GET /v1/whats-here` | `lat`, `lon`; optional `groups`, `layers`, `radius_m` | $0.01 USDC |
| `GET /v1/water-right` | `state`, `id`; optional `lat`, `lon` | $0.01 USDC |
| `GET /v1/curtailment` | optional `state`, `status`, `lat`, `lon`, `include_geometry` | $0.005 USDC |

The parcel dossier returns one structured record for a point: parcel, owner, and acreage where published, public-land status, nearby water rights and wells, FEMA flood zone, SSURGO soils (including capability class and NCCPI), nearest substations, transmission lines, and pipelines, wetlands, dams, federal incentive tracts, energy and connectivity (BLM leases, FCC antenna structures, and broadband), and EPA environmental risk (Superfund, Brownfields, and ECHO facilities within about 2 miles). Each section carries its source attribution. If one upstream lookup times out, that section is marked and the rest of the dossier still returns.

The MCP server offers `layers`, `health`, and `sample` for free, and `whats_here`, `curtailment`, `water_right`, and `parcel_dossier` at the same prices. The API is a discovery service. Verify every record with the publishing agency.

## Local development

```bash
npm install
npm run dev
npx tsc --noEmit
npm test
npm run build
```

`npm run dev` starts Vite. `npm test` runs the Vitest suite. `npm run build` typechecks, builds the static site into `dist/`, and checks the public bundle.

Large PMTiles archives are gitignored. A local preview needs those files under `public/data/tiles/`, or `VITE_TILE_BASE` pointed at the published tile origin:

```bash
VITE_TILE_BASE=https://pub-3b137df492f0441da681070e77bf4091.r2.dev npm run build
npx vite preview
```

Search indexes, basin outlines, curtailment snapshots, and activity notices are static files under `public/data/`.

Extract and tile-build commands are in [scripts/etl/README.md](scripts/etl/README.md). Deploy notes are in [scripts/deploy/CLOUDFLARE.md](scripts/deploy/CLOUDFLARE.md).

## Architecture

- **App.** Vite, TypeScript, and MapLibre GL in the browser. Layer metadata lives in `public/data/layers.json`. State names and agencies live in `public/data/states.json`.
- **Tiles.** Statewide water, parcel, and land records are PMTiles archives. The public site reads them from object storage because the larger archives exceed the Pages file-size limit.
- **Live services.** Tax lots, PLSS, terrain, LiDAR, weather, climate normals, field overlays, infrastructure, energy and connectivity, zoning, hunting units, soils, flood zones, streams, and gauges are requested from the publishing agency for the current view.
- **Static snapshots.** Curtailment orders, disputes, and activity notices are JSON collected by the scripts in `scripts/etl/` and `scripts/`.
- **Pages Functions.** `/api/openet` looks up evapotranspiration when a key is configured. `/api/nid` proxies the U.S. Army Corps of Engineers National Inventory of Dams for the current map view. `/api/epa` proxies EPA Superfund, Brownfields, and ECHO facilities for the current map view. `/api/cdl-tile` proxies USDA cropland tiles, and `/api/hms-smoke` proxies NOAA smoke plumes. `/api/feed` serves the area-activity Atom/RSS subscription. Contact posts go through `/api/contact`.
- **Hosting.** Cloudflare Pages serves the static `dist/` build.
- **API.** A Cloudflare Worker at `api.openlandrecords.org` serves the free discovery endpoints and the paid x402 lookups. Its code is in `worker/`.

## License

The code in this repository is under the MIT + NO CLAUDE License (`MITNC-1.0`). See [LICENSE](LICENSE). Public records and map layers from agencies and other providers stay under their own terms, listed under About & sources in the app.
