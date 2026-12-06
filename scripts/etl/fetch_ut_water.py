#!/usr/bin/env python3
"""Utah Division of Water Rights extracts.

Public services, no key. Published by the Division on ArcGIS Online
(owner Water_Rights):

  Points of diversion
    https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Points_of_Diversion/FeatureServer/0
    Each feature's WebLink opens https://www.waterrights.utah.gov/search/?q={WRNUM}

  Places of use
    https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Place_of_Use_Irrigation/FeatureServer/0
    Irrigation polygons. A statewide polygon for every other use is not on this service.

  Well logs
    https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Well_Logs/FeatureServer/0
    https://waterrights.utah.gov/wellinfo/welldrilling/wlbrowse.asp?WIN={WIN}

  Water right areas
    https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Water_Right_Areas/FeatureServer/0

Counts queried 2026-12-06, and the size a full run should land near:

  415,370 diversion points. GeoJSONL about 100–140 MB. PMTiles about 50–90 MB. 30–60 minutes.
  67,292 irrigation places of use. GeoJSONL about 80–200 MB. PMTiles about 25–70 MB. 40–90 minutes.
  96,122 well logs. GeoJSONL about 20–35 MB. PMTiles about 12–25 MB. 15–30 minutes.
  51 areas. A few hundred KB. Under a minute.

Downloads page by object id and resume from data/etl-work/ut/. Re-running
skips record ids already written. Pass --refresh-ids after the Division's
nightly rebuild so new object ids are collected; already written record ids
are still skipped.

  python3 scripts/etl/fetch_ut_water.py --areas-only
  python3 scripts/etl/fetch_ut_water.py
  python3 scripts/etl/fetch_ut_water.py --indexes
  bash scripts/etl/build_ut_tiles.sh

Phone numbers are not copied. Owner is the Division OWNER field.
"""

from __future__ import annotations

import argparse
import json
import os

from arcgis_resume import bounds_of, features_by_ids, object_ids, pull_layer, simplify_geometry
from state_fields import clean, record_id, ut_pod, ut_pou, ut_well
from water_indexes import write_from_geojsonl

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "ut")
PUBLIC = os.path.join(ROOT, "public", "data")
ORG = "https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services"
POD = f"{ORG}/Utah_Points_of_Diversion/FeatureServer/0"
POU = f"{ORG}/Utah_Place_of_Use_Irrigation/FeatureServer/0"
WELLS = f"{ORG}/Utah_Well_Logs/FeatureServer/0"
AREAS = f"{ORG}/Utah_Water_Right_Areas/FeatureServer/0"


def _map(fn, gid_keys):
    def convert(feature):
        props = fn(feature.get("properties") or {})
        gid = record_id(feature.get("properties") or {}, *gid_keys)
        if gid:
            props["gid"] = gid
        if not props:
            return None
        return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}
    return convert


def write_areas() -> None:
    ids = object_ids(AREAS)
    features = features_by_ids(
        AREAS,
        ids,
        "AREA_CODE,REGIONAL_O,Office",
    )
    areas = []
    collection = []
    for feature in features:
        raw = feature.get("properties") or {}
        code = clean(raw.get("AREA_CODE"))
        if not code:
            continue
        name = clean(raw.get("Office")) or clean(raw.get("REGIONAL_O")) or f"Area {code}"
        row = {"id": code, "name": name}
        if code.isdigit():
            row["b"] = int(code)
            row["id"] = str(int(code))
        bounds = bounds_of(feature.get("geometry"), 0)
        if bounds:
            row["bounds"] = bounds
        areas.append(row)
        collection.append({
            "type": "Feature",
            "properties": {"b": row.get("b", row["id"]), "name": name},
            "geometry": simplify_geometry(feature.get("geometry")),
        })
    areas.sort(key=lambda row: (row.get("b") is None, row.get("b", 0), row["id"]))
    os.makedirs(PUBLIC, exist_ok=True)
    with open(os.path.join(PUBLIC, "ut-areas.json"), "w", encoding="utf-8") as fh:
        json.dump({"fetched": "source", "areas": areas}, fh, indent=2)
        fh.write("\n")
    with open(os.path.join(PUBLIC, "ut-areas.geojson"), "w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "features": collection}, fh)
        fh.write("\n")
    print(f"Wrote {len(areas)} Utah water-right areas")


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Utah water rights")
    parser.add_argument("--areas-only", action="store_true")
    parser.add_argument("--indexes", action="store_true", help="Rebuild search and link files from GeoJSONL")
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--limit", type=int, default=None, help="Stop after this many source ids (smoke test)")
    args = parser.parse_args()
    if args.areas_only:
        write_areas()
        return
    if not args.indexes:
        pull_layer(
            POD,
            os.path.join(WORK, "pods"),
            os.path.join(WORK, "ut-pods.geojsonl"),
            "WRNUM,STATUS,SOURCE,TYPE,USES,PRIORITY,CFS,ACFT,WIN,OWNER,WebLink,LOCATION",
            lambda props: record_id(props, "WRNUM", "LOCATION", "TYPE", "SOURCE", "WIN"),
            limit=args.limit,
            refresh_ids=args.refresh_ids,
            map_feature=_map(ut_pod, ("WRNUM", "LOCATION", "TYPE", "WIN")),
        )
        pull_layer(
            POU,
            os.path.join(WORK, "pou"),
            os.path.join(WORK, "ut-pou.geojsonl"),
            "WRNUMS,POLYGON_ACRES,DOCUMENT_ACRES,ACRES,SOURCE,recordID,RECORD_ID,POU_TYPE",
            lambda props: record_id(props, "recordID", "RECORD_ID", "WRNUMS"),
            limit=args.limit,
            refresh_ids=args.refresh_ids,
            map_feature=_map(ut_pou, ("recordID", "RECORD_ID")),
        )
        pull_layer(
            WELLS,
            os.path.join(WORK, "wells"),
            os.path.join(WORK, "ut-wells.geojsonl"),
            "WIN,WRCHEX,LINK,Log_Type,Owner",
            lambda props: record_id(props, "WIN"),
            limit=args.limit,
            refresh_ids=args.refresh_ids,
            map_feature=_map(ut_well, ("WIN",)),
        )
        write_areas()
    for name, kind in (("ut-pods.geojsonl", "pods"), ("ut-pou.geojsonl", "pou"), ("ut-wells.geojsonl", "wells")):
        path = os.path.join(WORK, name)
        if os.path.exists(path):
            print(kind, write_from_geojsonl(path, "UT", kind, ROOT))


if __name__ == "__main__":
    main()
