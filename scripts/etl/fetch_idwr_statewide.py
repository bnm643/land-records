#!/usr/bin/env python3
"""
Statewide Idaho extract: points of diversion, places of use, wells, basin polygons.

Filter key is BasinNumber. WaterDistrictNumber is copied as published (including
EXC, NWD, TBD, and other tokens) and is not used to drop features.

Writes newline-delimited GeoJSON for tippecanoe under data/etl-work/, plus
public/data/id-basins.geojson, public/data/basins.json, and per-basin search
indexes. Run build_tiles.sh after this.

  python3 scripts/etl/fetch_idwr_statewide.py
"""

from __future__ import annotations

import json
import os
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

UA = "LandRecords-ETL/1.0 (public records extract)"
PAGE = 2000
WORKERS = 4

POD_URL = "https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/WaterRightPods/FeatureServer/0/query"
WELLS_URL = "https://gis.idwr.idaho.gov/hosting/rest/services/Groundwater/Wells/FeatureServer/0/query"
POU_URL = "https://gis.idwr.idaho.gov/hosting/rest/services/allocation/WaterRightPous/FeatureServer/0/query"
BASIN_URL = "https://gis.idwr.idaho.gov/hosting/rest/services/Administrative/AdministrativeBasins/FeatureServer/0/query"

POD_FIELDS = "WaterRightNumber,BasinNumber,WaterDistrictNumber,Status,PriorityDate,Owner,OverallMaxDiversionRate,OverallMaxDiversionVolume,Source,DiversionType,Uses"
WELL_FIELDS = "WellID,Owner,WellUse,BasinNumber,CountyName,TotalDepth,StaticWaterLevel,ProductionRate,ConstructionDate,WellDocs"
POU_FIELDS = "WaterRightNumber,BasinNumber,Status,PriorityDate,Owner,WaterUse,TotalAcres,Source"

# Names the IDWR district index states in prose. Unlisted basins stay numbered.
BASIN_NAMES = {
    27: "Blackfoot",
    29: "Portneuf",
    33: "Little Lost",
    34: "Big Lost",
    37: "Big and Little Wood",
    43: "Raft",
    61: "Mountain Home",
    63: "Boise",
    65: "Payette",
    67: "Weiser",
}

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work")
PUBLIC = os.path.join(ROOT, "public", "data")
SEARCH = os.path.join(PUBLIC, "search")


def epoch_year(value) -> int | None:
    if value is None or value == "":
        return None
    try:
        ms = float(value)
    except (TypeError, ValueError):
        return None
    if abs(ms) < 1e11:
        ms *= 1000.0
    try:
        year = datetime.fromtimestamp(ms / 1000.0, timezone.utc).year
    except (OverflowError, OSError, ValueError):
        return None
    return year if 1800 <= year <= 2100 else None


def as_int(value):
    if value is None or value == "":
        return None
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def as_float(value):
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    if n != n:
        return None
    return round(n, 4)


def text(value) -> str:
    if value is None:
        return ""
    return str(value).strip()


def get_json(params_url: str) -> dict:
    last = None
    for attempt in range(5):
        try:
            req = urllib.request.Request(params_url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=180) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as exc:  # noqa: BLE001 — retry public service blips
            last = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"failed {params_url[:140]}: {last}")


def query_url(base: str, params: dict) -> str:
    return f"{base}?{urllib.parse.urlencode(params)}"


def feature_count(base: str) -> int:
    data = get_json(query_url(base, {"where": "1=1", "returnCountOnly": "true", "f": "json"}))
    if "count" not in data:
        raise RuntimeError(f"no count from {base}: {data}")
    return int(data["count"])


def fetch_page(base: str, fields: str, offset: int) -> list:
    params = {
        "where": "1=1",
        "outFields": fields,
        "returnGeometry": "true",
        "outSR": "4326",
        "geometryPrecision": "5",
        "f": "geojson",
        "resultOffset": str(offset),
        "resultRecordCount": str(PAGE),
    }
    data = get_json(query_url(base, params))
    if data.get("error"):
        raise RuntimeError(data["error"])
    return data.get("features") or []


def polygon_area_km2(geom: dict) -> float:
    if not geom or not geom.get("coordinates"):
        return 0.0
    rings = []
    if geom.get("type") == "Polygon":
        rings = [geom["coordinates"][0]] if geom["coordinates"] else []
    elif geom.get("type") == "MultiPolygon":
        rings = [p[0] for p in geom["coordinates"] if p]
    radius = 6371.0
    total = 0.0
    for ring in rings:
        if not ring:
            continue
        k = __import__("math").cos(ring[0][1] * __import__("math").pi / 180.0)
        area = 0.0
        for i in range(len(ring) - 1):
            x1, y1 = ring[i]
            x2, y2 = ring[i + 1]
            area += (x1 * k * y2 - x2 * k * y1)
        total += abs(area) / 2 * (__import__("math").pi / 180.0) ** 2 * radius * radius
    return round(total, 3)


def point_xy(geom: dict):
    if not geom:
        return None
    if geom.get("type") == "Point":
        lon, lat = geom["coordinates"][:2]
        return lat, lon
    return None


def slim_pod(raw: dict):
    props = raw.get("properties") or {}
    geom = raw.get("geometry")
    if not geom or geom.get("type") != "Point":
        return None
    out = {}
    basin = as_int(props.get("BasinNumber"))
    if basin is not None:
        out["b"] = basin
    wr = text(props.get("WaterRightNumber"))
    if wr:
        out["wr"] = wr
    district = text(props.get("WaterDistrictNumber"))
    if district:
        out["d"] = district
    status = text(props.get("Status"))
    if status:
        out["st"] = status
    year = epoch_year(props.get("PriorityDate"))
    if year:
        out["y"] = year
    owner = text(props.get("Owner"))
    if owner:
        out["o"] = owner
    rate = as_float(props.get("OverallMaxDiversionRate"))
    if rate is not None:
        out["cfs"] = rate
    volume = as_float(props.get("OverallMaxDiversionVolume"))
    if volume is not None:
        out["af"] = volume
    source = text(props.get("Source"))
    if source:
        out["src"] = source
    div = text(props.get("DiversionType"))
    if div:
        out["dv"] = div
    uses = text(props.get("Uses"))
    if uses:
        out["u"] = uses
    return {"type": "Feature", "geometry": geom, "properties": out}


def slim_well(raw: dict):
    props = raw.get("properties") or {}
    geom = raw.get("geometry")
    if not geom or geom.get("type") != "Point":
        return None
    out = {}
    basin = as_int(props.get("BasinNumber"))
    if basin is not None:
        out["b"] = basin
    wid = text(props.get("WellID"))
    if wid:
        out["id"] = wid
    owner = text(props.get("Owner"))
    if owner:
        out["o"] = owner
    use = text(props.get("WellUse"))
    if use:
        out["use"] = use
    county = text(props.get("CountyName"))
    if county:
        out["cty"] = county
    depth = as_float(props.get("TotalDepth"))
    if depth is not None:
        out["dep"] = depth
    swl = as_float(props.get("StaticWaterLevel"))
    if swl is not None:
        out["swl"] = swl
    rate = as_float(props.get("ProductionRate"))
    if rate is not None:
        out["gpm"] = rate
    year = epoch_year(props.get("ConstructionDate"))
    if year:
        out["y"] = year
    docs = text(props.get("WellDocs"))
    if docs:
        out["doc"] = docs
    return {"type": "Feature", "geometry": geom, "properties": out}


def slim_pou(raw: dict):
    props = raw.get("properties") or {}
    geom = raw.get("geometry")
    if not geom or geom.get("type") not in ("Polygon", "MultiPolygon"):
        return None
    out = {}
    basin = as_int(props.get("BasinNumber"))
    if basin is not None:
        out["b"] = basin
    wr = text(props.get("WaterRightNumber"))
    if wr:
        out["wr"] = wr
    status = text(props.get("Status"))
    if status:
        out["st"] = status
    year = epoch_year(props.get("PriorityDate"))
    if year:
        out["y"] = year
    owner = text(props.get("Owner"))
    if owner:
        out["o"] = owner
    acres = as_float(props.get("TotalAcres"))
    if acres is not None:
        out["ac"] = acres
    source = text(props.get("Source"))
    if source:
        out["src"] = source
    use = text(props.get("WaterUse"))
    if use:
        out["u"] = use
    area = polygon_area_km2(geom)
    if area:
        out["a"] = area
    return {"type": "Feature", "geometry": geom, "properties": out}


def write_layer(base: str, fields: str, path: str, slim, label: str) -> tuple[int, dict]:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    total = feature_count(base)
    print(f"[{label}] service count {total}", flush=True)
    offsets = list(range(0, total, PAGE))
    kept = 0
    by_basin: dict[int, int] = {}
    search: dict[int, dict] = {}
    lock = __import__("threading").Lock()
    with open(path, "w", encoding="utf-8") as fh:
        def consume(raws: list) -> None:
            nonlocal kept
            lines = []
            local_counts: dict[int, int] = {}
            local_search: dict[int, dict] = {}
            for raw in raws:
                feat = slim(raw)
                if not feat:
                    continue
                lines.append(json.dumps(feat, separators=(",", ":"), ensure_ascii=False))
                basin = feat["properties"].get("b")
                if isinstance(basin, int):
                    local_counts[basin] = local_counts.get(basin, 0) + 1
                if label == "pods":
                    wr = feat["properties"].get("wr")
                    xy = point_xy(feat["geometry"])
                    if wr and xy and isinstance(basin, int):
                        lat, lon = xy
                        local_search.setdefault(basin, {}).setdefault(wr, {
                            "wr": wr,
                            "o": feat["properties"].get("o") or "",
                            "y": feat["properties"].get("y"),
                            "lat": round(lat, 5),
                            "lon": round(lon, 5),
                        })
                elif label == "wells":
                    wid = feat["properties"].get("id")
                    xy = point_xy(feat["geometry"])
                    key_basin = basin if isinstance(basin, int) else 0
                    if wid and xy:
                        lat, lon = xy
                        local_search.setdefault(key_basin, {}).setdefault(wid, {
                            "id": wid,
                            "o": feat["properties"].get("o") or "",
                            "y": feat["properties"].get("y"),
                            "lat": round(lat, 5),
                            "lon": round(lon, 5),
                        })
            with lock:
                for line in lines:
                    fh.write(line)
                    fh.write("\n")
                kept += len(lines)
                for basin, n in local_counts.items():
                    by_basin[basin] = by_basin.get(basin, 0) + n
                for basin, rows in local_search.items():
                    bucket = search.setdefault(basin, {})
                    for key, row in rows.items():
                        bucket.setdefault(key, row)

        with ThreadPoolExecutor(max_workers=WORKERS) as pool:
            futures = {pool.submit(fetch_page, base, fields, offset): offset for offset in offsets}
            done = 0
            for fut in as_completed(futures):
                consume(fut.result())
                done += 1
                if done % 10 == 0 or done == len(offsets):
                    print(f"  [{label}] pages {done}/{len(offsets)} features {kept}", flush=True)
    print(f"[{label}] wrote {kept} features to {path}", flush=True)
    return kept, {"byBasin": by_basin, "search": search}


def write_search(prefix: str, search: dict) -> None:
    os.makedirs(SEARCH, exist_ok=True)
    for basin, rows in search.items():
        path = os.path.join(SEARCH, f"{prefix}{basin}.json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(list(rows.values()), fh, separators=(",", ":"), ensure_ascii=False)


def fetch_basins() -> dict:
    params = {
        "where": "1=1",
        "outFields": "BasinNumber",
        "returnGeometry": "true",
        "outSR": "4326",
        "f": "geojson",
    }
    data = get_json(query_url(BASIN_URL, params))
    features = []
    for raw in data.get("features") or []:
        basin = as_int((raw.get("properties") or {}).get("BasinNumber"))
        if basin is None or not raw.get("geometry"):
            continue
        props = {"b": basin}
        if basin in BASIN_NAMES:
            props["name"] = BASIN_NAMES[basin]
        features.append({"type": "Feature", "geometry": raw["geometry"], "properties": props})
    fc = {"type": "FeatureCollection", "features": features}
    path = os.path.join(PUBLIC, "id-basins.geojson")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(fc, fh, separators=(",", ":"))
    print(f"[basins] {len(features)} polygons", flush=True)
    return {"count": len(features), "path": path}


def main() -> None:
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(PUBLIC, exist_ok=True)
    fetched = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    basins = fetch_basins()
    pod_n, pod_meta = write_layer(POD_URL, POD_FIELDS, os.path.join(WORK, "pods.geojsonl"), slim_pod, "pods")
    well_n, well_meta = write_layer(WELLS_URL, WELL_FIELDS, os.path.join(WORK, "wells.geojsonl"), slim_well, "wells")
    pou_n, pou_meta = write_layer(POU_URL, POU_FIELDS, os.path.join(WORK, "pou.geojsonl"), slim_pou, "pou")
    write_search("p", pod_meta["search"])
    write_search("w", well_meta["search"])

    numbers = set(pod_meta["byBasin"]) | set(pou_meta["byBasin"]) | set(well_meta["byBasin"])
    rows = []
    for basin in sorted(numbers):
        row = {
            "b": basin,
            "pods": pod_meta["byBasin"].get(basin, 0),
            "pou": pou_meta["byBasin"].get(basin, 0),
            "wells": well_meta["byBasin"].get(basin, 0),
        }
        if basin in BASIN_NAMES:
            row["name"] = BASIN_NAMES[basin]
        rows.append(row)
    summary = {
        "fetched": fetched,
        "pods": pod_n,
        "wells": well_n,
        "pou": pou_n,
        "basinPolygons": basins["count"],
        "basinNumbers": len(numbers),
        "wellsWithoutBasin": len(well_meta["search"].get(0, {})),
        "basins": rows,
    }
    with open(os.path.join(WORK, "stats.json"), "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2)
    with open(os.path.join(PUBLIC, "basins.json"), "w", encoding="utf-8") as fh:
        json.dump({"fetched": fetched, "basins": rows, "basinPolygons": basins["count"]}, fh, indent=2)
        fh.write("\n")
    print(json.dumps({k: summary[k] for k in ("pods", "wells", "pou", "basinPolygons", "basinNumbers", "wellsWithoutBasin")}))


if __name__ == "__main__":
    main()
