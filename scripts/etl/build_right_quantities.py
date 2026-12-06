#!/usr/bin/env python3
"""Per-basin diversion rate (cfs) and annual volume (acre-feet).

The place-of-use service does not publish these. They live on the point of
diversion as OverallMaxDiversionRate and OverallMaxDiversionVolume. The map
reads public/data/links/q<basin>.json so a popup can show both without a tile
rebuild. A later tile build should keep `af` on the point features too.

  python3 scripts/etl/build_right_quantities.py --from-service --out public/data/links
  python3 scripts/etl/build_right_quantities.py --pods data/etl-work/pods.geojsonl --out public/data/links
"""

from __future__ import annotations

import argparse
import json
import os
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

UA = "LandRecords-ETL/1.0 (public records extract)"
POD_URL = "https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/WaterRightPods/FeatureServer/0/query"
FIELDS = "WaterRightNumber,BasinNumber,OverallMaxDiversionRate,OverallMaxDiversionVolume"
PAGE = 2000


def as_float(value):
    if value is None or value == "":
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if number != number:
        return None
    return number


def remember(rows: dict, basin, wr: str, cfs, af) -> None:
    if not isinstance(basin, int) or not wr:
        return
    current = rows.setdefault(basin, {}).get(wr, [None, None])
    if cfs is not None and (current[0] is None or cfs > current[0]):
        current[0] = cfs
    if af is not None and (current[1] is None or af > current[1]):
        current[1] = af
    rows[basin][wr] = current


def from_geojsonl(path: str) -> dict:
    rows: dict = {}
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            if not line.strip():
                continue
            feat = json.loads(line)
            props = feat.get("properties") or {}
            remember(rows, props.get("b"), props.get("wr") or "", as_float(props.get("cfs")), as_float(props.get("af")))
    return rows


def fetch_page(offset: int) -> list:
    query = urllib.parse.urlencode({
        "where": "1=1",
        "outFields": FIELDS,
        "returnGeometry": "false",
        "orderByFields": "OBJECTID",
        "resultOffset": offset,
        "resultRecordCount": PAGE,
        "f": "json",
    })
    req = urllib.request.Request(f"{POD_URL}?{query}", headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=120) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    if payload.get("error"):
        raise RuntimeError(payload["error"])
    return payload.get("features") or []


def from_service() -> dict:
    query = urllib.parse.urlencode({"where": "1=1", "returnCountOnly": "true", "f": "json"})
    req = urllib.request.Request(f"{POD_URL}?{query}", headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as resp:
        total = int(json.loads(resp.read().decode("utf-8")).get("count") or 0)
    offsets = list(range(0, total, PAGE))
    rows: dict = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = {pool.submit(fetch_page, offset): offset for offset in offsets}
        done = 0
        for future in as_completed(futures):
            for feat in future.result():
                attrs = feat.get("attributes") or {}
                remember(
                    rows,
                    attrs.get("BasinNumber"),
                    str(attrs.get("WaterRightNumber") or "").strip(),
                    as_float(attrs.get("OverallMaxDiversionRate")),
                    as_float(attrs.get("OverallMaxDiversionVolume")),
                )
            done += 1
            print(f"[quantities] {done}/{len(offsets)} pages", flush=True)
    return rows


def write_basins(rows: dict, out: str) -> None:
    os.makedirs(out, exist_ok=True)
    for basin, rights in sorted(rows.items()):
        compact = {}
        for wr, pair in sorted(rights.items()):
            cfs, af = pair
            if cfs is None and af is None:
                continue
            compact[wr] = [None if cfs is None else round(cfs, 4), None if af is None else round(af, 4)]
        path = os.path.join(out, f"q{basin}.json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(compact, fh, separators=(",", ":"))
            fh.write("\n")
    print(f"[quantities] {len(rows)} basins", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build per-basin cfs and acre-feet lookups")
    parser.add_argument("--pods", help="pods.geojsonl with cfs and af properties")
    parser.add_argument("--from-service", action="store_true", help="Read the IDWR point-of-diversion service")
    parser.add_argument("--out", default="public/data/links")
    args = parser.parse_args()
    if args.from_service:
        rows = from_service()
    elif args.pods:
        rows = from_geojsonl(args.pods)
    else:
        parser.error("pass --pods or --from-service")
    write_basins(rows, args.out)


if __name__ == "__main__":
    main()
