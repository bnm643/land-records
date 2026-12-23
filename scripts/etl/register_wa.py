#!/usr/bin/env python3
"""Add Washington rows to public/data/layers.json.

Clones the paint and grouping of the layers already on the map. Does not call
write_layer_registry.py. Safe to re-run.
"""

from __future__ import annotations

import copy
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LAYERS = os.path.join(ROOT, "public", "data", "layers.json")
TERMS = "Free to view with attribution. This project does not sell these records."
OLD_STATES = "ID,CO,UT,MT,WY,OR,NV"
STATES = "ID,CO,UT,MT,WY,OR,NV,WA"

POLICY = {
    "state": "WA",
    "names": "show",
    "terms": (
        "Washington Department of Ecology Category 1 GIS data can be shared publicly with attribution. "
        "Water-right party names and well-report owner names are shown as published. "
        "Mailing addresses, well-site streets, parcel situs lines, phones, and emails are not copied. "
        "The public WaTech parcel layer has no owner-name column. "
        "This project does not sell these records."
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
    replaced = False
    for index, row in enumerate(policies):
        if row.get("state") == "WA":
            policies[index] = POLICY
            replaced = True
            break
    if not replaced:
        policies.append(POLICY)

    for layer in registry["layers"]:
        if layer.get("state") == OLD_STATES:
            layer["state"] = STATES

    required = ("or-pods", "or-pou", "or-wells", "or-basins", "or-public-land", "or-grazing", "or-easements", "wy-parcels", "or-wmu", "or-access")
    if any(key not in by_id for key in required):
        return []
    added = []

    def add(row: dict) -> None:
        if row["id"] in by_id:
            return
        registry["layers"].append(row)
        by_id[row["id"]] = row
        added.append(row["id"])

    add(tile(
        by_id["or-pods"], "wa-pods",
        title="Points of diversion", state="WA",
        sourceUrl="https://gis.ecology.wa.gov/serverext/rest/services/Authoritative/WR/MapServer/1",
        officialRecord="{doc}",
        attribution="Washington State Department of Ecology",
        disclaimer="Washington Department of Ecology surface points of diversion snapped to the National Hydrography Dataset. Groundwater device points on the public map service publish a location id without the water-right document. Verify the right at the Water Right Tracking System.",
        namesNote="Owner is the published business name, or first and last name. Mailing lines are not copied.",
        tilePath="/data/tiles/wa-pods.pmtiles", placeLink="right",
        license="Category 1 public information. " + TERMS,
    ))
    add(tile(
        by_id["or-pou"], "wa-pou",
        title="Places of use", state="WA",
        sourceUrl="https://gis.ecology.wa.gov/serverext/rest/services/WR/Water_Resources_Map_Service/MapServer/197",
        officialRecord="{doc}",
        attribution="Washington State Department of Ecology",
        disclaimer="Washington Department of Ecology active places of use. Verify the right at the Water Right Tracking System.",
        namesNote="Owner is the published PersonLastOrOrganizationNM field.",
        tilePath="/data/tiles/wa-pou.pmtiles", placeLink="right",
        license="Category 1 public information. " + TERMS,
    ))
    add(tile(
        by_id["or-wells"], "wa-wells",
        title="Wells", state="WA",
        sourceUrl="https://gis.ecology.wa.gov/serverext/rest/services/WR/Well_Construction_Web_Map_Service/MapServer/16",
        officialRecord="https://appswr.ecology.wa.gov/wellconstruction/WellConstructionHome",
        attribution="Washington State Department of Ecology",
        disclaimer="Well-report locations published by the Department. Street addresses, parcel numbers, and driller license numbers are not copied.",
        namesNote="Owner is the well-report OwnerName field, as published.",
        tilePath="/data/tiles/wa-wells.pmtiles", placeLink="none", defaultOn=False,
        license="Category 1 public information. " + TERMS,
    ))
    add(clone(
        by_id["or-basins"], "wa-basins",
        title="Water resource inventory areas", state="WA",
        sourceUrl="https://gis.ecology.wa.gov/serverext/rest/services/Authoritative/ECY/MapServer/11",
        officialRecord="https://ecology.wa.gov/water-shorelines/water-supply/water-availability",
        attribution="Washington State Department of Ecology",
        disclaimer="Water Resource Inventory Areas published by Ecology. Water rights and wells are tagged with the WRIA that contains them.",
        namesNote="WRIA names are the published WRIA_NM field. There is no owner field.",
        dataPath="/data/wa-basins.geojson", tilePath=None, sourceLayer=None, kind="geojson",
        count=62, bytes=None, fetched="2026-12-20", ready=True,
        license="Category 1 public information. " + TERMS,
        legend=[{"label": "WRIA", "color": "#64748b", "shape": "outline"}],
    ))
    add(tile(
        by_id["wy-parcels"], "wa-parcels",
        title="Parcels", state="WA",
        sourceUrl="https://services.arcgis.com/jsIt88o09Q0r1j8h/arcgis/rest/services/Current_Parcels/FeatureServer/0",
        officialRecord="{doc}",
        attribution="Washington Technology Solutions (WaTech)",
        disclaimer="Statewide parcels from the WaTech Current Parcels service. All 39 counties are on the 2026 layer. Owner names are on a GeoPortal ownership service that requires a state account and are absent here. Situs addresses and values are not copied.",
        namesNote="The public parcel layer has no owner-name column. The popup shows parcel id, county, and the county record link.",
        names="hide",
        tilePath="/data/tiles/wa-parcels.pmtiles",
        license=TERMS,
    ))

    land = (
        ("public-land", "Washington public land", by_id["or-public-land"]),
        ("grazing", "Washington grazing allotments", by_id["or-grazing"]),
        ("easements", "Washington conservation easements", by_id["or-easements"]),
    )
    for suffix, title, source in land:
        add(tile(
            source, f"wa-{suffix}",
            title=title, state="WA",
            tilePath=f"/data/tiles/wa-{suffix}.pmtiles",
        ))

    def service(template, layer_id, **fields):
        add(clone(
            template, layer_id,
            fetched=None, count=None, bytes=None, defaultOn=False, ready=True,
            tilePath=None, dataPath=None,
            **fields,
        ))

    service(
        by_id["or-wmu"], "wa-gmu",
        title="Game management units", state="WA",
        sourceUrl="https://geodataservices.wdfw.wa.gov/arcgis/rest/services/MapServices/LocatorsWM/MapServer/5",
        officialRecord="https://wdfw.wa.gov/hunting/locations",
        license="Copyright Washington Department of Fish and Wildlife. " + TERMS,
        attribution="Washington Department of Fish and Wildlife",
        disclaimer="Game management units are requested for the current view. The boundary follows the published unit. The legal description in the hunting regulations controls.",
        namesNote="Labels are the published unit number and name. There is no owner field.",
        sourceLayer="hunt", group="hunting",
    )
    service(
        by_id["or-access"], "wa-access",
        title="Private lands hunting access", state="WA",
        sourceUrl="https://geodataservices.wdfw.wa.gov/arcgis/rest/services/MapServices/HOPubMapService1/MapServer/2",
        officialRecord="https://wdfw.wa.gov/hunting/locations/private-lands",
        license="Copyright Washington Department of Fish and Wildlife. " + TERMS,
        attribution="Washington Department of Fish and Wildlife",
        disclaimer="Feel Free to Hunt, Register to Hunt, Hunt by Reservation, and Hunt by Written Permission areas are requested for the current view. A polygon is not permission to enter. Follow the rules for that area.",
        namesNote="The label is the published area name. Contact names are not copied.",
        sourceLayer="access", group="hunting",
        legend=[{"label": "Private lands hunting access", "color": "#0369a1", "shape": "square", "opacity": 0.35}],
    )
    service(
        by_id["or-access"], "wa-wla",
        title="WDFW managed lands", state="WA",
        sourceUrl="https://geodataservices.wdfw.wa.gov/arcgis/rest/services/MapServices/HOReferenceService/MapServer/6",
        officialRecord="https://wdfw.wa.gov/places-to-go",
        license="Copyright Washington Department of Fish and Wildlife. " + TERMS,
        attribution="Washington Department of Fish and Wildlife",
        disclaimer="Washington Department of Fish and Wildlife managed lands are requested for the current view. A polygon is not permission to enter. Follow the posted rules.",
        namesNote="The label is the published wildlife area name. Contact names are not copied.",
        sourceLayer="access", group="hunting",
        legend=[{"label": "WDFW managed land", "color": "#0369a1", "shape": "square", "opacity": 0.35}],
    )
    service(
        by_id["or-access"], "wa-dnr",
        title="DNR managed lands", state="WA",
        sourceUrl="https://gis.dnr.wa.gov/site3/rest/services/Public_Boundaries/WADNR_PUBLIC_Managed_Lands/MapServer/1",
        officialRecord="https://www.dnr.wa.gov/managed-lands",
        license="Copyright Washington Department of Natural Resources. " + TERMS,
        attribution="Washington Department of Natural Resources",
        disclaimer="Department of Natural Resources managed surface lands are requested for the current view. A polygon is not permission to enter. Follow the posted rules.",
        namesNote="The label is the published parcel or trust name. Owner-agent fields are not copied.",
        sourceLayer="access", group="hunting",
        legend=[{"label": "DNR managed land", "color": "#0369a1", "shape": "square", "opacity": 0.35}],
    )
    curtailment = by_id.get("water-curtailment")
    if curtailment and "WA" not in str(curtailment.get("state") or ""):
        curtailment["state"] = str(curtailment.get("state") or "") + ",WA"
        attribution = str(curtailment.get("attribution") or "")
        if "Washington State Department of Ecology" not in attribution:
            curtailment["attribution"] = attribution + "; Washington State Department of Ecology"
    return added


def _indent(value, spaces: int) -> str:
    pad = " " * spaces
    return "\n".join(pad + line if line else line for line in json.dumps(value, indent=2).split("\n"))


def main() -> None:
    original = open(LAYERS, encoding="utf-8").read()
    registry = json.loads(original)
    before = {layer["id"] for layer in registry["layers"]}
    added = apply(registry)
    text = original.replace(f'"state": "{OLD_STATES}"', f'"state": "{STATES}"')
    text = text.replace('"state": "ID,CO,UT,MT,OR,NV,WY"', '"state": "ID,CO,UT,MT,OR,NV,WY,WA"')
    old_attr = "Wyoming State Engineer's Office\""
    new_attr = "Wyoming State Engineer's Office; Washington State Department of Ecology\""
    if old_attr in text and "Washington State Department of Ecology\"" not in text:
        text = text.replace(old_attr, new_attr, 1)
    # Replace the existing WA name-policy block in place.
    old_policy = None
    parsed_original = json.loads(original)
    for row in parsed_original.get("namePolicy", []):
        if row.get("state") == "WA":
            old_policy = row
            break
    if old_policy:
        old_block = _indent(old_policy, 4)
        new_block = _indent(POLICY, 4)
        if old_block in text:
            text = text.replace(old_block, new_block, 1)
    fresh = [layer for layer in registry["layers"] if layer["id"] not in before]
    if fresh:
        marker = '  ],\n  "groups":'
        idx = text.rfind(marker)
        prefix = text[:idx].rstrip() + "\n"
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
