#!/usr/bin/env python3
"""Colorado water-district outlines and the newest irrigated-lands layer per division.

Writes public/data/co-districts.geojson, data/etl-work/cdss/area-bounds.json,
and data/etl-work/co-pou-raw.geojsonl. Field mapping happens in fetch_cdss.mjs --pou.
"""

from __future__ import annotations

import json
import math
import os
import re
import zipfile

from osgeo import ogr, osr
from shapely.geometry import mapping, shape

ogr.UseExceptions()

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
GIS = os.path.join(ROOT, "data", "etl-work", "cdss", "gis")
CACHE = os.path.join(ROOT, "data", "etl-work", "cdss")
WORK = os.path.join(ROOT, "data", "etl-work")
PUBLIC = os.path.join(ROOT, "public", "data")

DIVISIONS = {
    1: "South Platte",
    2: "Arkansas",
    3: "Rio Grande",
    4: "Gunnison",
    5: "Colorado",
    6: "Yampa/White",
    7: "San Juan/Dolores",
}

SOURCES = [
    ("div1", "Div1_Irrigated_Shapefiles.zip", "shp"),
    ("div2", "Div2_Irrigated_Shapefiles.zip", "shp"),
    ("div3", "RGDSS_FGB.zip", "gdb"),
    ("div4", "Div4_Irrig_Shapefiles.zip", "shp"),
    ("div5", "Div5_Irrig_Shapefiles.zip", "shp"),
    ("div6", "Div6_Irrig_Shapefiles.zip", "shp"),
    ("div7", "Div7_Irrig_Shapefiles.zip", "shp"),
    ("dist47", "Dist47_Irrigated_Lands_Shapefiles.zip", "shp"),
]

SKIP = ("headgate", "well", "service", "ditch", "point", "canal", "boundary")
KEEP_FIELDS = ["CROP_TYPE", "ACRES", "DIV", "DISTRICT"]
KEEP_FIELDS += [f"SW_WDID{i}" for i in range(1, 10)]
KEEP_FIELDS += [f"GW_TYPE{i}" for i in range(1, 21)]
KEEP_FIELDS += [f"GW_ID{i}" for i in range(1, 21)]


def wgs84():
    target = osr.SpatialReference()
    target.ImportFromEPSG(4326)
    target.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return target


def transformer(source):
    src = source.Clone()
    src.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return osr.CoordinateTransformation(src, wgs84())


def year_of(name: str) -> int:
    years = [int(token) for token in re.findall(r"(?:19|20)\d{2}", name)]
    return max(years) if years else 0


def wanted(name: str) -> bool:
    low = name.lower()
    if "irrig" not in low:
        return False
    return not any(word in low for word in SKIP)


def round_box(minx, miny, maxx, maxy):
    return [
        [round(minx, 4), round(miny, 4)],
        [round(maxx, 4), round(maxy, 4)],
    ]


def area_km2(geom) -> float:
    centroid = geom.centroid
    return abs(geom.area) * (111.32 ** 2) * math.cos(math.radians(centroid.y))


def as_shape(geom):
    try:
        linear = geom.GetLinearGeometry()
        if linear is not None:
            geom = linear
        forced = ogr.ForceToMultiPolygon(geom)
        if forced is None or forced.IsEmpty():
            return None
        parsed = shape(json.loads(forced.ExportToJson()))
        if parsed.is_empty:
            return None
        simple = parsed.simplify(0.001, preserve_topology=True)
        if simple.is_empty:
            simple = parsed
        if not simple.is_valid:
            simple = simple.buffer(0)
        if simple.is_empty:
            return None
        return simple
    except Exception:
        return None


def write_districts() -> None:
    zip_path = os.path.join(GIS, "Water_Districts.zip")
    with zipfile.ZipFile(zip_path) as archive:
        member = next(name for name in archive.namelist() if name.lower().endswith(".shp"))
    dataset = ogr.Open(f"/vsizip/{zip_path}/{member}")
    layer = dataset.GetLayer(0)
    transform = transformer(layer.GetSpatialRef())
    features = []
    districts = []
    div_boxes: dict[int, list[float]] = {}
    for feature in layer:
        geom = feature.GetGeometryRef()
        if geom is None:
            continue
        geom = geom.Clone()
        geom.Transform(transform)
        simple = as_shape(geom)
        if simple is None:
            continue
        district = int(feature.GetField("DISTRICT"))
        division = int(feature.GetField("DIVISION"))
        name = (feature.GetField("NAME") or "").strip()
        minx, miny, maxx, maxy = simple.bounds
        features.append({
            "type": "Feature",
            "properties": {"b": district, "div": division, "name": name, "id": str(district)},
            "geometry": mapping(simple),
        })
        districts.append({
            "b": district,
            "div": division,
            "name": name,
            "bounds": round_box(minx, miny, maxx, maxy),
        })
        box = div_boxes.get(division)
        if box is None:
            div_boxes[division] = [minx, miny, maxx, maxy]
        else:
            box[0] = min(box[0], minx)
            box[1] = min(box[1], miny)
            box[2] = max(box[2], maxx)
            box[3] = max(box[3], maxy)
    collection = {"type": "FeatureCollection", "features": features}
    out = os.path.join(PUBLIC, "co-districts.geojson")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(collection, fh, separators=(",", ":"))
        fh.write("\n")
    divisions = []
    for div, box in sorted(div_boxes.items()):
        divisions.append({
            "div": div,
            "name": DIVISIONS.get(div, ""),
            "bounds": round_box(*box),
        })
    bounds_path = os.path.join(CACHE, "area-bounds.json")
    with open(bounds_path, "w", encoding="utf-8") as fh:
        json.dump({"districts": districts, "divisions": divisions}, fh)
        fh.write("\n")
    areas_path = os.path.join(PUBLIC, "co-areas.json")
    if os.path.exists(areas_path):
        catalog = json.load(open(areas_path, encoding="utf-8"))
        by_district = {row["b"]: row for row in districts}
        by_div = {row["div"]: row for row in divisions}
        for area in catalog.get("areas", []):
            if area.get("kind") == "district" and area.get("b") in by_district:
                match = by_district[area["b"]]
                area["bounds"] = match["bounds"]
                area["div"] = match["div"]
                if not area.get("name"):
                    area["name"] = match["name"]
            if area.get("kind") == "division" and area.get("div") in by_div:
                area["bounds"] = by_div[area["div"]]["bounds"]
        with open(areas_path, "w", encoding="utf-8") as fh:
            json.dump(catalog, fh, indent=2)
            fh.write("\n")
    print(f"districts {len(features)}")


def shp_candidates(zip_path: str) -> list[str]:
    with zipfile.ZipFile(zip_path) as archive:
        return [name for name in archive.namelist() if name.lower().endswith(".shp") and wanted(name)]


def gdb_candidates(zip_path: str) -> list[str]:
    dataset = ogr.Open(f"/vsizip/{zip_path}/RGDSS.gdb")
    names = []
    for index in range(dataset.GetLayerCount()):
        name = dataset.GetLayerByIndex(index).GetName()
        if wanted(name):
            names.append(name)
    return names


def choose(names: list[str]) -> str | None:
    if not names:
        return None
    return sorted(names, key=lambda name: (year_of(name), -len(name)))[-1]


def open_layer(zip_path: str, kind: str, name: str):
    # Keep the dataset alive. GDAL frees the layer when the dataset is collected.
    if kind == "gdb":
        dataset = ogr.Open(f"/vsizip/{zip_path}/RGDSS.gdb")
        layer = dataset.GetLayerByName(name) if dataset else None
    else:
        dataset = ogr.Open(f"/vsizip/{zip_path}/{name}")
        layer = dataset.GetLayer(0) if dataset else None
    if layer is None:
        raise RuntimeError(f"could not open {name} in {zip_path}")
    return dataset, layer


def field_index(layer) -> dict[str, int]:
    defn = layer.GetLayerDefn()
    return {defn.GetFieldDefn(i).GetName().upper(): i for i in range(defn.GetFieldCount())}


def field_value(feature, index: dict[str, int], key: str):
    idx = index.get(key.upper())
    if idx is None or feature.IsFieldNull(idx):
        return None
    return feature.GetField(idx)


def write_parcels(seen_districts: set[int]) -> None:
    out_path = os.path.join(WORK, "co-pou-raw.geojsonl")
    written = 0
    joined = 0
    with open(out_path, "w", encoding="utf-8") as out:
        for key, filename, kind in SOURCES:
            zip_path = os.path.join(GIS, filename)
            if not os.path.exists(zip_path):
                print(f"missing {filename}")
                continue
            names = gdb_candidates(zip_path) if kind == "gdb" else shp_candidates(zip_path)
            chosen = choose(names)
            if not chosen:
                print(f"{key}: no irrigated layer")
                continue
            dataset, layer = open_layer(zip_path, kind, chosen)
            index = field_index(layer)
            if key == "dist47" and 47 in seen_districts:
                print(f"{key}: skipped, division 6 already includes district 47")
                continue
            transform = transformer(layer.GetSpatialRef())
            count = 0
            linked = 0
            local_districts: set[int] = set()
            for feature in layer:
                geom = feature.GetGeometryRef()
                if geom is None:
                    continue
                geom = geom.Clone()
                geom.Transform(transform)
                simple = as_shape(geom)
                if simple is None:
                    continue
                props = {}
                for field in KEEP_FIELDS:
                    value = field_value(feature, index, field)
                    if value is None or value == "":
                        continue
                    props[field] = value
                district = props.get("DISTRICT")
                if district is not None:
                    local_districts.add(int(district))
                point = simple.representative_point()
                props["_a"] = round(area_km2(simple), 3)
                props["_lon"] = round(point.x, 5)
                props["_lat"] = round(point.y, 5)
                if any(str(props.get(f"SW_WDID{i}") or "").strip() not in ("", "0") for i in range(1, 10)):
                    linked += 1
                row = {"type": "Feature", "geometry": mapping(simple), "properties": props}
                out.write(json.dumps(row, separators=(",", ":")) + "\n")
                count += 1
                if count % 20000 == 0:
                    print(f"  {key} {count}", flush=True)
            written += count
            joined += linked
            if key == "div6":
                seen_districts.update(local_districts)
            has_join = "SW_WDID1" in index or "GW_ID1" in index
            del dataset
            print(f"{key}: {chosen} features {count} with a surface id {linked} join fields {has_join}")
    print(f"parcels {written} surface-linked {joined}")


def main() -> None:
    write_districts()
    write_parcels(set())


if __name__ == "__main__":
    main()
