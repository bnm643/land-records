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

from layer_styles import LEGENDS, styles_for

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LAYERS = os.path.join(ROOT, "public", "data", "layers.json")

GROUPS = [
    {"id": "water", "title": "Water", "open": True},
    {"id": "ownership", "title": "Ownership", "open": False},
    {"id": "grazing", "title": "Grazing & conservation", "open": False},
    {"id": "hazards", "title": "Hazards & soils", "open": False},
    {"id": "reference", "title": "Land & reference", "open": False},
    {"id": "hunting", "title": "Hunting & access", "open": False},
    {"id": "terrain", "title": "Elevation", "open": False},
    {"id": "sage-grouse", "title": "Sage-grouse habitat", "open": False},
    {"id": "winter-range", "title": "Winter range", "open": False},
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
ID_PARCEL_NOTE = (
    "Idaho parcel owners come from county assessor open services (Bingham, Blaine, "
    "Bonneville, Jefferson) and from the 11 counties that publish OWNER1 on the ITS "
    "Parcels Public layer. Names are shown as published. Mailing addresses, phones, "
    "and emails are not copied. Idaho Code §74-120 forbids use as a mailing or telephone list. "
    "IDL WhiteStar and the IDWR parcel service are not used."
)
CO_PARCEL_NOTE = (
    "Colorado parcel owners are the owner field on the official OIT Public Parcels aggregate, "
    "shown as published. Mailing and situs addresses, sale prices, and assessed values are not copied. "
    "Resale of the OIT dataset is forbidden; a free public map with attribution is allowed. "
    "Twenty counties and some present counties (notably El Paso and Summit) have no owner names in that aggregate."
)

def group_for(layer: dict) -> str:
    current = layer.get("group")
    if current in {"hunting", "sage-grouse", "winter-range", "imagery"}:
        return current
    source = layer.get("sourceLayer") or ""
    if source in {"hunt", "access", "manager"}:
        return "hunting"
    layer_id = layer.get("id") or ""
    if source == "parcels" or layer_id.endswith("-parcels"):
        return "ownership"
    if source == "publicland" or layer_id.endswith("-public-land"):
        return "ownership"
    if source in {"grazing", "easements"} or layer_id.endswith(("-grazing", "-easements")):
        return "grazing"
    if source in {"hazards", "soils"} or layer_id.endswith(("-hazards", "-soils")):
        return "hazards"
    if source == "plss" or layer_id == "plss-grid":
        return "reference"
    if layer_id in {"usgs-hillshade", "usgs-slope", "usgs-aspect", "usgs-contours"}:
        return "terrain"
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
        "legend": LEGENDS["parcels"],
        "styles": styles_for("parcels"),
    }


def extend_registry(registry: dict) -> dict:
    registry["groups"] = GROUPS
    policies = registry.setdefault("namePolicy", [])
    present = {row.get("state") for row in policies}
    if "UT" not in present:
        policies.append({"state": "UT", "names": "show", "terms": UT_NOTE})
    if "MT" not in present:
        policies.append({"state": "MT", "names": "show", "terms": MT_NOTE})
    for row in policies:
        if row.get("state") == "ID" and ID_PARCEL_NOTE not in (row.get("terms") or ""):
            row["terms"] = ((row.get("terms") or "").rstrip() + " " + ID_PARCEL_NOTE).strip()
        if row.get("state") == "CO" and CO_PARCEL_NOTE not in (row.get("terms") or ""):
            row["terms"] = ((row.get("terms") or "").rstrip() + " " + CO_PARCEL_NOTE).strip()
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
            styles=styles_for("pods"),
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
            count=None, bytes=None, fetched=None, placeLink="none", defaultOn=True,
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
            styles=styles_for("pods"),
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
            count=None, bytes=None, fetched=None, placeLink="none", defaultOn=True,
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
    add(_parcel(
        "ID", "Idaho",
        "https://services1.arcgis.com/CNPdEkvnGl65jCX8/ArcGIS/rest/services/Public_Idaho_Parcels_/FeatureServer/7",
        "Idaho counties and the Idaho Office of Information Technology Services",
        "Idaho owner parcels from Bingham, Blaine, Bonneville, and Jefferson County open GIS services, plus the 11 counties that publish owner names on the ITS Parcels Public layer. Mailing addresses are not copied. This is not a survey. IDL WhiteStar and the IDWR parcel service are not used.",
        "Owner is the county or ITS OWNER / OWNER1 field, as published. Coverage is not statewide.",
    ))
    colorado = _parcel(
        "CO", "Colorado",
        "https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/FeatureServer/0",
        "State of Colorado Office of Information Technology, GIS Team",
        "Colorado Public Parcels aggregated by the Governor's Office of Information Technology. Owner names are the published owner field. Mailing and situs addresses and values are not copied. This is not a survey. Twenty counties are not in the aggregate, and some included counties have no owner names.",
        "Owner is the OIT owner field, as published.",
    )
    # Mailing-address leftovers are still in the Colorado owner field.
    colorado["ready"] = False
    add(colorado)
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
    from register_wy_or_nv import apply
    apply(registry)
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
