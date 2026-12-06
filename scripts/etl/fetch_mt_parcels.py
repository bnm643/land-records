#!/usr/bin/env python3
"""Montana Cadastral statewide parcels, including owner names.

  https://gis.dnrc.mt.gov/arcgis/rest/services/DNRALL/Cadastral/FeatureServer/0
  https://msl.mt.gov/geoinfo/msdi/cadastral/

OwnerName is the Department of Revenue / county owner, shown as published.
Mailing address, city, and ZIP are not copied. The record link is
PropertyCardLink, which opens the state cadastral property card
(https://svc.mt.gov/msl/cadastral/?page=PropertyDetails&geocode=...).
County names are the service's CountyCode domain.

921,278 parcels on 2026-12-06. GeoJSONL about 3–8 GB. PMTiles about
250 MB–1 GB. About 3–8 hours.

  python3 scripts/etl/fetch_mt_parcels.py
  bash scripts/etl/build_mt_tiles.sh

Deduped by PARCELID. Object-id paging, checkpointed under data/etl-work/mt/parcels/.
"""

from __future__ import annotations

import argparse
import os

from arcgis_resume import pull_layer
from state_fields import mt_parcel, record_id

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "mt", "parcels")
PARCELS = "https://gis.dnrc.mt.gov/arcgis/rest/services/DNRALL/Cadastral/FeatureServer/0"


def convert(feature):
    props = mt_parcel(feature.get("properties") or {})
    if not props.get("gid"):
        return None
    return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Montana cadastral parcels")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--refresh-ids", action="store_true")
    args = parser.parse_args()
    pull_layer(
        PARCELS,
        WORK,
        os.path.join(WORK, "mt-parcels.geojsonl"),
        "PARCELID,Geocode,COUNTYCD,TotalAcres,OwnerName,PropertyCardLink",
        lambda props: record_id(props, "PARCELID", "Geocode"),
        limit=args.limit,
        refresh_ids=args.refresh_ids,
        map_feature=convert,
    )


if __name__ == "__main__":
    main()
