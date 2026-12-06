#!/usr/bin/env python3
"""Conservation easements from the National Conservation Easement Database.

The public download page is https://www.conservationeasement.us/downloads/.
The published map service no longer answers feature queries, so this script
downloads unrestricted polygons with identify on a grid of the state extent,
then clips to the Census state boundary. Withheld and no-download records
are excluded. Change the state with --state.

    python3 scripts/etl/fetch_nced.py --state ID
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from land_common import (  # noqa: E402
    esri_polygon_to_geojson,
    finish_layer,
    http_json,
    load_state,
    parse_nced,
    state_code,
    today,
)

SERVICE = "https://server5.tplgis.org/arcgis5/rest/services/National/NCED_CompleteDB/MapServer"
PAGE = "https://www.conservationeasement.us/downloads/"
IDENTIFY = f"{SERVICE}/identify"


def service_version() -> tuple[str, str]:
    """Return (version label, vintage date) from the map service description."""
    import re

    description = ""
    try:
        info = http_json(f"{SERVICE}?f=pjson")
        description = info.get("serviceDescription") or info.get("description") or ""
    except Exception as exc:  # noqa: BLE001
        print(f"NCED service description unavailable: {exc}")
    version = description.strip() or "NCED complete dataset"
    match = re.search(r"as of (\d{2})/(\d{2})/(\d{4})", version, re.I)
    vintage = f"{match.group(3)}-{match.group(1)}-{match.group(2)}" if match else today()
    return version, vintage


def _cell_features(bounds: tuple[float, float, float, float]) -> tuple[list[dict], bool]:
    xmin, ymin, xmax, ymax = bounds
    envelope = f"{xmin},{ymin},{xmax},{ymax}"
    payload = http_json(IDENTIFY, {
        "geometry": envelope,
        "geometryType": "esriGeometryEnvelope",
        "sr": "4326",
        "layers": "all:0",
        "tolerance": "0",
        "mapExtent": envelope,
        "imageDisplay": "1600,1600,96",
        "returnGeometry": "true",
        "f": "json",
    })
    if payload.get("error"):
        raise RuntimeError(payload["error"])
    rows = []
    for result in payload.get("results") or []:
        props = parse_nced(result.get("attributes") or {})
        if props is None:
            continue
        geom = esri_polygon_to_geojson(result.get("geometry") or {})
        if not geom:
            continue
        uid = (result.get("attributes") or {}).get("Unique Identification Number") or result.get("attributes", {}).get("OBJECTID")
        rows.append({"id": str(uid), "properties": props, "geometry": geom})
    capped = bool(payload.get("exceededTransferLimit")) or len(payload.get("results") or []) >= 9000
    return rows, capped


def _walk(bounds: tuple[float, float, float, float], depth: int = 0) -> list[dict]:
    rows, capped = _cell_features(bounds)
    if capped and depth < 6:
        xmin, ymin, xmax, ymax = bounds
        xmid = (xmin + xmax) / 2
        ymid = (ymin + ymax) / 2
        gathered = []
        for child in (
            (xmin, ymin, xmid, ymid),
            (xmid, ymin, xmax, ymid),
            (xmin, ymid, xmid, ymax),
            (xmid, ymid, xmax, ymax),
        ):
            gathered.extend(_walk(child, depth + 1))
        return gathered
    return rows


def download(code: str) -> list[dict]:
    state_geom, _name = load_state(code)
    minx, miny, maxx, maxy = state_geom.bounds
    # Pad the grid so an easement that crosses the state line is still requested.
    pad = 0.05
    origin = (minx - pad, miny - pad, maxx + pad, maxy + pad)
    step = 1.0
    cells = []
    x = origin[0]
    while x < origin[2]:
        y = origin[1]
        while y < origin[3]:
            cells.append((x, y, min(x + step, origin[2]), min(y + step, origin[3])))
            y += step
        x += step
    found: dict[str, dict] = {}
    print(f"NCED identify grid: {len(cells)} cells for {code}")
    for index, cell in enumerate(cells, start=1):
        for row in _walk(cell):
            found[row["id"]] = row
        if index % 5 == 0 or index == len(cells):
            print(f"  cell {index}/{len(cells)} → {len(found)} unrestricted easements")
    return [{"type": "Feature", "properties": row["properties"], "geometry": row["geometry"]} for row in found.values()]


def main() -> None:
    parser = argparse.ArgumentParser(description="Build conservation-easement PMTiles for one state.")
    parser.add_argument("--state", default="ID", help="Two-letter postal code. Default: ID")
    args = parser.parse_args()
    code = state_code(args.state)
    version, vintage = service_version()
    _geom, name = load_state(code)
    features = download(code)
    finish_layer(features, {
        "id": f"{code.lower()}-easements",
        "title": f"{name} conservation easements",
        "state": code,
        "tileName": "easements",
        "sourceLayer": "easements",
        "sourceUrl": f"{SERVICE}/0",
        "sourcePage": PAGE,
        "officialRecord": PAGE,
        "version": version,
        "fetched": vintage,
        "downloaded": today(),
        "attribution": "National Conservation Easement Database",
        "license": "Public download of unrestricted easements. Withheld and no-download records are excluded.",
        "notes": "Holder, purpose, acres, and year are the NCED fields, shown when the record includes them.",
    }, "easements")


if __name__ == "__main__":
    main()
