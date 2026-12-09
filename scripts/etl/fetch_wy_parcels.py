#!/usr/bin/env python3
"""Wyoming statewide parcels from the Office of State Lands and Investments.

  https://gis2.statelands.wyo.gov/arcgis/rest/services/basesde/Parcels2024/FeatureServer/0

About 370,000 polygons. Owner names are ownername1 and ownername2.
A street address, care-of mailbox, phone, or email in those fields is omitted.
ATTN contacts stay. Care-of people and companies stay, including a company
named for its street. Mailing-address columns and the situs line are not
requested and are not written.

A download resumes from seen ids and does not rewrite rows already written.
After this cleaner changes, scrub the existing file (or delete it and seen.txt)
and rebuild the parcel tiles locally before the layer can go live:

  python3 scripts/etl/scrub_owners.py data/etl-work/wy/wy-parcels.geojsonl
  bash scripts/etl/build_wy_tiles.sh

  python3 scripts/etl/fetch_wy_parcels.py
  bash scripts/etl/build_wy_tiles.sh
"""

from __future__ import annotations

import argparse
import os

from arcgis_resume import pull_layer
from state_fields import clean, record_id, wy_parcel

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "wy", "parcels")
OUT = os.path.join(ROOT, "data", "etl-work", "wy", "wy-parcels.geojsonl")
LAYER = "https://gis2.statelands.wyo.gov/arcgis/rest/services/basesde/Parcels2024/FeatureServer/0"
FIELDS = "OBJECTID,parcelnb,jurisdicti,ownername1,ownername2,landgrossa,taxyear"


def _map(feature):
    raw = feature.get("properties") or {}
    props = wy_parcel(raw)
    gid = clean(raw.get("OBJECTID")) or record_id(raw, "parcelnb")
    if gid:
        props["gid"] = gid
    if not props.get("pid") and not props.get("o"):
        return None
    return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Wyoming parcels")
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()
    pull_layer(
        LAYER, WORK, OUT, FIELDS,
        lambda props: record_id(props, "OBJECTID", "parcelnb"),
        limit=args.limit, refresh_ids=args.refresh_ids, map_feature=_map,
    )


if __name__ == "__main__":
    main()
