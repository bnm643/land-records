#!/usr/bin/env python3
"""Colorado Public Parcels from the official OIT statewide aggregate.

  https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/FeatureServer/0

Owner and owner2 are scrubbed, then the joined owner line is scrubbed
again so a phone or mail code in the second field does not survive.
Mailing addresses, situs addresses, sale prices, and assessed values are
not copied.
Attribution belongs on the PMTiles / layer registry, not on each feature
(beyond src=Colorado OIT).

This extract is large (about 2.6 million parcels; maxRecordCount 1000).
A full run can take several hours. Resume from data/etl-work/co/parcels/.

  ETL_WORKERS=6 python3 scripts/etl/fetch_co_parcels.py
  ETL_WORKERS=6 python3 scripts/etl/fetch_co_parcels.py --limit 20
  bash scripts/etl/build_co_parcel_tiles.sh

Never use a paid statewide wrap. Resale of this dataset is forbidden by OIT;
a free public map with attribution is allowed.
"""

from __future__ import annotations

import argparse
import os

from arcgis_resume import pull_layer
from state_fields import co_parcel, record_id

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "co", "parcels")
PARCELS = "https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/FeatureServer/0"
# ownerAdd* and situs fields are intentionally omitted.
FIELDS = "OBJECTID,countyName,countyFips,parcel_id,owner,owner2,landAcres,landSqft,URL"


def convert(feature):
    props = co_parcel(feature.get("properties") or {})
    if not props.get("gid"):
        return None
    return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Colorado public parcels")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--refresh-ids", action="store_true")
    args = parser.parse_args()
    dest = os.path.join(WORK, "co-parcels.geojsonl")
    pull_layer(
        PARCELS,
        WORK,
        dest,
        FIELDS,
        lambda props: record_id(props, "OBJECTID") or record_id(props, "countyName", "parcel_id"),
        limit=args.limit,
        refresh_ids=args.refresh_ids,
        map_feature=convert,
        batch=400,
    )
    expansion = os.path.join(WORK, "expansion", "co-expansion.geojsonl")
    if os.path.isfile(expansion):
        from merge_parcel_expansion import merge
        base = os.path.join(WORK, "co-parcels-base.geojsonl")
        if not os.path.isfile(base):
            import shutil
            shutil.copy2(dest, base)
        merge([base, expansion], dest)


if __name__ == "__main__":
    main()
