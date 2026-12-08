#!/usr/bin/env python3
"""Wyoming State Engineer's Office extracts published by the State Geological Survey.

The Survey compiled these from e-Permit on 2026-08-13, one point per permit,
statewide, no key:

  Groundwater permits, about 222,500. These are the well layer.
    https://portal.wsgs.wyo.gov/ags/rest/services/Hosted/Groundwater_Right_Permits/FeatureServer/1

  Spring permits, about 9,900. These are spring points of diversion only.
    https://portal.wsgs.wyo.gov/ags/rest/services/Hosted/Spring_Permits__WY_State_Engineer_s_Office_/FeatureServer/0
    The field that mixes cfs and gallons per minute is not copied.

e-Permit does not publish a bulk surface-water point or place-of-use service.
The DEQ irrigation-point layer is a stream model, not the permit file, and is
not used. No official water-division polygon service was found, so this script
does not write an area file.

  python3 scripts/etl/fetch_wy_water.py
  python3 scripts/etl/fetch_wy_water.py --indexes
  bash scripts/etl/build_wy_tiles.sh

Owner names are company, or first name plus last name. createdby is not copied.
"""

from __future__ import annotations

import argparse
import os

from arcgis_resume import pull_layer
from state_fields import clean, record_id, wy_permit
from water_indexes import write_from_geojsonl

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "wy")
HOST = "https://portal.wsgs.wyo.gov/ags/rest/services/Hosted"
WELLS = f"{HOST}/Groundwater_Right_Permits/FeatureServer/1"
SPRINGS = f"{HOST}/Spring_Permits__WY_State_Engineer_s_Office_/FeatureServer/0"

FIELDS = (
    "objectid,permitnumber,wr_number,prioritydate,summarywrstatus,company,firstname,lastname,"
    "facilityname,uses,facilitytype,supplytype,streamsource,totaldepth_ft,staticwaterlevel_ft,"
    "appropriation_gpm,diversioncapacityheadgate_cfs,total_capacity_afyr"
)


def _map(feature):
    raw = feature.get("properties") or {}
    props = wy_permit(raw)
    gid = clean(raw.get("objectid") or raw.get("OBJECTID")) or record_id(raw, "permitnumber", "wr_number")
    if gid:
        props["gid"] = gid
    if not props:
        return None
    return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Wyoming SEO permits")
    parser.add_argument("--indexes", action="store_true")
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()
    if not args.indexes:
        common = dict(limit=args.limit, refresh_ids=args.refresh_ids, map_feature=_map)
        pull_layer(
            WELLS, os.path.join(WORK, "wells"), os.path.join(WORK, "wy-wells.geojsonl"),
            FIELDS, lambda props: record_id(props, "permitnumber", "wr_number", "objectid"), **common,
        )
        pull_layer(
            SPRINGS, os.path.join(WORK, "springs"), os.path.join(WORK, "wy-springs.geojsonl"),
            FIELDS, lambda props: record_id(props, "permitnumber", "wr_number", "objectid"), **common,
        )
    for name, kind in (("wy-wells.geojsonl", "wells"), ("wy-springs.geojsonl", "pods")):
        path = os.path.join(WORK, name)
        if os.path.exists(path):
            print(kind, write_from_geojsonl(path, "WY", kind, ROOT))


if __name__ == "__main__":
    main()
