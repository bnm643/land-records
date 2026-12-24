# Open Land Records

Open-source map of United States land, parcel, terrain, public-land, field, and water records for all 50 states. Federal layers follow the viewport. State parcel and water feeds are wired where a free public service is published.

**Live app:** [https://openlandrecords.org](https://openlandrecords.org) · [https://land-records.pages.dev](https://land-records.pages.dev)

This is a discovery map. Each record links to the publishing agency. It is not a survey, a legal opinion, or the system of record.

![Jackson Hole valley with parcels, public land, PLSS sections, and shaded terrain](docs/screenshots/desktop-overview.png)

Jackson Hole, Wyoming: parcels, public-land ownership, PLSS sections, and USGS shaded terrain.

## What the map covers

A first load is Satellite with Labels on, no data layers, and every sidebar group collapsed. The sidebar groups layers by topic. Five presets turn on a matching set: Water & Curtailment, Ownership & Parcels, Hunting & Wildlife, Due Diligence, and Infrastructure. Reset layers returns to that clean Satellite view. The map follows the viewport: pan, zoom, search, or My location loads the federal and state layers for every state that intersects the view. A shared link keeps the center, zoom, basemap, layers, focused state, area, selected record, and an open What's here report. `?state=MT` still flies to that state on first load. A hash that lists layers still turns those layers on.

Search accepts a water-right number, owner, area, place name, state name, or a pasted latitude and longitude. Satellite imagery includes a year slider for the Esri World Imagery Wayback archive, from 2014 to the current mosaic.

Smart Feeds opens from the header. A new feed starts empty: place a pin or draw a polygon, then pick the topics you want to follow. Saved areas stay in this browser. An area is a pin with a 5, 15, 25, or 50 mile radius, or a polygon drawn on the map. Each area can watch disputes, curtailments, water transfers, zoning, development notices, and wildfire. Checks use published records. Zoning agendas and county hearing calendars stay labeled as a feed source coming soon. Export writes GeoJSON plus a JSON or RSS spec for a reader or agent.

### Parcels, tax lots, and public land

| Layer | What it shows | Coverage |
| --- | --- | --- |
| Parcels | Ownership polygons from statewide or county cadastral extracts. Owner names appear only where the source publishes them. Mailing addresses are not copied. | Ready tile archives: Idaho (participating counties), Colorado, Montana, Utah, Wyoming. Live statewide services: Wisconsin, Minnesota, Indiana, Ohio, North Carolina, Virginia, New York, Pennsylvania, Nebraska, North Dakota, New Jersey, Maryland, Delaware, West Virginia, Vermont, New Hampshire, Maine, Massachusetts, Connecticut, Florida, Arkansas, Tennessee. Washington parcels are registered and not yet published. |
| Tax Lots / Assessor | Open assessor attributes from zoom 13. Popup fields can include parcel id, acres, assessed land and improvement values, tax class, and public owner or situs where the source publishes them. Mailing addresses, phones, and emails are stripped. What's here asks for the tax lot even when the layer is off. | Statewide: Montana, Utah, Washington, Wyoming, Wisconsin, North Carolina, Nebraska, North Dakota, New Jersey, Maryland, West Virginia, Vermont, Massachusetts, Connecticut, Florida, Arkansas. County-gated: Idaho, Colorado, Oregon, Minnesota, New York, Maine, Tennessee. Geometry: Arizona, Indiana, Ohio, Virginia, Pennsylvania, Delaware, New Hampshire. |
| Public land | PAD-US ownership, including BLM, USFS, and state units. | Tile archives ready for Idaho, Colorado, Utah, Montana, Wyoming, Oregon, and Nevada. Other states request the PAD-US fee-manager service for the current view. |
| Land manager | BLM Surface Management Agency, including private land. Surface manager only; not a survey and not the mineral estate. | All 50 states, requested for the current view. |
| PLSS | BLM CadNSDI township, range, and section grid. Township lines from about zoom 9; section lines and numbers from about zoom 12. | All 50 states. Off until Land & reference is turned on. |
| What's here | Click or tap a point for the rights, tax lot, parcel, unit, terrain, current weather, and area records at that spot. Copy summary puts a plain-text dossier on the clipboard. Print / Save PDF opens the print dialog. | All 50 states. States without a wired parcel or water feed show: Federal layers active; state parcel/water feed coming soon. |

Grazing allotments and conservation easements sit in the Grazing & conservation group and start off. Ready archives cover Idaho, Colorado, Utah, Montana, Wyoming, Oregon, and Nevada.

### Terrain, elevation, and USGS 3DEP LiDAR

![Slope aspect, elevation contours, and a Fetch LiDAR dossier in Grand Teton National Park](docs/screenshots/desktop-terrain-lidar.png)

Grand Teton, Wyoming: slope aspect, elevation contours, and on-demand USGS LiDAR products for the clicked point.

Terrain layers start off. The map requests USGS 3D Elevation Program tiles for the current view and does not host the imagery or a point cloud.

| Layer | Source | Notes |
| --- | --- | --- |
| Shaded terrain | USGS National Map shaded relief from 3DEP | Drawn under the other layers. |
| Slope | AWS Open Data Terrain Tiles (USGS 3DEP and other public DEMs), computed in the browser | Slope angle for the current view. Nearly flat ground (under 1°) stays clear. |
| Slope aspect | AWS Open Data Terrain Tiles, computed in the browser | Compass legend on the map. Nearly flat ground (under 2°) stays clear. What's here also reports aspect degrees and direction at the clicked point. |
| Elevation contours | USGS 3DEP ImageServer | Auto (25 ft), 10 ft, 5 ft, and 2 ft presets. |
| Point elevation | USGS Elevation Point Query Service | Feet at a What's here point. The line is omitted if the service does not answer. |
| Fetch LiDAR | USGS 3DEP ImageServer and The National Map Access API | What's here draws a live hillshade or slope overlay on the map, with opacity and hide controls, and lists published 1-meter GeoTIFF DEMs and LAZ/LPC point clouds. The overlay still draws when no download is published. Nothing is stored here. |

### Weather

The Weather layers start off. The Weather button on the map turns on live NEXRAD radar and GOES satellite clouds, and starts playback. Clouds start on with Weather. Alerts and wind stay optional. Nothing is requested from any weather service until radar, clouds, alerts, or wind is switched on, and this project hosts none of the data.

| Layer | Source | Notes |
| --- | --- | --- |
| GOES satellite clouds | NOAA GOES-West and GOES-East infrared imagery, Iowa Environmental Mesonet cached tiles | Drawn under radar at 48% opacity so the satellite basemap and NEXRAD stay readable. Covers the Pacific, the West Coast, and CONUS. Playback follows the radar timeline when a timestamped frame is available, and otherwise stays on the live image. In 3D the clouds sit on a plane above the terrain, just under the radar plane. |
| Live NEXRAD radar | NOAA National Weather Service NEXRAD base reflectivity, NOAA NCEP radar service, with Iowa Environmental Mesonet cached tiles as a fallback | Drawn under the land layers at 65% opacity, refreshed about every 5 minutes, with a compact dBZ key. Playback covers 3 hours of 5-minute frames, plus 24-hour and 7-day hourly frames from Iowa Environmental Mesonet timestamped composites. |
| NWS weather alerts | NOAA National Weather Service watch, warning, and advisory service (the drawn polygons), plus the api.weather.gov alert record on click | Current view only, from about zoom 3. Colored by hazard: red flag, flood, wind, winter, severe storm and tornado, other. A click lists the event, severity, urgency, headline, effective and expiry times, area, and a link to the NWS record. |
| Live wind | Open-Meteo current wind (CC BY 4.0) | A 6 by 6 grid across the view in one batch request after the map stops moving. Arrows point the way the wind blows, labels are mph, colors run calm to very strong. |
| Current conditions | Open-Meteo | What's here adds one line, such as WNW 14 mph, gusts 22 mph, 31°F, 57% humidity. The line is omitted if the service does not answer. |

### Backcountry, hunting, and field overlays

![Wildfire, SNOTEL, forest-road, and wetland overlays on Grand Mesa, Colorado](docs/screenshots/desktop-field-overlays.png)

Grand Mesa, Colorado: historic and current wildfire perimeters, SNOTEL stations, Forest Service motor-vehicle routes, and National Wetlands Inventory polygons.

The seven Field overlays start off. The map requests the current view from the publishing agency.

| Overlay | Source |
| --- | --- |
| Wildfires | NIFC historic perimeters colored by burn age, plus current WFIGS perimeters and incidents |
| SNOTEL snowpack | USDA NRCS stations with daily snow-water equivalent and snow depth |
| U.S. Drought Monitor | Current D0–D4 shading from the National Drought Mitigation Center |
| Forest roads and trails | USDA Forest Service Motor Vehicle Use Map, with seasonal open dates and surface on click |
| BLM routes | BLM Ground Transportation Linear Features: motorized, limited, and non-motorized |
| Wetlands | U.S. Fish and Wildlife Service National Wetlands Inventory |
| Forest Service range | Allotments, pastures, and range improvements. Permittee identifiers are omitted. |

Hunting and access layers also start off. A unit line is not a legal description, and a polygon is not permission to enter.

| State | Hunting and access layers |
| --- | --- |
| Idaho | Game management units, Access Yes!, fishing and boating access |
| Colorado | Game management units, state trust land access, walk-in access |
| Montana | Hunting districts, Block Management, fishing access sites |
| Utah | Mule deer units, wildlife management areas |
| Wyoming | Elk hunt areas, walk-in hunting, hunter management areas, public access areas, walk-in fishing |
| Oregon | Wildlife management units, Access and Habitat, wildlife areas |
| Nevada | Hunt units, wildlife management areas |
| Arizona | Game management units, wildlife areas, State Trust Land |
| Washington | Game management units, private lands hunting access, WDFW managed lands, DNR managed lands |
| New Mexico | Game management units, state trust land access, state trust land hunting access |
| California | Deer hunt zones, wildlife areas, ecological reserves, public access lands |
| Florida | Wildlife management areas, conservation lands |
| Georgia | Wildlife management areas |
| North Carolina | Game lands |
| South Carolina | Open public lands |
| Virginia | Wildlife management areas |
| Tennessee | Hunting lands |
| Arkansas | Wildlife management areas |
| Alabama | Wildlife management areas |
| All 50 | Land manager (BLM Surface Management Agency) |
| National | Public access easements from BLM MAPLand |

Sage-grouse habitat covers Idaho, Colorado, Montana, and Utah. Winter range covers Colorado, Montana, and Utah. USDA Plant Hardiness half-zones are clipped to Idaho, Colorado, Utah, and Montana and are not the official USDA map. SSURGO soils and FEMA flood zones are requested from the publishing agency when the layer is on or What's here asks for the point.

### Water rights, priority dates, and evapotranspiration

![Cache Valley place-of-use popup with priority date and priority year](docs/screenshots/desktop-water-priority.png)

Cache Valley, Utah: a place of use with the priority date and priority year at the top of the popup, linked points of diversion, and the basin selector under Water.

Water records are one of the deeper parts of the map. Places of use (POUs) and points of diversion (PODs) draw from statewide tile archives where those archives are published. A POU or POD popup shows the priority date and priority year first, on desktop and on a phone. When a place-of-use polygon omits the date, the map joins it from the linked water-right record.

The basin, district, or water-area menu sits under Water and appears while Water layers or the Water & Curtailment preset are on, and only when the focused state publishes administrative areas. Curtailment / Calls and Disputes start off so those polygons do not cover the rest of the map. Stream gauges come from USGS for the current view. A place of use can request OpenET Ensemble evapotranspiration for the latest complete calendar year when `OPENET_API_KEY` is set on the Pages project.

A water-right popup lists diversion rate in cubic feet per second and annual volume in acre-feet when those quantities are published. Place-of-use polygons do not carry those fields; the map joins them from the per-area lookup files.

### Offline PWA and local waypoints

![Phone layout with the Offline drawer open over Jackson Hole parcels](docs/screenshots/phone-offline-waypoints.png)

Phone layout: the Offline drawer estimates tile count and size, then stores the chosen map area in this browser.

The site is an installable PWA on iOS, Android, and desktop. On a narrow screen the map fills the page, the layer panel is a bottom sheet, and Layers, My location, and Offline are floating buttons.

- **My location.** Centers the map on the device GPS position and keeps a blue dot on the live location, including when the phone has no cell service.
- **Offline.** Saves the current view, or a chosen box and zoom range. The drawer shows an estimated size first, applies quota caps, and can cancel or delete a saved area. Basemap tiles and the active state's record files stay in this browser. Live agency layers pause with a short note while the device is offline.
- **Waypoints.** Pins stay in this browser (`localStorage` only, never uploaded), up to 2,000. Pin map center, Drop pin, or a long press on a touch screen adds one (right-click drag is the camera and never drops a pin). Each pin has a title, notes, category, color, and coordinates. Export GPX, Export GeoJSON, and Import read `.gpx`, `.geojson`, and `.json` files, including a personal `.gpx` pin export from a hunting app, entirely in the browser.

## State coverage

Verified against `public/data/layers.json`, `public/data/states.json`, and the tax-lot sources in `src/taxLots.ts`. "Ready" means the layer is marked ready in the catalog. Tile archives for Arizona, Washington, New Mexico, and California water, parcel, public-land, grazing, and easement layers are registered and marked not ready until those PMTiles files are built and uploaded.

| State | Water records | Parcels | Tax lots / assessor | Public land tiles | Hunting units |
| --- | --- | --- | --- | --- | --- |
| Arizona | Groundwater basins and AMA/INA outlines ready. POD and well tiles not ready. Places of use are cadastral points, not statewide polygons. | No parcel tile layer | Geometry and APN | Not ready | GMU, wildlife areas, State Trust Land |
| California | 10 hydrologic regions ready. POD and well tiles not ready. Places of use stay off. | No parcel tile layer | None | Not ready | Deer zones, wildlife areas, ecological reserves, public access lands |
| Colorado | Districts, POU, POD, wells | Ready | County-gated; twenty counties absent from the aggregate | Ready | GMU, trust land, walk-in |
| Idaho | Basins, POU, POD, wells | Ready, participating counties | County-gated | Ready | GMU, Access Yes!, fishing access |
| Montana | Basins, POU, POD, wells | Ready | Statewide | Ready | Hunting districts, Block Management, fishing access |
| Nevada | Basins, POU, POD, wells | No parcel tile layer | None | Ready | Hunt units, wildlife management areas |
| New Mexico | Declared underground water basins ready. POD and well tiles not ready. No statewide POU polygons. | No parcel tile layer | None | Not ready | GMU, trust land access |
| Oregon | Basins, POU, POD, wells | No parcel tile layer | County-gated; owner names and assessed values omitted | Ready | WMU, Access and Habitat, wildlife areas |
| Utah | Areas, POU, POD, well logs | Ready; no owner-name column on the statewide parcel source | Statewide; owner names omitted | Ready | Mule deer units, wildlife management areas |
| Washington | 62 WRIA outlines ready. POD, POU, and well tiles not ready. | Registered, not ready | Statewide; owner names omitted | Not ready | GMU, private lands access, WDFW and DNR lands |
| Wyoming | Wells and spring permits. No statewide POD or POU service. | Ready | Statewide | Ready | Elk areas, walk-in hunting and fishing, HMA, public access |

Disputes are published for Idaho, Montana, and Nevada. Curtailment and call records cover the original western states. Stream gauges, PLSS, terrain, field overlays, infrastructure and utilities, flood zones, soils, and NHD streams are national services requested for the current view. Zoning draws Oregon statewide districts plus City of Twin Falls and City of Bozeman feeds; other counties show a portal link. Texas, Nebraska, and Oklahoma publish live well points. Kansas publishes live WIMAS points of diversion. Florida publishes springs and water management districts. Texas, Oklahoma, Kansas, North Dakota, South Dakota, Ohio, Michigan, Illinois, Louisiana, Arkansas, Kentucky, Alabama, and Mississippi publish live oil and gas well points.

## Local development

```bash
npm install
npm run dev
npx tsc --noEmit
npx vitest run
npm run build
```

`npm run dev` starts Vite. `npm test` runs the same Vitest suite as `npx vitest run`. `npm run build` typechecks, builds the static site into `dist/`, and checks the public bundle.

Large PMTiles archives are gitignored. A local preview needs those files under `public/data/tiles/`, or `VITE_TILE_BASE` pointed at the published tile origin. Search indexes, basin outlines, curtailment snapshots, and activity notices are static files under `public/data/`.

Extract and tile-build commands are in [scripts/etl/README.md](scripts/etl/README.md). Deploy notes are in [scripts/deploy/CLOUDFLARE.md](scripts/deploy/CLOUDFLARE.md).

## Architecture

- **App.** Vite, TypeScript, and MapLibre GL in the browser. Layer metadata lives in `public/data/layers.json`. State names and agencies live in `public/data/states.json`.
- **Tiles.** Statewide water, parcel, and land records are PMTiles archives. The public site reads them from object storage because the larger archives exceed the Pages file-size limit.
- **Live services.** Tax lots, PLSS, terrain, LiDAR product search, field overlays, infrastructure, zoning, hunting units, soils, flood zones, streams, and gauges are requested from the publishing agency for the current view.
- **Static snapshots.** Curtailment orders, disputes, and activity notices are JSON collected by the scripts in `scripts/etl/` and `scripts/`. Nothing is scheduled in cron.
- **Pages Functions.** `/api/openet` looks up evapotranspiration when a key is configured. `/api/feed` serves the area-activity Atom/RSS subscription. Contact posts go through `/api/contact`.
- **Hosting.** Cloudflare Pages serves the static `dist/` build. The Pages project is `land-records`.

```bash
npm run build
npx wrangler pages deploy dist --project-name land-records
```

## License

The code in this repository is under the MIT + NO CLAUDE License (`MITNC-1.0`). See [LICENSE](LICENSE). Public records and map layers from agencies and other providers stay under their own terms, listed under About & sources in the app.
