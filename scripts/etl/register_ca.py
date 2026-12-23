#!/usr/bin/env python3
"""Add California rows to public/data/layers.json.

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
OLD_STATES = "ID,CO,UT,MT,WY,OR,NV"
STATES = "ID,CO,UT,MT,WY,OR,NV,CA"

POLICIES = [
    {
        "state": "CA",
        "names": "show",
        "terms": (
            "State Water Resources Control Board owner names on eWRIMS points of diversion "
            "and CalWATRS claim names are shown as published. Well completion reports have no owner field. "
            "Well-site streets, cities, APNs, parcel numbers, and driller names are not copied. "
            "Owner parcels stay off: California publishes no verified free statewide owner-parcel service."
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
        if layer.get("state") == OLD_STATES:
            layer["state"] = STATES
        if layer.get("id") == "water-curtailment":
            layer["state"] = "ID,CO,UT,MT,OR,NV,WY,CA"
            attribution = layer.get("attribution") or ""
            if "California State Water Resources Control Board" not in attribution:
                layer["attribution"] = attribution.rstrip("; ") + "; California State Water Resources Control Board; California Department of Water Resources"

    required = (
        "or-pods", "or-wells", "or-basins",
        "or-public-land", "or-grazing", "or-easements",
    )
    if any(key not in by_id for key in required):
        return []
    pods = by_id["or-pods"]
    wells = by_id["or-wells"]
    areas = by_id["or-basins"]
    public = by_id["or-public-land"]
    grazing = by_id["or-grazing"]
    easements = by_id["or-easements"]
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
        pods, "ca-pods",
        title="Points of diversion", state="CA",
        sourceUrl="https://gispublic.waterboards.ca.gov/arcgis/rest/services/Water_Rights/Points_of_Diversion/FeatureServer/0",
        officialRecord="{doc}",
        attribution="California State Water Resources Control Board",
        disclaimer="State Water Board eWRIMS points of diversion, joined to CalWATRS priority dates, claim types, and face values. Verify the right at the linked record. The published location can sit as far as half a PLSS section from the diversion.",
        namesNote="Owner is the published first and last name, or the CalWATRS claim name. Parcel numbers are not copied.",
        tilePath="/data/tiles/ca-pods.pmtiles", placeLink="right",
    ))
    add(tile(
        wells, "ca-wells",
        title="Wells", state="CA",
        sourceUrl="https://utility.arcgis.com/usrsvcs/servers/c074ca40fd684e41babd776eebefd009/rest/services/Environment/i07_WellCompletionReports/MapServer/0",
        officialRecord="{doc}",
        attribution="California Department of Water Resources",
        disclaimer="Well completion report index points published by the Department of Water Resources. Most locations are the center of the PLSS section. The link opens the report. Street locations, cities, APNs, and driller names are not copied.",
        namesNote="The well-completion index has no owner field.",
        tilePath="/data/tiles/ca-wells.pmtiles", placeLink="none", defaultOn=False,
    ))
    add(clone(
        areas, "ca-basins",
        title="Hydrologic regions", state="CA",
        sourceUrl="https://gis.water.ca.gov/arcgis/rest/services/boundaries/i03_Hydrologic_Regions/FeatureServer/0",
        officialRecord="https://water.ca.gov/",
        attribution="California Department of Water Resources",
        disclaimer="Department of Water Resources hydrologic regions. Water rights and wells are tagged with the region that contains them.",
        namesNote="Region names are the published HR_NAME field. There is no owner field.",
        dataPath="/data/ca-basins.geojson", tilePath=None, sourceLayer=None, kind="geojson",
        count=10, bytes=None, fetched="2026-12-20", ready=True, defaultOn=False,
    ))

    land = (
        ("public-land", "California public land", public),
        ("grazing", "California grazing allotments", grazing),
        ("easements", "California conservation easements", easements),
    )
    for suffix, title, source in land:
        add(tile(
            source, f"ca-{suffix}",
            title=title, state="CA",
            tilePath=f"/data/tiles/ca-{suffix}.pmtiles",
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
            hunt, "ca-deer",
            title="Deer hunt zones", state="CA",
            sourceUrl="https://services2.arcgis.com/Uq9r85Potqm3MfRV/arcgis/rest/services/biosds342_fpu/FeatureServer/0",
            officialRecord="https://wildlife.ca.gov/Hunting/Deer",
            license="Creative Commons Attribution. California Department of Fish and Wildlife. " + TERMS,
            attribution="California Department of Fish and Wildlife",
            disclaimer="Deer hunt zones from Title 14 section 360 are requested for the current view. The legal description in the hunting regulations controls.",
            namesNote="Labels are the published zone name. There is no owner field.",
        )
        service(
            access, "ca-wildlife",
            title="Wildlife areas", state="CA",
            sourceUrl="https://services2.arcgis.com/Uq9r85Potqm3MfRV/arcgis/rest/services/biosds3077_fpu/FeatureServer/0",
            officialRecord="https://wildlife.ca.gov/Lands",
            license="Creative Commons Attribution. California Department of Fish and Wildlife. " + TERMS,
            attribution="California Department of Fish and Wildlife",
            disclaimer="CDFW wildlife areas are requested for the current view. A polygon is not permission to enter. Follow the published access note and the regional office.",
            namesNote="The label is the published property name. There is no owner field.",
        )
        service(
            access, "ca-reserve",
            title="Ecological reserves", state="CA",
            sourceUrl="https://services2.arcgis.com/Uq9r85Potqm3MfRV/arcgis/rest/services/biosds3077_fpu/FeatureServer/0",
            officialRecord="https://wildlife.ca.gov/Lands",
            license="Creative Commons Attribution. California Department of Fish and Wildlife. " + TERMS,
            attribution="California Department of Fish and Wildlife",
            disclaimer="CDFW ecological reserves are requested for the current view. Some reserves limit entry to protect habitat. Follow the published access note.",
            namesNote="The label is the published property name. There is no owner field.",
        )
        service(
            access, "ca-access",
            title="Public access lands", state="CA",
            sourceUrl="https://services2.arcgis.com/Uq9r85Potqm3MfRV/arcgis/rest/services/biosds3077_fpu/FeatureServer/0",
            officialRecord="https://wildlife.ca.gov/Lands",
            license="Creative Commons Attribution. California Department of Fish and Wildlife. " + TERMS,
            attribution="California Department of Fish and Wildlife",
            disclaimer="CDFW public access lands, including fishing access, are requested for the current view. A polygon is not permission to enter.",
            namesNote="The label is the published property name. There is no owner field.",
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
    text = original.replace(f'"state": "{OLD_STATES}"', f'"state": "{STATES}"')
    text = text.replace(
        '"state": "ID,CO,UT,MT,OR,NV,WY"',
        '"state": "ID,CO,UT,MT,OR,NV,WY,CA"',
    )
    old_attr = (
        "Idaho Department of Water Resources; Colorado Division of Water Resources; "
        "Utah Division of Water Rights; Montana Department of Natural Resources and Conservation; "
        "Oregon Water Resources Department; Nevada Division of Water Resources; Wyoming State Engineer's Office"
    )
    new_attr = old_attr + "; California State Water Resources Control Board; California Department of Water Resources"
    text = text.replace(old_attr, new_attr)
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
        prefix = text[:idx].rstrip() + "\n"
        if not prefix.endswith("    }\n"):
            raise SystemExit("layers array did not end where expected")
        block = ",\n".join(_indent(layer, 4) for layer in fresh)
        text = prefix[:-len("    }\n")] + "    },\n" + block + "\n\n" + marker + text[idx + len(marker):]
    if text != original:
        with open(LAYERS, "w", encoding="utf-8") as fh:
            fh.write(text)
    json.loads(text)
    print(f"added {len(added)}: {', '.join(added) or '(none)'}")


if __name__ == "__main__":
    main()
