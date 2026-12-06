#!/usr/bin/env python3
"""Write public/data/layers.json from the extract stats and tile files."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone

from land_registry import land_entries

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PUBLIC = os.path.join(ROOT, "public", "data")
STATS = os.path.join(ROOT, "data", "etl-work", "stats.json")
TILES = os.path.join(PUBLIC, "tiles")

IDWR = (
    "Idaho Department of Water Resources publishes this information as a public service. "
    "The department and the State of Idaho assume no legal responsibility for accuracy or completeness. "
    "Verify it against the primary record."
)
TERMS = "Free to view with attribution. This project does not sell these records."
REPORT = (
    "https://research.idwr.idaho.gov/apps/shared/WrExtSearch/Reports/WaterRightReport"
    "?basin={basin}&seq={seq}&suffix={suffix}"
)
WELL = "https://research.idwr.idaho.gov/apps/Shared/LfRelatedDocs/Home/SearchWcGet?WellID={id}"


def load_stats() -> dict:
    if not os.path.exists(STATS):
        return {}
    return json.load(open(STATS, encoding="utf-8"))


def tile_bytes(name: str) -> int | None:
    path = os.path.join(TILES, name)
    if not os.path.exists(path):
        return None
    return os.path.getsize(path)


def main() -> None:
    stats = load_stats()
    fetched = stats.get("fetched") or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    registry = {
        "name": "Land Records",
        "tagline": "Public land and farm records",
        "disclaimer": (
            "This is a discovery tool, not a legal or current source of record. "
            "Verify with the agency linked on each record. Not legal advice."
        ),
        "namePolicy": [
            {
                "state": "ID",
                "names": "show",
                "terms": (
                    "No redistribution ban was found in the IDWR feature-service item info "
                    "retrieved 2026-12-02. Owner and right-holder names are shown as published."
                ),
            },
            {
                "state": "WA",
                "names": "hide",
                "terms": (
                    "Not loaded. Washington Department of Ecology terms restrict commercial use. "
                    "Names stay off unless a later review finds they may be shown."
                ),
            },
            {
                "state": "NM",
                "names": "hide",
                "terms": (
                    "Not loaded. The NMWRRS disclaimer says the data will not be furnished "
                    "by the recipient to any third party."
                ),
            },
        ],
        "layers": [
            {
                "id": "id-basins",
                "title": "Idaho administrative basins",
                "state": "ID",
                "kind": "geojson",
                "sourceUrl": "https://gis.idwr.idaho.gov/hosting/rest/services/Administrative/AdministrativeBasins/FeatureServer/0",
                "officialRecord": "https://idwr.idaho.gov/wr-administration/water-districts/",
                "license": TERMS,
                "attribution": "Idaho Department of Water Resources",
                "disclaimer": IDWR,
                "names": "show",
                "namesNote": "Basin polygons have no owner field. Names are shown only where the IDWR district index states them.",
                "fetched": fetched,
                "tilePath": None,
                "dataPath": "/data/id-basins.geojson",
                "sourceLayer": None,
                "count": stats.get("basinPolygons"),
                "bytes": None,
                "defaultOn": True,
                "legend": [{"label": "Administrative basin", "color": "#64748b", "shape": "outline"}],
                "styles": [
                    {
                        "type": "fill",
                        "paint": {"fill-color": "#64748b", "fill-opacity": 0},
                    },
                    {
                        "type": "line",
                        "paint": {"line-color": "#64748b", "line-width": 1.25},
                    },
                ],
            },
            {
                "id": "id-pou",
                "title": "Idaho places of use",
                "state": "ID",
                "kind": "vector",
                "sourceUrl": "https://gis.idwr.idaho.gov/hosting/rest/services/allocation/WaterRightPous/FeatureServer/0",
                "officialRecord": REPORT,
                "license": TERMS,
                "attribution": "Idaho Department of Water Resources",
                "disclaimer": IDWR + " Place of use is the current authorized place in the service, not a survey.",
                "names": "show",
                "namesNote": "Owner names are the IDWR Owner field, as published.",
                "fetched": fetched,
                "tilePath": "/data/tiles/id-pou.pmtiles",
                "dataPath": None,
                "sourceLayer": "pou",
                "count": stats.get("pou"),
                "bytes": tile_bytes("id-pou.pmtiles"),
                "defaultOn": True,
                "legend": [{
                    "label": "Place of use",
                    "color": "#3fae5a",
                    "shape": "square",
                    "stroke": "#1b7a34",
                    "opacity": 0.2,
                }],
                "styles": [
                    {
                        "type": "fill",
                        "minzoom": 9,
                        "paint": {
                            "fill-color": "#3fae5a",
                            # Zoom has to be the top-level interpolate. A typical place
                            # is about 0.2 green. Hover, the open record, and very large
                            # districts still change that so a district does not paint the city.
                            "fill-opacity": [
                                "interpolate", ["linear"], ["zoom"],
                                9, ["case",
                                    ["any",
                                     ["boolean", ["feature-state", "hover"], False],
                                     ["boolean", ["feature-state", "selected"], False]],
                                    ["interpolate", ["linear"], ["coalesce", ["get", "a"], 0],
                                     0, 0.55, 8, 0.4, 20, 0.28, 80, 0.12],
                                    ["interpolate", ["linear"], ["coalesce", ["get", "a"], 0],
                                     0, 0.18, 8, 0.14, 20, 0.1, 80, 0.05]],
                                13, ["case",
                                     ["any",
                                      ["boolean", ["feature-state", "hover"], False],
                                      ["boolean", ["feature-state", "selected"], False]],
                                     ["interpolate", ["linear"], ["coalesce", ["get", "a"], 0],
                                      0, 0.5, 8, 0.36, 20, 0.22, 80, 0.1],
                                     ["interpolate", ["linear"], ["coalesce", ["get", "a"], 0],
                                      0, 0.16, 8, 0.12, 20, 0.08, 80, 0.04]],
                            ],
                        },
                    },
                    {
                        "type": "line",
                        "minzoom": 10,
                        "paint": {
                            "line-color": [
                                "case",
                                ["any",
                                 ["boolean", ["feature-state", "hover"], False],
                                 ["boolean", ["feature-state", "selected"], False]],
                                "#14532d",
                                "#1b7a34",
                            ],
                            "line-width": [
                                "interpolate", ["linear"], ["zoom"],
                                10, ["case",
                                     ["any",
                                      ["boolean", ["feature-state", "hover"], False],
                                      ["boolean", ["feature-state", "selected"], False]],
                                     2.25, 0.45],
                                13, ["case",
                                     ["any",
                                      ["boolean", ["feature-state", "hover"], False],
                                      ["boolean", ["feature-state", "selected"], False]],
                                     2.25, 0.8],
                                15, ["case",
                                     ["any",
                                      ["boolean", ["feature-state", "hover"], False],
                                      ["boolean", ["feature-state", "selected"], False]],
                                     2.25, 1.15],
                            ],
                            "line-opacity": [
                                "case",
                                ["any",
                                 ["boolean", ["feature-state", "hover"], False],
                                 ["boolean", ["feature-state", "selected"], False]],
                                1,
                                0.72,
                            ],
                        },
                    },
                    {
                        "type": "line",
                        "minzoom": 5,
                        "maxzoom": 10,
                        "filter": [">=", ["coalesce", ["get", "a"], 0], 20],
                        "paint": {"line-color": "#1b7a34", "line-width": 1.05, "line-opacity": 0.85, "line-dasharray": [2, 1.2]},
                    },
                ],
            },
            {
                "id": "id-pods",
                "title": "Idaho points of diversion",
                "state": "ID",
                "kind": "vector",
                "sourceUrl": "https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/WaterRightPods/FeatureServer/0",
                "officialRecord": REPORT,
                "license": TERMS,
                "attribution": "Idaho Department of Water Resources",
                "disclaimer": IDWR + " Licensed or decreed points only. Applications, permits, and claims are separate services and are not in this layer.",
                "names": "show",
                "namesNote": "Owner names are the IDWR Owner field, as published.",
                "fetched": fetched,
                "tilePath": "/data/tiles/id-pods.pmtiles",
                "dataPath": None,
                "sourceLayer": "pods",
                "count": stats.get("pods"),
                "bytes": tile_bytes("id-pods.pmtiles"),
                "defaultOn": True,
                "legend": [
                    {"label": "Surface diversion", "color": "#1e88e5", "shape": "circle", "stroke": "#ffffff"},
                    {"label": "Groundwater diversion", "color": "#b5651d", "shape": "circle", "stroke": "#ffffff"},
                ],
                "styles": [
                    {
                        "type": "circle",
                        "minzoom": 4,
                        "paint": {
                            "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 1.6, 8, 2.6, 12, 5],
                            "circle-color": [
                                "case",
                                [">=", ["index-of", "GROUND", ["upcase", ["to-string", ["coalesce", ["get", "src"], ""]]]], 0],
                                "#b5651d",
                                "#1e88e5",
                            ],
                            "circle-opacity": 0.95,
                            "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 6, 0.6, 10, 1.1, 14, 1.6],
                            "circle-stroke-color": "#ffffff",
                        },
                    }
                ],
            },
            {
                "id": "id-wells",
                "title": "Idaho wells",
                "state": "ID",
                "kind": "vector",
                "sourceUrl": "https://gis.idwr.idaho.gov/hosting/rest/services/Groundwater/Wells/FeatureServer/0",
                "officialRecord": WELL,
                "license": TERMS,
                "attribution": "Idaho Department of Water Resources",
                "disclaimer": IDWR + " Priority is on the water right, not on the well. Static water level is the level recorded at construction.",
                "names": "show",
                "namesNote": "Owner names are the IDWR Owner field, as published.",
                "fetched": fetched,
                "tilePath": "/data/tiles/id-wells.pmtiles",
                "dataPath": None,
                "sourceLayer": "wells",
                "count": stats.get("wells"),
                "bytes": tile_bytes("id-wells.pmtiles"),
                "defaultOn": False,
                "legend": [{"label": "Well", "color": "#8e44ad", "shape": "circle", "stroke": "#ffffff", "small": True}],
                "styles": [
                    {
                        "type": "circle",
                        "minzoom": 8,
                        "paint": {
                            "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 1.1, 13, 2.4],
                            "circle-color": "#8e44ad",
                            "circle-opacity": 0.95,
                            "circle-stroke-width": 0.8,
                            "circle-stroke-color": "#ffffff",
                        },
                    }
                ],
            },
            *land_entries(),
            {
                "id": "id-accounting",
                "title": "Idaho published accounting",
                "state": "ID",
                "kind": "table",
                "panel": "idwr-accounting",
                "sourceUrl": "https://idwr.idaho.gov/wr-administration/water-rights-accounting/",
                "officialRecord": "https://idwr.idaho.gov/wr-administration/water-rights-accounting/",
                "license": TERMS,
                "attribution": "Idaho Department of Water Resources",
                "disclaimer": (
                    "Workbook values and WaterServices history are copied as published. "
                    "History is measured flow, not an allocation. Neither is a determination of who may divert."
                ),
                "names": "show",
                "namesNote": "Station names are the accounting-model names, as published.",
                "fetched": fetched,
                "tilePath": None,
                "dataPath": "/data/accounting/index.json",
                "sourceLayer": None,
                "count": 5,
                "bytes": None,
                "defaultOn": False,
                "legend": [],
                "styles": [],
            },
            {
                "id": "usgs-daily",
                "title": "USGS streamflow",
                "state": "US",
                "kind": "live",
                "panel": "usgs-daily",
                "sourceUrl": "https://api.waterdata.usgs.gov/ogcapi/v0/collections/daily/items",
                "officialRecord": "https://waterdata.usgs.gov/monitoring-location/{id}/",
                "license": "U.S. Geological Survey. No copyright statement in the JSON payload.",
                "attribution": "U.S. Geological Survey",
                "disclaimer": "Live values from the USGS Water Data OGC API. Provisional values can change.",
                "names": "hide",
                "namesNote": "Gage records are not right-holder names.",
                "fetched": fetched,
                "tilePath": None,
                "dataPath": None,
                "sourceLayer": None,
                "count": None,
                "bytes": None,
                "defaultOn": False,
                "legend": [],
                "styles": [],
            },
        ],
    }
    path = os.path.join(PUBLIC, "layers.json")
    prior: dict[str, dict] = {}
    if os.path.exists(path):
        previous = json.load(open(path, encoding="utf-8"))
        prior = {layer["id"]: layer for layer in previous.get("layers", []) if "id" in layer}
        if not stats.get("fetched"):
            kept = next((layer.get("fetched") for layer in prior.values() if layer.get("fetched")), None)
            if kept:
                for layer in registry["layers"]:
                    if layer.get("version"):
                        continue
                    layer["fetched"] = kept
    for layer in registry["layers"]:
        old = prior.get(layer["id"])
        if not old:
            continue
        if layer.get("count") is None and old.get("count") is not None:
            layer["count"] = old["count"]
        if layer.get("bytes") is None and old.get("bytes") is not None:
            layer["bytes"] = old["bytes"]
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(registry, fh, indent=2)
        fh.write("\n")
    print(f"Wrote {path}")


if __name__ == "__main__":
    main()
