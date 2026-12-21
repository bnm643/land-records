#!/usr/bin/env python3
"""One paint definition per layer kind, used by every state.

Idaho's places of use, diversions, and wells are the reference. Parcel fill
uses the same rest/hover opacities as a typical Idaho place of use, so a
cadastral parcel is visible on satellite instead of an outline only.
Places of use keep a faint fill only for very large districts, so a Utah or
Montana field still reads as filled the way a small Idaho place does.
"""

from __future__ import annotations

# Same hover/selected lift as Idaho places of use.
POU_HOVER_FILL = 0.55
POU_HOVER_LINE_WIDTH = 2.25
POU_HOVER_LINE_OPACITY = 1
TYPICAL_FILL = 0.18

_HOVER_STATE = [
    "any",
    ["boolean", ["feature-state", "hover"], False],
    ["boolean", ["feature-state", "selected"], False],
]

# Acres may be published as `a` (Idaho, Colorado, and some Utah/Montana rows) or `ac`.
_ACRES = ["to-number", ["coalesce", ["get", "a"], ["get", "ac"], 0]]
# Higher sort-key draws on top. Invert area so small fields sit above large project polygons.
_AREA_SORT = ["*", -1, _ACRES]

# Rest fill stays near Idaho's typical 0.18 through ordinary fields (tens to
# a few hundred acres) and only fades for district-scale polygons.
_ACRES_RESTS = (0, 0.18, 80, 0.16, 400, 0.12, 2000, 0.07, 10000, 0.04)
_ACRES_HOVERS = (0, 0.55, 80, 0.50, 400, 0.40, 2000, 0.25, 10000, 0.14)
_ACRES_RESTS_Z13 = (0, 0.16, 80, 0.15, 400, 0.11, 2000, 0.06, 10000, 0.03)
_ACRES_HOVERS_Z13 = (0, 0.50, 80, 0.46, 400, 0.36, 2000, 0.22, 10000, 0.12)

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

# Cadastral parcels: a warm fill that reads on satellite, not the near-clear
# white outline used on the first Utah/Montana extract.
PARCEL_FILL = "#d6c49a"
PARCEL_LINE = "#8a7348"

# Kind aliases so basins, areas, and districts share one outline style.
KIND_ALIASES = {
    "areas": "basins",
    "districts": "basins",
    "aquifers": "basins",
    "publicland": "public-land",
}


def hover_state() -> list:
    return list(_HOVER_STATE)


def hover_opacity(rest: float) -> list:
    return ["case", _HOVER_STATE, POU_HOVER_FILL, rest]


def hover_line_width(rest: float) -> list:
    return ["case", _HOVER_STATE, POU_HOVER_LINE_WIDTH, rest]


def hover_line_opacity(rest: float = 0.8) -> list:
    return ["case", _HOVER_STATE, POU_HOVER_LINE_OPACITY, rest]


def _ramp(stops: tuple) -> list:
    expr: list = ["interpolate", ["linear"], _ACRES]
    expr.extend(stops)
    return expr


POU_FILL = "#6fcf8a"
POU_LINE = "#2f9e57"
POU_LINE_HOVER = "#15803d"
POU_FILL_REST = 0.12
POU_FILL_REST_Z13 = 0.15
POU_FILL_HOVER = 0.22
POU_FILL_HOVER_Z13 = 0.24


def _pou_fill_opacity() -> list:
    # MapLibre allows ["zoom"] only as the input to a top-level interpolate/step.
    return [
        "interpolate", ["linear"], ["zoom"],
        9, ["case", _HOVER_STATE, POU_FILL_HOVER, POU_FILL_REST],
        13, ["case", _HOVER_STATE, POU_FILL_HOVER_Z13, POU_FILL_REST_Z13],
    ]


def _manager_color() -> list:
    expr: list = ["match", ["get", "mgr"]]
    for code, _label, color in MANAGERS:
        expr.extend([code, color])
    expr.append(MANAGERS[-1][2])
    return expr


def _polygon(color, rest_opacity: float, *, minzoom: int = 4, dashed: bool = False, line_rest: float = 0.7) -> list:
    line_paint = {
        "line-color": color,
        "line-width": hover_line_width(line_rest),
        "line-opacity": hover_line_opacity(),
    }
    if dashed:
        line_paint["line-dasharray"] = [2, 1.2]
    fill_color = color
    return [
        {
            "type": "fill",
            "minzoom": minzoom,
            "paint": {"fill-color": fill_color, "fill-opacity": hover_opacity(rest_opacity)},
        },
        {
            "type": "line",
            "minzoom": minzoom,
            "paint": line_paint,
        },
    ]


# Diversion type may be `src` (Idaho, Colorado) or `dv` (Utah, Montana).
_GROUNDWATER = ["upcase", ["to-string", ["coalesce", ["get", "dv"], ["get", "src"], ""]]]


def _pod_color() -> list:
    return [
        "case",
        [">=", ["index-of", "UNDER", _GROUNDWATER], 0],
        "#b5651d",
        [">=", ["index-of", "GROUND", _GROUNDWATER], 0],
        "#b5651d",
        [">=", ["index-of", "WELL", _GROUNDWATER], 0],
        "#b5651d",
        "#1e88e5",
    ]


STYLES = {
    "pou": [
        {
            "type": "fill",
            "minzoom": 9,
            "layout": {"fill-sort-key": _AREA_SORT},
            "paint": {
                "fill-color": POU_FILL,
                "fill-opacity": _pou_fill_opacity(),
            },
        },
        {
            "type": "line",
            "minzoom": 10,
            "paint": {
                "line-color": ["case", _HOVER_STATE, POU_LINE_HOVER, POU_LINE],
                "line-width": ["case", _HOVER_STATE, 1.75, 1.25],
                "line-opacity": ["case", _HOVER_STATE, 0.9, 0.78],
            },
            "layout": {"line-sort-key": _AREA_SORT},
        },
        {
            "type": "line",
            "minzoom": 5,
            "maxzoom": 10,
            "filter": [">=", _ACRES, 20],
            "layout": {"line-sort-key": _AREA_SORT},
            "paint": {"line-color": POU_LINE, "line-width": 1.25, "line-opacity": 0.78, "line-dasharray": [2, 1.2]},
        },
    ],
    "pods": [
        {
            "type": "circle",
            "minzoom": 4,
            "paint": {
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 1.6, 8, 2.6, 12, 5],
                "circle-color": _pod_color(),
                "circle-opacity": 0.95,
                "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 6, 0.6, 10, 1.1, 14, 1.6],
                "circle-stroke-color": "#ffffff",
            },
        }
    ],
    "wells": [
        {
            "type": "circle",
            "minzoom": 8,
            "paint": {
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 1.1, 13, 2.4],
                "circle-color": "#8e44ad",
                "circle-opacity": 0.95,
                "circle-stroke-width": 0.8,
                "circle-stroke-color": "#ffffff",
            },
        }
    ],
    "parcels": [
        {
            "type": "fill",
            "minzoom": 13,
            "paint": {"fill-color": PARCEL_FILL, "fill-opacity": hover_opacity(TYPICAL_FILL)},
        },
        {
            "type": "line",
            "minzoom": 12,
            "paint": {
                "line-color": ["case", _HOVER_STATE, "#5c4a28", PARCEL_LINE],
                "line-width": hover_line_width(1.2),
                "line-opacity": hover_line_opacity(0.9),
            },
        },
    ],
    "public-land": _polygon(_manager_color(), 0.14),
    "grazing": _polygon("#d97706", 0.12, dashed=True),
    "easements": _polygon("#0f766e", 0.16),
    "basins": [
        {
            "type": "fill",
            "paint": {"fill-color": "#64748b", "fill-opacity": 0},
        },
        {
            "type": "line",
            "paint": {"line-color": "#64748b", "line-width": 1.25},
        },
    ],
    # Runtime overlays. One definition for Idaho, Colorado, Utah, and Montana.
    "flood": _polygon("#38bdf8", 0.28, minzoom=8),
    "soils": _polygon("#a16207", 0.22, minzoom=10),
    "streams": [
        {
            "type": "line",
            "minzoom": 8,
            "paint": {
                "line-color": ["case", _HOVER_STATE, "#0c4a6e", "#0284c7"],
                "line-width": hover_line_width(1.25),
                "line-opacity": hover_line_opacity(0.9),
            },
        }
    ],
    "waterbodies": _polygon("#0284c7", 0.28, minzoom=8),
    # Dashed teal, separate from the solid blue used for natural streams.
    "canals": [
        {
            "type": "line",
            "minzoom": 11,
            "paint": {"line-color": "#134e4a", "line-width": 3.4, "line-opacity": 0.9},
        },
        {
            "type": "line",
            "minzoom": 11,
            "filter": ["!=", ["get", "kind"], "pipeline"],
            "paint": {"line-color": "#2dd4bf", "line-width": 1.9, "line-dasharray": [2, 1.3]},
        },
        {
            "type": "line",
            "minzoom": 11,
            "filter": ["==", ["get", "kind"], "pipeline"],
            "paint": {"line-color": "#2dd4bf", "line-width": 1.9, "line-dasharray": [0.4, 1.5]},
        },
        {
            "type": "symbol",
            "minzoom": 12,
            "filter": ["!=", ["get", "name"], ""],
            "layout": {
                "text-field": ["get", "name"],
                "text-font": ["Noto Sans Regular"],
                "text-size": 12,
                "symbol-placement": "line",
                "text-max-angle": 30,
                "text-padding": 2,
                "text-optional": True,
            },
            "paint": {
                "text-color": "#134e4a",
                "text-halo-color": "#ffffff",
                "text-halo-width": 1.5,
            },
        },
    ],
}

LEGENDS = {
    "pou": [{
        "label": "Place of use",
        "color": POU_FILL,
        "shape": "square",
        "stroke": POU_LINE,
        "opacity": POU_FILL_REST_Z13,
    }],
    "pods": [
        {"label": "Surface diversion", "color": "#1e88e5", "shape": "circle", "stroke": "#ffffff"},
        {"label": "Groundwater diversion", "color": "#b5651d", "shape": "circle", "stroke": "#ffffff"},
    ],
    "wells": [{"label": "Well", "color": "#8e44ad", "shape": "circle", "stroke": "#ffffff", "small": True}],
    "parcels": [{
        "label": "Parcel",
        "color": PARCEL_FILL,
        "shape": "square",
        "stroke": PARCEL_LINE,
        "opacity": TYPICAL_FILL,
    }],
    "grazing": [{
        "label": "Grazing allotment",
        "color": "#d97706",
        "shape": "square",
        "stroke": "#d97706",
        "opacity": 0.12,
    }],
    "easements": [{
        "label": "Conservation easement",
        "color": "#0f766e",
        "shape": "square",
        "stroke": "#0f766e",
        "opacity": 0.16,
    }],
    "public-land": [
        {"label": label, "color": color, "shape": "square", "stroke": color, "opacity": 0.14}
        for _code, label, color in MANAGERS
    ],
    "flood": [{
        "label": "Flood hazard zone",
        "color": "#38bdf8",
        "shape": "square",
        "stroke": "#0369a1",
        "opacity": 0.28,
    }],
    "soils": [{
        "label": "Soil map unit",
        "color": "#a16207",
        "shape": "square",
        "stroke": "#a16207",
        "opacity": 0.22,
    }],
    "streams": [{
        "label": "Stream",
        "color": "#0284c7",
        "shape": "outline",
        "stroke": "#0284c7",
    }],
    "waterbodies": [{
        "label": "Waterbody",
        "color": "#0284c7",
        "shape": "square",
        "stroke": "#0284c7",
        "opacity": 0.28,
    }],
    "canals": [
        {"label": "Canal or ditch", "color": "#2dd4bf", "shape": "outline", "stroke": "#134e4a", "mark": "dashed"},
        {"label": "Pipeline", "color": "#2dd4bf", "shape": "outline", "stroke": "#134e4a", "mark": "dotted"},
    ],
}


def layer_kind(layer: dict | str) -> str | None:
    """Return the shared style kind, or None when the layer has no vector/geojson paint."""
    if isinstance(layer, str):
        layer_id = layer
        source = ""
    else:
        layer_id = str(layer.get("id") or "")
        source = str(layer.get("sourceLayer") or "")
    if source:
        mapped = KIND_ALIASES.get(source, source)
        if mapped in STYLES:
            return mapped
    if "-" not in layer_id:
        return None
    suffix = layer_id.split("-", 1)[1]
    mapped = KIND_ALIASES.get(suffix, suffix)
    return mapped if mapped in STYLES else None


def styles_for(kind: str) -> list:
    return STYLES[kind]


def apply_kind_styles(registry: dict) -> dict:
    """Overwrite every painted layer with the shared kind style. No per-state paint."""
    for layer in registry.get("layers") or []:
        kind = layer_kind(layer)
        if not kind:
            continue
        layer["styles"] = styles_for(kind)
        legend = LEGENDS.get(kind)
        if legend is not None:
            layer["legend"] = legend
    return registry
