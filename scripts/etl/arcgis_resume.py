#!/usr/bin/env python3
"""Resumable ArcGIS feature download.

Pages by object id, never by resultOffset. A checkpoint records the next id
index. Features are deduped by a caller-supplied record id, so a retry after
a crash does not write the same record twice even if object ids are reissued
and `--refresh-ids` is passed.
"""

from __future__ import annotations

import json
import os
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

USER_AGENT = "land-records-etl/1.0"


class ArcGISError(RuntimeError):
    pass


def fetch_json(url: str, timeout: int = 120, attempts: int = 5) -> dict:
    """GET, or POST when the query string is long (400 object ids overflow some servers' URL limit)."""
    last = None
    data = None
    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if len(url) > 1500 and "?" in url:
        url, _, body = url.partition("?")
        data = body.encode("utf-8")
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    for attempt in range(attempts):
        try:
            req = urllib.request.Request(url, data=data, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as res:
                payload = json.loads(res.read().decode("utf-8"))
            if isinstance(payload, dict) and payload.get("error"):
                raise ArcGISError(str(payload["error"]))
            return payload
        except (OSError, json.JSONDecodeError, ArcGISError) as exc:
            last = exc
            time.sleep(min(20, 2 ** attempt))
    raise ArcGISError(f"{url.split('?')[0]} failed: {last}")


def _query(layer_url: str, **params) -> dict:
    params.setdefault("f", "json")
    query = urllib.parse.urlencode(params, doseq=True)
    return fetch_json(f"{layer_url.rstrip('/')}/query?{query}")


def layer_field_names(layer_url: str) -> set[str]:
    meta = fetch_json(f"{layer_url.rstrip('/')}?f=json")
    return {str(item.get("name")) for item in meta.get("fields") or []}


def existing_fields(layer_url: str, out_fields: str) -> str:
    """Keep only requested fields the layer has. A shared field list can name a
    column that exists on one layer of a service and not on its sibling, and
    ArcGIS answers that with a bare 400."""
    if not out_fields or out_fields.strip() == "*":
        return out_fields
    have = layer_field_names(layer_url)
    wanted = [name.strip() for name in out_fields.split(",") if name.strip()]
    kept = [name for name in wanted if name in have]
    dropped = [name for name in wanted if name not in have]
    if dropped:
        print(f"{layer_url.rsplit('/', 2)[-2]}/{layer_url.rsplit('/', 1)[-1]}: skipping fields not on layer: {', '.join(dropped)}", flush=True)
    return ",".join(kept) or "*"


def object_ids(layer_url: str, where: str = "1=1") -> list[int]:
    """Every object id, walking OBJECTID if the server caps one response.

    Some services reject orderByFields. Those still return the full id list,
    or a capped list with exceededTransferLimit, and the OBJECTID>last walk
    continues without an offset.
    """
    ids: list[int] = []
    seen = set()
    last = 0
    order = True
    while True:
        clause = where if last == 0 else f"({where}) AND OBJECTID>{last}"
        params = {"where": clause, "returnIdsOnly": "true"}
        if order:
            params["orderByFields"] = "OBJECTID ASC"
        try:
            payload = _query(layer_url, **params)
        except ArcGISError as exc:
            if order and "OBJECTID" in str(exc):
                order = False
                continue
            raise
        batch = payload.get("objectIds") or []
        if not batch:
            break
        fresh = [int(item) for item in batch if int(item) not in seen]
        for item in fresh:
            seen.add(item)
        ids.extend(fresh)
        last = max(int(item) for item in batch)
        if not payload.get("exceededTransferLimit"):
            break
    ids.sort()
    return ids


def esri_geometry(geom: dict | None):
    if not geom:
        return None
    if "x" in geom and "y" in geom:
        return {"type": "Point", "coordinates": [geom["x"], geom["y"]]}
    rings = geom.get("rings")
    if rings:
        return {"type": "Polygon", "coordinates": rings}
    paths = geom.get("paths")
    if paths:
        if len(paths) == 1:
            return {"type": "LineString", "coordinates": paths[0]}
        return {"type": "MultiLineString", "coordinates": paths}
    return None


def features_by_ids(layer_url: str, ids: list[int], out_fields: str, out_sr: int = 4326) -> list[dict]:
    if not ids:
        return []
    payload = _query(
        layer_url,
        objectIds=",".join(str(item) for item in ids),
        outFields=out_fields,
        returnGeometry="true",
        outSR=str(out_sr),
        f="geojson",
    )
    if payload.get("type") == "FeatureCollection":
        return payload.get("features") or []
    features = []
    for row in payload.get("features") or []:
        attrs = row.get("attributes") or row.get("properties") or {}
        geom = row.get("geometry")
        if isinstance(geom, dict) and "type" in geom and "coordinates" in geom:
            geometry = geom
        else:
            geometry = esri_geometry(geom)
        features.append({"type": "Feature", "properties": attrs, "geometry": geometry})
    return features


def iter_coords(geometry):
    if not geometry:
        return
    kind = geometry.get("type")
    coords = geometry.get("coordinates")
    if kind == "Point":
        yield coords
    elif kind == "LineString":
        yield from coords
    elif kind in ("Polygon", "MultiLineString"):
        for ring in coords:
            yield from ring
    elif kind == "MultiPolygon":
        for poly in coords:
            for ring in poly:
                yield from ring


def bounds_of(geometry, pad: float = 0.02):
    xs, ys = [], []
    for pair in iter_coords(geometry):
        if not pair or len(pair) < 2:
            continue
        xs.append(pair[0])
        ys.append(pair[1])
    if not xs:
        return None
    return [
        [round(min(xs) - pad, 4), round(min(ys) - pad, 4)],
        [round(max(xs) + pad, 4), round(max(ys) + pad, 4)],
    ]


def simplify_geometry(geometry, tolerance: float = 0.01):
    """Drop vertices on an admin boundary so the overlay can be committed.

    A tenth of a degree is enough for a statewide outline. The area dropdown
    still uses the unsimplified bounds. Shapely is the same dependency the
    national land scripts already require.
    """
    if not geometry:
        return geometry
    try:
        from shapely.geometry import mapping, shape
    except ImportError:
        return geometry
    geom = shape(geometry)
    if geom.is_empty:
        return geometry
    if not geom.is_valid:
        geom = geom.buffer(0)
    return mapping(geom.simplify(tolerance, preserve_topology=True))


def point_of(geometry):
    if not geometry:
        return None
    if geometry.get("type") == "Point":
        pair = geometry.get("coordinates") or []
        if len(pair) >= 2:
            return [round(pair[0], 5), round(pair[1], 5)]
    coords = list(iter_coords(geometry))
    if not coords:
        return None
    lon = sum(pair[0] for pair in coords) / len(coords)
    lat = sum(pair[1] for pair in coords) / len(coords)
    return [round(lon, 5), round(lat, 5)]


def load_seen(path: str) -> set[str]:
    if not os.path.exists(path):
        return set()
    with open(path, encoding="utf-8") as fh:
        return {line.strip() for line in fh if line.strip()}


def repair_after_crash(out_path: str, seen_path: str) -> int:
    """Make the output and seen list agree after a hard stop.

    Rows and seen keys are written one to one, so the number of complete seen lines is the number of
    rows that are safe to keep. A half-written last line in either file, or rows written after the last
    seen flush, are cut off and fetched again. Returns the number of rows kept.
    """
    if not (os.path.exists(out_path) and os.path.exists(seen_path)):
        return 0
    with open(seen_path, "rb") as fh:
        data = fh.read()
    cut = data.rfind(b"\n") + 1
    keys = data[:cut]
    if cut != len(data):
        with open(seen_path, "wb") as fh:
            fh.write(keys)
    keep = keys.count(b"\n")
    kept = 0
    offset = 0
    with open(out_path, "rb") as fh:
        for line in fh:
            if kept >= keep or not line.endswith(b"\n"):
                break
            kept += 1
            offset += len(line)
    with open(out_path, "r+b") as fh:
        fh.truncate(offset)
    if kept < keep:  # output has fewer rows than keys: drop the extra keys so those records are refetched
        lines = keys.split(b"\n")[:kept]
        with open(seen_path, "wb") as fh:
            fh.write(b"\n".join(lines) + (b"\n" if lines else b""))
    return kept


def pull_layer(
    layer_url: str,
    work_dir: str,
    out_path: str,
    out_fields: str,
    record_id,
    where: str = "1=1",
    batch: int = 400,
    limit: int | None = None,
    refresh_ids: bool = False,
    map_feature=None,
) -> dict:
    """Append deduped GeoJSONL. Safe to re-run after a stop."""
    os.makedirs(work_dir, exist_ok=True)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    ids_path = os.path.join(work_dir, "ids.json")
    seen_path = os.path.join(work_dir, "seen.txt")
    checkpoint_path = os.path.join(work_dir, "checkpoint.json")
    if refresh_ids or not os.path.exists(ids_path):
        ids = object_ids(layer_url, where)
        with open(ids_path, "w", encoding="utf-8") as fh:
            json.dump(ids, fh)
        checkpoint = {"next": 0}
    else:
        ids = json.load(open(ids_path, encoding="utf-8"))
        checkpoint = json.load(open(checkpoint_path, encoding="utf-8")) if os.path.exists(checkpoint_path) else {"next": 0}
    if limit is not None:
        ids = ids[:limit]
    out_fields = existing_fields(layer_url, out_fields)
    repair_after_crash(out_path, seen_path)
    seen = load_seen(seen_path)
    start = min(int(checkpoint.get("next") or 0), len(ids))
    written = 0
    skipped = 0
    with open(out_path, "a", encoding="utf-8") as out, open(seen_path, "a", encoding="utf-8") as seen_file:
        index = start
        workers = max(1, int(os.environ.get("ETL_WORKERS", "1")))
        with ThreadPoolExecutor(max_workers=workers) as pool:
            while index < len(ids):
                chunks = [ids[i:i + batch] for i in range(index, min(len(ids), index + batch * workers), batch)]
                results = list(pool.map(lambda part: features_by_ids(layer_url, part, out_fields), chunks))
                for chunk, rows in zip(chunks, results):
                    for feature in rows:
                        props = feature.get("properties") or {}
                        key = record_id(props)
                        if not key or key in seen or not feature.get("geometry"):
                            skipped += 1
                            continue
                        mapped = map_feature(feature) if map_feature else feature
                        if not mapped or not mapped.get("geometry"):
                            skipped += 1
                            continue
                        line = {
                            "type": "Feature",
                            "properties": mapped.get("properties") or {},
                            "geometry": mapped["geometry"],
                        }
                        out.write(json.dumps(line, separators=(",", ":"), ensure_ascii=False))
                        out.write("\n")
                        seen.add(key)
                        seen_file.write(key + "\n")
                        written += 1
                    out.flush()
                    seen_file.flush()
                    index += len(chunk)
                    checkpoint = {"next": index, "total": len(ids)}
                    with open(checkpoint_path, "w", encoding="utf-8") as fh:
                        json.dump(checkpoint, fh)
                    print(f"{os.path.basename(out_path)} {index}/{len(ids)} (+{written})", flush=True)
    return {"ids": len(ids), "written": written, "skipped": skipped, "out": out_path}
