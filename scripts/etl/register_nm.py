#!/usr/bin/env python3
"""Add New Mexico rows to public/data/layers.json.

Clones the paint and grouping of the layers already on the map. Patches the
file in place so the rest of the registry keeps its formatting. Safe to re-run.
"""

from __future__ import annotations

import copy
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LAYERS = os.path.join(ROOT, "public", "data", "layers.json")
OLD_POLICY = (
    '      "state": "NM",\n'
    '      "names": "hide",\n'
    '      "terms": "Not loaded. The NMWRRS disclaimer says the data will not be furnished by the recipient to any third party."'
)
NEW_POLICY = (
    '      "state": "NM",\n'
    '      "names": "show",\n'
    '      "terms": "Office of the State Engineer owner names on the public WATERS points-of-diversion GIS layer are shown as published. Mailing addresses, contact names, phones, and emails are not copied. The NMWRRS reporting system is linked as the official record and is not downloaded. A statewide place-of-use polygon service and a clean statewide parcel service were not on the public endpoints."'
)


def clone(by_id: dict, source_id: str, layer_id: str, **fields) -> dict:
    row = copy.deepcopy(by_id[source_id])
    row["id"] = layer_id
    row.update(fields)
    return row


def tile(by_id: dict, source_id: str, layer_id: str, **fields) -> dict:
    return clone(
        by_id, source_id, layer_id,
        count=None, bytes=None, fetched=None, downloaded=None, ready=False,
        **fields,
    )


def new_rows(by_id: dict) -> list[dict]:
    rows = [
        tile(
            by_id, "nv-pods", "nm-pods",
            title="Points of diversion", state="NM",
            sourceUrl="https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services/Points_of_Diversion/FeatureServer/0",
            officialRecord="https://www.ose.nm.gov/WRAB/",
            attribution="New Mexico Office of the State Engineer",
            disclaimer="OSE points of diversion extracted from WATERS, including wells, surface declarations, and surface permits. Verify the right at the Office of the State Engineer. Not a survey.",
            names="show",
            namesNote="Owner is the published first and last name. Mailing addresses and contact names are not copied.",
            tilePath="/data/tiles/nm-pods.pmtiles", placeLink="right",
        ),
        tile(
            by_id, "nv-wells", "nm-wells",
            title="Wells", state="NM",
            sourceUrl="https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services/Points_of_Diversion/FeatureServer/0",
            officialRecord="https://www.ose.nm.gov/WRAB/",
            attribution="New Mexico Office of the State Engineer",
            disclaimer="Groundwater points of diversion with a published well depth. The same WATERS extract feeds the point-of-diversion layer. Contact names are not copied.",
            names="show",
            namesNote="Owner is the published first and last name. Mailing addresses are not copied.",
            tilePath="/data/tiles/nm-wells.pmtiles", placeLink="none", defaultOn=False,
        ),
    ]
    basins = clone(
        by_id, "nv-basins", "nm-basins",
        title="Declared underground water basins", state="NM",
        sourceUrl="https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services/OSE_declared_gw_basin_dissolve/FeatureServer/0",
        officialRecord="https://www.ose.nm.gov/GIS/maps.php",
        attribution="New Mexico Office of the State Engineer",
        disclaimer="Declared underground water basins published by the Office of the State Engineer. Water rights carry the basin code.",
        names="show",
        namesNote="Basin names are the published basin description. There is no owner field.",
        dataPath="/data/nm-basins.geojson", tilePath=None, sourceLayer=None, kind="geojson",
        count=40, bytes=None, fetched="2026-12-20", defaultOn=False, ready=True,
    )
    basins["legend"] = [{"label": "Declared underground water basin", "color": "#64748b", "shape": "outline"}]
    rows.append(basins)
    for suffix, title, source in (
        ("public-land", "New Mexico public land", "nv-public-land"),
        ("grazing", "New Mexico grazing allotments", "nv-grazing"),
        ("easements", "New Mexico conservation easements", "nv-easements"),
    ):
        rows.append(tile(by_id, source, f"nm-{suffix}", title=title, state="NM", tilePath=f"/data/tiles/nm-{suffix}.pmtiles"))
    gmu = clone(
        by_id, "nv-hunt", "nm-gmu",
        title="Game management units", state="NM",
        sourceUrl="https://services2.arcgis.com/CjbW1bVhK4dB3WOa/arcgis/rest/services/NMDGF_Game_Management_Units_I_E__v2_WFL1/FeatureServer/0",
        officialRecord="https://wildlife.dgf.nm.gov/hunting/maps/big-game-unit-maps-pdfs/",
        license="New Mexico Department of Wildlife spatial data, provided as a courtesy for general location. Free to view with attribution. This project does not sell these records.",
        attribution="New Mexico Department of Wildlife",
        disclaimer="Game management units are requested for the current view. The boundary follows the published unit. The hunting regulations carry the legal description.",
        names="hide",
        namesNote="Labels are the published GMU number. There is no owner field.",
        fetched=None, count=None, bytes=None, defaultOn=False, ready=True, group="hunting", sourceLayer="hunt",
    )
    gmu["legend"] = [{"label": "Game management unit", "color": "#9a3412", "shape": "outline"}]
    rows.append(gmu)
    rows.append(clone(
        by_id, "co-trust", "nm-trust",
        title="State trust land access", state="NM",
        sourceUrl="https://mapservice.nmstatelands.org/arcgis/rest/services/Public/LandStatus_t/MapServer/0",
        officialRecord="https://www.nmstatelands.org/",
        license="New Mexico State Land Office. Free to view with attribution. This project does not sell these records.",
        attribution="New Mexico State Land Office",
        disclaimer="State trust land polygons are requested for the current view. A polygon is not permission to enter. Follow State Land Office rules for hunting and access.",
        names="hide",
        namesNote="The label is the published township, range, and section. There is no owner field.",
        fetched=None, count=None, bytes=None, defaultOn=False, ready=True, group="hunting", sourceLayer="access",
    ))
    access = clone(
        by_id, "id-fish", "nm-access",
        title="State trust land hunting access", state="NM",
        sourceUrl="https://mapservice.nmstatelands.org/arcgis/rest/services/Public/Hunting_/MapServer/2",
        officialRecord="https://www.nmstatelands.org/",
        license="NMDGF and New Mexico State Land Office. Free to view with attribution. This project does not sell these records.",
        attribution="New Mexico State Land Office",
        disclaimer="Hunting access points on state trust land are requested for the current view. Open points only. A point is not permission to enter beyond the published access mode.",
        names="hide",
        namesNote="The label is the published structure and access mode. There is no owner field.",
        fetched=None, count=None, bytes=None, defaultOn=False, ready=True, group="hunting", sourceLayer="access",
    )
    access["legend"] = [{"label": "State trust land hunting access", "color": "#0f766e", "shape": "circle", "stroke": "#ffffff"}]
    rows.append(access)
    return rows


def indent(value, spaces: int) -> str:
    pad = " " * spaces
    return "\n".join(pad + line if line else line for line in json.dumps(value, indent=2).split("\n"))


def main() -> None:
    text = open(LAYERS, encoding="utf-8").read()
    if OLD_POLICY in text:
        text = text.replace(OLD_POLICY, NEW_POLICY, 1)
    text = text.replace('"state": "ID,CO,UT,MT,WY,OR,NV"', '"state": "ID,CO,UT,MT,WY,OR,NV,NM"')
    text = text.replace('"state": "ID,CO,UT,MT,OR,NV,WY"', '"state": "ID,CO,UT,MT,OR,NV,WY,NM"')
    old_attr = "Wyoming State Engineer's Office\""
    new_attr = "Wyoming State Engineer's Office; New Mexico Office of the State Engineer\""
    if new_attr not in text:
        text = text.replace(old_attr, new_attr)
    registry = json.loads(text)
    by_id = {layer["id"]: layer for layer in registry["layers"]}
    missing = [row for row in new_rows(by_id) if row["id"] not in by_id]
    if missing:
        marker = '\n  ],\n  "groups":'
        idx = text.rfind(marker)
        if idx < 0:
            raise SystemExit("layers array end not found")
        prefix = text[:idx].rstrip()
        block = ",\n".join(indent(row, 4) for row in missing)
        text = prefix + ",\n" + block + marker + text[idx + len(marker):]
    json.loads(text)
    if not text.endswith("\n"):
        text += "\n"
    with open(LAYERS, "w", encoding="utf-8") as fh:
        fh.write(text)
    print(f"added {len(missing)}: {', '.join(row['id'] for row in missing) or '(none)'}")


if __name__ == "__main__":
    main()
