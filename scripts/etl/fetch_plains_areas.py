#!/usr/bin/env python3
"""Fetch small Great Plains basin and district polygons for the map and area picker.

Each source is a live-verified public ArcGIS layer. Geometry is requested in
WGS84 with a modest offset so the shipped GeoJSON stays small enough for the
browser and the x402 worker.
"""

from __future__ import annotations

import json
import os
import urllib.parse
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PUBLIC = os.path.join(ROOT, "public", "data")

SOURCES = [
    {
        "id": "tx-basins",
        "url": "https://services.twdb.texas.gov/arcgis/rest/services/Base/BaseLayerQueryService/MapServer/6",
        "where": "1=1",
        "fields": "BasinName,BasinId",
        "id_field": "BasinId",
        "name_field": "BasinName",
        "offset": 0.002,
    },
    {
        "id": "tx-districts",
        "url": "https://services.twdb.texas.gov/arcgis/rest/services/Base/GroundWaterConservationDistricts/MapServer/0",
        "where": "1=1",
        "fields": "DistrictName,ObjectId",
        "id_field": "ObjectId",
        "name_field": "DistrictName",
        "offset": 0.002,
    },
    {
        "id": "ks-districts",
        "url": "https://services.kansasgis.org/arcgis8/rest/services/wwc5/wwc5_v2/MapServer/9",
        "where": "1=1",
        "fields": "GMD,NAME",
        "id_field": "GMD",
        "name_field": "NAME",
        "offset": 0.002,
    },
    {
        "id": "ok-basins",
        "url": "https://services2.arcgis.com/fI5CUOPa2wdhkCHV/arcgis/rest/services/OWRB_Dashboard_Planning_Basins/FeatureServer/3",
        "where": "OCWP_ID >= 1 AND OCWP_ID < 100",
        "fields": "OCWP_ID,OCWP_NAME,REGION_NAM",
        "id_field": "OCWP_ID",
        "name_field": "OCWP_NAME",
        "offset": 0.002,
    },
    {
        "id": "ok-aquifers",
        "url": "https://services2.arcgis.com/fI5CUOPa2wdhkCHV/arcgis/rest/services/Aquifers/FeatureServer/18",
        "where": "1=1",
        "fields": "OBJECTID,NAME,TYPE,CLASS,UNIT_ID",
        "id_field": "OBJECTID",
        "name_field": "NAME",
        "offset": 0.002,
    },
    {
        "id": "ne-districts",
        "url": "https://gis.ne.gov/Enterprise/rest/services/NaturalResourcesDistrictBoundaries/FeatureServer/0",
        "where": "1=1",
        "fields": "NRD_Name,NRD_Num",
        "id_field": "NRD_Num",
        "name_field": "NRD_Name",
        "offset": 0.002,
    },
    {
        "id": "fl-districts",
        "url": "https://ca.dep.state.fl.us/arcgis/rest/services/Map_Direct/Boundaries/MapServer/9",
        "where": "1=1",
        "fields": "NAME,OBJECTID",
        "id_field": "OBJECTID",
        "name_field": "NAME",
        "offset": 0.002,
    },
]

AREAS = {
    "tx-areas.json": "tx-basins",
    "ok-areas.json": "ok-basins",
    "ks-areas.json": "ks-districts",
    "ne-areas.json": "ne-districts",
}


def fetch_geojson(source: dict) -> dict:
    params = {
        "where": source["where"],
        "outFields": source["fields"],
        "returnGeometry": "true",
        "outSR": "4326",
        "maxAllowableOffset": str(source["offset"]),
        "f": "geojson",
    }
    url = source["url"].rstrip("/") + "/query?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "OpenLandRecords-etl/1.0", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=90) as response:
        payload = json.load(response)
    if payload.get("error"):
        raise RuntimeError(f"{source['id']}: {payload['error']}")
    features = []
    for feature in payload.get("features") or []:
        props = feature.get("properties") or {}
        ident = props.get(source["id_field"])
        name = str(props.get(source["name_field"]) or "").strip()
        if source["id"] == "fl-districts":
            ident = name or ident
            name = {
                "NWFWMD": "Northwest Florida Water Management District",
                "SFWMD": "South Florida Water Management District",
                "SJRWMD": "St. Johns River Water Management District",
                "SRWMD": "Suwannee River Water Management District",
                "SWFWMD": "Southwest Florida Water Management District",
            }.get(str(ident), name)
        if ident in (None, "") or not name:
            continue
        geometry = feature.get("geometry")
        if not geometry:
            continue
        features.append({
            "type": "Feature",
            "properties": {"b": ident, "name": name},
            "geometry": geometry,
        })
    if not features:
        raise RuntimeError(f"{source['id']}: query returned no named polygons")
    return {"type": "FeatureCollection", "features": features}


def bounds_of(geometry: dict) -> list[list[float]]:
    xs: list[float] = []
    ys: list[float] = []

    def walk(node):
        if isinstance(node, (list, tuple)) and node and isinstance(node[0], (int, float)):
            xs.append(float(node[0]))
            ys.append(float(node[1]))
            return
        if isinstance(node, (list, tuple)):
            for child in node:
                walk(child)

    walk(geometry.get("coordinates"))
    return [[min(xs), min(ys)], [max(xs), max(ys)]]


def write_areas(path: str, collection: dict) -> None:
    areas = []
    for feature in collection["features"]:
        props = feature["properties"]
        areas.append({
            "id": str(props["b"]),
            "name": props["name"],
            "b": props["b"],
            "bounds": bounds_of(feature["geometry"]),
        })
    areas.sort(key=lambda row: str(row["name"]))
    with open(path, "w", encoding="utf-8") as fh:
        json.dump({"fetched": "source", "areas": areas}, fh, indent=2)
        fh.write("\n")


def main() -> None:
    written = {}
    for source in SOURCES:
        collection = fetch_geojson(source)
        out = os.path.join(PUBLIC, f"{source['id']}.geojson")
        with open(out, "w", encoding="utf-8") as fh:
            json.dump(collection, fh, separators=(",", ":"))
            fh.write("\n")
        written[source["id"]] = collection
        print(f"Wrote {out} ({len(collection['features'])} features)")
    for filename, layer_id in AREAS.items():
        write_areas(os.path.join(PUBLIC, filename), written[layer_id])
        print(f"Wrote {os.path.join(PUBLIC, filename)}")


if __name__ == "__main__":
    main()
