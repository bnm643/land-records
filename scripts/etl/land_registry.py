"""Layer-registry rows for the national land layers.

Counts, bytes, and dates come from public/data/land-meta.json.
Paint comes from layer_styles so every state shares one definition per kind.
"""

from __future__ import annotations

import json
import os

from layer_styles import LEGENDS, styles_for

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
META = os.path.join(ROOT, "public", "data", "land-meta.json")
TILES = os.path.join(ROOT, "public", "data", "tiles")

DISCOVERY = (
    "This is a discovery view of the published polygon, not a survey or a legal boundary. "
    "Verify it with the agency linked on the record."
)

def _templates() -> dict:
    return {
        "easements": {
            "legend": LEGENDS["easements"],
            "styles": styles_for("easements"),
            "namesNote": "Holder is the NCED easement-holder field, as published.",
        },
        "publicland": {
            "legend": LEGENDS["public-land"],
            "styles": styles_for("public-land"),
            "namesNote": "Manager name and type are the PAD-US fee fields, as published.",
        },
        "grazing": {
            "legend": LEGENDS["grazing"],
            "styles": styles_for("grazing"),
            "namesNote": "Allotment name and number are the BLM fields, as published.",
        },
    }


def _tile_bytes(layer_id: str) -> int | None:
    path = os.path.join(TILES, f"{layer_id}.pmtiles")
    if not os.path.exists(path):
        return None
    return os.path.getsize(path)


def load_meta() -> list[dict]:
    if not os.path.exists(META):
        return []
    return json.load(open(META, encoding="utf-8")).get("layers") or []


def land_entries() -> list[dict]:
    templates = _templates()
    rows = load_meta()
    entries = []
    for row in rows:
        source_layer = row.get("sourceLayer")
        template = templates.get(source_layer or "")
        if not template or not row.get("id"):
            continue
        layer_id = row["id"]
        bytes_on_disk = _tile_bytes(layer_id)
        entries.append({
            "id": layer_id,
            "title": row.get("title") or layer_id,
            "state": row.get("state") or "",
            "kind": "vector",
            "sourceUrl": row.get("sourceUrl") or "",
            "officialRecord": row.get("officialRecord") or row.get("sourcePage") or "",
            "license": row.get("license") or "",
            "attribution": row.get("attribution") or "",
            "disclaimer": DISCOVERY,
            "names": "show",
            "namesNote": template["namesNote"],
            "fetched": row.get("fetched"),
            "downloaded": row.get("downloaded"),
            "version": row.get("version"),
            "tilePath": f"/data/tiles/{layer_id}.pmtiles",
            "dataPath": None,
            "sourceLayer": source_layer,
            "count": row.get("featureCount"),
            "bytes": bytes_on_disk if bytes_on_disk is not None else row.get("bytes"),
            "defaultOn": False,
            "legend": template["legend"],
            "styles": template["styles"],
        })
    order = {"publicland": 0, "grazing": 1, "easements": 2}
    entries.sort(key=lambda layer: (order.get(layer["sourceLayer"], 9), layer["id"]))
    return entries
