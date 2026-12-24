#!/usr/bin/env python3
"""Shared helpers for official statewide parcel bulk downloads.

Converts a File Geodatabase or shapefile to GeoJSONSeq with ogr2ogr, then
maps each row onto the shared parcel schema. Intermediate unzipped sources
stay under the caller-supplied work directory so they can be deleted after
the PMTiles archive is verified.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import urllib.request
import zipfile

USER_AGENT = "Mozilla/5.0 (compatible; OpenLandRecords/1.0; +https://openlandrecords.org)"
GDAL_IMAGE = "ghcr.io/osgeo/gdal:ubuntu-small-latest"


def download(url: str, dest: str) -> None:
    os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
    tmp = dest + ".part"
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=180) as response, open(tmp, "wb") as handle:
        shutil.copyfileobj(response, handle, length=1024 * 1024)
    os.replace(tmp, dest)


def extract_zip(zip_path: str, extract_dir: str) -> None:
    os.makedirs(extract_dir, exist_ok=True)
    with zipfile.ZipFile(zip_path) as archive:
        archive.extractall(extract_dir)


def find_source(extract_dir: str) -> str:
    gdb = []
    shp = []
    for dirpath, dirnames, filenames in os.walk(extract_dir):
        for name in dirnames:
            if name.lower().endswith(".gdb"):
                gdb.append(os.path.join(dirpath, name))
        for name in filenames:
            if name.lower().endswith(".shp"):
                shp.append(os.path.join(dirpath, name))
    if gdb:
        return sorted(gdb)[0]
    if shp:
        preferred = [path for path in shp if "parcel" in os.path.basename(path).lower()]
        return sorted(preferred or shp)[0]
    raise SystemExit(f"no .gdb or .shp under {extract_dir}")


def ogr2ogr_bin(work: str) -> list[str]:
    if shutil.which("ogr2ogr"):
        return ["ogr2ogr"]
    if shutil.which("docker"):
        parent = os.path.dirname(os.path.abspath(work))
        return [
            "docker", "run", "--rm",
            "-u", f"{os.getuid()}:{os.getgid()}",
            "-v", f"{os.path.abspath(work)}:{os.path.abspath(work)}",
            "-v", f"{parent}:{parent}",
            GDAL_IMAGE,
            "ogr2ogr",
        ]
    raise SystemExit("ogr2ogr or docker with GDAL is required")


def list_layers(source: str, work: str) -> list[str]:
    if shutil.which("ogrinfo"):
        cmd = ["ogrinfo", "-so", "-q", source]
    elif shutil.which("docker"):
        parent = os.path.dirname(os.path.abspath(work))
        cmd = [
            "docker", "run", "--rm",
            "-u", f"{os.getuid()}:{os.getgid()}",
            "-v", f"{os.path.abspath(work)}:{os.path.abspath(work)}",
            "-v", f"{parent}:{parent}",
            "-v", f"{os.path.dirname(os.path.abspath(source))}:{os.path.dirname(os.path.abspath(source))}",
            GDAL_IMAGE,
            "ogrinfo", "-so", "-q", source,
        ]
    else:
        return []
    output = subprocess.check_output(cmd, text=True, stderr=subprocess.STDOUT)
    names = []
    for line in output.splitlines():
        line = line.strip()
        if not line:
            continue
        # "1: Parcels (Polygon)" or "Layer: Parcels"
        if line.lower().startswith("layer:"):
            names.append(line.split(":", 1)[1].strip().split(" (", 1)[0].strip())
            continue
        if ":" in line:
            rest = line.split(":", 1)[1].strip()
            names.append(rest.split(" (", 1)[0].strip())
    return [name for name in names if name]


def pick_layer(source: str, work: str, hints: tuple[str, ...] = ("parcel", "cadastr")) -> str | None:
    if not source.lower().endswith(".gdb"):
        return None
    layers = list_layers(source, work)
    if not layers:
        return None
    lowered = [(name, name.lower()) for name in layers]
    for hint in hints:
        for name, low in lowered:
            if hint in low:
                return name
    return layers[0]


def convert_to_geojsonl(
    source: str,
    dest: str,
    work: str,
    layer: str | None = None,
    select: str | None = None,
    sql: str | None = None,
) -> None:
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if os.path.exists(dest):
        os.remove(dest)
    cmd = ogr2ogr_bin(work) + [
        "-f", "GeoJSONSeq",
        dest,
        source,
        "-t_srs", "EPSG:4326",
        "-nlt", "PROMOTE_TO_MULTI",
        "-skipfailures",
        "-lco", "RS=NO",
    ]
    if sql:
        cmd.extend(["-sql", sql])
    elif select:
        cmd.extend(["-select", select])
    if layer and not sql:
        cmd.append(layer)
    print(" ".join(cmd), flush=True)
    subprocess.check_call(cmd)


def alias_props(props: dict, aliases: dict[str, tuple[str, ...]]) -> dict:
    """Copy the first matching source field onto the canonical name."""
    out = dict(props)
    lower = {str(key).lower(): key for key in props}
    for canonical, names in aliases.items():
        if out.get(canonical) not in (None, ""):
            continue
        for name in names:
            key = lower.get(name.lower())
            if key is not None and props.get(key) not in (None, ""):
                out[canonical] = props[key]
                break
    return out


def write_mapped(src: str, dest: str, mapper, limit: int | None = None) -> dict:
    stats = {"features": 0, "owners": 0, "acres": 0, "counties": set(), "dropped": 0}
    tmp = dest + ".tmp"
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(src, encoding="utf-8") as incoming, open(tmp, "w", encoding="utf-8") as outgoing:
        for line in incoming:
            if not line.strip():
                continue
            feature = json.loads(line)
            mapped = mapper(feature)
            if not mapped or not mapped.get("geometry") or not (mapped.get("properties") or {}).get("gid"):
                stats["dropped"] += 1
                continue
            props = mapped["properties"]
            outgoing.write(json.dumps(mapped, separators=(",", ":")))
            outgoing.write("\n")
            stats["features"] += 1
            if props.get("o"):
                stats["owners"] += 1
            if props.get("ac") is not None:
                stats["acres"] += 1
            if props.get("cty"):
                stats["counties"].add(props["cty"])
            if limit is not None and stats["features"] >= limit:
                break
    os.replace(tmp, dest)
    stats["counties"] = sorted(stats["counties"])
    stats["county_count"] = len(stats["counties"])
    stats["owner_fill_pct"] = round(100.0 * stats["owners"] / stats["features"], 2) if stats["features"] else 0.0
    return stats


def write_stats(path: str, stats: dict) -> None:
    serializable = dict(stats)
    if isinstance(serializable.get("counties"), set):
        serializable["counties"] = sorted(serializable["counties"])
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(serializable, handle, indent=2)
        handle.write("\n")
