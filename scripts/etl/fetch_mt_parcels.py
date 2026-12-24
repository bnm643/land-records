#!/usr/bin/env python3
"""Montana Cadastral statewide parcels, including owner names.

Official bulk File Geodatabase (preferred):
  https://ftpgeoinfo.msl.mt.gov/Data/Spatial/MSDI/Cadastral/Parcels/Statewide/MTParcels_GDB.zip
  https://msl.mt.gov/geoinfo/msdi/cadastral/

FeatureServer fallback:
  https://gis.dnrc.mt.gov/arcgis/rest/services/DNRALL/Cadastral/FeatureServer/0

OwnerName is the Department of Revenue / county owner, shown as published.
Mailing address, city, and ZIP are not copied. The record link is
PropertyCardLink, which opens the state cadastral property card
(https://svc.mt.gov/msl/cadastral/?page=PropertyDetails&geocode=...).
County names are the service's CountyCode domain, or CountyName on the GDB.

921,439 parcels on 2026-12-24.

  python3 scripts/etl/fetch_mt_parcels.py
  python3 scripts/etl/fetch_mt_parcels.py --source arcgis
  bash scripts/etl/build_mt_parcel_tiles.sh
"""

from __future__ import annotations

import argparse
import os
import shutil

from arcgis_resume import pull_layer
from parcel_bulk import (
    alias_props,
    convert_to_geojsonl,
    download,
    extract_zip,
    find_source,
    pick_layer,
    write_mapped,
    write_stats,
)
from state_fields import mt_parcel, record_id

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "mt", "parcels")
PARCELS = "https://gis.dnrc.mt.gov/arcgis/rest/services/DNRALL/Cadastral/FeatureServer/0"
GDB_ZIP = "https://ftpgeoinfo.msl.mt.gov/Data/Spatial/MSDI/Cadastral/Parcels/Statewide/MTParcels_GDB.zip"
ALIASES = {
    "OBJECTID": ("OBJECTID", "ObjectID", "FID"),
    "PARCELID": ("PARCELID", "ParcelID", "ParcelId", "PARCEL_ID"),
    "Geocode": ("Geocode", "GEOCODE", "ParcelID", "PARCELID"),
    "COUNTYCD": ("COUNTYCD", "CountyCD", "CountyCode", "COUNTYCODE"),
    "CountyName": ("CountyName", "COUNTYNAME", "County", "COUNTY"),
    "TotalAcres": ("TotalAcres", "TOTALACRES", "GISAcres", "GISACRES", "Acres"),
    "OwnerName": ("OwnerName", "OWNERNAME", "Owner", "OWNER"),
    "PropertyCardLink": ("PropertyCardLink", "PROPERTYCARDLINK", "PropertyCard"),
}


def convert(feature):
    raw = alias_props(feature.get("properties") or {}, ALIASES)
    props = mt_parcel(raw)
    if not props.get("gid"):
        gid = raw.get("OBJECTID")
        if gid not in (None, ""):
            props["gid"] = str(gid)
    if not props.get("gid"):
        return None
    geometry = feature.get("geometry")
    if not geometry:
        return None
    return {"type": "Feature", "properties": props, "geometry": geometry}


def fetch_gdb(zip_path: str, skip_download: bool, keep_raw: bool, limit: int | None) -> dict:
    os.makedirs(WORK, exist_ok=True)
    extract_dir = os.path.join(WORK, "extract")
    raw_seq = os.path.join(WORK, "mt-parcels-raw.geojsonl")
    out = os.path.join(WORK, "mt-parcels.geojsonl")
    if not skip_download and not os.path.isfile(zip_path):
        print(f"downloading {GDB_ZIP}", flush=True)
        download(GDB_ZIP, zip_path)
    if not os.path.isfile(zip_path):
        raise SystemExit(f"missing {zip_path}")
    if os.path.isdir(extract_dir):
        shutil.rmtree(extract_dir)
    print(f"extracting {zip_path}", flush=True)
    extract_zip(zip_path, extract_dir)
    source = find_source(extract_dir)
    layer = pick_layer(source, WORK)
    print(f"source {source} layer {layer}", flush=True)
    convert_to_geojsonl(
        source, raw_seq, WORK, layer=layer,
        sql="SELECT OBJECTID, PARCELID, COUNTYCD, CountyName, TotalAcres, GISAcres, OwnerName FROM OwnerParcel",
    )
    stats = write_mapped(raw_seq, out, convert, limit=limit)
    write_stats(os.path.join(WORK, "mt-parcels-stats.json"), stats)
    print({k: stats[k] for k in ("features", "owners", "county_count", "owner_fill_pct", "dropped")})
    if not keep_raw:
        if os.path.isfile(raw_seq):
            os.remove(raw_seq)
        if os.path.isdir(extract_dir):
            shutil.rmtree(extract_dir)
    return stats


def fetch_arcgis(limit: int | None, refresh_ids: bool) -> None:
    pull_layer(
        PARCELS,
        WORK,
        os.path.join(WORK, "mt-parcels.geojsonl"),
        "PARCELID,Geocode,COUNTYCD,TotalAcres,OwnerName,PropertyCardLink",
        lambda props: record_id(props, "PARCELID", "Geocode"),
        limit=limit,
        refresh_ids=refresh_ids,
        map_feature=convert,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Montana cadastral parcels")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--source", choices=("gdb", "arcgis"), default="gdb")
    parser.add_argument("--zip", default="", help="Already-downloaded MTParcels_GDB.zip")
    parser.add_argument("--skip-download", action="store_true")
    parser.add_argument("--keep-raw", action="store_true")
    args = parser.parse_args()
    if args.source == "arcgis":
        fetch_arcgis(args.limit, args.refresh_ids)
        return
    zip_path = args.zip or os.path.join(WORK, "MTParcels_GDB.zip")
    fetch_gdb(zip_path, args.skip_download, args.keep_raw, args.limit)


if __name__ == "__main__":
    main()
