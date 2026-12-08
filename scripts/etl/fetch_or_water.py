#!/usr/bin/env python3
"""Oregon Water Resources Department extracts.

Public services, no key:

  Points of diversion and places of use
    https://gis.wrd.state.or.us/server/rest/services/dynamic/Water_Rights_Query_Including_Muni_WGS84/FeatureServer
    Layer 0 is points (about 200,800). Layer 1 is places of use (about 111,500).
    The smaller by-type and by-source services are subsets and are not used.

  Well reports
    https://gis.wrd.state.or.us/server/rest/services/dynamic/Well_Reports_Query_WGS84/FeatureServer/0
    About 598,000 log locations. Street addresses and driller names are not copied.

  Administrative basins
    https://gis.wrd.state.or.us/server/rest/services/adm/Administrative_Boundaries_WGS84/FeatureServer/2
    18 basins. Water-right layers do not carry a basin number, so each feature
    is tagged with the basin that contains it.

Counts queried 2026-12-08.

  python3 scripts/etl/fetch_or_water.py --areas-only
  python3 scripts/etl/fetch_or_water.py
  python3 scripts/etl/fetch_or_water.py --indexes
  bash scripts/etl/build_or_tiles.sh

Owner names are name_company, or name_first plus name_last. Well-site streets,
driller names, and technician initials are not copied.
"""

from __future__ import annotations

import argparse
import json
import os

from arcgis_resume import bounds_of, features_by_ids, object_ids, pull_layer, simplify_geometry
from basin_join import BasinIndex
from state_fields import clean, or_pod, or_pou, or_well, record_id
from water_indexes import write_from_geojsonl

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "or")
PUBLIC = os.path.join(ROOT, "public", "data")
HOST = "https://gis.wrd.state.or.us/server/rest/services"
RIGHTS = f"{HOST}/dynamic/Water_Rights_Query_Including_Muni_WGS84/FeatureServer"
POD = f"{RIGHTS}/0"
POU = f"{RIGHTS}/1"
WELLS = f"{HOST}/dynamic/Well_Reports_Query_WGS84/FeatureServer/0"
BASINS = f"{HOST}/adm/Administrative_Boundaries_WGS84/FeatureServer/2"

POD_FIELDS = (
    "OBJECTID,snp_id,pod_location_id,pod_use_id,wris_link,name_last,name_first,name_company,"
    "priority_date,rate_cfs,max_rate_cfs,acre_feet,max_rate_acre_feet,source,stream_name,"
    "use_code_description,wr_type,cert_nbr,permit_char,permit_nbr,app_char,app_nbr"
)
POU_FIELDS = (
    "OBJECTID,snp_id,pou_use_id,wris_link,name_last,name_first,name_company,priority_date,"
    "use_code_description,wr_type,wris_acres,cert_nbr,permit_char,permit_nbr,app_char,app_nbr"
)
WELL_FIELDS = (
    "OBJECTID,wl_id,owner_name,type_of_log,completed_depth,post_static_water_level,"
    "yield_gpm,primary_use,location_county,well_log_url"
)


def write_areas() -> list:
    ids = object_ids(BASINS)
    features = features_by_ids(BASINS, ids, "basin_nbr,basin_name,shortname")
    areas = []
    collection = []
    indexed = []
    for feature in features:
        raw = feature.get("properties") or {}
        number = raw.get("basin_nbr")
        try:
            code = int(number)
        except (TypeError, ValueError):
            continue
        name = clean(raw.get("basin_name")) or f"Basin {code}"
        row = {"id": str(code), "name": name, "b": code}
        bounds = bounds_of(feature.get("geometry"), 0)
        if bounds:
            row["bounds"] = bounds
        areas.append(row)
        indexed.append({"code": code, "geometry": feature.get("geometry")})
        collection.append({
            "type": "Feature",
            "properties": {"b": code, "name": name},
            "geometry": simplify_geometry(feature.get("geometry")),
        })
    areas.sort(key=lambda row: row["b"])
    os.makedirs(PUBLIC, exist_ok=True)
    with open(os.path.join(PUBLIC, "or-areas.json"), "w", encoding="utf-8") as fh:
        json.dump({"fetched": "source", "areas": areas}, fh, indent=2)
        fh.write("\n")
    with open(os.path.join(PUBLIC, "or-basins.geojson"), "w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "features": collection}, fh)
        fh.write("\n")
    print(f"Wrote {len(areas)} Oregon administrative basins")
    return indexed


def _map(fn, gid_keys, index: BasinIndex):
    def convert(feature):
        raw = feature.get("properties") or {}
        props = fn(raw)
        code = index.code_of(feature.get("geometry"))
        if code is not None:
            props["b"] = code
        gid = clean(raw.get("OBJECTID")) or record_id(raw, *gid_keys)
        if gid:
            props["gid"] = gid
        if not props:
            return None
        return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}
    return convert


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Oregon water records")
    parser.add_argument("--areas-only", action="store_true")
    parser.add_argument("--indexes", action="store_true")
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()
    if args.areas_only:
        write_areas()
        return
    areas = BasinIndex([] if args.indexes else write_areas())
    if not args.indexes:
        pull_layer(
            POD, os.path.join(WORK, "pods"), os.path.join(WORK, "or-pods.geojsonl"),
            POD_FIELDS, lambda props: record_id(props, "OBJECTID", "snp_id", "pod_location_id"),
            limit=args.limit, refresh_ids=args.refresh_ids,
            map_feature=_map(or_pod, ("OBJECTID", "snp_id"), areas),
        )
        pull_layer(
            POU, os.path.join(WORK, "pou"), os.path.join(WORK, "or-pou.geojsonl"),
            POU_FIELDS, lambda props: record_id(props, "OBJECTID", "pou_use_id"),
            limit=args.limit, refresh_ids=args.refresh_ids,
            map_feature=_map(or_pou, ("OBJECTID",), areas),
        )
        pull_layer(
            WELLS, os.path.join(WORK, "wells"), os.path.join(WORK, "or-wells.geojsonl"),
            WELL_FIELDS, lambda props: record_id(props, "wl_id", "OBJECTID"),
            limit=args.limit, refresh_ids=args.refresh_ids,
            map_feature=_map(or_well, ("wl_id",), areas),
        )
    for name, kind in (("or-pods.geojsonl", "pods"), ("or-pou.geojsonl", "pou"), ("or-wells.geojsonl", "wells")):
        path = os.path.join(WORK, name)
        if os.path.exists(path):
            print(kind, write_from_geojsonl(path, "OR", kind, ROOT))


if __name__ == "__main__":
    main()
