#!/usr/bin/env python3
"""Add layer groups and Utah/Montana rows to a land-records registry.

`write_layer_registry.py` calls `extend_registry` before it writes
layers.json. Running this file directly patches the current layers.json
without rebuilding Idaho and Colorado styles.
"""

from __future__ import annotations

import copy
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LAYERS = os.path.join(ROOT, "public", "data", "layers.json")

GROUPS = [
    {"id": "water", "title": "Water", "open": True},
    {"id": "ownership", "title": "Ownership", "open": False},
    {"id": "grazing", "title": "Grazing & conservation", "open": False},
    {"id": "hazards", "title": "Hazards & soils", "open": False},
    {"id": "imagery", "title": "Imagery", "open": True, "slot": "imagery"},
]

TERMS = "Free to view with attribution. This project does not sell these records."

UT_NOTE = (
    "Utah Division of Water Rights publishes owner names on points of diversion and well logs. "
    "Those names are shown as published. Phone numbers are not copied. "
    "UGRC statewide parcels and Land Information Records do not include an owner-name column. "
    "The parcel popup shows an owner only when a source field is present, plus acres, parcel id, county, and the county record link."
)
MT_NOTE = (
    "Montana DNRC publishes water-right owner names and the Montana Cadastral publishes parcel owner names. "
    "Those names are shown as published. Phone numbers, emails, mailing addresses, and permit contact persons are not copied."
)

POD_STYLES = [
    {
        "type": "circle",
        "minzoom": 4,
        "paint": {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 1.6, 8, 2.6, 12, 5],
            "circle-color": [
                "case",
                [">=", ["index-of", "UNDER", ["upcase", ["to-string", ["coalesce", ["get", "dv"], ["get", "src"], ""]]]], 0],
                "#b5651d",
                [">=", ["index-of", "GROUND", ["upcase", ["to-string", ["coalesce", ["get", "dv"], ["get", "src"], ""]]]], 0],
                "#b5651d",
                [">=", ["index-of", "WELL", ["upcase", ["to-string", ["coalesce", ["get", "dv"], ["get", "src"], ""]]]], 0],
                "#b5651d",
                "#1e88e5",
            ],
            "circle-opacity": 0.95,
            "circle-stroke-color": "#ffffff",
            "circle-stroke-width": 0.6,
        },
    }
]

PARCEL_STYLES = [
    {
        "type": "fill",
        "minzoom": 13,
        "paint": {"fill-color": "#f8fafc", "fill-opacity": 0.06},
    },
    {
        "type": "line",
        "minzoom": 12,
        "paint": {"line-color": "#f8fafc", "line-width": 1.2, "line-opacity": 0.9},
    },
]


def group_for(layer: dict) -> str:
    source = layer.get("sourceLayer") or ""
    layer_id = layer.get("id") or ""
    if source == "parcels" or layer_id.endswith("-parcels"):
        return "ownership"
    if source == "publicland" or layer_id.endswith("-public-land"):
        return "ownership"
    if source in {"grazing", "easements"} or layer_id.endswith(("-grazing", "-easements")):
        return "grazing"
    if source in {"hazards", "soils"} or layer_id.endswith(("-hazards", "-soils")):
        return "hazards"
    return "water"


def _clone(source: dict, layer_id: str, **fields) -> dict:
    row = copy.deepcopy(source)
    row["id"] = layer_id
    row.update(fields)
    row["group"] = group_for(row)
    return row


def _parcel(state: str, name: str, source_url: str, attribution: str, disclaimer: str, names_note: str) -> dict:
    prefix = state.lower()
    return {
        "id": f"{prefix}-parcels",
        "title": "Parcels",
        "state": state,
        "kind": "vector",
        "group": "ownership",
        "sourceUrl": source_url,
        "officialRecord": "{doc}",
        "license": TERMS,
        "attribution": attribution,
        "disclaimer": disclaimer,
        "names": "show",
        "namesNote": names_note,
        "fetched": None,
        "tilePath": f"/data/tiles/{prefix}-parcels.pmtiles",
        "dataPath": None,
        "sourceLayer": "parcels",
        "count": None,
        "bytes": None,
        "defaultOn": True,
        "placeLink": "none",
        "legend": [{"label": "Parcel", "color": "#f8fafc", "shape": "outline"}],
        "styles": PARCEL_STYLES,
    }


def extend_registry(registry: dict) -> dict:
    registry["groups"] = GROUPS
    policies = registry.setdefault("namePolicy", [])
    present = {row.get("state") for row in policies}
    if "UT" not in present:
        policies.append({"state": "UT", "names": "show", "terms": UT_NOTE})
    if "MT" not in present:
        policies.append({"state": "MT", "names": "show", "terms": MT_NOTE})
    layers = registry.setdefault("layers", [])
    by_id = {layer["id"]: layer for layer in layers if layer.get("id")}

    def add(row: dict) -> None:
        if row["id"] in by_id:
            return
        layers.append(row)
        by_id[row["id"]] = row

    pods = by_id.get("id-pods")
    pou = by_id.get("id-pou")
    wells = by_id.get("id-wells")
    basins = by_id.get("id-basins")
    if pods and pou and wells:
        add(_clone(
            pods, "ut-pods",
            title="Points of diversion", state="UT",
            sourceUrl="https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Points_of_Diversion/FeatureServer/0",
            officialRecord="{doc}",
            attribution="Utah Division of Water Rights",
            disclaimer="Utah Division of Water Rights points of diversion, rebuilt from the Division database. Verify the water right at the linked record. Not a survey.",
            namesNote="Owner is the Division OWNER field, as published. Phone numbers are not copied.",
            tilePath="/data/tiles/ut-pods.pmtiles",
            count=None, bytes=None, fetched=None, placeLink="right",
            styles=POD_STYLES,
        ))
        add(_clone(
            pou, "ut-pou",
            title="Places of use", state="UT",
            sourceUrl="https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Place_of_Use_Irrigation/FeatureServer/0",
            officialRecord="{doc}",
            attribution="Utah Division of Water Rights",
            disclaimer="Irrigation places of use published by the Division. Other uses are not in this polygon layer. Verify the water right at the linked record.",
            namesNote="These polygons do not carry an owner field. Acres are the published polygon acres.",
            tilePath="/data/tiles/ut-pou.pmtiles",
            count=None, bytes=None, fetched=None, placeLink="right",
        ))
        add(_clone(
            wells, "ut-wells",
            title="Well logs", state="UT",
            sourceUrl="https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Well_Logs/FeatureServer/0",
            officialRecord="{doc}",
            attribution="Utah Division of Water Rights",
            disclaimer="Well logs published by the Division. The link opens the well log. Phone numbers are not copied.",
            namesNote="Owner is the well-log Owner field, as published.",
            tilePath="/data/tiles/ut-wells.pmtiles",
            count=None, bytes=None, fetched=None, placeLink="none", defaultOn=False,
        ))
        add(_clone(
            pods, "mt-pods",
            title="Points of diversion", state="MT",
            sourceUrl="https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/1",
            officialRecord="{doc}",
            attribution="Montana Department of Natural Resources and Conservation",
            disclaimer="DNRC Water Rights Query System points of diversion. Verify the water right at the linked record.",
            namesNote="Owner is the DNRC OWNERS field, as published. Phone numbers are not copied.",
            tilePath="/data/tiles/mt-pods.pmtiles",
            count=None, bytes=None, fetched=None, placeLink="right",
            styles=POD_STYLES,
        ))
        add(_clone(
            pou, "mt-pou",
            title="Places of use", state="MT",
            sourceUrl="https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/2",
            officialRecord="{doc}",
            attribution="Montana Department of Natural Resources and Conservation",
            disclaimer="DNRC places of use. Verify the water right at the linked record.",
            namesNote="Owner is the DNRC OWNERS field, as published.",
            tilePath="/data/tiles/mt-pou.pmtiles",
            count=None, bytes=None, fetched=None, placeLink="right",
        ))
        add(_clone(
            wells, "mt-wells",
            title="Wells", state="MT",
            sourceUrl="https://mbmgmap.mtech.edu/server/rest/services/Water_Resources/GWIC_Database/FeatureServer/13",
            officialRecord="{doc}",
            attribution="Montana Bureau of Mines and Geology",
            disclaimer="GWIC well sites. The link opens the site summary. Contact persons, phone numbers, and emails are not copied.",
            namesNote="GWIC site records do not include an owner field on this layer.",
            tilePath="/data/tiles/mt-wells.pmtiles",
            count=None, bytes=None, fetched=None, placeLink="none", defaultOn=False,
        ))
    if basins:
        add(_clone(
            basins, "ut-areas",
            title="Water right areas", state="UT",
            sourceUrl="https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/Utah_Water_Right_Areas/FeatureServer/0",
            officialRecord="https://www.waterrights.utah.gov/",
            attribution="Utah Division of Water Rights",
            disclaimer="Water right area boundaries published by the Division. Office phone numbers are not copied.",
            namesNote="Area names are the Division office names. There is no owner field.",
            dataPath="/data/ut-areas.geojson", tilePath=None, sourceLayer=None, kind="geojson",
            count=None, bytes=None, fetched=None,
        ))
        add(_clone(
            basins, "mt-basins",
            title="Administrative basins", state="MT",
            sourceUrl="https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRD_WaterRightAdministrativeBasins/FeatureServer/0",
            officialRecord="https://gis.dnrc.mt.gov/apps/WRQS/",
            attribution="Montana Department of Natural Resources and Conservation",
            disclaimer="DNRC water-right administrative basins. Verify a water right at its linked record.",
            namesNote="Basin names are the DNRC basin names. There is no owner field.",
            dataPath="/data/mt-basins.geojson", tilePath=None, sourceLayer=None, kind="geojson",
            count=None, bytes=None, fetched=None,
        ))
    add(_parcel(
        "UT", "Utah",
        "https://services1.arcgis.com/99lidPhWCzftIe9K/arcgis/rest/services/UtahStatewideParcels/FeatureServer/0",
        "Utah Geospatial Resource Center",
        "UGRC statewide parcels, with county Land Information Record acres and the assessor link where that county publishes them. Owner names are not in the statewide or LIR schema. This is not a survey.",
        "An owner name is shown only when the source has an owner field. Parcel id, acres, county, and the county record link are the UGRC fields.",
    ))
    add(_parcel(
        "MT", "Montana",
        "https://gis.dnrc.mt.gov/arcgis/rest/services/DNRALL/Cadastral/FeatureServer/0",
        "Montana State Library and Department of Revenue",
        "Montana Cadastral parcels. Owner names are the published OwnerName field. Mailing addresses are not copied. This is not a survey.",
        "Owner is the cadastral OwnerName field, as published.",
    ))
    national = (
        ("public-land", "public land", "co-public-land"),
        ("grazing", "grazing allotments", "co-grazing"),
        ("easements", "conservation easements", "co-easements"),
    )
    for state, name in (("UT", "Utah"), ("MT", "Montana")):
        for suffix, label, source_id in national:
            source = by_id.get(source_id)
            if not source:
                continue
            add(_clone(
                source,
                f"{state.lower()}-{suffix}",
                title=f"{name} {label}",
                state=state,
                tilePath=f"/data/tiles/{state.lower()}-{suffix}.pmtiles",
                count=None,
                bytes=None,
                downloaded=None,
            ))
    for layer in layers:
        layer["group"] = group_for(layer)
    return registry


def main() -> None:
    registry = json.load(open(LAYERS, encoding="utf-8"))
    extend_registry(registry)
    with open(LAYERS, "w", encoding="utf-8") as fh:
        json.dump(registry, fh, indent=2)
        fh.write("\n")
    print(f"Wrote {LAYERS} ({len(registry['layers'])} layers, {len(registry['groups'])} groups)")


if __name__ == "__main__":
    main()
