#!/usr/bin/env python3
"""Download the 24 clean free Idaho and Colorado county parcel sources.

Copies parcel id, owner name, and acres only. Mailing addresses, situs,
values, phones, emails, and sale data are not requested. Chaffee, Delta,
and Phillips stay out because of license flags.

  ETL_WORKERS=6 python3 scripts/etl/fetch_county_expansion.py
  ETL_WORKERS=6 python3 scripts/etl/fetch_county_expansion.py --only adams,clark
  python3 scripts/etl/fetch_county_expansion.py --verify-only
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time
import traceback
import urllib.parse
from concurrent.futures import ThreadPoolExecutor

from arcgis_resume import ArcGISError, esri_geometry, fetch_json
from state_fields import co_parcel, id_parcel

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ID_WORK = os.path.join(ROOT, "data", "etl-work", "id", "parcels")
CO_WORK = os.path.join(ROOT, "data", "etl-work", "co", "parcels")
ID_OUT = os.path.join(ID_WORK, "expansion")
CO_OUT = os.path.join(CO_WORK, "expansion")

# Restricted Colorado counties are listed only so a mistaken --only cannot
# pull them. They are never downloaded.
RESTRICTED_CO = ("Chaffee", "Delta", "Phillips")

SOURCES = [
    {
        "id": "adams",
        "state": "ID",
        "county": "Adams",
        "fips": "16003",
        "url": "https://services9.arcgis.com/ab7oZGsZDc90ZJE2/arcgis/rest/services/Parcels/FeatureServer/0",
        "fields": "OBJECTID,PARCEL_ID,PM_MAIL_NM,Acres",
        "owners": ("PM_MAIL_NM",),
        "pids": ("PARCEL_ID",),
        "acres": ("Acres",),
        "oids": ("OBJECTID",),
        "source": "Adams County Assessor",
        "owners_shown": True,
    },
    {
        "id": "benewah",
        "state": "ID",
        "county": "Benewah",
        "fips": "16009",
        "url": "https://services1.arcgis.com/CNPdEkvnGl65jCX8/arcgis/rest/services/Benewah_County_Parcels/FeatureServer/0",
        "fields": "FID,OBJECTID,Parcel,pin,DisplayNam,GIS_Acres,TotalAcres,LegalAcres",
        "owners": ("DisplayNam",),
        "pids": ("pin", "Parcel", "PINforGIS"),
        "acres": ("LegalAcres", "TotalAcres", "GIS_Acres"),
        "oids": ("OBJECTID", "FID"),
        "source": "Idaho ITS",
        "owners_shown": True,
    },
    {
        "id": "bonner",
        "state": "ID",
        "county": "Bonner",
        "fips": "16017",
        "url": "https://cloudgis.bonnercountyid.gov/server/rest/services/Map_Services/Cadastral_Public/MapServer/0",
        "fields": "objectid,pin,owner1,owner2,lglacres",
        "owners": ("owner1", "owner2"),
        "pids": ("pin",),
        "acres": ("lglacres",),
        "oids": ("objectid",),
        "source": "Bonner County GIS",
        "owners_shown": True,
    },
    {
        "id": "boundary",
        "state": "ID",
        "county": "Boundary",
        "fips": "16021",
        "url": "https://services1.arcgis.com/CNPdEkvnGl65jCX8/arcgis/rest/services/Boundary_Parcels_Public/FeatureServer/0",
        "fields": "FID,parcel_id,ps_mail_nm,ps_pv_acre",
        "owners": ("ps_mail_nm",),
        "pids": ("parcel_id",),
        "acres": ("ps_pv_acre",),
        "oids": ("FID",),
        "source": "Idaho ITS",
        "owners_shown": True,
    },
    {
        "id": "canyon",
        "state": "ID",
        "county": "Canyon",
        "fips": "16027",
        "url": "https://services1.arcgis.com/Qqv4dYPC8Vv8e3c3/arcgis/rest/services/D3_Parcels/FeatureServer/1",
        "fields": "OBJECTID_1,PIN,ACCOUNT,OwnerName,OwnerSec,ACRES,Acres_1",
        "owners": ("OwnerName", "OwnerSec"),
        "pids": ("PIN", "ACCOUNT", "AIN"),
        "acres": ("ACRES", "Acres_1"),
        "oids": ("OBJECTID_1", "ObjectID"),
        "source": "Idaho Transportation Department District 3",
        "owners_shown": True,
    },
    {
        "id": "cassia",
        "state": "ID",
        "county": "Cassia",
        "fips": "16031",
        "url": "https://services5.arcgis.com/KM00R7oq4pAOgM9q/ArcGIS/rest/services/2023Parcels/FeatureServer/0",
        "fields": "FID,OBJECTID,Parcel_Num,Owner1,Owner2",
        "owners": ("Owner1", "Owner2"),
        "pids": ("Parcel_Num",),
        "acres": (),
        "oids": ("OBJECTID", "FID"),
        "source": "Cassia County",
        "owners_shown": True,
    },
    {
        "id": "clark",
        "state": "ID",
        "county": "Clark",
        "fips": "16033",
        "url": "https://maps.terragis.net/clarkid/json-data/parcels.topo.json",
        "kind": "topojson",
        "source": "Clark County TerraGIS",
        "owners_shown": False,
    },
    {
        "id": "clearwater",
        "state": "ID",
        "county": "Clearwater",
        "fips": "16035",
        "url": "https://services2.arcgis.com/bkAz0G7Qq4dmkYCg/arcgis/rest/services/ParcelOwnership_view/FeatureServer/3",
        "fields": "FID,PARCEL_ID,PIN,Owner1,Owner2,ACRES,LegalAcres",
        "owners": ("Owner1", "Owner2"),
        "pids": ("PARCEL_ID", "PIN"),
        "acres": ("LegalAcres", "ACRES"),
        "oids": ("FID",),
        "source": "Clearwater County GIS",
        "owners_shown": True,
    },
    {
        "id": "elmore",
        "state": "ID",
        "county": "Elmore",
        "fips": "16039",
        "url": "https://services1.arcgis.com/Qqv4dYPC8Vv8e3c3/arcgis/rest/services/D3_Parcels/FeatureServer/3",
        "fields": "FID,OBJECTID,PARCEL_ID,PM_MAIL_NM,Acres",
        "owners": ("PM_MAIL_NM",),
        "pids": ("PARCEL_ID",),
        "acres": ("Acres",),
        "oids": ("OBJECTID", "FID"),
        "source": "Idaho Transportation Department District 3",
        "owners_shown": True,
    },
    {
        "id": "franklin",
        "state": "ID",
        "county": "Franklin",
        "fips": "16041",
        "url": "https://services5.arcgis.com/p5Cexs4wkcaZvTjT/arcgis/rest/services/Franklin_County_Parcels/FeatureServer/0",
        "fields": "OBJECTID,PIN,TAXID,Owner1,Owner2,LglAcres",
        "owners": ("Owner1", "Owner2"),
        "pids": ("PIN", "TAXID"),
        "acres": ("LglAcres",),
        "oids": ("OBJECTID",),
        "source": "Franklin County / City of Preston",
        "owners_shown": True,
    },
    {
        "id": "fremont",
        "state": "ID",
        "county": "Fremont",
        "fips": "16043",
        "url": "https://services6.arcgis.com/tNgqqEFlzKrVeDPz/arcgis/rest/services/ownership/FeatureServer/64",
        "fields": "FID,pidn,name1,name2,totacre",
        "owners": ("name1", "name2"),
        "pids": ("pidn",),
        "acres": ("totacre",),
        "oids": ("FID",),
        "source": "Fremont County Idaho",
        "owners_shown": True,
    },
    {
        "id": "gem",
        "state": "ID",
        "county": "Gem",
        "fips": "16045",
        "url": "https://services7.arcgis.com/IG8lUXQpcTiHlZLc/arcgis/rest/services/Parcels_Public_view/FeatureServer/0",
        "fields": "OBJECTID,PIN,OwnerName1,OwnerName2",
        "owners": ("OwnerName1", "OwnerName2"),
        "pids": ("PIN",),
        "acres": (),
        "oids": ("OBJECTID",),
        "source": "Gem County GIS",
        "owners_shown": True,
    },
    {
        "id": "kootenai",
        "state": "ID",
        "county": "Kootenai",
        "fips": "16055",
        "url": "https://services1.arcgis.com/igNkUJZ7SGoMjDNi/arcgis/rest/services/ParcelsFull_KC/FeatureServer/7",
        "fields": "OBJECTID,PIN,Serial,Name,Acres",
        "owners": ("Name",),
        "pids": ("PIN", "Serial", "PID"),
        "acres": ("Acres",),
        "oids": ("OBJECTID",),
        "source": "Kootenai County parcels (public AGOL copy)",
        "owners_shown": True,
    },
    {
        "id": "latah",
        "state": "ID",
        "county": "Latah",
        "fips": "16057",
        "url": "https://gis.latah.id.us/arcgis/rest/services/Parcels/MapServer/0",
        "fields": "OBJECTID,PARCEL_ID,PM_MAIL_NM",
        "owners": ("PM_MAIL_NM",),
        "pids": ("PARCEL_ID",),
        "acres": (),
        "oids": ("OBJECTID",),
        "source": "Latah County GIS",
        "owners_shown": True,
    },
    {
        "id": "lewis",
        "state": "ID",
        "county": "Lewis",
        "fips": "16061",
        "url": "https://services6.arcgis.com/MzNRwfxJp71yxjQd/arcgis/rest/services/POL_Parcels/FeatureServer/4",
        "fields": "OBJECTID_1,OBJECTID,PARCEL_ID,pin,DisplayNam,Acres,TotalAcres,LegalAcres",
        "owners": ("DisplayNam",),
        "pids": ("PARCEL_ID", "pin"),
        "acres": ("LegalAcres", "TotalAcres", "Acres"),
        "oids": ("OBJECTID_1", "OBJECTID"),
        "source": "Lewis County parcels (public AGOL copy)",
        "owners_shown": True,
    },
    {
        "id": "madison",
        "state": "ID",
        "county": "Madison",
        "fips": "16065",
        "url": "https://madison.rexburg.org/mrgis/rest/services/Data/Parcels/MapServer/0",
        "fields": "OBJECTID,PARCEL_ID,OWNER1,OWNER2,ASR_ACRES,GISACRES",
        "owners": ("OWNER1", "OWNER2"),
        "pids": ("PARCEL_ID",),
        "acres": ("ASR_ACRES", "GISACRES"),
        "oids": ("OBJECTID",),
        "source": "Madison County Assessor",
        "owners_shown": True,
    },
    {
        "id": "owyhee",
        "state": "ID",
        "county": "Owyhee",
        "fips": "16073",
        "url": "https://services1.arcgis.com/Qqv4dYPC8Vv8e3c3/arcgis/rest/services/D3_Parcels/FeatureServer/6",
        "fields": "FID,OBJECTID,PIN,RP_NUMBER,Owner1,Owner2,ACRES,Acreage",
        "owners": ("Owner1", "Owner2"),
        "pids": ("PIN", "RP_NUMBER", "ParcID"),
        "acres": ("Acreage", "ACRES"),
        "oids": ("OBJECTID", "FID"),
        "source": "Idaho Transportation Department District 3",
        "owners_shown": True,
    },
    {
        "id": "power",
        "state": "ID",
        "county": "Power",
        "fips": "16077",
        "url": "https://services.arcgis.com/cfmdyB05xBau1dNQ/arcgis/rest/services/PowerCounty_Parcels/FeatureServer/0",
        "fields": "FID,OBJECTID,Parcel_Num,ANMOWNER1,ANMOWNER2,ANMTTLACRS",
        "owners": ("ANMOWNER1", "ANMOWNER2"),
        "pids": ("Parcel_Num", "ANMPARCEL"),
        "acres": ("ANMTTLACRS",),
        "oids": ("OBJECTID", "FID"),
        "source": "Power County parcels (public AGOL copy)",
        "owners_shown": True,
    },
    {
        "id": "shoshone",
        "state": "ID",
        "county": "Shoshone",
        "fips": "16079",
        "url": "https://services1.arcgis.com/CNPdEkvnGl65jCX8/arcgis/rest/services/Shoshone_County_Parcels/FeatureServer/0",
        "fields": "FID,OBJECTID,ID,PV_ID,Owner_Full,OWNER,GIS_Acre",
        "owners": ("Owner_Full", "OWNER"),
        "pids": ("PV_ID", "ID"),
        "acres": ("GIS_Acre",),
        "oids": ("OBJECTID", "FID"),
        "source": "Idaho ITS",
        "owners_shown": True,
    },
    {
        "id": "twin-falls",
        "state": "ID",
        "county": "Twin Falls",
        "fips": "16083",
        "url": "https://services3.arcgis.com/2lFfYsoBD697ZuE3/arcgis/rest/services/TFCO_Parcels_08_2025/FeatureServer/0",
        "fields": "FID,PARCEL_ID,PM_MAIL_NM,Acres",
        "owners": ("PM_MAIL_NM",),
        "pids": ("PARCEL_ID",),
        "acres": ("Acres",),
        "oids": ("FID",),
        "source": "Twin Falls County parcels (City of Buhl AGOL copy)",
        "owners_shown": True,
    },
    {
        "id": "costilla",
        "state": "CO",
        "county": "Costilla",
        "fips": "08023",
        "url": "https://services7.arcgis.com/qznFlX1g8SfaPebZ/arcgis/rest/services/CostillaParcelsOct2026/FeatureServer/8",
        "fields": "OBJECTID,Parcel,ParcelNum,Owner_Name,Additional_Owners,Total_Area",
        "owners": ("Owner_Name", "Additional_Owners"),
        "pids": ("ParcelNum", "Parcel"),
        "acres": ("Total_Area",),
        "oids": ("OBJECTID",),
        "source": "Costilla County",
        "owners_shown": True,
    },
    {
        "id": "las-animas",
        "state": "CO",
        "county": "Las Animas",
        "fips": "08071",
        "url": "https://services7.arcgis.com/NWWOCaXnjdetEWUz/arcgis/rest/services/LasAnimasParcels/FeatureServer/2",
        "fields": "OBJECTID,ParcelNo,ParcelNum,PARCELNB,NAME,CalcAcres,DeededAcres,ACRES",
        "owners": ("NAME",),
        "pids": ("ParcelNum", "PARCELNB", "ParcelNo", "ACCOUNTNO"),
        "acres": ("DeededAcres", "ACRES", "CalcAcres"),
        "oids": ("OBJECTID",),
        "source": "Las Animas County",
        "owners_shown": True,
    },
    {
        "id": "mineral",
        "state": "CO",
        "county": "Mineral",
        "fips": "08079",
        "url": "https://services7.arcgis.com/QRZ3Fl7A33hVHixV/arcgis/rest/services/Parcels_Mineral2/FeatureServer/0",
        "fields": "OBJECTID,PARCEL,PARCELNB,PIN,ACCOUNTNO,NAME,ACRES,Acreage",
        "owners": ("NAME",),
        "pids": ("PARCELNB", "PIN", "PARCEL", "ACCOUNTNO"),
        "acres": ("ACRES", "Acreage"),
        "oids": ("OBJECTID",),
        "source": "Mineral County Assessor",
        "owners_shown": True,
    },
    {
        "id": "montrose",
        "state": "CO",
        "county": "Montrose",
        "fips": "08085",
        "url": "https://mcmap.montrosecounty.net/server/rest/services/MontroseCounty/FeatureServer/47",
        "fields": "objectid,accountno,assessorsi,name",
        "owners": ("name",),
        "pids": ("assessorsi", "accountno"),
        "acres": (),
        "oids": ("objectid",),
        "source": "Montrose County Assessor",
        "owners_shown": True,
    },
]


def _lookup(props: dict, keys) -> str:
    wanted = {key.lower() for key in keys}
    for key, value in (props or {}).items():
        short = str(key).rsplit(".", 1)[-1]
        if short.lower() in wanted and value not in (None, ""):
            text = " ".join(str(value).split())
            if text:
                return text
    return ""


def _number(props: dict, keys):
    text = _lookup(props, keys)
    if not text:
        return None
    try:
        value = float(text)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(value) or value <= 0:
        return None
    return value


def work_dir(source: dict) -> str:
    root = ID_OUT if source["state"] == "ID" else CO_OUT
    return os.path.join(root, source["id"])


def out_path(source: dict) -> str:
    return os.path.join(work_dir(source), f"{source['id']}.geojsonl")


def layer_count(url: str) -> int:
    payload = fetch_json(
        f"{url.rstrip('/')}/query?"
        + urllib.parse.urlencode({"where": "1=1", "returnCountOnly": "true", "f": "json"})
    )
    return int(payload.get("count") or 0)


def layer_ids(url: str) -> list[int]:
    payload = fetch_json(
        f"{url.rstrip('/')}/query?"
        + urllib.parse.urlencode({"where": "1=1", "returnIdsOnly": "true", "f": "json"})
    )
    ids = payload.get("objectIds") or []
    if ids:
        return [int(item) for item in ids]
    # Some MapServers cap returnIdsOnly. Walk the object-id field.
    meta = fetch_json(f"{url.rstrip('/')}?f=json")
    oid = meta.get("objectIdField") or "OBJECTID"
    found: list[int] = []
    last = 0
    while True:
        where = "1=1" if last == 0 else f"{oid}>{last}"
        page = fetch_json(
            f"{url.rstrip('/')}/query?"
            + urllib.parse.urlencode(
                {
                    "where": where,
                    "returnIdsOnly": "true",
                    "orderByFields": f"{oid} ASC",
                    "f": "json",
                }
            )
        )
        batch = [int(item) for item in (page.get("objectIds") or [])]
        if not batch:
            break
        found.extend(batch)
        last = max(batch)
        if not page.get("exceededTransferLimit"):
            break
    return sorted(set(found))


def features_by_ids(url: str, ids: list[int], fields: str) -> list[dict]:
    if not ids:
        return []
    params = {
        "objectIds": ",".join(str(item) for item in ids),
        "outFields": fields,
        "returnGeometry": "true",
        "outSR": "4326",
        "f": "geojson",
    }
    payload = fetch_json(f"{url.rstrip('/')}/query?{urllib.parse.urlencode(params)}")
    if payload.get("type") == "FeatureCollection":
        return payload.get("features") or []
    features = []
    for row in payload.get("features") or []:
        attrs = row.get("attributes") or row.get("properties") or {}
        geom = row.get("geometry")
        if isinstance(geom, dict) and geom.get("type") and geom.get("coordinates") is not None:
            geometry = geom
        else:
            geometry = esri_geometry(geom)
        features.append({"type": "Feature", "properties": attrs, "geometry": geometry})
    return features


def _ring_ok(ring) -> bool:
    if not isinstance(ring, list) or len(ring) < 4:
        return False
    for pair in ring:
        if not isinstance(pair, (list, tuple)) or len(pair) < 2:
            return False
        lon, lat = pair[0], pair[1]
        if not isinstance(lon, (int, float)) or not isinstance(lat, (int, float)):
            return False
        if not math.isfinite(lon) or not math.isfinite(lat):
            return False
        if abs(lon) > 180 or abs(lat) > 90:
            return False
    return True


def valid_geometry(geometry) -> bool:
    if not geometry or not isinstance(geometry, dict):
        return False
    kind = geometry.get("type")
    coords = geometry.get("coordinates")
    if kind == "Polygon":
        return bool(coords) and all(_ring_ok(ring) for ring in coords)
    if kind == "MultiPolygon":
        return bool(coords) and all(poly and all(_ring_ok(ring) for ring in poly) for poly in coords)
    return False


def normalize_props(source: dict, raw: dict) -> dict:
    raw = dict(raw or {})
    oid = _lookup(raw, source.get("oids") or ("OBJECTID", "FID", "objectid"))
    pid = _lookup(raw, source.get("pids") or ())
    owners = []
    for key in source.get("owners") or ():
        text = _lookup(raw, (key,))
        if text:
            owners.append(text)
    acres = _number(raw, source.get("acres") or ())
    mapped = {
        "OBJECTID": oid,
        "PARCEL_ID": pid,
        "parcel_id": pid,
        "OWNER1": owners[0] if owners else "",
        "OWNER2": owners[1] if len(owners) > 1 else "",
        "owner": owners[0] if owners else "",
        "owner2": owners[1] if len(owners) > 1 else "",
        "ASR_ACRES": acres,
        "landAcres": acres,
        "countyName": source["county"],
        "County": source["county"],
        "countyFips": source["fips"],
        "FIPS": source["fips"],
    }
    if source["state"] == "ID":
        props = id_parcel(mapped, county=source["county"], fips=source["fips"], source=source["source"])
    else:
        props = co_parcel(mapped)
        props["src"] = source["source"]
        props["cty"] = source["county"]
        # County object ids collide with the OIT statewide OBJECTID gid.
        try:
            fi = int(source["fips"])
            oid_n = int(float(str(oid)))
            props["gid"] = str(fi * 100_000_000 + oid_n)
        except (TypeError, ValueError):
            pass
    if not source.get("owners_shown"):
        props.pop("o", None)
    if not props.get("pid") and pid:
        props["pid"] = pid
    if not props.get("pid") and oid:
        props["pid"] = f"{source['id']}-{oid}"
    return props


def convert_feature(source: dict, feature: dict):
    geometry = feature.get("geometry")
    if not valid_geometry(geometry):
        return None
    props = normalize_props(source, feature.get("properties") or {})
    if not props.get("gid") or not props.get("pid"):
        return None
    return {"type": "Feature", "properties": props, "geometry": geometry}


def _mercator_to_wgs84(x: float, y: float) -> list[float]:
    lon = (x / 20037508.342789244) * 180.0
    lat = (y / 20037508.342789244) * 180.0
    lat = 180.0 / math.pi * (2.0 * math.atan(math.exp(lat * math.pi / 180.0)) - math.pi / 2.0)
    return [lon, lat]


def _decode_arc(arc, transform) -> list[list[float]]:
    x = 0
    y = 0
    coords = []
    scale = (transform or {}).get("scale") or [1, 1]
    translate = (transform or {}).get("translate") or [0, 0]
    for dx, dy in arc:
        x += dx
        y += dy
        coords.append(_mercator_to_wgs84(x * scale[0] + translate[0], y * scale[1] + translate[1]))
    return coords


def _ring_from_arcs(arcs, decoded, indexes) -> list[list[float]]:
    ring: list[list[float]] = []
    for index in indexes:
        if index >= 0:
            piece = decoded[index]
        else:
            piece = list(reversed(decoded[~index]))
        if ring:
            ring.extend(piece[1:])
        else:
            ring.extend(piece)
    if ring and ring[0] != ring[-1]:
        ring.append(ring[0])
    return ring


def topojson_features(path_or_url: str) -> list[dict]:
    if path_or_url.startswith("http"):
        payload = fetch_json(path_or_url)
    else:
        with open(path_or_url, encoding="utf-8") as fh:
            payload = json.load(fh)
    transform = payload.get("transform")
    arcs = payload.get("arcs") or []
    decoded = [_decode_arc(arc, transform) for arc in arcs]
    objects = payload.get("objects") or {}
    collection = objects.get("parcels") or next(iter(objects.values()), {})
    features = []
    for index, geom in enumerate(collection.get("geometries") or [], start=1):
        kind = geom.get("type")
        props = dict(geom.get("properties") or {})
        props["OBJECTID"] = index
        label = str(props.get("id") or "").strip()
        props["PARCEL_ID"] = label or f"clark-{index}"
        if kind == "Polygon":
            rings = [_ring_from_arcs(arcs, decoded, ring) for ring in geom.get("arcs") or []]
            geometry = {"type": "Polygon", "coordinates": rings}
        elif kind == "MultiPolygon":
            polys = []
            for poly in geom.get("arcs") or []:
                polys.append([_ring_from_arcs(arcs, decoded, ring) for ring in poly])
            geometry = {"type": "MultiPolygon", "coordinates": polys}
        else:
            continue
        features.append({"type": "Feature", "properties": props, "geometry": geometry})
    return features


def write_geojsonl(path: str, features: list[dict]) -> int:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    count = 0
    with open(path, "w", encoding="utf-8") as fh:
        for feature in features:
            fh.write(json.dumps(feature, separators=(",", ":"), ensure_ascii=False))
            fh.write("\n")
            count += 1
    return count


def pull_arcgis(source: dict, limit: int | None = None) -> dict:
    url = source["url"]
    live = layer_count(url)
    ids = layer_ids(url)
    if limit is not None:
        ids = ids[:limit]
    meta = fetch_json(f"{url.rstrip('/')}?f=json")
    max_rec = int(meta.get("maxRecordCount") or 500)
    batch = max(1, min(max_rec, 400 if source["id"] != "montrose" else 80))
    workers = max(1, int(os.environ.get("ETL_WORKERS", "4")))
    written = []
    skipped = 0
    owners = 0
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for start in range(0, len(ids), batch * workers):
            chunks = [ids[i:i + batch] for i in range(start, min(len(ids), start + batch * workers), batch)]
            pages = list(pool.map(lambda part: features_by_ids(url, part, source["fields"]), chunks))
            for page in pages:
                for feature in page:
                    mapped = convert_feature(source, feature)
                    if not mapped:
                        skipped += 1
                        continue
                    written.append(mapped)
                    if mapped["properties"].get("o"):
                        owners += 1
            print(f"{source['id']} {min(start + batch * workers, len(ids))}/{len(ids)} (+{len(written)})", flush=True)
    path = out_path(source)
    write_geojsonl(path, written)
    stats = {
        "id": source["id"],
        "state": source["state"],
        "county": source["county"],
        "url": url,
        "live_count": live,
        "id_count": len(ids) if limit is None else live,
        "written": len(written),
        "skipped": skipped,
        "with_owner": owners,
        "owner_pct": round(100.0 * owners / len(written), 1) if written else 0,
        "out": path,
    }
    stats_path = os.path.join(work_dir(source), "stats.json")
    with open(stats_path, "w", encoding="utf-8") as fh:
        json.dump(stats, fh, indent=2)
        fh.write("\n")
    return stats


def pull_clark(source: dict, limit: int | None = None) -> dict:
    features = topojson_features(source["url"])
    live = len(features)
    if limit is not None:
        features = features[:limit]
    written = []
    skipped = 0
    for feature in features:
        mapped = convert_feature(source, feature)
        if not mapped:
            skipped += 1
            continue
        written.append(mapped)
    path = out_path(source)
    write_geojsonl(path, written)
    stats = {
        "id": source["id"],
        "state": source["state"],
        "county": source["county"],
        "url": source["url"],
        "live_count": live,
        "id_count": live,
        "written": len(written),
        "skipped": skipped,
        "with_owner": 0,
        "owner_pct": 0,
        "out": path,
    }
    os.makedirs(work_dir(source), exist_ok=True)
    with open(os.path.join(work_dir(source), "stats.json"), "w", encoding="utf-8") as fh:
        json.dump(stats, fh, indent=2)
        fh.write("\n")
    return stats


def merge_state(state: str) -> str:
    root = ID_OUT if state == "ID" else CO_OUT
    dest = os.path.join(root, f"{state.lower()}-expansion.geojsonl")
    os.makedirs(root, exist_ok=True)
    count = 0
    seen = set()
    with open(dest, "w", encoding="utf-8") as out:
        for source in SOURCES:
            if source["state"] != state:
                continue
            path = out_path(source)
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
    print(f"merged {state} expansion {count} -> {dest}", flush=True)
    return dest


def verify_stats(rows: list[dict], tolerance: float = 0.02) -> list[str]:
    problems = []
    for row in rows:
        live = int(row.get("live_count") or 0)
        written = int(row.get("written") or 0)
        if live <= 0:
            problems.append(f"{row['county']}: live count is {live}")
            continue
        skipped = int(row.get("skipped") or 0)
        # Empty-shell rows with no geometry are skipped. Count those toward the live total.
        accounted = written + skipped
        delta = abs(accounted - live) / live
        if delta > tolerance:
            problems.append(
                f"{row['county']}: wrote {written} skipped {skipped} vs live {live} ({delta:.1%} off)"
            )
        elif written / live < 0.95:
            problems.append(
                f"{row['county']}: wrote {written} vs live {live} ({written / live:.1%} kept)"
            )
    return problems


def main() -> None:
    parser = argparse.ArgumentParser(description="Download 24 clean Idaho and Colorado county parcel sources")
    parser.add_argument("--only", default="", help="Comma-separated source ids")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()
    wanted = {item.strip() for item in args.only.split(",") if item.strip()}
    if wanted & {name.lower().replace(" ", "-") for name in RESTRICTED_CO}:
        raise SystemExit("Chaffee, Delta, and Phillips are license-restricted and are not ingested")
    os.makedirs(ID_OUT, exist_ok=True)
    os.makedirs(CO_OUT, exist_ok=True)
    results = []
    skipped = []
    for source in SOURCES:
        if wanted and source["id"] not in wanted:
            continue
        print(f"== {source['state']} {source['county']}", flush=True)
        try:
            if source.get("kind") == "topojson":
                stats = pull_clark(source, limit=args.limit)
            else:
                stats = pull_arcgis(source, limit=args.limit)
        except (ArcGISError, OSError, TimeoutError, json.JSONDecodeError, ValueError) as exc:
            print(f"SKIP {source['id']}: {exc}", flush=True)
            skipped.append({"id": source["id"], "reason": str(exc)})
            continue
        except Exception as exc:
            print(f"SKIP {source['id']}: {exc}\n{traceback.format_exc()}", flush=True)
            skipped.append({"id": source["id"], "reason": str(exc)})
            continue
        results.append(stats)
        print(
            f"{source['county']}: wrote {stats['written']} / live {stats['live_count']} "
            f"owners {stats['owner_pct']}% skipped {stats['skipped']}",
            flush=True,
        )
    merge_state("ID")
    merge_state("CO")
    report = {"fetched": time.strftime("%Y-%m-%d"), "sources": results, "skipped": skipped}
    report_path = os.path.join(ROOT, "data", "etl-work", "county-expansion-stats.json")
    os.makedirs(os.path.dirname(report_path), exist_ok=True)
    with open(report_path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2)
        fh.write("\n")
    problems = [] if args.limit is not None else verify_stats(results)
    if problems:
        print("COUNT MISMATCH:", *problems, sep="\n  ", flush=True)
    if skipped:
        print("skipped:", ", ".join(row["id"] for row in skipped), flush=True)
    if args.verify_only:
        return
    if skipped or problems:
        sys.exit(1)


if __name__ == "__main__":
    main()
