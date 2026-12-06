#!/usr/bin/env python3
"""Per-basin water-right lookups for the public map.

Places of use list their rights in `wrs` (see dedupe_pou.py). Points of
diversion carry one right in `wr`. This writes compact JSON so the map can
connect a selected field to its diversions, and a diversion to its fields,
without loading the statewide extract.

    public/data/links/p{basin}.json   right -> [[lon, lat, owner?], ...]
    public/data/links/u{basin}.json   right -> [[lon, lat], ...]

Run after the statewide GeoJSONL exists (build_tiles.sh does this):

    python3 scripts/etl/build_right_links.py \\
      --pods data/etl-work/pods.geojsonl \\
      --pou data/etl-work/pou.deduped.geojsonl \\
      --out public/data/links
"""

from __future__ import annotations

import argparse
import json
import os
import re
from typing import Any, Iterable

WR_BASIN = re.compile(r"^(\d+)\s*-\s*\d+")


def basin_of(props: dict) -> int | None:
    raw = props.get("b")
    if isinstance(raw, int):
        return raw
    if isinstance(raw, str) and raw.strip().isdigit():
        return int(raw.strip())
    wr = str(props.get("wr") or props.get("wrs") or "")
    match = WR_BASIN.match(wr.strip())
    return int(match.group(1)) if match else None


def rights_of(props: dict) -> list[str]:
    wrs = str(props.get("wrs") or "").strip()
    if wrs:
        seen: list[str] = []
        for part in wrs.split(","):
            wr = part.strip()
            if wr and wr not in seen:
                seen.append(wr)
        if seen:
            return seen
    wr = str(props.get("wr") or "").strip()
    return [wr] if wr else []


def round5(value: float) -> float:
    return round(float(value), 5)


def point_xy(geom: dict) -> tuple[float, float] | None:
    if geom.get("type") != "Point":
        return None
    coords = geom.get("coordinates") or []
    if len(coords) < 2:
        return None
    try:
        return round5(coords[0]), round5(coords[1])
    except (TypeError, ValueError):
        return None


def ring_anchor(ring: list) -> tuple[float, float, float] | None:
    if not ring or len(ring) < 3:
        return None
    pts = ring
    if pts[0] == pts[-1]:
        pts = pts[:-1]
    if len(pts) < 3:
        return None
    twice = 0.0
    cx = 0.0
    cy = 0.0
    for i, pair in enumerate(pts):
        x1, y1 = float(pair[0]), float(pair[1])
        nxt = pts[(i + 1) % len(pts)]
        x2, y2 = float(nxt[0]), float(nxt[1])
        cross = x1 * y2 - x2 * y1
        twice += cross
        cx += (x1 + x2) * cross
        cy += (y1 + y2) * cross
    if abs(twice) < 1e-12:
        lon = sum(float(p[0]) for p in pts) / len(pts)
        lat = sum(float(p[1]) for p in pts) / len(pts)
        return lon, lat, 0.0
    return cx / (3 * twice), cy / (3 * twice), abs(twice) / 2


def geometry_anchor(geom: dict) -> tuple[float, float] | None:
    gtype = geom.get("type")
    coords = geom.get("coordinates")
    if gtype == "Point":
        return point_xy(geom)
    best: tuple[float, float, float] | None = None
    if gtype == "Polygon" and coords:
        best = ring_anchor(coords[0])
    elif gtype == "MultiPolygon" and coords:
        for poly in coords:
            if not poly:
                continue
            hit = ring_anchor(poly[0])
            if hit and (best is None or hit[2] > best[2]):
                best = hit
    if not best:
        return None
    return round5(best[0]), round5(best[1])


def add_unique(rows: list, row: list) -> None:
    for existing in rows:
        if existing[0] == row[0] and existing[1] == row[1]:
            return
    rows.append(row)


def pod_links(features: Iterable[dict]) -> dict[int, dict[str, list]]:
    by_basin: dict[int, dict[str, list]] = {}
    for feat in features:
        props = feat.get("properties") or {}
        xy = point_xy(feat.get("geometry") or {})
        wr = str(props.get("wr") or "").strip()
        basin = basin_of(props)
        if not wr or not xy or basin is None:
            continue
        owner = str(props.get("o") or "").strip()
        row = [xy[0], xy[1], owner] if owner else [xy[0], xy[1]]
        bucket = by_basin.setdefault(basin, {}).setdefault(wr, [])
        add_unique(bucket, row)
    return by_basin


def pou_links(features: Iterable[dict]) -> dict[int, dict[str, list]]:
    by_basin: dict[int, dict[str, list]] = {}
    for feat in features:
        props = feat.get("properties") or {}
        anchor = geometry_anchor(feat.get("geometry") or {})
        rights = rights_of(props)
        basin = basin_of(props)
        if not anchor or not rights or basin is None:
            continue
        row = [anchor[0], anchor[1]]
        bucket = by_basin.setdefault(basin, {})
        for wr in rights:
            add_unique(bucket.setdefault(wr, []), row)
    return by_basin


def iter_geojsonl(path: str):
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line:
                yield json.loads(line)


def write_basins(by_basin: dict[int, dict[str, list]], dest: str, prefix: str) -> int:
    os.makedirs(dest, exist_ok=True)
    written = 0
    for basin in sorted(by_basin):
        rows = by_basin[basin]
        payload = {wr: rows[wr] for wr in sorted(rows)}
        path = os.path.join(dest, f"{prefix}{basin}.json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, separators=(",", ":"), ensure_ascii=False)
        written += 1
    return written


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build per-basin right→POD and right→POU lookups.")
    parser.add_argument("--pods", help="pods GeoJSONL from fetch_idwr_statewide.py")
    parser.add_argument("--pou", help="deduped places-of-use GeoJSONL")
    parser.add_argument("--out", required=True, help="directory for p{basin}.json and u{basin}.json")
    args = parser.parse_args(argv)
    if not args.pods and not args.pou:
        parser.error("pass --pods and/or --pou")
    if args.pods:
        n = write_basins(pod_links(iter_geojsonl(args.pods)), args.out, "p")
        print(f"pod basins {n}", flush=True)
    if args.pou:
        n = write_basins(pou_links(iter_geojsonl(args.pou)), args.out, "u")
        print(f"pou basins {n}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
