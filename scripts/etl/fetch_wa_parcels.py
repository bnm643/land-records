#!/usr/bin/env python3
"""Washington statewide parcels from the WaTech Current Parcels service.

  https://services.arcgis.com/jsIt88o09Q0r1j8h/arcgis/rest/services/Current_Parcels/FeatureServer/0

About 3,321,859 polygons covering all 39 counties, queried 2026-12-20.
The public layer publishes parcel id, county, situs address, land-use codes,
values, and a county record link. Owner and taxpayer names are on the
GeoPortal ownership service, which requires a state-employee account, and
are not on this public layer.

Situs addresses, ZIP codes, land values, and building values are not
requested. If a later public field carries an owner name, scrub_owner_text
drops a street address, care-of mailbox, phone, or email and keeps the name.

A download resumes from seen ids. After a refresh:

  python3 scripts/etl/fetch_wa_parcels.py
  bash scripts/etl/build_wa_tiles.sh
"""

from __future__ import annotations

import argparse
import os

from arcgis_resume import pull_layer
from state_fields import clean, record_id, wa_parcel

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "wa", "parcels")
OUT = os.path.join(ROOT, "data", "etl-work", "wa", "wa-parcels.geojsonl")
LAYER = "https://services.arcgis.com/jsIt88o09Q0r1j8h/arcgis/rest/services/Current_Parcels/FeatureServer/0"
FIELDS = "OBJECTID,FIPS_NR,COUNTY_NM,PARCEL_ID_NR,ORIG_PARCEL_ID,DATA_LINK,GlobalID"


def _map(feature):
    raw = feature.get("properties") or {}
    props = wa_parcel(raw)
    gid = clean(raw.get("OBJECTID")) or record_id(raw, "PARCEL_ID_NR", "ORIG_PARCEL_ID")
    if gid:
        props["gid"] = gid
    if not props.get("pid"):
        return None
    return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Washington parcels")
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()
    pull_layer(
        LAYER, WORK, OUT, FIELDS,
        lambda props: record_id(props, "OBJECTID", "PARCEL_ID_NR"),
        limit=args.limit, refresh_ids=args.refresh_ids, map_feature=_map,
    )


if __name__ == "__main__":
    main()
