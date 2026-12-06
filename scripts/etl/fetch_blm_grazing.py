#!/usr/bin/env python3
"""BLM national grazing allotment polygons, clipped to one state.

Source: Bureau of Land Management national grazing allotment feature service.
ADMIN_ST is the administrative state. The same script covers any state code.

    python3 scripts/etl/fetch_blm_grazing.py --state ID
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from land_common import arcgis_geojson, finish_layer, load_state, parse_grazing, state_code, today  # noqa: E402

SERVICE = "https://gis.blm.gov/natl/rest/services/range/BLM_Natl_Grazing_Allotment/FeatureServer/12"
PAGE = "https://www.blm.gov/programs/natural-resources/rangelands-and-grazing/livestock-grazing"
FIELDS = "ALLOT_NAME,ALLOT_NO,ST_ALLOT,GIS_ACRES,ADMIN_ST"


def download(code: str) -> list[dict]:
    raw = arcgis_geojson(f"{SERVICE}/query", f"ADMIN_ST='{code}'", FIELDS)
    features = []
    for feature in raw:
        props = parse_grazing(feature.get("properties") or {})
        if not props:
            continue
        geom = feature.get("geometry")
        if not geom:
            continue
        features.append({"type": "Feature", "properties": props, "geometry": geom})
    return features


def main() -> None:
    parser = argparse.ArgumentParser(description="Build BLM grazing-allotment PMTiles for one state.")
    parser.add_argument("--state", default="ID", help="Two-letter postal code. Default: ID")
    args = parser.parse_args()
    code = state_code(args.state)
    _geom, name = load_state(code)
    features = download(code)
    finish_layer(features, {
        "id": f"{code.lower()}-grazing",
        "title": f"{name} grazing allotments",
        "state": code,
        "tileName": "grazing",
        "sourceLayer": "grazing",
        "sourceUrl": SERVICE,
        "sourcePage": PAGE,
        "officialRecord": PAGE,
        "version": "BLM national grazing allotment polygons",
        "fetched": today(),
        "downloaded": today(),
        "attribution": "Bureau of Land Management",
        "license": "U.S. government work. Public grazing-allotment polygons as published.",
        "notes": "Allotment name and number, shown when the record includes them.",
    }, "grazing")


if __name__ == "__main__":
    main()
