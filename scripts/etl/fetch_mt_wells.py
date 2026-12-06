#!/usr/bin/env python3
"""Montana Bureau of Mines and Geology GWIC well sites.

  https://mbmgmap.mtech.edu/server/rest/services/Water_Resources/GWIC_Database/FeatureServer/13
  https://mbmggwic.mtech.edu/reports/SiteSummary.asp?gwicid={gwicid}

Layer 13 is the GWIC site inventory (332,165 sites on 2026-12-06). Layer 20
on the same service is the monitoring subset (about 1,151 wells) and is not
the statewide log. site_name is a place name. This layer has no phone, email,
contact-person, depth, or static-water-level field. Those values are not
scraped from the site-summary page.

GeoJSONL about 60–100 MB. PMTiles about 25–50 MB. About 20–40 minutes.

  python3 scripts/etl/fetch_mt_wells.py
  bash scripts/etl/build_mt_tiles.sh

Deduped by gwicid. Object-id paging, checkpointed under data/etl-work/mt/wells/.
"""

from __future__ import annotations

import argparse
import os

from arcgis_resume import pull_layer
from state_fields import mt_well, record_id

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "mt", "wells")
WELLS = "https://mbmgmap.mtech.edu/server/rest/services/Water_Resources/GWIC_Database/FeatureServer/13"


def convert(feature):
    props = mt_well(feature.get("properties") or {})
    gid = record_id(feature.get("properties") or {}, "gwicid")
    if gid:
        props["gid"] = gid
    if not props.get("id"):
        return None
    return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Montana GWIC wells")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--refresh-ids", action="store_true")
    args = parser.parse_args()
    pull_layer(
        WELLS,
        WORK,
        os.path.join(WORK, "mt-wells.geojsonl"),
        "gwicid,county,site_type,report_link",
        lambda props: record_id(props, "gwicid"),
        limit=args.limit,
        refresh_ids=args.refresh_ids,
        map_feature=convert,
    )


if __name__ == "__main__":
    main()
