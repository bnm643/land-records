#!/usr/bin/env python3
"""Texas statewide parcels from the official TxGIO StratMap Land Parcels bulk zip.

  Collection: https://api.tnris.org/api/v1/collections/1d33dafb-6e9c-40ac-887d-f4577909ed9b
  Statewide:  https://data.geographic.texas.gov/1d33dafb-6e9c-40ac-887d-f4577909ed9b/resources/stratmap26-landparcels_48_lp.zip

The 2026 StratMap release covers 253 of 254 counties (Donley is absent).
The statewide zip is a File Geodatabase plus shapefile. This script prefers
the geodatabase, selects only owner name, parcel id, county, FIPS, acreage,
and OBJECTID, and writes the shared parcel schema: o, pid, cty, ac, src, gid.

Mailing addresses, situs lines, phones, emails, care-of names, and assessed
values stay in the source zip and are not written.

  python3 scripts/etl/fetch_tx_parcels.py
  python3 scripts/etl/fetch_tx_parcels.py --zip /path/to/stratmap26-landparcels_48_lp.zip
  bash scripts/etl/build_tx_parcel_tiles.sh
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import urllib.request
import zipfile

from state_fields import tx_parcel

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "tx", "parcels")
OUT = os.path.join(WORK, "tx-parcels.geojsonl")
COLLECTION = "https://api.tnris.org/api/v1/collections/1d33dafb-6e9c-40ac-887d-f4577909ed9b"
STATEWIDE_ZIP = (
    "https://data.geographic.texas.gov/1d33dafb-6e9c-40ac-887d-f4577909ed9b/"
    "resources/stratmap26-landparcels_48_lp.zip"
)
USER_AGENT = "Mozilla/5.0 (compatible; OpenLandRecords/1.0; +https://openlandrecords.org)"
KEEP_FIELDS = (
    "OBJECTID", "Prop_ID", "GEO_ID", "OWNER_NAME",
    "LEGAL_AREA", "LGL_AREA_UNIT", "GIS_AREA", "GIS_AREA_UNIT",
    "COUNTY", "FIPS",
)
GDAL_IMAGE = "ghcr.io/osgeo/gdal:ubuntu-small-latest"


def download(url: str, dest: str) -> None:
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + ".part"
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=120) as response, open(tmp, "wb") as handle:
        shutil.copyfileobj(response, handle, length=1024 * 1024)
    os.replace(tmp, dest)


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
        return sorted(shp)[0]
    raise SystemExit(f"no .gdb or .shp under {extract_dir}")


def ogr2ogr_bin() -> list[str]:
    if shutil.which("ogr2ogr"):
        return ["ogr2ogr"]
    if shutil.which("docker"):
        return [
            "docker", "run", "--rm",
            "-u", f"{os.getuid()}:{os.getgid()}",
            "-v", f"{WORK}:{WORK}",
            "-v", f"{os.path.dirname(WORK)}:{os.path.dirname(WORK)}",
            GDAL_IMAGE,
            "ogr2ogr",
        ]
    raise SystemExit("ogr2ogr or docker with GDAL is required")


def layer_name(source: str) -> str:
    if source.lower().endswith(".gdb"):
        return "stratmap_2026_land_parcels_48"
    return os.path.splitext(os.path.basename(source))[0]


def convert_cmd(source: str, dest: str) -> list[str]:
    # OBJECTID is the FileGDB FID, so it has to be named in SQL.
    sql = (
        "SELECT OBJECTID, Prop_ID, GEO_ID, OWNER_NAME, LEGAL_AREA, LGL_AREA_UNIT, "
        "GIS_AREA, GIS_AREA_UNIT, COUNTY, FIPS FROM " + layer_name(source)
    )
    return ogr2ogr_bin() + [
        "-f", "GeoJSONSeq",
        dest,
        source,
        "-t_srs", "EPSG:4326",
        "-sql", sql,
        "-nlt", "PROMOTE_TO_MULTI",
        "-skipfailures",
    ]


def convert_to_geojsonl(source: str, dest: str) -> None:
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if os.path.exists(dest):
        os.remove(dest)
    cmd = convert_cmd(source, dest)
    print(" ".join(cmd), flush=True)
    subprocess.check_call(cmd)


def map_geojsonl(src: str, dest: str, limit: int | None = None) -> dict:
    stats = {
        "features": 0,
        "owners": 0,
        "counties": set(),
        "dropped": 0,
    }
    tmp = dest + ".tmp"
    with open(src, encoding="utf-8") as incoming, open(tmp, "w", encoding="utf-8") as outgoing:
        for line in incoming:
            if not line.strip():
                continue
            feature = json.loads(line)
            props = tx_parcel(feature.get("properties") or {})
            geometry = feature.get("geometry")
            if not geometry or not props.get("gid"):
                stats["dropped"] += 1
                continue
            outgoing.write(json.dumps(
                {"type": "Feature", "properties": props, "geometry": geometry},
                separators=(",", ":"),
            ))
            outgoing.write("\n")
            stats["features"] += 1
            if props.get("o"):
                stats["owners"] += 1
            if props.get("cty"):
                stats["counties"].add(props["cty"])
            if limit is not None and stats["features"] >= limit:
                break
    os.replace(tmp, dest)
    stats["counties"] = sorted(stats["counties"])
    stats["county_count"] = len(stats["counties"])
    stats["owner_fill_pct"] = (
        round(100.0 * stats["owners"] / stats["features"], 2) if stats["features"] else 0.0
    )
    return stats


def main() -> None:
    parser = argparse.ArgumentParser(description="Download and normalize TxGIO StratMap parcels")
    parser.add_argument("--zip", default="", help="Already-downloaded statewide zip")
    parser.add_argument("--skip-download", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--keep-raw", action="store_true")
    args = parser.parse_args()

    os.makedirs(WORK, exist_ok=True)
    zip_path = args.zip or os.path.join(WORK, "stratmap26-landparcels_48_lp.zip")
    extract_dir = os.path.join(WORK, "extract")
    raw_seq = os.path.join(WORK, "tx-parcels-raw.geojsonl")

    if not args.skip_download and not os.path.isfile(zip_path):
        print(f"downloading {STATEWIDE_ZIP}", flush=True)
        download(STATEWIDE_ZIP, zip_path)
    if not os.path.isfile(zip_path):
        raise SystemExit(f"missing {zip_path}")

    if not os.path.isdir(extract_dir) or not os.listdir(extract_dir):
        print(f"extracting {zip_path}", flush=True)
        os.makedirs(extract_dir, exist_ok=True)
        with zipfile.ZipFile(zip_path) as archive:
            archive.extractall(extract_dir)

    source = find_source(extract_dir)
    print(f"source {source}", flush=True)
    convert_to_geojsonl(source, raw_seq)
    stats = map_geojsonl(raw_seq, OUT, limit=args.limit)
    stats_path = os.path.join(WORK, "tx-parcels-stats.json")
    serializable = dict(stats)
    with open(stats_path, "w", encoding="utf-8") as handle:
        json.dump(serializable, handle, indent=2)
        handle.write("\n")
    print(json.dumps({k: stats[k] for k in ("features", "owners", "county_count", "owner_fill_pct", "dropped")}))
    if not args.keep_raw and os.path.isfile(raw_seq):
        os.remove(raw_seq)


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as err:
        sys.exit(err.returncode)
