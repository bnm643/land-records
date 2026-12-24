#!/usr/bin/env python3
"""Utah statewide parcels from UGRC, with Land Information Record attributes where a county publishes them.

Preferred official source: UGRC Open SGID PostGIS, the same county parcel
and LIR tables published on gis.utah.gov.
  postgresql://agrc:agrc@opensgid.ugrc.utah.gov:5432/opensgid
  cadastre.{county}_county_parcels
  cadastre.{county}_county_parcels_lir
  https://gis.utah.gov/products/sgid/cadastre/parcels/

FeatureServer fallback:
  https://services1.arcgis.com/99lidPhWCzftIe9K/arcgis/rest/services/UtahStatewideParcels/FeatureServer/0

The UGRC statewide layer and the published LIR schema do not include an
owner-name column. OWN_TYPE is a class (private, federal, state), not a person.
The recorder phone number, parcel situs address, city, and ZIP are not copied.
The parcel still carries the parcel id, county, acres when the LIR has them,
and the county or assessor link (CoParcel_URL or ASSESSOR_SRC). If a future
LIR field is named OWNER, OWNER_NAME, or OWN_NAME, that name is copied.

1,605,612 statewide parcels on 2026-12-24. 29 counties.

  python3 scripts/etl/fetch_ut_parcels.py
  python3 scripts/etl/fetch_ut_parcels.py --source arcgis --limit 20
  bash scripts/etl/build_ut_parcel_tiles.sh
"""

from __future__ import annotations

import argparse
import json
import os
import re

from arcgis_resume import features_by_ids, fetch_json, object_ids, pull_layer
from parcel_bulk import write_stats
from state_fields import clean, record_id, ut_parcel

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "data", "etl-work", "ut", "parcels")
ORG = "https://services1.arcgis.com/99lidPhWCzftIe9K/arcgis/rest/services"
PARCELS = f"{ORG}/UtahStatewideParcels/FeatureServer/0"
CATALOG = f"{ORG}?f=pjson"
LIR_WANTED = ("PARCEL_ID", "SERIAL_NUM", "COUNTY_NAME", "PARCEL_ACRES", "ASSESSOR_SRC", "OWNER", "OWNER_NAME", "OWN_NAME", "OwnerName")
OPENSGID = {
    "host": "opensgid.ugrc.utah.gov",
    "port": 5432,
    "dbname": "opensgid",
    "user": "agrc",
    "password": "agrc",
}
UT_COUNTIES = {
    "beaver": "Beaver",
    "box_elder": "Box Elder",
    "cache": "Cache",
    "carbon": "Carbon",
    "daggett": "Daggett",
    "davis": "Davis",
    "duchesne": "Duchesne",
    "emery": "Emery",
    "garfield": "Garfield",
    "grand": "Grand",
    "iron": "Iron",
    "juab": "Juab",
    "kane": "Kane",
    "millard": "Millard",
    "morgan": "Morgan",
    "piute": "Piute",
    "rich": "Rich",
    "salt_lake": "Salt Lake",
    "san_juan": "San Juan",
    "sanpete": "Sanpete",
    "sevier": "Sevier",
    "summit": "Summit",
    "tooele": "Tooele",
    "uintah": "Uintah",
    "utah": "Utah",
    "wasatch": "Wasatch",
    "washington": "Washington",
    "wayne": "Wayne",
    "weber": "Weber",
}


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


def convert_arcgis(feature, lir):
    raw = feature.get("properties") or {}
    county = clean(raw.get("County"))
    pid = clean(raw.get("PARCEL_ID"))
    extra = lir.get(f"{county_key(county)}|{pid}") if county and pid else None
    props = ut_parcel(raw, extra)
    if not props.get("gid"):
        return None
    return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}


def fetch_opensgid(limit: int | None) -> dict:
    try:
        import psycopg2
        import psycopg2.extras
    except ImportError as exc:
        raise SystemExit("psycopg2 is required for the Open SGID parcel extract") from exc

    os.makedirs(WORK, exist_ok=True)
    out = os.path.join(WORK, "ut-parcels.geojsonl")
    tmp = out + ".tmp"
    stats = {"features": 0, "owners": 0, "acres": 0, "counties": set(), "dropped": 0}
    conn = psycopg2.connect(connect_timeout=30, **OPENSGID)
    gid = 0
    try:
        with open(tmp, "w", encoding="utf-8") as outgoing:
            for slug, county in UT_COUNTIES.items():
                parcels = f"cadastre.{slug}_county_parcels"
                lir = f"cadastre.{slug}_county_parcels_lir"
                with conn.cursor() as meta:
                    meta.execute(
                        """
                        SELECT column_name FROM information_schema.columns
                        WHERE table_schema='cadastre' AND table_name=%s
                        """,
                        (f"{slug}_county_parcels",),
                    )
                    parcel_cols = {row[0] for row in meta.fetchall()}
                    meta.execute(
                        """
                        SELECT 1 FROM information_schema.tables
                        WHERE table_schema='cadastre' AND table_name=%s
                        """,
                        (f"{slug}_county_parcels_lir",),
                    )
                    has_lir = meta.fetchone() is not None
                    lir_cols = set()
                    if has_lir:
                        meta.execute(
                            """
                            SELECT column_name FROM information_schema.columns
                            WHERE table_schema='cadastre' AND table_name=%s
                            """,
                            (f"{slug}_county_parcels_lir",),
                        )
                        lir_cols = {row[0] for row in meta.fetchall()}
                account = "p.account_num" if "account_num" in parcel_cols else "NULL"
                url = "p.coparcel_url" if "coparcel_url" in parcel_cols else "NULL"
                own = "p.own_type" if "own_type" in parcel_cols else "NULL"
                if has_lir and "parcel_id" in lir_cols:
                    acres = "l.parcel_acres" if "parcel_acres" in lir_cols else "NULL"
                    assessor = "l.assessor_src" if "assessor_src" in lir_cols else "NULL"
                    lir_county = "l.county_name" if "county_name" in lir_cols else "NULL"
                    sql = f"""
                        SELECT p.parcel_id, {url} AS coparcel_url, {own} AS own_type, {account} AS account_num,
                               {acres} AS parcel_acres, {assessor} AS assessor_src, {lir_county} AS county_name,
                               ST_AsGeoJSON(ST_Transform(p.shape, 4326), 6) AS geom
                        FROM {parcels} p
                        LEFT JOIN (
                          SELECT DISTINCT ON (parcel_id)
                                 parcel_id,
                                 {"parcel_acres" if "parcel_acres" in lir_cols else "NULL::numeric AS parcel_acres"},
                                 {"assessor_src" if "assessor_src" in lir_cols else "NULL::varchar AS assessor_src"},
                                 {"county_name" if "county_name" in lir_cols else "NULL::varchar AS county_name"}
                          FROM {lir}
                          WHERE parcel_id IS NOT NULL AND parcel_id <> ''
                          ORDER BY parcel_id, parcel_acres DESC NULLS LAST
                        ) l ON l.parcel_id = p.parcel_id
                        WHERE p.shape IS NOT NULL
                    """
                else:
                    sql = f"""
                        SELECT p.parcel_id, {url} AS coparcel_url, {own} AS own_type, {account} AS account_num,
                               NULL AS parcel_acres, NULL AS assessor_src, NULL AS county_name,
                               ST_AsGeoJSON(ST_Transform(p.shape, 4326), 6) AS geom
                        FROM {parcels} p
                        WHERE p.shape IS NOT NULL
                    """
                print(f"{county} querying", flush=True)
                with conn.cursor(name=f"ut_{slug}", cursor_factory=psycopg2.extras.DictCursor) as cur:
                    cur.itersize = 2000
                    cur.execute(sql)
                    county_rows = 0
                    for row in cur:
                        if limit is not None and stats["features"] >= limit:
                            break
                        geom_raw = row["geom"]
                        if not geom_raw:
                            stats["dropped"] += 1
                            continue
                        gid += 1
                        raw = {
                            "OBJECTID": gid,
                            "PARCEL_ID": row["parcel_id"],
                            "County": county,
                            "CoParcel_URL": row["coparcel_url"],
                            "OWN_TYPE": row["own_type"],
                            "ACCOUNT_NUM": row["account_num"],
                        }
                        extra = None
                        if row["parcel_acres"] is not None or row["assessor_src"] or row["county_name"]:
                            extra = {
                                "PARCEL_ACRES": float(row["parcel_acres"]) if row["parcel_acres"] is not None else None,
                                "ASSESSOR_SRC": row["assessor_src"],
                                "COUNTY_NAME": county,
                            }
                        props = ut_parcel(raw, extra)
                        if not props.get("gid"):
                            stats["dropped"] += 1
                            continue
                        outgoing.write(json.dumps({
                            "type": "Feature",
                            "properties": props,
                            "geometry": json.loads(geom_raw),
                        }, separators=(",", ":")))
                        outgoing.write("\n")
                        stats["features"] += 1
                        county_rows += 1
                        if props.get("o"):
                            stats["owners"] += 1
                        if props.get("ac") is not None:
                            stats["acres"] += 1
                        if props.get("cty"):
                            stats["counties"].add(props["cty"])
                    print(f"{county} {county_rows}", flush=True)
                if limit is not None and stats["features"] >= limit:
                    break
    finally:
        conn.close()
    os.replace(tmp, out)
    stats["counties"] = sorted(stats["counties"])
    stats["county_count"] = len(stats["counties"])
    stats["owner_fill_pct"] = round(100.0 * stats["owners"] / stats["features"], 2) if stats["features"] else 0.0
    write_stats(os.path.join(WORK, "ut-parcels-stats.json"), stats)
    print({k: stats[k] for k in ("features", "owners", "county_count", "owner_fill_pct", "dropped")})
    return stats


def fetch_arcgis(limit: int | None, refresh_ids: bool, skip_lir: bool) -> None:
    lir = {} if skip_lir else load_lir(limit, refresh_ids)

    def convert(feature):
        return convert_arcgis(feature, lir)

    pull_layer(
        PARCELS,
        WORK,
        os.path.join(WORK, "ut-parcels.geojsonl"),
        "OBJECTID,PARCEL_ID,County,CoParcel_URL,OWN_TYPE,ACCOUNT_NUM",
        lambda props: record_id(props, "County", "PARCEL_ID"),
        limit=limit,
        refresh_ids=refresh_ids,
        map_feature=convert,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Utah parcels")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--refresh-ids", action="store_true")
    parser.add_argument("--skip-lir", action="store_true")
    parser.add_argument("--source", choices=("opensgid", "arcgis"), default="opensgid")
    args = parser.parse_args()
    if args.source == "arcgis":
        fetch_arcgis(args.limit, args.refresh_ids, args.skip_lir)
        return
    fetch_opensgid(args.limit)


if __name__ == "__main__":
    main()
