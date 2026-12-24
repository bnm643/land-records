#!/usr/bin/env python3
"""Add Wyoming, Oregon, and Nevada rows to public/data/layers.json.

Clones the paint and grouping of the layers already on the map. Does not call
write_layer_registry.py or extend_registry.main(), which rebuild groups and
would move hunting layers. Safe to re-run.
"""

from __future__ import annotations

import copy
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LAYERS = os.path.join(ROOT, "public", "data", "layers.json")
TERMS = "Free to view with attribution. This project does not sell these records."
STATES = "ID,CO,UT,MT,WY,OR,NV"

POLICIES = [
    {
        "state": "WY",
        "names": "show",
        "terms": (
            "State Engineer's Office owner names on groundwater and spring permits, and "
            "Department of Revenue parcel owner names, are shown as published. "
            "Mailing addresses are not copied. No statewide surface point-of-diversion or place-of-use service was found."
        ),
    },
    {
        "state": "OR",
        "names": "show",
        "terms": (
            "Oregon Water Resources Department applicant and owner names on water rights and well reports "
            "are shown as published. Well-site street addresses and driller names are not copied. "
            "Tax lots are not loaded: county viewing agreements, mailing-address fields, and no owner-name field."
        ),
    },
    {
        "state": "NV",
        "names": "show",
        "terms": (
            "Nevada Division of Water Resources current permit owner names from the owners table are shown as published. "
            "That table has no mailing address, phone, or email. County parcel GIS is excluded by NRS 250. "
            "Well-log owner addresses and contractor addresses are not copied."
        ),
    },
]


def clone(source: dict, layer_id: str, **fields) -> dict:
    row = copy.deepcopy(source)
    row["id"] = layer_id
    row.update(fields)
    return row


def tile(source: dict, layer_id: str, **fields) -> dict:
    return clone(
        source, layer_id,
        count=None, bytes=None, fetched=None, downloaded=None, ready=False,
        **fields,
    )


def apply(registry: dict) -> list[str]:
    """Insert the new rows. Returns the layer ids that were added."""
    by_id = {layer["id"]: layer for layer in registry["layers"]}
    policies = registry.setdefault("namePolicy", [])
    have = {row.get("state") for row in policies}
    for row in POLICIES:
        if row["state"] not in have:
            policies.append(row)

    for layer in registry["layers"]:
        if layer.get("state") == "ID,CO,UT,MT":
            layer["state"] = STATES

    required = (
        "ut-pods", "ut-pou", "ut-wells", "ut-areas",
        "mt-public-land", "mt-grazing", "mt-easements", "mt-parcels",
    )
    if any(key not in by_id for key in required):
        return []
    pods = by_id["ut-pods"]
    pou = by_id["ut-pou"]
    wells = by_id["ut-wells"]
    areas = by_id["ut-areas"]
    public = by_id["mt-public-land"]
    grazing = by_id["mt-grazing"]
    easements = by_id["mt-easements"]
    parcels = by_id["mt-parcels"]
    hunt = by_id.get("id-gmu")
    access = by_id.get("id-access")
    added = []

    def add(row: dict) -> None:
        if row["id"] in by_id:
            return
        registry["layers"].append(row)
        by_id[row["id"]] = row
        added.append(row["id"])

    add(tile(
        pods, "or-pods",
        title="Points of diversion", state="OR",
        sourceUrl="https://gis.wrd.state.or.us/server/rest/services/dynamic/Water_Rights_Query_Including_Muni_WGS84/FeatureServer/0",
        officialRecord="{doc}",
        attribution="Oregon Water Resources Department",
        disclaimer="Oregon Water Resources Department points of diversion, including municipal rights. Verify the right at the linked WRIS record. Not a survey.",
        namesNote="Owner is the published company name, or first and last name. Well-site streets are not on this layer.",
        tilePath="/data/tiles/or-pods.pmtiles", placeLink="right",
    ))
    add(tile(
        pou, "or-pou",
        title="Places of use", state="OR",
        sourceUrl="https://gis.wrd.state.or.us/server/rest/services/dynamic/Water_Rights_Query_Including_Muni_WGS84/FeatureServer/1",
        officialRecord="{doc}",
        attribution="Oregon Water Resources Department",
        disclaimer="Oregon Water Resources Department places of use. Verify the right at the linked WRIS record.",
        namesNote="Owner is the published company name, or first and last name. Acres are the published wris_acres.",
        tilePath="/data/tiles/or-pou.pmtiles", placeLink="right",
    ))
    add(tile(
        wells, "or-wells",
        title="Wells", state="OR",
        sourceUrl="https://gis.wrd.state.or.us/server/rest/services/dynamic/Well_Reports_Query_WGS84/FeatureServer/0",
        officialRecord="{doc}",
        attribution="Oregon Water Resources Department",
        disclaimer="Well-report locations published by the Department. The link opens the well log. Street addresses and driller names are not copied.",
        namesNote="Owner is the well-report owner_name field, as published.",
        tilePath="/data/tiles/or-wells.pmtiles", placeLink="none", defaultOn=False,
    ))
    add(clone(
        areas, "or-basins",
        title="Administrative basins", state="OR",
        sourceUrl="https://gis.wrd.state.or.us/server/rest/services/adm/Administrative_Boundaries_WGS84/FeatureServer/2",
        officialRecord="https://www.oregon.gov/owrd/",
        attribution="Oregon Water Resources Department",
        disclaimer="Administrative basins published by the Department. Water rights are tagged with the basin that contains them.",
        namesNote="Basin names are the published basin_name field. There is no owner field.",
        dataPath="/data/or-basins.geojson", tilePath=None, sourceLayer=None, kind="geojson",
        count=None, bytes=None, fetched=None,
    ))

    add(tile(
        pods, "nv-pods",
        title="Points of diversion", state="NV",
        sourceUrl="https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Water_Rights_Points_of_Diversion/FeatureServer/0",
        officialRecord="{doc}",
        attribution="Nevada Division of Water Resources",
        disclaimer="Nevada Division of Water Resources points of diversion. The GIS is refreshed from the permit database and is not a substitute for the permit file. Verify the right at the linked record.",
        namesNote="Owner names are the current owners (owner type C or B) on the permit owners table. Addresses are not on that table.",
        tilePath="/data/tiles/nv-pods.pmtiles", placeLink="right",
    ))
    add(tile(
        pou, "nv-pou",
        title="Places of use", state="NV",
        sourceUrl="https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Water_Rights_Places_of_Use/FeatureServer/0",
        officialRecord="{doc}",
        attribution="Nevada Division of Water Resources",
        disclaimer="Nevada Division of Water Resources places of use. Some basin-wide places of use are not drawn by the Division. Verify the right at the linked record.",
        namesNote="Owner names are the current owners on the permit owners table.",
        tilePath="/data/tiles/nv-pou.pmtiles", placeLink="right",
    ))
    add(tile(
        wells, "nv-wells",
        title="Wells", state="NV",
        sourceUrl="https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Well_Driller_Reports/FeatureServer/0",
        officialRecord="{doc}",
        attribution="Nevada Division of Water Resources",
        disclaimer="Well driller reports. The link opens the well log. Owner addresses and contractor names and addresses are not copied.",
        namesNote="Owner is the well-log OwnerCurrent field, as published.",
        tilePath="/data/tiles/nv-wells.pmtiles", placeLink="none", defaultOn=False,
    ))
    add(clone(
        areas, "nv-basins",
        title="Administrative basins", state="NV",
        sourceUrl="https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Basins_State_Engineer_Admin_Boundaries/FeatureServer/0",
        officialRecord="https://water.nv.gov/",
        attribution="Nevada Division of Water Resources",
        disclaimer="Hydrographic basins and sub-areas published as State Engineer administrative boundaries. Sub-areas that share a basin number are one basin in the picker.",
        namesNote="Basin names are the published BasinName field. There is no owner field.",
        dataPath="/data/nv-basins.geojson", tilePath=None, sourceLayer=None, kind="geojson",
        count=None, bytes=None, fetched=None,
    ))

    add(tile(
        wells, "wy-wells",
        title="Wells", state="WY",
        sourceUrl="https://portal.wsgs.wyo.gov/ags/rest/services/Hosted/Groundwater_Right_Permits/FeatureServer/1",
        officialRecord="https://seo.wyo.gov/e-permit",
        attribution="Wyoming State Engineer's Office",
        disclaimer="Groundwater permits compiled by the Wyoming State Geological Survey from the State Engineer's e-Permit system. One point per permit. This is not a survey.",
        namesNote="Owner is the permit company, or first and last name, as published.",
        tilePath="/data/tiles/wy-wells.pmtiles", placeLink="none", defaultOn=False,
    ))
    add(tile(
        pods, "wy-springs",
        title="Spring permits", state="WY",
        sourceUrl="https://portal.wsgs.wyo.gov/ags/rest/services/Hosted/Spring_Permits__WY_State_Engineer_s_Office_/FeatureServer/0",
        officialRecord="https://seo.wyo.gov/e-permit",
        attribution="Wyoming State Engineer's Office",
        disclaimer="Spring permits only. This is not every surface point of diversion. The field that mixes cubic feet per second and gallons per minute is not copied. Off until turned on.",
        namesNote="Owner is the permit company, or first and last name, as published.",
        tilePath="/data/tiles/wy-springs.pmtiles", sourceLayer="pods", placeLink="none", defaultOn=False,
    ))
    add(tile(
        parcels, "wy-parcels",
        title="Parcels", state="WY",
        sourceUrl="https://services3.arcgis.com/r0iJ85SKZ4zAzz3P/arcgis/rest/services/Wyoming_Parcels_for_2026/FeatureServer/0",
        officialRecord="https://services3.arcgis.com/r0iJ85SKZ4zAzz3P/arcgis/rest/services/Wyoming_Parcels_for_2026/FeatureServer/0",
        attribution="Wyoming Department of Revenue, Property Tax Division",
        disclaimer="Statewide parcels. Owner names are ownername1 and ownername2. Mailing addresses and the situs line are not copied. This is not a survey.",
        namesNote="Owner names are the published ownername1 and ownername2 fields.",
        tilePath="/data/tiles/wy-parcels.pmtiles",
    ))

    land = (
        ("public-land", "public land", public, "publicland"),
        ("grazing", "grazing allotments", grazing, "grazing"),
        ("easements", "conservation easements", easements, "easements"),
    )
    for state, name in (("OR", "Oregon"), ("NV", "Nevada"), ("WY", "Wyoming")):
        for suffix, label, source, _layer in land:
            add(tile(
                source, f"{state.lower()}-{suffix}",
                title=f"{name} {label}", state=state,
                tilePath=f"/data/tiles/{state.lower()}-{suffix}.pmtiles",
            ))

    def service(template, layer_id, **fields):
        if not template:
            return
        add(clone(
            template, layer_id,
            fetched=None, count=None, bytes=None, defaultOn=False, ready=True,
            tilePath=None, dataPath=None,
            **fields,
        ))

    if hunt and access:
        service(
        hunt, "or-wmu",
        title="Wildlife management units", state="OR",
        sourceUrl="https://nrimp.dfw.state.or.us/arcgis/rest/services/ODFW_Admin/WildlifeManagementUnits/FeatureServer/0",
        officialRecord="https://myodfw.com/hunting",
        license="Copyright Oregon Department of Fish and Wildlife. " + TERMS,
        attribution="Oregon Department of Fish and Wildlife",
        disclaimer="Wildlife management units are requested for the current view. The boundary follows the published unit. The legal description in the hunting regulations controls.",
        namesNote="Labels are the published unit number and name. There is no owner field.",
    )
    service(
        access, "or-access",
        title="Access and Habitat", state="OR",
        sourceUrl="https://nrimp.dfw.state.or.us/arcgis/rest/services/ORHAM/Access_and_Habitat_Areas/FeatureServer/0",
        officialRecord="https://myodfw.com/articles/access-and-habitat-program",
        license="Copyright Oregon Department of Fish and Wildlife. " + TERMS,
        attribution="Oregon Department of Fish and Wildlife",
        disclaimer="Open Access and Habitat areas are requested for the current view. A polygon is not permission to enter. Follow the rules for that area.",
        namesNote="The label is the published area name. Contact names are not copied.",
    )
    service(
        hunt, "nv-hunt",
        title="Hunt units", state="NV",
        sourceUrl="https://services.arcgis.com/RyxlXSfFi87rAosq/arcgis/rest/services/NDOW_Hunt_Units/FeatureServer/0",
        officialRecord="https://www.ndow.org/hunt/",
        license="Copyright Nevada Department of Wildlife. " + TERMS,
        attribution="Nevada Department of Wildlife",
        disclaimer="Active hunt units are requested for the current view. The published unit label is shown as published, including leading zeros. A line on this map is not the legal description.",
        namesNote="Labels are the published display name. There is no owner field.",
    )
    service(
        hunt, "wy-elk",
        title="Elk hunt areas", state="WY",
        sourceUrl="https://services6.arcgis.com/cWzdqIyxbijuhPLw/ArcGIS/rest/services/ElkHuntAreas/FeatureServer/0",
        officialRecord="https://wgfd.wyo.gov/hunting",
        license="Copyright Wyoming Game and Fish Department. " + TERMS,
        attribution="Wyoming Game and Fish Department",
        disclaimer="2025 elk hunt areas are requested for the current view. Other species are separate Game and Fish services and are not merged into this layer. A line on this map is not the legal description.",
        namesNote="Labels are the published hunt area. There is no owner field.",
    )
    service(
        access, "wy-walkin",
        title="Walk-in hunting", state="WY",
        sourceUrl="https://services6.arcgis.com/cWzdqIyxbijuhPLw/ArcGIS/rest/services/WalkInHuntingBoundaries/FeatureServer/0",
        officialRecord="https://wgfd.wyo.gov/hunting",
        license="Copyright Wyoming Game and Fish Department. " + TERMS,
        attribution="Wyoming Game and Fish Department",
        disclaimer="2025 walk-in hunting areas on private land are requested for the current view. Enrollment changes. A polygon is not permission to enter outside the published access dates.",
        namesNote="The label is the published area name. Coordinator names are not copied.",
    )
    service(
        access, "wy-hma",
        title="Hunter management areas", state="WY",
        sourceUrl="https://services6.arcgis.com/cWzdqIyxbijuhPLw/ArcGIS/rest/services/HunterManagementAreaBoundaries/FeatureServer/0",
        officialRecord="https://wgfd.wyo.gov/hunting",
        license="Copyright Wyoming Game and Fish Department. " + TERMS,
        attribution="Wyoming Game and Fish Department",
        disclaimer="2025 hunter management areas on private land are requested for the current view. Hunter numbers are limited. A polygon is not a permission slip.",
        namesNote="The label is the published area name. Coordinator names are not copied.",
    )

    return added


def _indent(value, spaces: int) -> str:
    pad = " " * spaces
    return "\n".join(pad + line if line else line for line in json.dumps(value, indent=2).split("\n"))


def main() -> None:
    """Patch layers.json in place so the rest of the file keeps its formatting."""
    original = open(LAYERS, encoding="utf-8").read()
    registry = json.loads(original)
    before = {layer["id"] for layer in registry["layers"]}
    before_policy = {row.get("state") for row in registry.get("namePolicy", [])}
    added = apply(registry)
    text = original.replace('"state": "ID,CO,UT,MT"', f'"state": "{STATES}"')
    policies = [row for row in registry["namePolicy"] if row.get("state") not in before_policy]
    if policies:
        marker = '  ],\n  "layers":'
        idx = text.find(marker)
        prefix = text[:idx]
        if not prefix.endswith("    }\n"):
            raise SystemExit("namePolicy block did not end where expected")
        block = ",\n".join(_indent(row, 4) for row in policies)
        text = prefix[:-len("    }\n")] + "    },\n" + block + "\n" + marker + text[idx + len(marker):]
    fresh = [layer for layer in registry["layers"] if layer["id"] not in before]
    if fresh:
        marker = '  ],\n  "groups":'
        idx = text.rfind(marker)
        prefix = text[:idx]
        if not prefix.endswith("    }\n"):
            raise SystemExit("layers array did not end where expected")
        block = ",\n".join(_indent(layer, 4) for layer in fresh)
        text = prefix[:-len("    }\n")] + "    },\n" + block + "\n" + marker + text[idx + len(marker):]
    if text != original:
        with open(LAYERS, "w", encoding="utf-8") as fh:
            fh.write(text)
    json.loads(text)
    print(f"added {len(added)}: {', '.join(added) or '(none)'}")


if __name__ == "__main__":
    main()
