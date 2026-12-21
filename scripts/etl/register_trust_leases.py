#!/usr/bin/env python3
"""Register the Western state-trust lease layer in public/data/layers.json.

One toggle ("State Trust Leases") in the Grazing & conservation group, backed by the combined
Montana / Nebraska / Utah GeoJSON that scripts/etl/trust_leases/ publishes to public/data/trust-leases/.
Reads count, size, and date from that folder's meta.json. Safe to re-run; it replaces its own row.
Arizona is not registered: it joins when a full ASLD table exists (see scripts/etl/trust_leases/README.md).
"""

from __future__ import annotations

import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LAYERS = os.path.join(ROOT, "public", "data", "layers.json")
DATA = os.path.join(ROOT, "public", "data", "trust-leases")
LAYER_ID = "trust-leases"
STATES = "MT,NE,UT"

STATUS_COLORS = [
    ("open_for_bid", "Open for bid", "#22c55e"),
    ("upcoming_auction", "Upcoming auction", "#3b82f6"),
    ("auctioned", "Auctioned, term not ended", "#a855f7"),
    ("expiring", "Expiring", "#f59e0b"),
    ("past", "Past", "#ec4899"),
]


def status_color(prop: str = "status") -> list:
    expr: list = ["match", ["get", prop]]
    for key, _label, color in STATUS_COLORS:
        expr += [key, color]
    expr.append("#ec4899")
    return expr


def build(meta: dict, size: int) -> dict:
    counts = {s: n for s, n in (meta.get("counts_by_state") or {}).items() if s in STATES.split(",")}
    return {
        "id": LAYER_ID,
        "title": "State Trust Leases",
        "state": STATES,
        "kind": "geojson",
        "sourceUrl": "https://dnrc.mt.gov/TrustLand/surface-leasing-licensing/AgricultureGrazing/",
        "officialRecord": "https://dnrc.mt.gov/TrustLand/surface-leasing-licensing/AgricultureGrazing/",
        "license": "Free to view with attribution. This project does not sell these records.",
        "attribution": "Montana DNRC; Nebraska Board of Educational Lands and Funds; Utah SITLA",
        "disclaimer": "State school-trust grazing and agricultural lease tracts as the state land offices post them. Outlines can be a whole section or a permit polygon. Verify the lease number, acres, and dates with the linked state land office before relying on them.",
        "names": "hide",
        "namesNote": "Lease and agreement numbers only; no lessee or permittee names are collected.",
        "fetched": (meta.get("generatedAt") or "")[:10] or None,
        "downloaded": (meta.get("generatedAt") or "")[:10] or None,
        "version": "Montana, Nebraska, and Utah state trust lease postings",
        "tilePath": None,
        "dataPath": "/data/trust-leases/trust_land_leases.geojson",
        "sourceLayer": None,
        "count": sum(counts.values()) or None,
        "bytes": size or None,
        "defaultOn": False,
        "legend": [
            {"label": label, "color": color, "shape": "square", "stroke": color, "opacity": 0.3}
            for _key, label, color in STATUS_COLORS
        ],
        "styles": [
            {"type": "fill", "minzoom": 3, "paint": {"fill-color": status_color(), "fill-opacity": 0.38}},
            {"type": "line", "minzoom": 3, "paint": {"line-color": status_color(), "line-width": ["interpolate", ["linear"], ["zoom"], 3, 1.2, 9, 1.4, 14, 2], "line-opacity": 0.9}},
        ],
        "group": "grazing",
    }


def main() -> None:
    with open(os.path.join(DATA, "meta.json")) as fh:
        meta = json.load(fh)
    size = os.path.getsize(os.path.join(DATA, "trust_land_leases.geojson"))
    with open(LAYERS) as fh:
        registry = json.load(fh)
    layers = [row for row in registry["layers"] if row.get("id") != LAYER_ID]
    row = build(meta, size)
    last = max((i for i, l in enumerate(layers) if l.get("group") == "grazing"), default=len(layers) - 1)
    layers.insert(last + 1, row)
    registry["layers"] = layers
    with open(LAYERS, "w") as fh:
        json.dump(registry, fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    print(f"registered {LAYER_ID}: {row['count']} tracts, {size} bytes")


if __name__ == "__main__":
    main()
