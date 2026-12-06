"""Layer-registry rows for the national land layers.

Styles live here so write_layer_registry.py keeps them when the Idaho tiles
are rebuilt. Counts, bytes, and dates come from public/data/land-meta.json.
"""

from __future__ import annotations

import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
META = os.path.join(ROOT, "public", "data", "land-meta.json")
TILES = os.path.join(ROOT, "public", "data", "tiles")

DISCOVERY = (
    "This is a discovery view of the published polygon, not a survey or a legal boundary. "
    "Verify it with the agency linked on the record."
)

MANAGERS = [
    ("BLM", "BLM", "#c4a35a"),
    ("USFS", "Forest Service", "#2f6f4e"),
    ("FWS", "Fish and Wildlife", "#3d8b9a"),
    ("NPS", "Park Service", "#6b5b95"),
    ("BOR", "Reclamation", "#3d6f8d"),
    ("DOD", "Defense", "#8d5a4a"),
    ("FED", "Other federal", "#5c6b7a"),
    ("STATE", "State", "#3d6cb5"),
    ("TRIBAL", "Tribal", "#a15c38"),
    ("LOCAL", "Local", "#7a7468"),
    ("OTHER", "Other", "#9a8b78"),
]


# Same hover/selected lift as places of use: bright fill, solid 2.25px outline.
POU_HOVER_FILL = 0.55
POU_HOVER_LINE_WIDTH = 2.25
POU_HOVER_LINE_OPACITY = 1

_HOVER_STATE = [
    "any",
    ["boolean", ["feature-state", "hover"], False],
    ["boolean", ["feature-state", "selected"], False],
]


def _hover_opacity(rest: float) -> list:
    return ["case", _HOVER_STATE, POU_HOVER_FILL, rest]


def _line_width() -> list:
    return ["case", _HOVER_STATE, POU_HOVER_LINE_WIDTH, 0.7]


def _line_opacity(rest: float = 0.8) -> list:
    return ["case", _HOVER_STATE, POU_HOVER_LINE_OPACITY, rest]


def _color_match() -> list:
    expr: list = ["match", ["get", "mgr"]]
    for code, _label, color in MANAGERS:
        expr.extend([code, color])
    expr.append(MANAGERS[-1][2])
    return expr


def _polygon_styles(color, opacity: float, dashed: bool = False) -> list:
    line_paint = {
        "line-color": color,
        "line-width": _line_width(),
        "line-opacity": _line_opacity(),
    }
    if dashed:
        line_paint["line-dasharray"] = [2, 1.2]
    return [
        {
            "type": "fill",
            "minzoom": 4,
            "paint": {"fill-color": color, "fill-opacity": _hover_opacity(opacity)},
        },
        {
            "type": "line",
            "minzoom": 4,
            "paint": line_paint,
        },
    ]


def _templates() -> dict:
    manager_color = _color_match()
    return {
        "easements": {
            "legend": [{
                "label": "Conservation easement",
                "color": "#0f766e",
                "shape": "square",
                "stroke": "#0f766e",
                "opacity": 0.16,
            }],
            "styles": _polygon_styles("#0f766e", 0.16),
            "namesNote": "Holder is the NCED easement-holder field, as published.",
        },
        "publicland": {
            "legend": [
                {"label": label, "color": color, "shape": "square", "stroke": color, "opacity": 0.14}
                for _code, label, color in MANAGERS
            ],
            "styles": _polygon_styles(manager_color, 0.14),
            "namesNote": "Manager name and type are the PAD-US fee fields, as published.",
        },
        "grazing": {
            "legend": [{
                "label": "Grazing allotment",
                "color": "#d97706",
                "shape": "square",
                "stroke": "#d97706",
                "opacity": 0.12,
            }],
            "styles": _polygon_styles("#d97706", 0.12, dashed=True),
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
