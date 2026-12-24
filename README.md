# Open Land Records

Open-source map of United States land, parcel, water, terrain, weather, and field records. Federal layers follow the viewport. State parcel and water feeds load where a free public service or tile archive is published.

**Live app:** [https://openlandrecords.org](https://openlandrecords.org)

This is a discovery map. Each record links to the publishing agency. It is not a survey, a legal opinion, or the system of record.

![Gallatin Valley, Montana, on satellite with places of use, diversions, parcels, and public land](docs/screenshots/desktop-hero-gallatin.png)

Gallatin Valley, Montana: satellite default, collapsed layer groups, and water and land overlays. Search sits in the header. **3D**, **Map**, and **Weather** stack on the right.

## What it maps

The sidebar groups layers by topic. Groups start collapsed. The map follows the view: pan, zoom, search, or My location loads the federal and state layers for every state that intersects the view.

### Water rights and the source-to-place trace

Places of use, points of diversion, and wells draw from statewide tile archives where those archives are ready: Idaho, Colorado, Montana, Utah, Oregon, and Nevada. Wyoming publishes wells and spring permits. Live well or diversion points cover Nebraska, Texas, Oklahoma, Kansas, South Dakota, Iowa, and Minnesota. Arizona, Washington, New Mexico, and California water tiles are registered and not yet published.

Click a place of use, diversion, or canal to open the **Water path (public records)** card. The four stages are Source → Diversion → Conveyance → Place of use. Missing stages stay labeled as not in the published record. Directional connector lines draw the published path on the map.

![Water path card and connector lines for a Gallatin Valley ditch right](docs/screenshots/desktop-water-path-gallatin.png)

Gallatin Valley, Montana: a diversion click with the four-stage water path and connector lines to the places of use.

A water-right popup shows priority date and priority year first. Diversion rate and annual volume appear when the source publishes them. Curtailment / Calls and Disputes start off. Stream gauges, NHD streams, waterbodies, and canals are requested for the current view.

### Parcels, tax lots, and public land

| Layer | Coverage |
| --- | --- |
| Parcels | Ready tile archives: Idaho (participating counties), Colorado, Montana, Utah, Wyoming. Live statewide services include Wisconsin, Minnesota, Indiana, Ohio, North Carolina, Virginia, New York, Pennsylvania, Nebraska, North Dakota, New Jersey, Maryland, Delaware, West Virginia, Vermont, New Hampshire, Maine, Massachusetts, Connecticut, Florida, Arkansas, Tennessee, Nevada, Arizona, and California. Washington parcel tiles are registered and not yet published. |
| Tax lots / assessor | Open assessor attributes from zoom 13. Mailing addresses, phones, and emails are stripped. |
| Public land | PAD-US tile archives ready for Idaho, Colorado, Utah, Montana, Wyoming, Oregon, and Nevada. Other states request PAD-US for the current view. |
| Land managers | BLM Surface Management Agency as a translucent overlay on the current map style, including private land. Surface manager only. |
| PLSS | Township, range, and section grid for the current view. Off until Land & reference is turned on. |

Owner names appear only where the source publishes them.

### Weather, snow, and climate

Weather layers start off. Nothing is requested until a layer is switched on.

- Live NEXRAD radar, GOES satellite clouds, NWS watches and warnings, and live wind
- NOAA NOHRSC snow depth and snow-water equivalent
- 1991–2020 PRISM average annual precipitation and NCEI average annual snowfall

The **Weather** control on the map opens radar, clouds, warnings, wind, snow depth, and SWE, with playback for radar and clouds.

### Terrain and USGS 3DEP LiDAR

Elevation layers start off. **Map** holds shaded terrain, slope, slope aspect, elevation contours, and the live **1m LiDAR (USGS 3DEP)** overlay, with Hillshade or Slope. **Fetch LiDAR files** lists published 1-meter GeoTIFF DEMs and LAZ/LPC point clouds, with official download links. Nothing is stored here.

![NOHRSC snow depth and 1 m LiDAR hillshade on Grand Mesa, Colorado](docs/screenshots/desktop-terrain-snow-grand-mesa.png)

Grand Mesa, Colorado: live NOHRSC snow depth over 1 m USGS 3DEP hillshade, with the Key ramp.

### Soils, hazards, hunting, wildlife, and infrastructure

- **Soils.** USDA SSURGO for the current view.
- **Hazards.** FEMA flood zones, NIFC / WFIGS wildfire perimeters, and the U.S. Drought Monitor.
- **Hunting & wildlife.** State hunt units and access layers where published, plus sage-grouse habitat, winter range, migration corridors, critical habitat, wetlands, forest roads, and BLM routes. A unit line is not a legal description, and a polygon is not permission to enter.
- **Grazing & conservation.** Allotments and conservation easements. Ready archives cover Idaho, Colorado, Utah, Montana, Wyoming, Oregon, and Nevada.
- **Infrastructure.** Electric transmission and substations, natural gas pipelines, rail, cell towers, airports, fire stations, and hospitals.
- **Natural resources.** BLM mining claims in the western states, Forest Service timber harvest, and live oil and gas wells in the states that publish them.
- **Field overlays.** SNOTEL snowpack, Forest Service range, and state feedlot layers where published.

What's here asks the publishing agency for the clicked point even when a layer is off.

## Using the map

The map starts on satellite and labels, with no data layers. **Reset layers** restores that view.

- **Search** accepts a water-right number, owner, area, place name, state name, street address, or a pasted latitude and longitude.
- **Views** turn on a matching set: Water & Curtailment, Ownership & Parcels, Hunting & Wildlife, Due Diligence, and Infrastructure. A preset keeps the current satellite, streets, or topo style. Land managers, when included, stay a translucent overlay.
- **Layers at this spot** is a section-grouped mini-Key on every polygon click. Swatches match the sidebar sections. Hover keeps the polygon's true color.
- **What's here** opens for a click on bare ground or a stack of records. Copy summary puts a plain-text dossier on the clipboard. Print / Save PDF opens the print dialog.
- **Smart Feeds** saves a named watch area in this browser: a pin with a 5, 15, 25, or 50 mile radius, a drawn polygon, or a published boundary. Topics include disputes, curtailments, water transfers, development notices, and wildfire. Zoning agendas stay labeled as coming soon. Checks use published records. Export writes GeoJSON plus a JSON or RSS spec.
- **Copy link** keeps the center, zoom, basemap, layers, selected record, and an open What's here report. `?state=MT` still flies to that state on first load.
- Satellite imagery includes a year slider for the Esri World Imagery Wayback archive, from 2014 to the current mosaic.

![Layers at this spot mini-Key on overlapping Montana polygons](docs/screenshots/desktop-layers-at-spot-montana.png)

Gallatin Valley, Montana: a click through overlapping place-of-use, parcel, and hunting-district polygons, with the section-grouped mini-Key.

The site is an installable PWA. On a narrow screen the layer panel is a bottom sheet. Offline saves a chosen map area in this browser. Waypoints stay in `localStorage` and are never uploaded.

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
- **Live services.** Tax lots, PLSS, terrain, LiDAR, weather, climate normals, field overlays, infrastructure, zoning, hunting units, soils, flood zones, streams, and gauges are requested from the publishing agency for the current view.
- **Static snapshots.** Curtailment orders, disputes, and activity notices are JSON collected by the scripts in `scripts/etl/` and `scripts/`.
- **Pages Functions.** `/api/openet` looks up evapotranspiration when a key is configured. `/api/feed` serves the area-activity Atom/RSS subscription. Contact posts go through `/api/contact`.
- **Hosting.** Cloudflare Pages serves the static `dist/` build.

## License

The code in this repository is under the MIT + NO CLAUDE License (`MITNC-1.0`). See [LICENSE](LICENSE). Public records and map layers from agencies and other providers stay under their own terms, listed under About & sources in the app.
