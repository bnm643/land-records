#!/usr/bin/env python3
"""New Mexico Office of the State Engineer WATERS extracts.

Public ArcGIS REST services, no key:

  Points of diversion (wells, surface declarations, and surface permits)
    https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services/Points_of_Diversion/FeatureServer/0
    About 281,000 points extracted from WATERS. Groundwater points with a
    published well depth are also written to the well layer.

  Declared underground water basins
    https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services/OSE_declared_gw_basin_dissolve/FeatureServer/0
    Basin codes match the POD basin field.

A statewide place-of-use polygon service was not on the public OSE endpoints.
District 1 publishes a local place-of-use service; that is not statewide and
is not collected. Mailing addresses, contact names, phones, and emails are
not requested.

  python3 scripts/etl/fetch_nm_water.py --areas-only
  python3 scripts/etl/fetch_nm_water.py
  python3 scripts/etl/fetch_nm_water.py --indexes
  bash scripts/etl/build_nm_tiles.sh

Owner names are own_fname plus own_lname, as published on the GIS layer.
"""

from __future__ import annotations

import argparse
import json
import os

from arcgis_resume import bounds_of, features_by_ids, object_ids, pull_layer, simplify_geometry
from state_fields import clean, nm_pod, nm_well, record_id
from water_indexes import write_from_geojsonl

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "nm")
PUBLIC = os.path.join(ROOT, "public", "data")
HOST = "https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services"
POD = f"{HOST}/Points_of_Diversion/FeatureServer/0"
BASINS = f"{HOST}/OSE_declared_gw_basin_dissolve/FeatureServer/0"

POD_FIELDS = (
    "FID,pod_basin,pod_nbr,pod_suffix,pod_file,basin,nbr,suffix,county,pod_status,status,"
    "use_,total_div,ditch_name,depth_well,depth_wate,static_lev,own_fname,own_lname,"
    "grnd_wtr_s,well_tag,db_file"
)


def write_areas() -> list:
    ids = object_ids(BASINS)
    features = features_by_ids(BASINS, ids, "BASIN,BASIN_DESC,DIST_NBR")
    areas = []
    collection = []
    for feature in features:
        raw = feature.get("properties") or {}
        code = clean(raw.get("BASIN"))
        if not code:
            continue
        name = clean(raw.get("BASIN_DESC")) or code
        row = {"id": code, "name": name, "b": code}
        bounds = bounds_of(feature.get("geometry"), 0)
        if bounds:
            row["bounds"] = bounds
        areas.append(row)
        collection.append({
            "type": "Feature",
            "properties": {"b": code, "name": name},
            "geometry": simplify_geometry(feature.get("geometry")),
        })
    areas.sort(key=lambda row: row["name"])
    os.makedirs(PUBLIC, exist_ok=True)
    with open(os.path.join(PUBLIC, "nm-areas.json"), "w", encoding="utf-8") as fh:
        json.dump({"fetched": "source", "areas": areas}, fh, indent=2)
        fh.write("\n")
    with open(os.path.join(PUBLIC, "nm-basins.geojson"), "w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "features": collection}, fh)
        fh.write("\n")
    print(f"Wrote {len(areas)} New Mexico declared underground water basins")
    return areas


def _map(fn):
    def convert(feature):
        raw = feature.get("properties") or {}
        props = fn(raw)
        gid = clean(raw.get("FID") or raw.get("OBJECTID")) or record_id(raw, "pod_file", "well_tag")
        if gid:
            props["gid"] = gid
        if not props:
            return None
        return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}
    return convert


def main() -> None:
    parser = argparse.ArgumentParser(description="Download New Mexico OSE water records")
    parser.add_argument("--areas-only", action="store_true")
    parser.add_argument("--indexes", action="store_true")
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()
    if args.areas_only:
        write_areas()
        return
    if not args.indexes:
        write_areas()
        common = dict(limit=args.limit, refresh_ids=args.refresh_ids)
        pull_layer(
            POD, os.path.join(WORK, "pods"), os.path.join(WORK, "nm-pods.geojsonl"),
            POD_FIELDS, lambda props: record_id(props, "FID", "pod_file"),
            map_feature=_map(nm_pod), **common,
        )
        pull_layer(
            POD, os.path.join(WORK, "wells"), os.path.join(WORK, "nm-wells.geojsonl"),
            POD_FIELDS, lambda props: record_id(props, "FID", "pod_file", "well_tag"),
            where="depth_well>0", map_feature=_map(nm_well), **common,
        )
    for name, kind in (("nm-pods.geojsonl", "pods"), ("nm-wells.geojsonl", "wells")):
        path = os.path.join(WORK, name)
        if os.path.exists(path):
            print(kind, write_from_geojsonl(path, "NM", kind, ROOT))


if __name__ == "__main__":
    main()
