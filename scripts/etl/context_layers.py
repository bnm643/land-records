"""Flood, soils, and hydrography layers drawn from agency services at runtime.

National extracts are too large to ship as PMTiles. The map asks the service
for the current view or the clicked point. Paint comes from layer_styles.
"""

from __future__ import annotations

from layer_styles import LEGENDS, styles_for

STATES = "ID,CO,UT,MT,WY,OR,NV,AZ,WA,NM,CA"
TERMS = "Free to view with attribution. This project does not sell these records."

FEMA = "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer"
SSURGO = "https://SDMDataAccess.sc.egov.usda.gov/Spatial/SDM.wms"
NHD = "https://hydro.nationalmap.gov/arcgis/rest/services/NHDPlus_HR/MapServer"
HILLSHADE = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSShadedReliefOnly/MapServer"
ELEVATION = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer"
PUBLIC_DOMAIN = (
    "Public domain, U.S. government work. Free to view with attribution. "
    "This project does not sell these records."
)


def image_server_tiles(raster_function: str, image_format: str = "png") -> str:
    rule = (
        "%7B%22rasterFunction%22%3A%22"
        + raster_function.replace(" ", "%20")
        + "%22%7D"
    )
    return (
        ELEVATION
        + "/exportImage?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256"
        + f"&format={image_format}&transparent=true&f=image"
        + "&renderingRule="
        + rule
    )


SLOPE_TILES = "terrarium-slope://{z}/{x}/{y}"
ASPECT_TILES = "terrarium-aspect://{z}/{x}/{y}"
CONTOUR_TILES = image_server_tiles("Contour 25", "png32")

RADAR_TILES = "nexrad://{z}/{x}/{y}"
GOES_TILES = "goes://{z}/{x}/{y}"
NWS_ALERT_SERVICE = "https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer"
OPEN_METEO = "https://api.open-meteo.com/v1/forecast"
NWS_PUBLIC_DOMAIN = (
    "Public domain, U.S. government work (NOAA National Weather Service). "
    "Free to view with attribution. This project does not sell these records."
)
ALERT_COLORS = {
    "fire": "#e11d48",
    "flood": "#16a34a",
    "wind": "#d97706",
    "winter": "#2563eb",
    "storm": "#9333ea",
    "other": "#64748b",
}
WIND_BANDS = [
    ("Calm, under 5 mph", "#0d9488"),
    ("Light, 5\u201312 mph", "#16a34a"),
    ("Breezy, 12\u201320 mph", "#ca8a04"),
    ("Strong, 20\u201330 mph", "#ea580c"),
    ("Very strong, 30+ mph", "#dc2626"),
]


def _row(**fields) -> dict:
    row = {
        "license": TERMS,
        "names": "hide",
        "fetched": None,
        "tilePath": None,
        "dataPath": None,
        "count": None,
        "bytes": None,
        "defaultOn": False,
        "ready": True,
    }
    row.update(fields)
    return row


def context_layers() -> list[dict]:
    return [
        _row(
            id="nfhl-flood",
            title="Flood zones",
            state=STATES,
            kind="service",
            group="hazards",
            sourceUrl=FEMA,
            officialRecord="https://msc.fema.gov/portal/home",
            attribution="FEMA National Flood Hazard Layer",
            disclaimer="Flood zones are the FEMA National Flood Hazard Layer as published. A zone on this map is not a flood determination.",
            namesNote="Flood zones have no owner field.",
            sourceLayer="flood",
            legend=LEGENDS["flood"],
            styles=styles_for("flood"),
            service={
                "mode": "raster",
                "tiles": (
                    FEMA
                    + "/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256"
                    + "&format=png32&transparent=true&layers=show:28&f=image"
                ),
            },
        ),
        _row(
            id="ssurgo-soils",
            title="Soils",
            state=STATES,
            kind="service",
            group="hazards",
            sourceUrl=SSURGO,
            officialRecord="https://websoilsurvey.nrcs.usda.gov/app/",
            attribution="USDA Natural Resources Conservation Service, SSURGO",
            disclaimer="Soil map units are the SSURGO survey as published by NRCS. They are not a site-specific soil report.",
            namesNote="Soil map units have no owner field.",
            sourceLayer="soils",
            legend=LEGENDS["soils"],
            styles=styles_for("soils"),
            service={
                "mode": "raster",
                "tiles": (
                    SSURGO
                    + "?service=WMS&version=1.1.1&request=GetMap&layers=mapunitpoly&styles="
                    + "&format=image/png&transparent=true&srs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256"
                ),
            },
        ),
        _row(
            id="nhd-streams",
            title="Streams",
            state=STATES,
            kind="service",
            group="water",
            sourceUrl=NHD,
            officialRecord="https://www.usgs.gov/national-hydrography/nhdplus-high-resolution",
            attribution="U.S. Geological Survey, NHDPlus HR",
            disclaimer="Streams are NHDPlus HR flowlines for the current view. The national geodatabase is not downloaded.",
            namesNote="Stream names are the GNIS name on the flowline, as published.",
            sourceLayer="streams",
            legend=LEGENDS["streams"],
            styles=styles_for("streams"),
            service={"mode": "viewport", "layer": 3, "minzoom": 9},
            defaultOn=False,
        ),
        _row(
            id="nhd-waterbodies",
            title="Waterbodies",
            state=STATES,
            kind="service",
            group="water",
            sourceUrl=NHD,
            officialRecord="https://www.usgs.gov/national-hydrography/nhdplus-high-resolution",
            attribution="U.S. Geological Survey, NHDPlus HR",
            disclaimer="Waterbodies are NHDPlus HR polygons for the current view. The national geodatabase is not downloaded.",
            namesNote="Waterbody names are the GNIS name, as published.",
            sourceLayer="waterbodies",
            legend=LEGENDS["waterbodies"],
            styles=styles_for("waterbodies"),
            service={"mode": "viewport", "layer": 9, "minzoom": 9},
            defaultOn=False,
        ),
        _row(
            id="nhd-canals",
            title="Canals and ditches",
            state=STATES,
            kind="service",
            group="water",
            sourceUrl=NHD,
            officialRecord="https://www.usgs.gov/national-hydrography/nhdplus-high-resolution",
            license=(
                "Public domain, U.S. government work. Free to view with attribution. "
                "This project does not sell these records."
            ),
            attribution="U.S. Geological Survey, NHDPlus HR",
            disclaimer=(
                "Canals, ditches, and pipelines are NHDPlus HR flowlines for the current view "
                "from about zoom 11 (canal/ditch FCodes 33600–33603 and pipeline FType 428). "
                "The national geodatabase is not downloaded. A line on this map is not a water right."
            ),
            names="hide",
            namesNote=(
                "Line names are the USGS Geographic Names Information System name when NHDPlus HR "
                "publishes one. Colorado Division of Water Resources structure names already on "
                "diversion points are labeled when the name is a canal, ditch, lateral, pipeline, "
                "siphon, or aqueduct. Owner names are not copied onto this layer."
            ),
            sourceLayer="canals",
            legend=LEGENDS["canals"],
            styles=styles_for("canals"),
            service={"mode": "viewport", "dataset": "canals", "layer": 3, "minzoom": 11},
            defaultOn=False,
        ),
        _row(
            id="usgs-hillshade",
            title="Hillshade",
            state="US",
            kind="service",
            group="terrain",
            sourceUrl=HILLSHADE,
            officialRecord="https://www.usgs.gov/3d-elevation-program",
            license=PUBLIC_DOMAIN,
            attribution="U.S. Geological Survey 3D Elevation Program",
            disclaimer=(
                "Hillshade is the USGS National Map shaded relief, from the 3D Elevation Program "
                "(public domain). It is drawn under the other layers. This map does not host the tiles."
            ),
            namesNote="Hillshade has no owner field.",
            sourceLayer=None,
            legend=[{"label": "Hillshade", "color": "#9ca3af", "shape": "square", "opacity": 0.62}],
            styles=[],
            service={
                "mode": "raster",
                "tiles": HILLSHADE + "/tile/{z}/{y}/{x}",
                "opacity": 0.62,
                "stack": "under",
            },
        ),
        _row(
            id="usgs-slope",
            title="Slope",
            state="US",
            kind="service",
            group="terrain",
            sourceUrl="https://registry.opendata.aws/terrain-tiles/",
            officialRecord="https://www.usgs.gov/3d-elevation-program",
            license=PUBLIC_DOMAIN,
            attribution="U.S. Geological Survey 3D Elevation Program; AWS Open Data Terrain Tiles",
            disclaimer=(
                "Slope is computed in your browser from AWS Open Data Terrain Tiles (built from U.S. "
                "Geological Survey 3DEP and other public elevation data), drawn for the current view "
                "under the other layers. Pale yellow is flatter ground and dark red is steeper. "
                "Nearly flat ground stays clear. This map does not host the tiles."
            ),
            namesNote="Slope has no owner field.",
            sourceLayer=None,
            legend=[
                {"label": "Low", "color": "#f0f0c0", "shape": "square"},
                {"label": "Moderate", "color": "#f07000", "shape": "square"},
                {"label": "Steep", "color": "#a04010", "shape": "square"},
            ],
            styles=[],
            service={"mode": "raster", "tiles": SLOPE_TILES, "maxzoom": 14, "opacity": 0.42, "stack": "under"},
        ),
        _row(
            id="usgs-aspect",
            title="Slope aspect",
            state="US",
            kind="service",
            group="terrain",
            sourceUrl="https://registry.opendata.aws/terrain-tiles/",
            officialRecord="https://www.usgs.gov/3d-elevation-program",
            license=PUBLIC_DOMAIN,
            attribution="U.S. Geological Survey 3D Elevation Program; AWS Open Data Terrain Tiles",
            disclaimer=(
                "Slope aspect is computed in your browser from AWS Open Data Terrain Tiles (built from U.S. "
                "Geological Survey 3DEP and other public elevation data), drawn for the current view "
                "under the other layers. Colors show the downhill direction. Nearly flat ground stays "
                "clear. This map does not host the tiles."
            ),
            namesNote="Slope aspect has no owner field.",
            sourceLayer=None,
            legend=[
                {"label": "N", "color": "#84d800", "shape": "square"},
                {"label": "NE", "color": "#00aa41", "shape": "square"},
                {"label": "E", "color": "#0068be", "shape": "square"},
                {"label": "SE", "color": "#6900a0", "shape": "square"},
                {"label": "S", "color": "#c8009c", "shape": "square"},
                {"label": "SW", "color": "#ff5064", "shape": "square"},
                {"label": "W", "color": "#ffaa46", "shape": "square"},
                {"label": "NW", "color": "#fafa00", "shape": "square"},
            ],
            styles=[],
            service={"mode": "raster", "tiles": ASPECT_TILES, "maxzoom": 14, "opacity": 0.42, "stack": "under"},
        ),
        _row(
            id="usgs-contours",
            title="Elevation contours",
            state="US",
            kind="service",
            group="terrain",
            sourceUrl=ELEVATION,
            officialRecord="https://www.usgs.gov/3d-elevation-program",
            license=PUBLIC_DOMAIN,
            attribution="U.S. Geological Survey 3D Elevation Program",
            disclaimer=(
                "Elevation contours are USGS 3DEP lines for the current view (public domain), drawn under "
                "parcels and water rights. This map does not host the tiles."
            ),
            namesNote="Elevation contours have no owner field.",
            sourceLayer=None,
            legend=[{"label": "Contour", "color": "#1c1917", "shape": "square"}],
            styles=[],
            service={"mode": "raster", "tiles": CONTOUR_TILES, "opacity": 0.88, "stack": "under"},
        ),

        _row(
            id="weather-goes-clouds",
            title="GOES satellite clouds",
            state="US",
            kind="service",
            group="weather",
            sourceUrl="https://mesonet.agron.iastate.edu/ogc/",
            officialRecord="https://www.star.nesdis.noaa.gov/GOES/",
            license=NWS_PUBLIC_DOMAIN,
            attribution="NOAA GOES; Iowa Environmental Mesonet",
            disclaimer=(
                "GOES-West and GOES-East infrared cloud imagery from the Iowa Environmental Mesonet, "
                "covering the Pacific, the West Coast, and CONUS. Drawn under radar at partial opacity "
                "and refreshed about every 5 minutes while the layer is on. Playback uses a timestamped "
                "frame when one is available and otherwise stays on the live image. This map does not host the tiles."
            ),
            namesNote="Clouds have no owner field.",
            sourceLayer=None,
            legend=[
                {"label": "Cloud tops", "color": "#e2e8f0", "shape": "square"},
                {"label": "Colder high cloud", "color": "#94a3b8", "shape": "square"},
            ],
            styles=[],
            service={"mode": "raster", "tiles": GOES_TILES, "maxzoom": 8, "opacity": 0.48, "stack": "under"},
        ),
        _row(
            id="weather-nexrad-radar",
            title="Live NEXRAD radar",
            state="US",
            kind="service",
            group="weather",
            sourceUrl="https://mesonet.agron.iastate.edu/ogc/",
            officialRecord="https://radar.weather.gov/",
            license=NWS_PUBLIC_DOMAIN,
            attribution="NOAA National Weather Service NEXRAD; Iowa Environmental Mesonet",
            disclaimer=(
                "Base reflectivity from the NOAA National Weather Service NEXRAD radar mosaic, served by the "
                "NOAA NCEP radar service, with cached tiles from the Iowa Environmental Mesonet as a fallback, "
                "and refreshed about every 5 minutes while the "
                "layer is on. Colors are dBZ, the strength of the returned signal. Radar shows precipitation "
                "in the air, and what reaches the ground can differ. It can miss low-level weather far from a radar "
                "site. This map does not host the tiles."
            ),
            namesNote="Radar has no owner field.",
            sourceLayer=None,
            legend=[
                {"label": "5\u201315 dBZ drizzle", "color": "#019ff4", "shape": "square"},
                {"label": "20\u201330 light rain", "color": "#02fd02", "shape": "square"},
                {"label": "35\u201340 moderate", "color": "#fdf802", "shape": "square"},
                {"label": "45\u201350 heavy", "color": "#fd9500", "shape": "square"},
                {"label": "55\u201360 intense", "color": "#fd0000", "shape": "square"},
                {"label": "65+ hail", "color": "#f800fd", "shape": "square"},
            ],
            styles=[],
            service={"mode": "raster", "tiles": RADAR_TILES, "maxzoom": 12, "opacity": 0.65, "stack": "under"},
        ),
        _row(
            id="weather-nws-alerts",
            title="NWS weather alerts",
            state="US",
            kind="service",
            group="weather",
            sourceUrl=NWS_ALERT_SERVICE,
            officialRecord="https://www.weather.gov/alerts",
            license=NWS_PUBLIC_DOMAIN,
            attribution="NOAA National Weather Service",
            disclaimer=(
                "Active National Weather Service watches, warnings, and advisories with a drawn area, "
                "requested for the current view and refreshed about every 5 minutes while the layer is on. "
                "Click an area for the event, severity, urgency, headline, times, and the NWS record. "
                "Always check weather.gov for the official text before acting."
            ),
            namesNote="Alerts have no owner field.",
            sourceLayer=None,
            legend=[
                {"label": "Red flag / fire weather", "color": ALERT_COLORS["fire"], "shape": "square"},
                {"label": "Flood / flash flood", "color": ALERT_COLORS["flood"], "shape": "square"},
                {"label": "High wind / wind advisory", "color": ALERT_COLORS["wind"], "shape": "square"},
                {"label": "Winter / freeze / frost", "color": ALERT_COLORS["winter"], "shape": "square"},
                {"label": "Severe thunderstorm / tornado", "color": ALERT_COLORS["storm"], "shape": "square"},
                {"label": "Other", "color": ALERT_COLORS["other"], "shape": "square"},
            ],
            styles=[
                {
                    "type": "fill",
                    "minzoom": 3,
                    "paint": {"fill-color": ["get", "color"], "fill-opacity": 0.22},
                },
                {
                    "type": "line",
                    "minzoom": 3,
                    "paint": {
                        "line-color": ["get", "color"],
                        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.8, 8, 1.6, 12, 2.2],
                        "line-opacity": 0.9,
                    },
                },
            ],
            service={"mode": "viewport", "dataset": "nws-alerts", "minzoom": 3},
        ),
        _row(
            id="weather-wind",
            title="Live wind",
            state="US",
            kind="service",
            group="weather",
            sourceUrl=OPEN_METEO,
            officialRecord="https://open-meteo.com/en/docs",
            license=(
                "Open-Meteo, CC BY 4.0, built on NOAA, DWD, and ECMWF weather models. "
                "Free to view with attribution. This project does not sell these records."
            ),
            attribution="Weather data by Open-Meteo.com (CC BY 4.0)",
            disclaimer=(
                "Current 10 m wind on a 6 by 6 grid across the current view, one batch request after the map "
                "stops moving and about every 5 minutes while the layer is on. Arrows point the way the wind "
                "is blowing and labels are mph. Grid values are model output, and a nearby station can read differently."
            ),
            namesNote="Wind has no owner field.",
            sourceLayer=None,
            legend=[{"label": label, "color": color, "shape": "square"} for label, color in WIND_BANDS],
            styles=[
                {
                    "type": "symbol",
                    "minzoom": 3,
                    "layout": {
                        "icon-image": ["get", "icon"],
                        "icon-rotate": ["get", "rot"],
                        "icon-rotation-alignment": "map",
                        "icon-allow-overlap": True,
                        "icon-ignore-placement": True,
                        "icon-size": 0.85,
                        "text-field": ["get", "label"],
                        "text-font": ["Noto Sans Regular"],
                        "text-size": 11,
                        "text-offset": [0, 1.55],
                        "text-anchor": "top",
                        "text-optional": True,
                    },
                    "paint": {
                        "text-color": ["get", "color"],
                        "text-halo-color": "#ffffff",
                        "text-halo-width": 1.6,
                    },
                }
            ],
            service={"mode": "viewport", "dataset": "wind", "minzoom": 3},
        ),
    ]


def add_context_layers(registry: dict) -> dict:
    have = {layer.get("id") for layer in registry.get("layers") or []}
    for layer in context_layers():
        if layer["id"] not in have:
            registry["layers"].append(layer)
    groups = registry.setdefault("groups", [])
    if not any(group.get("id") == "terrain" for group in groups):
        imagery = next((index for index, group in enumerate(groups) if group.get("id") == "imagery"), len(groups))
        groups.insert(imagery, {"id": "terrain", "title": "Terrain", "open": False})
    if not any(group.get("id") == "weather" for group in groups):
        after = next((index + 1 for index, group in enumerate(groups) if group.get("id") == "hazards"), None)
        if after is None:
            after = next((index for index, group in enumerate(groups) if group.get("id") == "imagery"), len(groups))
        groups.insert(after, {"id": "weather", "title": "Weather", "open": False})
    return registry
