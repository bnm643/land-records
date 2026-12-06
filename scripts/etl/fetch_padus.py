#!/usr/bin/env python3
"""Public-land fee ownership from USGS PAD-US.

PAD-US 4.1 is the current release (doi:10.5066/P96WBCHS). State geodatabase
zips are listed on ScienceBase item 6759abcfd34edfeb8710a004. Those file URLs
were not reachable on 2026-12-06, so the download uses the USGS Gap Analysis
Project feature service for the same 4.1 fee-manager layer, filtered by
State_Nm. Any state is the same command with a different postal code. The
polygons are then clipped to the Census state boundary and simplified.

    python3 scripts/etl/fetch_padus.py --state ID
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from land_common import arcgis_geojson, finish_layer, http_json, load_state, parse_padus, state_code, today  # noqa: E402

SERVICE = (
    "https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/"
    "Fee_Managers_PADUS/FeatureServer/0"
)
CATALOG = "https://www.sciencebase.gov/catalog/item/6759abcfd34edfeb8710a004"
DOWNLOAD_PAGE = "https://www.usgs.gov/programs/gap-analysis-project/science/pad-us-data-download"
FIELDS = "Mang_Name,Mang_Type,Own_Name,Loc_Own,Loc_Mang,Unit_Nm,GIS_Acres,State_Nm,Date_Est,Category"


def vintage() -> str:
    try:
        item = http_json(f"{CATALOG}?format=json")
        for row in item.get("dates") or []:
            if str(row.get("type") or "").lower().startswith("pub") and row.get("dateString"):
                return str(row["dateString"])[:10]
    except Exception as exc:  # noqa: BLE001
        print(f"PAD-US catalog date unavailable: {exc}")
    return "2025-03-31"


def download(code: str) -> list[dict]:
    raw = arcgis_geojson(f"{SERVICE}/query", f"State_Nm='{code}'", FIELDS)
    features = []
    for feature in raw:
        props = parse_padus(feature.get("properties") or {})
        if not props:
            continue
        geom = feature.get("geometry")
        if not geom:
            continue
        features.append({"type": "Feature", "properties": props, "geometry": geom})
    return features


def main() -> None:
    parser = argparse.ArgumentParser(description="Build PAD-US fee PMTiles for one state.")
    parser.add_argument("--state", default="ID", help="Two-letter postal code. Default: ID")
    args = parser.parse_args()
    code = state_code(args.state)
    _geom, name = load_state(code)
    features = download(code)
    finish_layer(features, {
        "id": f"{code.lower()}-public-land",
        "title": f"{name} public land",
        "state": code,
        "tileName": "public-land",
        "sourceLayer": "publicland",
        "sourceUrl": SERVICE,
        "sourcePage": DOWNLOAD_PAGE,
        "officialRecord": DOWNLOAD_PAGE,
        "version": "PAD-US 4.1",
        "fetched": vintage(),
        "downloaded": today(),
        "attribution": "U.S. Geological Survey Gap Analysis Project",
        "license": (
            "U.S. Geological Survey public-domain data. "
            "Cite PAD-US 4.1, https://doi.org/10.5066/P96WBCHS."
        ),
        "notes": "Fee manager name and manager type. Colored by manager class.",
    }, "publicland")


if __name__ == "__main__":
    main()
