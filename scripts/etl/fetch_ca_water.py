#!/usr/bin/env python3
"""California water-right points and well completion reports.

Public services, no key:

  Points of diversion
    https://gispublic.waterboards.ca.gov/arcgis/rest/services/Water_Rights/Points_of_Diversion/FeatureServer/0
    About 64,000 points. Layer 2 is the POD attributes table (owner, type,
    status, face value). The table has no OBJECTID, so it is paged by CORE_POD_ID.

  CalWATRS geospatial relationships (priority date, claim type, subtype)
    https://publish.data.ca.gov/dataset/calwatrs-geospatial
    Weekly ZIP. Places of use are listed without shapes and are not mapped.

  Well completion reports
    https://utility.arcgis.com/usrsvcs/servers/c074ca40fd684e41babd776eebefd009/rest/services/Environment/i07_WellCompletionReports/MapServer/0
    About 1,113,000 index points. Driller names, street locations, cities, and
    APNs are not requested.

  Hydrologic regions
    https://gis.water.ca.gov/arcgis/rest/services/boundaries/i03_Hydrologic_Regions/FeatureServer/0
    Ten named regions. Duplicate island polygons are dissolved by name.

  Bulletin 118 groundwater basins
    https://gis.water.ca.gov/arcgis/rest/services/Geoscientific/i08_B118_CA_GroundwaterBasins/FeatureServer/0

Counts queried 2026-12-20.

  python3 scripts/etl/fetch_ca_water.py --areas-only
  python3 scripts/etl/fetch_ca_water.py
  python3 scripts/etl/fetch_ca_water.py --indexes
  bash scripts/etl/build_ca_tiles.sh

Owner names are the published first and last name, or the CalWATRS claim name.
Parcel numbers, well-site streets, cities, APNs, and driller names are not copied.
California has no verified free statewide owner-parcel service, so parcels stay off.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import os
import zipfile
from urllib.request import Request, urlopen

from arcgis_resume import bounds_of, features_by_ids, fetch_json, object_ids, pull_layer, simplify_geometry
from basin_join import BasinIndex
from state_fields import CA_REGIONS, ca_pod, ca_well, clean, record_id
from water_indexes import write_from_geojsonl

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "ca")
PUBLIC = os.path.join(ROOT, "public", "data")
POD = "https://gispublic.waterboards.ca.gov/arcgis/rest/services/Water_Rights/Points_of_Diversion/FeatureServer/0"
ATTR = "https://gispublic.waterboards.ca.gov/arcgis/rest/services/Water_Rights/Points_of_Diversion/FeatureServer/2"
WELLS = (
    "https://utility.arcgis.com/usrsvcs/servers/c074ca40fd684e41babd776eebefd009"
    "/rest/services/Environment/i07_WellCompletionReports/MapServer/0"
)
REGIONS = "https://gis.water.ca.gov/arcgis/rest/services/boundaries/i03_Hydrologic_Regions/FeatureServer/0"
GW_BASINS = "https://gis.water.ca.gov/arcgis/rest/services/Geoscientific/i08_B118_CA_GroundwaterBasins/FeatureServer/0"
CALWATRS = (
    "https://publish.data.ca.gov/dataset/21d7fd1d-9f9b-4ab5-81cb-a88a767deb84"
    "/resource/1cc571c2-f761-4101-931e-c570578c5a21/download/calwatrs-geospatial.zip"
)

POD_FIELDS = (
    "OBJECTID,POD_ID,APPL_ID,POD_NUM,APPL_POD,SOURCE_NAME,WATERSHED,COUNTY,LATITUDE,LONGITUDE"
)
WELL_FIELDS = (
    "OBJECTID,WCRNumber,LegacyLogNumber,CountyName,PlannedUseFormerUse,RecordType,"
    "TotalCompletedDepth,TotalDrillDepth,StaticWaterLevel,WellYield,WellYieldUnitofMeasure,"
    "B118WellUse,WCRLinks,DecimalLatitude,DecimalLongitude"
)
ATTR_FIELDS = (
    "CORE_POD_ID,APPL_ID,APPL_POD,FACE_VALUE_AMOUNT,DIRECT_DIV_AMOUNT,DIVERSION_AC_FT,"
    "DIVERSION_STORAGE_AMOUNT,POD_STATUS,DIVERSION_TYPE,DIVERSION_CODE_TYPE,WR_TYPE,"
    "WR_STATUS,POD_UNIT,FIRST_NAME,LAST_NAME"
)
USER_AGENT = "land-records-etl/1.0"


def _download(url: str, dest: str) -> None:
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    req = Request(url, headers={"User-Agent": USER_AGENT})
    with urlopen(req, timeout=180) as res, open(dest, "wb") as fh:
        fh.write(res.read())


def load_calwatrs(path: str) -> dict:
    """Index CalWATRS rows by application number. Prefer a diversion row."""
    lookup = {}
    with zipfile.ZipFile(path) as zf:
        name = next(item for item in zf.namelist() if item.lower().endswith(".csv"))
        with zf.open(name) as fh:
            reader = csv.DictReader(io.TextIOWrapper(fh, encoding="utf-8-sig", errors="replace"))
            for row in reader:
                appl = clean(row.get("GR_APPLICATION_NUMBER"))
                if not appl:
                    continue
                prev = lookup.get(appl)
                feature = clean(row.get("GR_FEATURE_TYPE"))
                if prev and prev.get("_feature") == "Point of Diversion" and feature != "Point of Diversion":
                    continue
                kept = {
                    "WR_APP_CLAIM_NAME": row.get("WR_APP_CLAIM_NAME"),
                    "WR_APP_CLAIM_TYPE": row.get("WR_APP_CLAIM_TYPE"),
                    "WR_APP_SUBTYPE": row.get("WR_APP_SUBTYPE"),
                    "WR_APP_CLAIM_STATUS": row.get("WR_APP_CLAIM_STATUS"),
                    "WR_APP_FACEVALUE": row.get("WR_APP_FACEVALUE"),
                    "WR_APP_FACEVALUE_UNIT": row.get("WR_APP_FACEVALUE_UNIT"),
                    "WR_APP_CLAIM_PRIORITYDATE": row.get("WR_APP_CLAIM_PRIORITYDATE"),
                    "WR_APP_CLAIM_BENEFICIALPURPOSESOFUSE": row.get("WR_APP_CLAIM_BENEFICIALPURPOSESOFUSE"),
                    "GR_PURPOSE_OF_USE": row.get("GR_PURPOSE_OF_USE"),
                    "GR_WATERCOURSE_NAME": row.get("GR_WATERCOURSE_NAME"),
                    "GR_APPLICATION_NUMBER": appl,
                    "_feature": feature,
                }
                lookup[appl] = kept
    return lookup


def load_attributes() -> dict:
    """Page the POD attributes table by CORE_POD_ID. The table has no OBJECTID."""
    lookup = {}
    last = 0
    while True:
        payload = fetch_json(
            ATTR + "/query?"
            + "where=CORE_POD_ID%3E{last}&outFields={fields}&returnGeometry=false"
            "&orderByFields=CORE_POD_ID&resultRecordCount=2000&f=json".format(
                last=last, fields=ATTR_FIELDS
            )
        )
        batch = payload.get("features") or []
        if not batch:
            break
        for feature in batch:
            raw = feature.get("attributes") or {}
            key = clean(raw.get("CORE_POD_ID")) or clean(raw.get("APPL_POD"))
            if key:
                lookup[key] = raw
            appl_pod = clean(raw.get("APPL_POD"))
            if appl_pod:
                lookup[appl_pod] = raw
            try:
                last = max(last, int(raw.get("CORE_POD_ID") or 0))
            except (TypeError, ValueError):
                pass
        if not payload.get("exceededTransferLimit") and len(batch) < 2000:
            break
        if len(batch) < 1:
            break
    print(f"Loaded {len(lookup)} California POD attribute keys")
    return lookup


def _merge_rings(features: list) -> dict | None:
    polygons = []
    for feature in features:
        geometry = feature.get("geometry") or {}
        kind = geometry.get("type")
        coords = geometry.get("coordinates") or []
        if kind == "Polygon":
            polygons.append(coords)
        elif kind == "MultiPolygon":
            polygons.extend(coords)
    if not polygons:
        return None
    if len(polygons) == 1:
        return {"type": "Polygon", "coordinates": polygons[0]}
    return {"type": "MultiPolygon", "coordinates": polygons}


def write_areas() -> list:
    ids = object_ids(REGIONS)
    features = features_by_ids(REGIONS, ids, "HR_NAME", out_sr=4326)
    grouped = {}
    for feature in features:
        name = clean((feature.get("properties") or {}).get("HR_NAME"))
        if not name or name not in CA_REGIONS:
            continue
        grouped.setdefault(name, []).append(feature)
    areas = []
    collection = []
    indexed = []
    for name, code in CA_REGIONS.items():
        rows = grouped.get(name) or []
        geometry = _merge_rings(rows)
        if not geometry:
            continue
        row = {"id": str(code), "name": name, "b": code}
        bounds = bounds_of(geometry, 0)
        if bounds:
            row["bounds"] = bounds
        areas.append(row)
        indexed.append({"code": code, "geometry": geometry})
        collection.append({
            "type": "Feature",
            "properties": {"b": code, "name": name},
            "geometry": simplify_geometry(geometry),
        })
    os.makedirs(PUBLIC, exist_ok=True)
    with open(os.path.join(PUBLIC, "ca-areas.json"), "w", encoding="utf-8") as fh:
        json.dump({"fetched": "source", "areas": areas}, fh, indent=2)
        fh.write("\n")
    with open(os.path.join(PUBLIC, "ca-basins.geojson"), "w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "features": collection}, fh)
        fh.write("\n")
    gw_ids = object_ids(GW_BASINS)
    gw_features = features_by_ids(
        GW_BASINS, gw_ids, "Basin_Subbasin_Number,Basin_Subbasin_Name,Basin_Name", out_sr=4326
    )
    gw_collection = []
    for feature in gw_features:
        raw = feature.get("properties") or {}
        gw_collection.append({
            "type": "Feature",
            "properties": {
                "id": clean(raw.get("Basin_Subbasin_Number")),
                "name": clean(raw.get("Basin_Subbasin_Name") or raw.get("Basin_Name")),
            },
            "geometry": simplify_geometry(feature.get("geometry"), 0.005),
        })
    with open(os.path.join(PUBLIC, "ca-gw-basins.geojson"), "w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "features": gw_collection}, fh)
        fh.write("\n")
    print(f"Wrote {len(areas)} California hydrologic regions and {len(gw_collection)} groundwater basins")
    return indexed


def _map_pod(attrs: dict, calwatrs: dict, index: BasinIndex):
    def convert(feature):
        raw = dict(feature.get("properties") or {})
        extra = attrs.get(clean(raw.get("POD_ID"))) or attrs.get(clean(raw.get("APPL_POD"))) or {}
        raw.update({key: value for key, value in extra.items() if value not in (None, "")})
        claim = calwatrs.get(clean(raw.get("APPL_ID"))) or {}
        raw.update({key: value for key, value in claim.items() if value not in (None, "") and key != "_feature"})
        props = ca_pod(raw)
        code = index.code_of(feature.get("geometry"))
        if code is not None:
            props["b"] = code
        gid = clean(raw.get("OBJECTID")) or record_id(raw, "POD_ID", "APPL_POD")
        if gid:
            props["gid"] = gid
        if not props:
            return None
        return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}
    return convert


def _map_well(index: BasinIndex):
    def convert(feature):
        raw = feature.get("properties") or {}
        props = ca_well(raw)
        code = index.code_of(feature.get("geometry"))
        if code is not None:
            props["b"] = code
        gid = clean(raw.get("OBJECTID")) or record_id(raw, "WCRNumber")
        if gid:
            props["gid"] = gid
        if not props:
            return None
        return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}
    return convert


def main() -> None:
    parser = argparse.ArgumentParser(description="Download California water records")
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
        os.makedirs(WORK, exist_ok=True)
        zip_path = os.path.join(WORK, "calwatrs-geospatial.zip")
        if args.refresh_ids or not os.path.exists(zip_path):
            print("Downloading CalWATRS geospatial relationships")
            _download(CALWATRS, zip_path)
        calwatrs = load_calwatrs(zip_path)
        attrs = load_attributes()
        pull_layer(
            POD, os.path.join(WORK, "pods"), os.path.join(WORK, "ca-pods.geojsonl"),
            POD_FIELDS, lambda props: record_id(props, "OBJECTID", "POD_ID", "APPL_POD"),
            limit=args.limit, refresh_ids=args.refresh_ids,
            map_feature=_map_pod(attrs, calwatrs, areas),
        )
        pull_layer(
            WELLS, os.path.join(WORK, "wells"), os.path.join(WORK, "ca-wells.geojsonl"),
            WELL_FIELDS, lambda props: record_id(props, "WCRNumber", "OBJECTID"),
            limit=args.limit, refresh_ids=args.refresh_ids,
            map_feature=_map_well(areas),
        )
    for name, kind in (("ca-pods.geojsonl", "pods"), ("ca-wells.geojsonl", "wells")):
        path = os.path.join(WORK, name)
        if os.path.exists(path):
            print(kind, write_from_geojsonl(path, "CA", kind, ROOT))


if __name__ == "__main__":
    main()
