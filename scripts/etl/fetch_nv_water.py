#!/usr/bin/env python3
"""Nevada Division of Water Resources extracts.

Public services, no key. The division says each layer is refreshed every
business day from the permit database. The GIS is not a substitute for the
permit file.

  Points of diversion, about 111,100
    https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Water_Rights_Points_of_Diversion/FeatureServer/0
    Current owner names are table 1 on that service (owner_type C or B).

  Places of use, about 37,400
    https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Water_Rights_Places_of_Use/FeatureServer/0

  Hydrographic basins, 256 polygons
    https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Basins_State_Engineer_Admin_Boundaries/FeatureServer/0

  Well driller reports, about 146,400
    https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Well_Driller_Reports/FeatureServer/0
    Owner addresses and contractor names and addresses are not copied.

County parcel GIS is not downloaded. The division's parcel service says NRS 250
forbids sharing it outside the department.

  python3 scripts/etl/fetch_nv_water.py --areas-only
  python3 scripts/etl/fetch_nv_water.py
  bash scripts/etl/build_nv_tiles.sh
"""

from __future__ import annotations

import argparse
import json
import os

from arcgis_resume import bounds_of, features_by_ids, object_ids, pull_layer, simplify_geometry
from state_fields import clean, nv_basin_code, nv_pod, nv_pou, nv_well, record_id, scrub_owner_text
from water_indexes import write_from_geojsonl

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "nv")
PUBLIC = os.path.join(ROOT, "public", "data")
HOST = "https://arcgis.water.nv.gov/arcgis/rest/services/NDWR"
POD = f"{HOST}/Water_Rights_Points_of_Diversion/FeatureServer/0"
OWNERS = f"{HOST}/Water_Rights_Points_of_Diversion/FeatureServer/1"
POU = f"{HOST}/Water_Rights_Places_of_Use/FeatureServer/0"
BASINS = f"{HOST}/Basins_State_Engineer_Admin_Boundaries/FeatureServer/0"
WELLS = f"{HOST}/Well_Driller_Reports/FeatureServer/0"

RIGHT_FIELDS = (
    "OBJECTID,app,app_status,mou,basin,county,source,source_desc,diversion_rate,"
    "pou_acre_total,priority_date,permit_record"
)
WELL_FIELDS = (
    "OBJECTID,WellLog,BasinID,SiteType,WorkType,ProposedUse,DepthDrilled,"
    "StaticWaterLevel,yield,OwnerCurrent,WellLogReport"
)


def write_areas() -> None:
    ids = object_ids(BASINS)
    features = features_by_ids(BASINS, ids, "BasinID,BasinName,SubAreaName")
    grouped: dict[int, dict] = {}
    collection = []
    for feature in features:
        raw = feature.get("properties") or {}
        code = nv_basin_code(raw.get("BasinID"))
        if not isinstance(code, int):
            continue
        name = clean(raw.get("BasinName")) or f"Basin {code}"
        row = grouped.setdefault(code, {"id": str(code), "name": name, "b": code})
        bounds = bounds_of(feature.get("geometry"), 0)
        if bounds:
            previous = row.get("bounds")
            if not previous:
                row["bounds"] = bounds
            else:
                row["bounds"] = [
                    [min(previous[0][0], bounds[0][0]), min(previous[0][1], bounds[0][1])],
                    [max(previous[1][0], bounds[1][0]), max(previous[1][1], bounds[1][1])],
                ]
        collection.append({
            "type": "Feature",
            "properties": {"b": code, "name": name},
            "geometry": simplify_geometry(feature.get("geometry")),
        })
    areas = sorted(grouped.values(), key=lambda row: row["b"])
    os.makedirs(PUBLIC, exist_ok=True)
    with open(os.path.join(PUBLIC, "nv-areas.json"), "w", encoding="utf-8") as fh:
        json.dump({"fetched": "source", "areas": areas}, fh, indent=2)
        fh.write("\n")
    with open(os.path.join(PUBLIC, "nv-basins.geojson"), "w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "features": collection}, fh)
        fh.write("\n")
    print(f"Wrote {len(areas)} Nevada hydrographic basins ({len(collection)} polygons)")


def load_owners(limit: int | None) -> dict[str, str]:
    ids = object_ids(OWNERS)
    if limit is not None:
        ids = ids[:limit]
    names: dict[str, list[str]] = {}
    for start in range(0, len(ids), 400):
        for feature in features_by_ids(OWNERS, ids[start:start + 400], "app,owner_name,owner_type"):
            raw = feature.get("properties") or {}
            kind = clean(raw.get("owner_type")).upper()
            if kind not in {"C", "B"}:
                continue
            app = clean(raw.get("app"))
            name = scrub_owner_text(clean(raw.get("owner_name")))
            if not app or not name:
                continue
            bucket = names.setdefault(app, [])
            if name not in bucket:
                bucket.append(name)
        print(f"owners {min(start + 400, len(ids))}/{len(ids)}", flush=True)
    return {app: "; ".join(bucket) for app, bucket in names.items()}


def _map(fn, owners, gid_keys):
    def convert(feature):
        raw = feature.get("properties") or {}
        props = fn(raw, owners.get(clean(raw.get("app")), "")) if owners is not None else fn(raw)
        gid = clean(raw.get("OBJECTID")) or record_id(raw, *gid_keys)
        if gid:
            props["gid"] = gid
        if not props:
            return None
        return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}
    return convert


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Nevada water records")
    parser.add_argument("--areas-only", action="store_true")
    parser.add_argument("--indexes", action="store_true")
    parser.add_argument("--only", choices=["pods", "pou", "wells"])
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()
    if args.areas_only:
        write_areas()
        return
    only = args.only
    if not args.indexes:
        owners = {}
        if only != "wells":
            write_areas()
            owners = load_owners(args.limit)
        if only in (None, "pods"):
            pull_layer(
            POD, os.path.join(WORK, "pods"), os.path.join(WORK, "nv-pods.geojsonl"),
            RIGHT_FIELDS, lambda props: record_id(props, "app", "OBJECTID"),
            limit=args.limit, refresh_ids=args.refresh_ids,
            map_feature=_map(nv_pod, owners, ("app", "OBJECTID")),
        )
        if only in (None, "pou"):
            pull_layer(
            POU, os.path.join(WORK, "pou"), os.path.join(WORK, "nv-pou.geojsonl"),
            RIGHT_FIELDS, lambda props: record_id(props, "app", "OBJECTID"),
            limit=args.limit, refresh_ids=args.refresh_ids,
            map_feature=_map(nv_pou, owners, ("app", "OBJECTID")),
        )
        if only in (None, "wells"):
            pull_layer(
            WELLS, os.path.join(WORK, "wells"), os.path.join(WORK, "nv-wells.geojsonl"),
            WELL_FIELDS, lambda props: record_id(props, "WellLog", "OBJECTID"),
            limit=args.limit, refresh_ids=args.refresh_ids,
            map_feature=_map(lambda props, _owners="": nv_well(props), None, ("WellLog",)),
        )
    for name, kind in (("nv-pods.geojsonl", "pods"), ("nv-pou.geojsonl", "pou"), ("nv-wells.geojsonl", "wells")):
        path = os.path.join(WORK, name)
        if os.path.exists(path):
            print(kind, write_from_geojsonl(path, "NV", kind, ROOT))


if __name__ == "__main__":
    main()
