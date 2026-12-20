#!/usr/bin/env python3
"""Arizona Department of Water Resources extracts.

Public services, no key.

  Wells 55 registry, about 241,800
    https://services.arcgis.com/C34zQ7veRS0V1t04/ArcGIS/rest/services/Well_Registry_2024/FeatureServer/0
    Owner mailing address, city, ZIP, and driller license are not requested.

  Surface-water filing points of diversion, about 99,800
    https://services.arcgis.com/C34zQ7veRS0V1t04/ArcGIS/rest/services/Filing_POD/FeatureServer/0
    Programs 33, 36, 38, 3R, 4A, BB, and related filing types. Applicant
    mailing address fields are not requested.

  Statements of claimant, points of diversion, about 108,200
    https://services.arcgis.com/C34zQ7veRS0V1t04/ArcGIS/rest/services/Statement_of_Claimant/FeatureServer/0
    SEQ=POD. The published FILE_NO is stored as 39-{number} when the prefix is absent.

  Filing places of use, about 132,600, and SOC places of use
    https://services.arcgis.com/C34zQ7veRS0V1t04/ArcGIS/rest/services/FilingPOU/FeatureServer/0
    ADWR publishes these as cadastral points. Statewide place-of-use polygons
    are not on the public services. The points are written for search; they
    are not drawn as place-of-use polygons.

  Groundwater basins, 52
    https://azwatermaps.azwater.gov/arcgis/rest/services/Groundwater_Basin_2025/FeatureServer/0

  Active Management Areas and Irrigation Non-Expansion Areas, 11
    https://azwatermaps.azwater.gov/arcgis/rest/services/General/AMA_and_INA_2024/FeatureServer/0

  python3 scripts/etl/fetch_az_water.py --areas-only
  python3 scripts/etl/fetch_az_water.py
  bash scripts/etl/build_az_tiles.sh
"""

from __future__ import annotations

import argparse
import json
import os

from arcgis_resume import bounds_of, features_by_ids, object_ids, pull_layer, simplify_geometry
from state_fields import az_pod, az_pou, az_well, clean, record_id
from water_indexes import write_from_geojsonl

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "az")
PUBLIC = os.path.join(ROOT, "public", "data")
AGOL = "https://services.arcgis.com/C34zQ7veRS0V1t04/ArcGIS/rest/services"
MAPS = "https://azwatermaps.azwater.gov/arcgis/rest/services"
WELLS = f"{AGOL}/Well_Registry_2024/FeatureServer/0"
POD = f"{AGOL}/Filing_POD/FeatureServer/0"
POU = f"{AGOL}/FilingPOU/FeatureServer/0"
SOC = f"{AGOL}/Statement_of_Claimant/FeatureServer/0"
BASINS = f"{MAPS}/Groundwater_Basin_2025/FeatureServer/0"
AMA = f"{MAPS}/General/AMA_and_INA_2024/FeatureServer/0"

WELL_FIELDS = (
    "OBJECTID,PROGRAM,REGISTRY_ID,OWNER_NAME,WELLTYPE,WELL_TYPE_GROUP,APPROVED,"
    "INSTALLED,WELL_DEPTH,WATER_LEVEL,PUMPRATE,TESTEDRATE,WELL_CANCELLED,COUNTY,"
    "BASIN_NAME,AMA,WATER_USE,SITE_USE,APPLICATION_DATE"
)
POD_FIELDS = (
    "OBJECTID,PROGRAM,APPNO,FILENO,CERTNO,PERMITNO,POU_POD,STATUS,WATERSOURCE,"
    "FILE_DATE,USESTAT,APPNAME,H20_AMT_1,H20_UNITS_1,USE_FOR_1,WS_DESCR,PRIOR_DT"
)
SOC_FIELDS = "OBJECTID,SOC_ID,FILE_NO,FILE_DATE,STATUS,SEQ,WATERSHED,SUBWATERSHED"


def title_name(value: str) -> str:
    text = clean(value)
    if not text.isupper():
        return text
    titled = text.title()
    return titled.replace(" Ama", " AMA").replace(" Ina", " INA")


def write_areas() -> dict[str, str]:
    ids = object_ids(BASINS)
    features = features_by_ids(BASINS, ids, "BASIN_NAME,NAME_ABBR,BASIN_NAME_GWSI")
    areas = []
    collection = []
    lookup: dict[str, str] = {}
    for feature in features:
        raw = feature.get("properties") or {}
        code = clean(raw.get("NAME_ABBR"))
        name = title_name(raw.get("BASIN_NAME")) or code
        if not code:
            continue
        lookup[clean(raw.get("BASIN_NAME")).upper()] = code
        gwsi = clean(raw.get("BASIN_NAME_GWSI")).upper()
        if gwsi:
            lookup[gwsi] = code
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
    with open(os.path.join(PUBLIC, "az-areas.json"), "w", encoding="utf-8") as fh:
        json.dump({"fetched": "source", "areas": areas}, fh, indent=2)
        fh.write("\n")
    with open(os.path.join(PUBLIC, "az-basins.geojson"), "w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "features": collection}, fh)
        fh.write("\n")

    ama_ids = object_ids(AMA)
    ama_features = features_by_ids(AMA, ama_ids, "BASIN_NAME,NAME_ABBR,BASIN_NAME_GWSI")
    ama_collection = []
    for feature in ama_features:
        raw = feature.get("properties") or {}
        code = clean(raw.get("NAME_ABBR"))
        name = title_name(raw.get("BASIN_NAME")) or code
        if not code:
            continue
        ama_collection.append({
            "type": "Feature",
            "properties": {"b": code, "name": name},
            "geometry": simplify_geometry(feature.get("geometry")),
        })
    with open(os.path.join(PUBLIC, "az-ama.geojson"), "w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "features": ama_collection}, fh)
        fh.write("\n")
    print(f"Wrote {len(areas)} Arizona groundwater basins and {len(ama_collection)} AMA/INA polygons")
    return lookup


def _map(fn, gid_keys, basins=None):
    def convert(feature):
        raw = feature.get("properties") or {}
        props = fn(raw, basins) if basins is not None else fn(raw)
        gid = clean(raw.get("OBJECTID")) or record_id(raw, *gid_keys)
        if gid:
            props["gid"] = gid
        if not props:
            return None
        if not feature.get("geometry"):
            return None
        return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}
    return convert


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Arizona water records")
    parser.add_argument("--areas-only", action="store_true")
    parser.add_argument("--indexes", action="store_true")
    parser.add_argument("--only", choices=["pods", "pou", "wells", "soc"])
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()
    basins = {}
    if args.areas_only:
        write_areas()
        return
    only = args.only
    if not args.indexes:
        basins = write_areas()
        if only in (None, "pods"):
            pull_layer(
                POD, os.path.join(WORK, "pods"), os.path.join(WORK, "az-pods.geojsonl"),
                POD_FIELDS, lambda props: record_id(props, "FILENO", "OBJECTID"),
                limit=args.limit, refresh_ids=args.refresh_ids,
                map_feature=_map(az_pod, ("FILENO", "OBJECTID")),
            )
        if only in (None, "soc"):
            pull_layer(
                SOC, os.path.join(WORK, "soc"), os.path.join(WORK, "az-soc.geojsonl"),
                SOC_FIELDS, lambda props: record_id(props, "FILE_NO", "SEQ", "OBJECTID"),
                where="SEQ='POD'",
                limit=args.limit, refresh_ids=args.refresh_ids,
                map_feature=_map(az_pod, ("FILE_NO", "OBJECTID")),
            )
        if only in (None, "pou"):
            pull_layer(
                POU, os.path.join(WORK, "pou"), os.path.join(WORK, "az-pou.geojsonl"),
                POD_FIELDS, lambda props: record_id(props, "FILENO", "OBJECTID"),
                limit=args.limit, refresh_ids=args.refresh_ids,
                map_feature=_map(az_pou, ("FILENO", "OBJECTID")),
            )
        if only in (None, "wells"):
            pull_layer(
                WELLS, os.path.join(WORK, "wells"), os.path.join(WORK, "az-wells.geojsonl"),
                WELL_FIELDS, lambda props: record_id(props, "REGISTRY_ID", "OBJECTID"),
                limit=args.limit, refresh_ids=args.refresh_ids,
                map_feature=_map(az_well, ("REGISTRY_ID",), basins),
            )
    pods = os.path.join(WORK, "az-pods.geojsonl")
    soc = os.path.join(WORK, "az-soc.geojsonl")
    merged = os.path.join(WORK, "az-pods-all.geojsonl")
    if os.path.exists(pods) or os.path.exists(soc):
        with open(merged, "w", encoding="utf-8") as out:
            for path in (pods, soc):
                if not os.path.exists(path):
                    continue
                with open(path, encoding="utf-8") as fh:
                    for line in fh:
                        out.write(line)
        print("pods", write_from_geojsonl(merged, "AZ", "pods", ROOT))
    pou = os.path.join(WORK, "az-pou.geojsonl")
    if os.path.exists(pou):
        print("pou", write_from_geojsonl(pou, "AZ", "pou", ROOT))
    wells = os.path.join(WORK, "az-wells.geojsonl")
    if os.path.exists(wells):
        print("wells", write_from_geojsonl(wells, "AZ", "wells", ROOT))


if __name__ == "__main__":
    main()
