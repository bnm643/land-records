"""Flood, soils, and hydrography layers drawn from agency services at runtime.

National extracts are too large to ship as PMTiles. The map asks the service
for the current view or the clicked point. Paint comes from layer_styles.
"""

from __future__ import annotations

from layer_styles import LEGENDS, styles_for

STATES = "ID,CO,UT,MT"
TERMS = "Free to view with attribution. This project does not sell these records."

FEMA = "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer"
SSURGO = "https://SDMDataAccess.sc.egov.usda.gov/Spatial/SDM.wms"
NHD = "https://hydro.nationalmap.gov/arcgis/rest/services/NHDPlus_HR/MapServer"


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
        ),
    ]


def add_context_layers(registry: dict) -> dict:
    have = {layer.get("id") for layer in registry.get("layers") or []}
    for layer in context_layers():
        if layer["id"] not in have:
            registry["layers"].append(layer)
    return registry
