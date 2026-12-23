#!/usr/bin/env python3
"""Add Arizona rows to public/data/layers.json.

Clones the paint and grouping of the layers already on the map. Does not call
write_layer_registry.py or extend_registry.main(). Safe to re-run.
"""

from __future__ import annotations

import copy
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LAYERS = os.path.join(ROOT, "public", "data", "layers.json")
TERMS = "Free to view with attribution. This project does not sell these records."
OLD_STATES = "ID,CO,UT,MT,WY,OR,NV"
STATES = "ID,CO,UT,MT,WY,OR,NV,AZ"

POLICY = {
    "state": "AZ",
    "names": "show",
    "terms": (
        "Arizona Department of Water Resources owner names on the Wells 55 registry and "
        "applicant names on surface-water filings are shown as published. Well mailing "
        "addresses, filing mailing addresses, and driller license numbers are not copied. "
        "Statewide parcel owner names are not on the AZGeo parcel cache."
    ),
}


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
    by_id = {layer["id"]: layer for layer in registry["layers"]}
    policies = registry.setdefault("namePolicy", [])
    have = {row.get("state") for row in policies}
    if POLICY["state"] not in have:
        policies.append(POLICY)

    for layer in registry["layers"]:
        if layer.get("state") == OLD_STATES:
            layer["state"] = STATES
        if layer.get("id") == "water-curtailment":
            layer["state"] = "ID,CO,UT,MT,OR,NV,WY,AZ"
            attribution = layer.get("attribution") or ""
            if "Arizona Department of Water Resources" not in attribution:
                layer["attribution"] = attribution.rstrip("; ") + "; Arizona Department of Water Resources"

    required = (
        "nv-pods", "nv-wells", "nv-basins",
        "mt-public-land", "mt-grazing", "mt-easements",
    )
    if any(key not in by_id for key in required):
        return []
    pods = by_id["nv-pods"]
    wells = by_id["nv-wells"]
    areas = by_id["nv-basins"]
    public = by_id["mt-public-land"]
    grazing = by_id["mt-grazing"]
    easements = by_id["mt-easements"]
    hunt = by_id.get("nv-hunt")
    access = by_id.get("co-trust") or by_id.get("id-access")
    added = []

    def add(row: dict) -> None:
        if row["id"] in by_id:
            return
        registry["layers"].append(row)
        by_id[row["id"]] = row
        added.append(row["id"])

    add(tile(
        pods, "az-pods",
        title="Points of diversion", state="AZ",
        sourceUrl="https://services.arcgis.com/C34zQ7veRS0V1t04/ArcGIS/rest/services/Filing_POD/FeatureServer/0",
        officialRecord="https://www.azwater.gov/",
        attribution="Arizona Department of Water Resources",
        disclaimer="Arizona Department of Water Resources surface-water filing points and statement-of-claimant diversion points. Place-of-use polygons are not published statewide. Verify the filing at the Department.",
        namesNote="Owner is the published applicant name. Mailing addresses are not copied.",
        tilePath="/data/tiles/az-pods.pmtiles", placeLink="right",
    ))
    add(tile(
        wells, "az-wells",
        title="Wells", state="AZ",
        sourceUrl="https://services.arcgis.com/C34zQ7veRS0V1t04/ArcGIS/rest/services/Well_Registry_2024/FeatureServer/0",
        officialRecord="{doc}",
        attribution="Arizona Department of Water Resources",
        disclaimer="Wells 55 registry locations published by the Department. The link opens the well registry record. Mailing addresses and driller license numbers are not copied.",
        namesNote="Owner is the well-registry OWNER_NAME field, as published.",
        tilePath="/data/tiles/az-wells.pmtiles", placeLink="none", defaultOn=False,
    ))
    add(clone(
        areas, "az-basins",
        title="Groundwater basins", state="AZ",
        sourceUrl="https://azwatermaps.azwater.gov/arcgis/rest/services/Groundwater_Basin_2025/FeatureServer/0",
        officialRecord="https://www.azwater.gov/",
        attribution="Arizona Department of Water Resources",
        disclaimer="Groundwater basins published by the Department. The area menu uses these basins.",
        namesNote="Basin names are the published BASIN_NAME field. There is no owner field.",
        dataPath="/data/az-basins.geojson", tilePath=None, sourceLayer=None, kind="geojson",
        count=None, bytes=None, fetched=None, ready=True, defaultOn=False,
    ))
    add(clone(
        areas, "az-ama",
        title="AMA and INA", state="AZ",
        sourceUrl="https://azwatermaps.azwater.gov/arcgis/rest/services/General/AMA_and_INA_2024/FeatureServer/0",
        officialRecord="https://www.azwater.gov/ama/active-management-area-overview",
        attribution="Arizona Department of Water Resources",
        disclaimer="Active Management Areas and Irrigation Non-Expansion Areas published by the Department. Assured-water-supply rules apply inside AMAs.",
        namesNote="Area names are the published BASIN_NAME field. There is no owner field.",
        dataPath="/data/az-ama.geojson", tilePath=None, sourceLayer=None, kind="geojson",
        count=None, bytes=None, fetched=None, ready=True, defaultOn=False,
    ))

    land = (
        ("public-land", "Arizona public land", public),
        ("grazing", "Arizona grazing allotments", grazing),
        ("easements", "Arizona conservation easements", easements),
    )
    for suffix, title, source in land:
        add(tile(
            source, f"az-{suffix}",
            title=title, state="AZ",
            tilePath=f"/data/tiles/az-{suffix}.pmtiles",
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

    if hunt:
        service(
            hunt, "az-gmu",
            title="Game management units", state="AZ",
            sourceUrl="https://services2.arcgis.com/os1CphwIyxBDDUGn/ArcGIS/rest/services/Game_Management_Units/FeatureServer/0",
            officialRecord="https://www.azgfd.com/hunting/",
            license="Copyright Arizona Game and Fish Department. " + TERMS,
            attribution="Arizona Game and Fish Department",
            disclaimer="Game management units are requested for the current view. The hunting regulations carry the legal description of the unit.",
            namesNote="Labels are the published unit number. There is no owner field.",
        )
    if access:
        service(
            access, "az-wma",
            title="Wildlife areas", state="AZ",
            sourceUrl="https://services2.arcgis.com/os1CphwIyxBDDUGn/ArcGIS/rest/services/Wildlife_Areas/FeatureServer/0",
            officialRecord="https://www.azgfd.com/",
            license="Copyright Arizona Game and Fish Department. " + TERMS,
            attribution="Arizona Game and Fish Department",
            disclaimer="Wildlife areas are requested for the current view. A polygon is not permission to enter. Follow the rules for that area.",
            namesNote="The label is the published area name. Contact names are not copied.",
            legend=[{"label": "Wildlife area", "color": "#134e4a", "shape": "square", "opacity": 0.35}],
        )
        service(
            access, "az-trust",
            title="State Trust Land", state="AZ",
            sourceUrl="https://gisdata.azland.gov/server/rest/services/ASLD/Arizona_State_Trust_Land_Parcels/FeatureServer/0",
            officialRecord="https://land.az.gov/",
            license="Arizona State Land Department. Access is granted for non-commercial purpose. Commercial use follows A.R.S. 39-121.03. " + TERMS,
            attribution="Arizona State Land Department",
            disclaimer="Surface State Trust Land parcels are requested for the current view. A recreational permit is required for many uses. A polygon is not permission to enter.",
            namesNote="The label is the published parcel identifier. There is no owner-name field.",
            legend=[{"label": "State Trust Land", "color": "#9f1239", "shape": "square", "opacity": 0.35}],
        )

    return added


def _indent(value, spaces: int) -> str:
    pad = " " * spaces
    return "\n".join(pad + line if line else line for line in json.dumps(value, indent=2).split("\n"))


def main() -> None:
    original = open(LAYERS, encoding="utf-8").read()
    registry = json.loads(original)
    before = {layer["id"] for layer in registry["layers"]}
    before_policy = {row.get("state") for row in registry.get("namePolicy", [])}
    added = apply(registry)
    text = original.replace(f'"state": "{OLD_STATES}"', f'"state": "{STATES}"')
    text = text.replace(
        '"state": "ID,CO,UT,MT,OR,NV,WY"',
        '"state": "ID,CO,UT,MT,OR,NV,WY,AZ"',
    )
    old_attr = "Wyoming State Engineer's Office\""
    new_attr = "Wyoming State Engineer's Office; Arizona Department of Water Resources\""
    if "Arizona Department of Water Resources" not in text.split("water-curtailment", 1)[-1][:1200]:
        text = text.replace(old_attr, new_attr, 1)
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
        trimmed = prefix.rstrip() + "\n"
        if not trimmed.endswith("    }\n"):
            raise SystemExit("layers array did not end where expected")
        block = ",\n".join(_indent(layer, 4) for layer in fresh)
        text = trimmed[:-len("    }\n")] + "    },\n" + block + "\n" + marker + text[idx + len(marker):]
    if text != original:
        with open(LAYERS, "w", encoding="utf-8") as fh:
            fh.write(text)
    json.loads(text)
    print(f"added {len(added)}: {', '.join(added) or '(none)'}")


if __name__ == "__main__":
    main()
