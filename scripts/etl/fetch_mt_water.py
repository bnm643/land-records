#!/usr/bin/env python3
"""Montana DNRC water rights: points of diversion, places of use, and basins.

Public MapServer, no key:

  https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/1
  https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/2
  https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRD_WaterRightAdministrativeBasins/FeatureServer/0

The official record is URL_SCAN when it is an http(s) link
(https://dnrwaterrightdocuments.mt.gov/...), else URL_ABSTRACT when that
value is itself a URL. The sentence "contact the office" is not stored.
Owner names are the DNRC OWNERS field. Phone numbers are not copied.

Counts queried 2026-12-06:

  600,533 points of diversion. GeoJSONL about 180–280 MB. PMTiles about 60–120 MB. 40–90 minutes.
  1,905,863 places of use. GeoJSONL about 6–15 GB. PMTiles about 0.5–2 GB. 6–14 hours.
  85 administrative basins. A few MB. Under a minute.

  python3 scripts/etl/fetch_mt_water.py --areas-only
  python3 scripts/etl/fetch_mt_water.py
  python3 scripts/etl/fetch_mt_water.py --indexes
  bash scripts/etl/build_mt_tiles.sh

Object ids are checkpointed under data/etl-work/mt/. Records are deduped by
PODV_ID_SEQ (points) or PURS_ID_SEQ (places), not by resultOffset.
"""

from __future__ import annotations

import argparse
import json
import os

from arcgis_resume import bounds_of, features_by_ids, object_ids, pull_layer, simplify_geometry
from state_fields import clean, mt_pod, mt_pou, record_id
from water_indexes import write_from_geojsonl

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "mt")
PUBLIC = os.path.join(ROOT, "public", "data")
POD = "https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/1"
POU = "https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/2"
BASINS = "https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRD_WaterRightAdministrativeBasins/FeatureServer/0"
FIELDS = "WR_NUMBER,BOCA_CD,WR_STATUS,SOURCE_NAME,MEANS_OF_DIV,PURPOSES,ENF_PRTY_DT_CHAR,MAX_FLOW_CFS,MAX_VOL,COUNTY,OWNERS,URL_SCAN,URL_ABSTRACT,PODV_ID_SEQ,PURS_ID_SEQ,ACREAGE,MAX_ACRES"


def _map(fn, gid_keys):
    def convert(feature):
        props = fn(feature.get("properties") or {})
        gid = record_id(feature.get("properties") or {}, *gid_keys)
        if gid:
            props["gid"] = gid
        if not props.get("wr"):
            return None
        return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}
    return convert


def write_areas() -> None:
    ids = object_ids(BASINS)
    features = features_by_ids(BASINS, ids, "BOCA_CD,BASINNAME")
    areas = []
    collection = []
    for feature in features:
        raw = feature.get("properties") or {}
        code = clean(raw.get("BOCA_CD")).upper()
        if not code:
            continue
        name = clean(raw.get("BASINNAME")) or code
        bounds = bounds_of(feature.get("geometry"), 0)
        row = {"id": code, "name": name}
        if bounds:
            row["bounds"] = bounds
        areas.append(row)
        collection.append({
            "type": "Feature",
            "properties": {"b": code, "name": name},
            "geometry": simplify_geometry(feature.get("geometry")),
        })
    areas.sort(key=lambda row: row["id"])
    os.makedirs(PUBLIC, exist_ok=True)
    with open(os.path.join(PUBLIC, "mt-areas.json"), "w", encoding="utf-8") as fh:
        json.dump({"fetched": "source", "areas": areas}, fh, indent=2)
        fh.write("\n")
    with open(os.path.join(PUBLIC, "mt-basins.geojson"), "w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "features": collection}, fh)
        fh.write("\n")
    print(f"Wrote {len(areas)} Montana basins")


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Montana water rights")
    parser.add_argument("--areas-only", action="store_true")
    parser.add_argument("--indexes", action="store_true")
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()
    if args.areas_only:
        write_areas()
        return
    if not args.indexes:
        pull_layer(
            POD,
            os.path.join(WORK, "pods"),
            os.path.join(WORK, "mt-pods.geojsonl"),
            FIELDS,
            lambda props: record_id(props, "PODV_ID_SEQ", "WR_NUMBER", "SOURCE_NAME"),
            limit=args.limit,
            refresh_ids=args.refresh_ids,
            map_feature=_map(mt_pod, ("PODV_ID_SEQ", "WR_NUMBER")),
        )
        pull_layer(
            POU,
            os.path.join(WORK, "pou"),
            os.path.join(WORK, "mt-pou.geojsonl"),
            FIELDS,
            lambda props: record_id(props, "PURS_ID_SEQ", "WR_NUMBER", "ACREAGE"),
            limit=args.limit,
            refresh_ids=args.refresh_ids,
            map_feature=_map(mt_pou, ("PURS_ID_SEQ", "WR_NUMBER")),
        )
        write_areas()
    for name, kind in (("mt-pods.geojsonl", "pods"), ("mt-pou.geojsonl", "pou")):
        path = os.path.join(WORK, name)
        if os.path.exists(path):
            print(kind, write_from_geojsonl(path, "MT", kind, ROOT))


if __name__ == "__main__":
    main()
