#!/usr/bin/env python3
"""Utah statewide parcels from UGRC, with Land Information Record attributes where a county publishes them.

  Statewide parcels (boundary, parcel id, county, county record URL, owner type):
    https://services1.arcgis.com/99lidPhWCzftIe9K/arcgis/rest/services/UtahStatewideParcels/FeatureServer/0
    https://gis.utah.gov/products/sgid/cadastre/parcels/

  County LIR (acres, assessor link, and an owner name only if that county's layer has one):
    https://services1.arcgis.com/99lidPhWCzftIe9K/arcgis/rest/services/Parcels_{County}_LIR/FeatureServer/0

The UGRC statewide layer and the published LIR schema do not include an
owner-name column. OWN_TYPE is a class (private, federal, state), not a person.
The recorder phone number is not copied. The parcel still carries the parcel
id, county, acres when the LIR has them, and the county or assessor link
(CoParcel_URL or ASSESSOR_SRC). If a future LIR field is named OWNER,
OWNER_NAME, or OWN_NAME, that name is copied and nothing else.

Counts queried 2026-12-06:

  1,602,275 statewide parcels. GeoJSONL about 4–8 GB before tippecanoe.
  PMTiles about 400 MB–1.2 GB. 4–10 hours, depending on the service.
  29 county LIR layers. Attribute-only, so smaller than the polygons.
  Salt Lake County alone is 399,032 rows. The join adds about 1–3 hours.

  python3 scripts/etl/fetch_ut_parcels.py
  python3 scripts/etl/fetch_ut_parcels.py --limit 20
  bash scripts/etl/build_ut_tiles.sh

Resume is the same object-id checkpoint as the water extract. LIR rows are
joined by county plus parcel id and deduped on that key.
"""

from __future__ import annotations

import argparse
import json
import os
import re

from arcgis_resume import features_by_ids, fetch_json, object_ids, pull_layer
from state_fields import clean, record_id, ut_parcel

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "ut", "parcels")
ORG = "https://services1.arcgis.com/99lidPhWCzftIe9K/arcgis/rest/services"
PARCELS = f"{ORG}/UtahStatewideParcels/FeatureServer/0"
CATALOG = f"{ORG}?f=pjson"
LIR_WANTED = ("PARCEL_ID", "SERIAL_NUM", "COUNTY_NAME", "PARCEL_ACRES", "ASSESSOR_SRC", "OWNER", "OWNER_NAME", "OWN_NAME", "OwnerName")


def county_key(name: str) -> str:
    """Statewide parcels say "Beaver" and the county LIR says "Beaver County"; join on the bare name."""
    return re.sub(r"[\s_]+", "", re.sub(r"\s+county$", "", (name or "").strip(), flags=re.I)).lower()


def lir_names() -> list[str]:
    try:
        payload = fetch_json(CATALOG)
        names = [row["name"] for row in payload.get("services") or [] if str(row.get("name", "")).endswith("_LIR")]
        if names:
            return sorted(names)
    except Exception as exc:
        print(f"LIR catalog unavailable ({exc}); using the county list.")
    counties = [
        "Beaver", "BoxElder", "Cache", "Carbon", "Daggett", "Davis", "Duchesne", "Emery",
        "Garfield", "Grand", "Iron", "Juab", "Kane", "Millard", "Morgan", "Piute", "Rich",
        "SaltLake", "SanJuan", "Sanpete", "Sevier", "Summit", "Tooele", "Uintah", "Utah",
        "Wasatch", "Washington", "Wayne", "Weber",
    ]
    return [f"Parcels_{name}_LIR" for name in counties]


def load_lir(limit: int | None, refresh_ids: bool) -> dict[str, dict]:
    """county|parcel id -> LIR attributes. Geometry is not downloaded."""
    path = os.path.join(WORK, "lir.json")
    if os.path.exists(path) and not refresh_ids:
        return json.load(open(path, encoding="utf-8"))
    joined: dict[str, dict] = {}
    for name in lir_names():
        url = f"{ORG}/{name}/FeatureServer/0"
        try:
            meta = fetch_json(f"{url}?f=pjson")
            have = {field["name"] for field in meta.get("fields") or []}
            fields = ",".join(name for name in LIR_WANTED if name in have) or "PARCEL_ID,COUNTY_NAME"
            ids = object_ids(url)
        except Exception as exc:
            print(f"skip {name}: {exc}")
            continue
        if limit is not None:
            ids = ids[:limit]
        print(f"{name} {len(ids)}", flush=True)
        for start in range(0, len(ids), 400):
            try:
                rows = features_by_ids(url, ids[start:start + 400], fields)
            except Exception as exc:
                print(f"{name} batch {start}: {exc}")
                continue
            for feature in rows:
                props = feature.get("properties") or {}
                pid = clean(props.get("PARCEL_ID") or props.get("SERIAL_NUM"))
                county = clean(props.get("COUNTY_NAME"))
                if not pid or not county:
                    continue
                keep = {
                    "PARCEL_ACRES": props.get("PARCEL_ACRES"),
                    "ASSESSOR_SRC": props.get("ASSESSOR_SRC"),
                    "COUNTY_NAME": county,
                }
                for key in ("OWNER", "OWNER_NAME", "OWN_NAME", "OwnerName"):
                    if props.get(key):
                        keep[key] = props[key]
                joined[f"{county_key(county)}|{pid}"] = keep
    os.makedirs(WORK, exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(joined, fh)
    print(f"LIR keys {len(joined)}")
    return joined


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Utah parcels")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--skip-lir", action="store_true")
    args = parser.parse_args()
    lir = {} if args.skip_lir else load_lir(args.limit, args.refresh_ids)

    def convert(feature):
        raw = feature.get("properties") or {}
        county = clean(raw.get("County"))
        pid = clean(raw.get("PARCEL_ID"))
        extra = lir.get(f"{county_key(county)}|{pid}") if county and pid else None
        props = ut_parcel(raw, extra)
        if not props.get("gid"):
            return None
        return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}

    pull_layer(
        PARCELS,
        WORK,
        os.path.join(WORK, "ut-parcels.geojsonl"),
        "OBJECTID,PARCEL_ID,County,CoParcel_URL,OWN_TYPE,ACCOUNT_NUM",
        lambda props: record_id(props, "County", "PARCEL_ID"),
        limit=args.limit,
        refresh_ids=args.refresh_ids,
        map_feature=convert,
    )


if __name__ == "__main__":
    main()
