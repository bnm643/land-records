#!/usr/bin/env python3
"""Washington Department of Ecology water-right and well extracts.

Public services, no key:

  Surface points of diversion
    https://gis.ecology.wa.gov/serverext/rest/services/Authoritative/WR/MapServer/1
    About 36,500 NHD-snapped surface diversions with document number, quantity,
    and the published party name. Mailing lines are on the layer and are not requested.

  Places of use
    https://gis.ecology.wa.gov/serverext/rest/services/WR/Water_Resources_Map_Service/MapServer/197
    About 162,000 active joined place-of-use polygons.

  Well reports
    https://gis.ecology.wa.gov/serverext/rest/services/WR/Well_Construction_Web_Map_Service/MapServer/16
    About 1,187,000 well reports. Street address, parcel number, and driller
    license are not copied.

  WRIA boundaries
    https://gis.ecology.wa.gov/serverext/rest/services/Authoritative/ECY/MapServer/11
    62 Water Resource Inventory Areas.

Groundwater device-point layers on the public Water Resources map publish a
location id and no water-right document fields. Those points are not used as
the diversion layer. Counts queried 2026-12-20.

  python3 scripts/etl/fetch_wa_water.py --areas-only
  python3 scripts/etl/fetch_wa_water.py
  python3 scripts/etl/fetch_wa_water.py --indexes
  bash scripts/etl/build_wa_tiles.sh
"""

from __future__ import annotations

import argparse
import json
import os

from arcgis_resume import bounds_of, features_by_ids, object_ids, pull_layer, simplify_geometry
from basin_join import BasinIndex
from state_fields import clean, record_id, wa_pod, wa_pou, wa_well
from water_indexes import write_from_geojsonl

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "wa")
PUBLIC = os.path.join(ROOT, "public", "data")
POD = "https://gis.ecology.wa.gov/serverext/rest/services/Authoritative/WR/MapServer/1"
POU = "https://gis.ecology.wa.gov/serverext/rest/services/WR/Water_Resources_Map_Service/MapServer/197"
WELLS = "https://gis.ecology.wa.gov/serverext/rest/services/WR/Well_Construction_Web_Map_Service/MapServer/16"
WRIA = "https://gis.ecology.wa.gov/serverext/rest/services/Authoritative/ECY/MapServer/11"

POD_FIELDS = (
    "OBJECTID,WR_Doc_NR,WR_Doc_N_1,WR_Doc_Typ,doc_type_c,WR_REPORT_STATUS,doc_cfs_qt,"
    "doc_gpm_qt,doc_acre_f,acres_irr_,purpose_li,last_nm,first_nm,mi_nm,business_n,"
    "FeatureDetailURL,region_cd"
)
POU_FIELDS = (
    "OBJECTID,WR_DOC_ID,WR_Doc_NR,WR_Doc_Type_CD,PersonLastOrOrganizationNM,PriorityDate,"
    "WaRecProcessStatusTypeCode,PurposeOfUseTypeCodes,InstantaneousQuantity,AnnualVolumeQuantity,"
    "IrrigatedAreaQuantity,InstantaneousUnitCode,WaterBodyName,OtherSourceName,EcologyRegionCode"
)
WELL_FIELDS = (
    "OBJECTID,ID,WellTagNr,CountyName,CompletedDepth,OwnerName,WellProjectType,WellSubType,"
    "StaticWaterLvl,FlowRateGPM,WRIA,FileName,WorkCompletionDate"
)


def write_areas() -> list:
    ids = object_ids(WRIA)
    features = features_by_ids(WRIA, ids, "WRIA_NR,WRIA_NM,WRIA_ID")
    areas = []
    collection = []
    indexed = []
    for feature in features:
        raw = feature.get("properties") or {}
        number = raw.get("WRIA_NR")
        try:
            code = int(number)
        except (TypeError, ValueError):
            continue
        name = clean(raw.get("WRIA_NM")) or f"WRIA {code}"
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
    with open(os.path.join(PUBLIC, "wa-areas.json"), "w", encoding="utf-8") as fh:
        json.dump({"fetched": "source", "areas": areas}, fh, indent=2)
        fh.write("\n")
    with open(os.path.join(PUBLIC, "wa-basins.geojson"), "w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "features": collection}, fh)
        fh.write("\n")
    print(f"Wrote {len(areas)} Washington WRIAs")
    return indexed


def _map(fn, gid_keys, index: BasinIndex):
    def convert(feature):
        raw = feature.get("properties") or {}
        props = fn(raw)
        if "b" not in props:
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
    parser = argparse.ArgumentParser(description="Download Washington water records")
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
            POD, os.path.join(WORK, "pods"), os.path.join(WORK, "wa-pods.geojsonl"),
            POD_FIELDS, lambda props: record_id(props, "OBJECTID", "WR_Doc_NR"),
            limit=args.limit, refresh_ids=args.refresh_ids,
            map_feature=_map(wa_pod, ("OBJECTID", "WR_Doc_NR"), areas),
        )
        pull_layer(
            POU, os.path.join(WORK, "pou"), os.path.join(WORK, "wa-pou.geojsonl"),
            POU_FIELDS, lambda props: record_id(props, "OBJECTID", "WR_Doc_NR"),
            limit=args.limit, refresh_ids=args.refresh_ids,
            map_feature=_map(wa_pou, ("OBJECTID",), areas),
        )
        pull_layer(
            WELLS, os.path.join(WORK, "wells"), os.path.join(WORK, "wa-wells.geojsonl"),
            WELL_FIELDS, lambda props: record_id(props, "ID", "WellTagNr", "OBJECTID"),
            limit=args.limit, refresh_ids=args.refresh_ids,
            map_feature=_map(wa_well, ("ID", "WellTagNr"), areas),
        )
    for name, kind in (("wa-pods.geojsonl", "pods"), ("wa-pou.geojsonl", "pou"), ("wa-wells.geojsonl", "wells")):
        path = os.path.join(WORK, name)
        if os.path.exists(path):
            print(kind, write_from_geojsonl(path, "WA", kind, ROOT))


if __name__ == "__main__":
    main()
