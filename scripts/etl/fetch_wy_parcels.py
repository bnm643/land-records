#!/usr/bin/env python3
"""Wyoming statewide parcels from the Department of Revenue Property Tax Division.

Official 2026 FeatureServer and Hub shapefile:
  https://services3.arcgis.com/r0iJ85SKZ4zAzz3P/arcgis/rest/services/Wyoming_Parcels_for_2026/FeatureServer/0
  https://wyo-prop-div.wyo.gov/tax-districts/maps-gis-data

About 373,666 polygons covering all 23 counties. Owner names are ownername1
and ownername2. A street address, care-of mailbox, phone, or email in those
fields is omitted. ATTN contacts stay. Care-of people and companies stay,
including a company named for its street. Mailing-address columns and the
situs line are not requested and are not written.

  python3 scripts/etl/scrub_owners.py data/etl-work/wy/wy-parcels.geojsonl
  bash scripts/etl/build_wy_parcel_tiles.sh

  python3 scripts/etl/fetch_wy_parcels.py
  python3 scripts/etl/fetch_wy_parcels.py --source arcgis
  bash scripts/etl/build_wy_parcel_tiles.sh
"""

from __future__ import annotations

import argparse
import os
import shutil

from arcgis_resume import pull_layer
from parcel_bulk import (
    alias_props,
    convert_to_geojsonl,
    download,
    extract_zip,
    find_source,
    write_mapped,
    write_stats,
)
from state_fields import clean, record_id, wy_parcel

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "wy", "parcels")
OUT = os.path.join(ROOT, "data", "etl-work", "wy", "wy-parcels.geojsonl")
LAYER = "https://services3.arcgis.com/r0iJ85SKZ4zAzz3P/arcgis/rest/services/Wyoming_Parcels_for_2026/FeatureServer/0"
SHP_ZIP = (
    "https://hub.arcgis.com/api/v3/datasets/9ab04f655f5b4e398d9f2f070d2d29bb_0/"
    "downloads/data?format=shp&spatialRefId=4326&where=1%3D1"
)
FIELDS = "FID,parcelnb,jurisdicti,ownername1,ownername2,landgrossa,taxyear"
ALIASES = {
    "FID": ("FID", "OBJECTID", "fid", "objectid"),
    "parcelnb": ("parcelnb", "PARCELNB", "ParcelNb"),
    "jurisdicti": ("jurisdicti", "JURISDICTI", "jurisdiction"),
    "ownername1": ("ownername1", "OWNERNAME1"),
    "ownername2": ("ownername2", "OWNERNAME2"),
    "landgrossa": ("landgrossa", "LANDGROSSA"),
}
WY_COUNTIES = {
    "ALBANY": "Albany",
    "BIGHORN": "Big Horn",
    "BIG HORN": "Big Horn",
    "CAMPBELL": "Campbell",
    "CARBON": "Carbon",
    "CONVERSE": "Converse",
    "CROOK": "Crook",
    "FREMONT": "Fremont",
    "GOSHEN": "Goshen",
    "HOTSPRINGS": "Hot Springs",
    "HOT SPRINGS": "Hot Springs",
    "JOHNSON": "Johnson",
    "LARAMIE": "Laramie",
    "LINCOLN": "Lincoln",
    "NATRONA": "Natrona",
    "NIOBRARA": "Niobrara",
    "PARK": "Park",
    "PLATTE": "Platte",
    "SHERIDAN": "Sheridan",
    "SUBLETTE": "Sublette",
    "SWEETWATER": "Sweetwater",
    "TETON": "Teton",
    "UINTA": "Uinta",
    "WASHAKIE": "Washakie",
    "WESTON": "Weston",
}


def county_name(value) -> str:
    text = clean(value)
    if not text:
        return ""
    return WY_COUNTIES.get(text.upper(), text.title())


def _map(feature):
    raw = alias_props(feature.get("properties") or {}, ALIASES)
    raw["jurisdicti"] = county_name(raw.get("jurisdicti"))
    props = wy_parcel(raw)
    gid = clean(raw.get("FID") or raw.get("OBJECTID")) or record_id(raw, "parcelnb")
    if gid:
        props["gid"] = gid
    if not props.get("pid") and not props.get("o"):
        return None
    if not feature.get("geometry"):
        return None
    return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}


def fetch_shp(zip_path: str, skip_download: bool, keep_raw: bool, limit: int | None) -> dict:
    os.makedirs(WORK, exist_ok=True)
    extract_dir = os.path.join(WORK, "extract")
    raw_seq = os.path.join(WORK, "wy-parcels-raw.geojsonl")
    if not skip_download and not os.path.isfile(zip_path):
        print(f"downloading {SHP_ZIP}", flush=True)
        download(SHP_ZIP, zip_path)
    if not os.path.isfile(zip_path):
        raise SystemExit(f"missing {zip_path}")
    if os.path.isdir(extract_dir):
        shutil.rmtree(extract_dir)
    print(f"extracting {zip_path}", flush=True)
    extract_zip(zip_path, extract_dir)
    source = find_source(extract_dir)
    print(f"source {source}", flush=True)
    convert_to_geojsonl(
        source, raw_seq, WORK,
        select="FID,parcelnb,jurisdicti,ownername1,ownername2,landgrossa,taxyear",
    )
    stats = write_mapped(raw_seq, OUT, _map, limit=limit)
    write_stats(os.path.join(WORK, "wy-parcels-stats.json"), stats)
    print({k: stats[k] for k in ("features", "owners", "county_count", "owner_fill_pct", "dropped")})
    if not keep_raw:
        if os.path.isfile(raw_seq):
            os.remove(raw_seq)
        if os.path.isdir(extract_dir):
            shutil.rmtree(extract_dir)
    return stats


def fetch_arcgis(limit: int | None, refresh_ids: bool) -> None:
    pull_layer(
        LAYER, WORK, OUT, FIELDS,
        lambda props: record_id(props, "FID", "OBJECTID", "parcelnb"),
        limit=limit, refresh_ids=refresh_ids, map_feature=_map,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Wyoming parcels")
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--source", choices=("shp", "arcgis"), default="shp")
    parser.add_argument("--zip", default="", help="Already-downloaded Wyoming parcels shapefile zip")
    parser.add_argument("--skip-download", action="store_true")
    parser.add_argument("--keep-raw", action="store_true")
    args = parser.parse_args()
    if args.source == "arcgis":
        fetch_arcgis(args.limit, args.refresh_ids)
        return
    zip_path = args.zip or os.path.join(WORK, "WYParcels2026_SHP.zip")
    fetch_shp(zip_path, args.skip_download, args.keep_raw, args.limit)


if __name__ == "__main__":
    main()
