#!/usr/bin/env python3
"""Idaho owner parcels from county open REST services and ITS Public (11 counties).

Never use IDL WhiteStar or IDWR Reference/Parcels.

County sources (Basin 34, with owner names):

  Bingham:
    https://web.binghamid.gov/arcgis/rest/services/Public/Bingham_County_Parcel_Map_Public/MapServer/2
  Blaine:
    https://maps.blainecountyid.gov/server/rest/services/Parcel_Information_Service_V2/MapServer/5
  Bonneville (Parcel_Viewer, not Hosted/Parcel_Sub):
    https://gis.bonnevillecountyidaho.gov/hosted/rest/services/Parcel_Viewer/MapServer/0
  Jefferson (Assessor/Property_Information, not Parcel_Fabric alone):
    https://gisportal.co.jefferson.id.us/archost/rest/services/Assessor/Property_Information/MapServer/0

ITS Public polygons: the 11 counties that publish OWNER1, plus Ada and
Lincoln as boundaries only (those two counties do not publish owner names):

  https://services1.arcgis.com/CNPdEkvnGl65jCX8/ArcGIS/rest/services/Public_Idaho_Parcels_/FeatureServer/7
  Valley, Nez Perce, Jerome, Teton, Minidoka, Bear Lake, Boise, Washington,
  Oneida, Gooding, Camas, Ada, Lincoln.

Additional county sources from the 2026-12-23 expansion live in
fetch_county_expansion.py and merge into the same id-parcels.geojsonl.

Mailing addresses, situs-as-contact, values, phones, and emails are not copied.
A skipped county is recorded in data/etl-work/id/parcels/skipped.json and the
rest of the extract continues.

  ETL_WORKERS=6 python3 scripts/etl/fetch_id_parcels.py
  ETL_WORKERS=6 python3 scripts/etl/fetch_id_parcels.py --limit 20
  bash scripts/etl/build_id_parcel_tiles.sh
"""

from __future__ import annotations

import argparse
import json
import os
import traceback

from arcgis_resume import ArcGISError, pull_layer
from state_fields import id_parcel, record_id

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "id", "parcels")
MERGED = os.path.join(WORK, "id-parcels.geojsonl")

ITS_COUNTIES = (
    "Valley",
    "Nez Perce",
    "Jerome",
    "Teton",
    "Minidoka",
    "Bear Lake",
    "Boise",
    "Washington",
    "Oneida",
    "Gooding",
    "Camas",
    "Ada",
    "Lincoln",
)

# Official open sources only. No WhiteStar, no IDWR parcels.
SOURCES = [
    {
        "id": "bingham",
        "title": "Bingham County",
        "url": "https://web.binghamid.gov/arcgis/rest/services/Public/Bingham_County_Parcel_Map_Public/MapServer/2",
        "where": "1=1",
        "fields": "OBJECTID,RP_Num,Owner,Owner1,Owner2,Calc_Ac,Assd_Ac,TotalAcres",
        "county": "Bingham",
        "fips": "16011",
        "source": "Bingham County",
        "batch": 400,
    },
    {
        "id": "blaine",
        "title": "Blaine County",
        "url": "https://maps.blainecountyid.gov/server/rest/services/Parcel_Information_Service_V2/MapServer/5",
        "where": "1=1",
        "fields": "objectid,parcel_num,owner1,owner2,total_acre",
        "county": "Blaine",
        "fips": "16013",
        "source": "Blaine County",
        "batch": 400,
    },
    {
        "id": "bonneville",
        "title": "Bonneville County",
        "url": "https://gis.bonnevillecountyidaho.gov/hosted/rest/services/Parcel_Viewer/MapServer/0",
        "where": "1=1",
        # Qualified join-field names vary; request everything and drop PII in id_parcel.
        "fields": "*",
        "county": "Bonneville",
        "fips": "16019",
        "source": "Bonneville County",
        "batch": 200,
    },
    {
        "id": "jefferson",
        "title": "Jefferson County",
        "url": "https://gisportal.co.jefferson.id.us/archost/rest/services/Assessor/Property_Information/MapServer/0",
        "where": "1=1",
        "fields": "*",
        "county": "Jefferson",
        "fips": "16051",
        "source": "Jefferson County",
        "batch": 200,
    },
    {
        "id": "its-public",
        "title": "Idaho ITS Public (13 counties)",
        "url": "https://services1.arcgis.com/CNPdEkvnGl65jCX8/ArcGIS/rest/services/Public_Idaho_Parcels_/FeatureServer/7",
        "where": "County IN ('" + "','".join(ITS_COUNTIES) + "')",
        "fields": "OBJECTID,PARCEL_ID,County,FIPS,ASR_ACRES,OWNER1,OWNER2,WEBSITE",
        "county": "",
        "fips": "",
        "source": "Idaho ITS",
        "batch": 400,
    },
]


def convert_for(source: dict):
    def convert(feature):
        raw = feature.get("properties") or {}
        props = id_parcel(
            raw,
            county=source.get("county") or "",
            fips=source.get("fips") or "",
            source=source.get("source") or "",
        )
        if source["id"] == "its-public":
            props["src"] = "Idaho ITS"
        # Skip empty shell polygons that have no parcel id.
        if not props.get("pid") or not props.get("gid") or not feature.get("geometry"):
            return None
        return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}

    return convert


def record_key(source: dict):
    def key(props: dict) -> str:
        # Dedup on the published parcel id plus county when present, else object id.
        from state_fields import flatten_props, _lookup, clean
        raw = flatten_props(props)
        county = source.get("county") or _lookup(raw, "County", "county", "COUNTY")
        pid = _lookup(
            raw,
            "PARCEL_ID", "parcel_id", "PIN", "pin", "RP_Num", "parcel_num",
            "parcelnumb", "APN", "apn", "Name",
        )
        if county and pid:
            return f"{source['id']}|{county}|{pid}"
        oid = clean(raw.get("OBJECTID") or raw.get("objectid"))
        return f"{source['id']}|{oid}" if oid else ""

    return key


def write_stats(path: str, rows: list[dict], skipped: list[dict]) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump({"sources": rows, "skipped": skipped}, fh, indent=2)
        fh.write("\n")


def merge_outputs(paths: list[str], dest: str) -> int:
    seen = set()
    count = 0
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, "w", encoding="utf-8") as out:
        for path in paths:
            if not os.path.isfile(path):
                continue
            with open(path, encoding="utf-8") as fh:
                for line in fh:
                    line = line.strip()
                    if not line:
                        continue
                    feature = json.loads(line)
                    gid = str((feature.get("properties") or {}).get("gid") or "")
                    if not gid or gid in seen:
                        continue
                    seen.add(gid)
                    out.write(json.dumps(feature, separators=(",", ":"), ensure_ascii=False))
                    out.write("\n")
                    count += 1
    return count


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Idaho owner parcels from open county and ITS sources")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--only", default="", help="Comma-separated source ids to run (default: all)")
    args = parser.parse_args()
    wanted = {item.strip() for item in args.only.split(",") if item.strip()}
    os.makedirs(WORK, exist_ok=True)
    results = []
    skipped = []
    outputs = []
    for source in SOURCES:
        if wanted and source["id"] not in wanted:
            continue
        work = os.path.join(WORK, source["id"])
        out_path = os.path.join(work, f"{source['id']}.geojsonl")
        print(f"== {source['title']}", flush=True)
        try:
            stats = pull_layer(
                source["url"],
                work,
                out_path,
                source["fields"],
                record_key(source),
                where=source["where"],
                batch=int(source.get("batch") or 400),
                limit=args.limit,
                refresh_ids=args.refresh_ids,
                map_feature=convert_for(source),
            )
        except (ArcGISError, OSError, TimeoutError, json.JSONDecodeError) as exc:
            print(f"SKIP {source['id']}: {exc}", flush=True)
            skipped.append({"id": source["id"], "title": source["title"], "reason": str(exc)})
            continue
        except Exception as exc:
            print(f"SKIP {source['id']}: {exc}\n{traceback.format_exc()}", flush=True)
            skipped.append({"id": source["id"], "title": source["title"], "reason": str(exc)})
            continue
        outputs.append(out_path)
        results.append({"id": source["id"], "title": source["title"], **stats})
    # Always merge every county file that exists so a later --only run cannot
    # overwrite the combined extract with a single county.
    all_outputs = [
        os.path.join(WORK, source["id"], f"{source['id']}.geojsonl")
        for source in SOURCES
    ]
    expansion = os.path.join(WORK, "expansion", "id-expansion.geojsonl")
    if os.path.isfile(expansion):
        all_outputs.append(expansion)
    merged = merge_outputs(all_outputs, MERGED)
    write_stats(os.path.join(WORK, "fetch-stats.json"), results, skipped)
    print(f"merged {merged} -> {MERGED}", flush=True)
    if skipped:
        print("skipped:", ", ".join(row["id"] for row in skipped), flush=True)


if __name__ == "__main__":
    main()
