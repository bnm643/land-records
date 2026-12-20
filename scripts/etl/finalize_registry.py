#!/usr/bin/env python3
"""Final pass over public/data/layers.json after write_layer_registry.py.

- Rows in ROWS, plus Utah, Montana, Wyoming, Oregon, Nevada, Washington, New Mexico, and California tile layers:
  fill count and bytes, stamp fetched, and mark the layer ready false when its
  tile archive is missing.
- Other Idaho and Colorado layers restore committed counts and ready from git HEAD.
- wy-parcels stay ready false in this pass. co-parcels follow the tile on disk.

  python3 scripts/etl/finalize_registry.py [--fetched YYYY-MM-DD]
"""
import argparse
import datetime
import json
import os
import subprocess

from layer_styles import apply_kind_styles

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
REGISTRY = os.path.join(ROOT, "public", "data", "layers.json")
TILES = os.path.join(ROOT, "public", "data", "tiles")
WORK = os.path.join(ROOT, "data", "etl-work")

# layer id -> GeoJSONL that holds its rows (land layers carry their own counts)
ROWS = {
    "ut-pods": "ut/ut-pods.geojsonl",
    "ut-pou": "ut/ut-pou.geojsonl",
    "ut-wells": "ut/ut-wells.geojsonl",
    "ut-parcels": "ut/parcels/ut-parcels.geojsonl",
    "mt-pods": "mt/mt-pods.geojsonl",
    "mt-pou": "mt/mt-pou.geojsonl",
    "mt-wells": "mt/wells/mt-wells.geojsonl",
    "mt-parcels": "mt/parcels/mt-parcels.geojsonl",
    "or-pods": "or/or-pods.geojsonl",
    "or-pou": "or/or-pou.geojsonl",
    "or-wells": "or/or-wells.geojsonl",
    "nv-pods": "nv/nv-pods.geojsonl",
    "nv-pou": "nv/nv-pou.geojsonl",
    "nv-wells": "nv/nv-wells.geojsonl",
    "ca-pods": "ca/ca-pods.geojsonl",
    "ca-wells": "ca/ca-wells.geojsonl",
    "wy-wells": "wy/wy-wells.geojsonl",
    "wy-springs": "wy/wy-springs.geojsonl",
    "wy-parcels": "wy/wy-parcels.geojsonl",
    "wa-pods": "wa/wa-pods.geojsonl",
    "wa-pou": "wa/wa-pou.geojsonl",
    "wa-wells": "wa/wa-wells.geojsonl",
    "wa-parcels": "wa/wa-parcels.geojsonl",
    "nm-pods": "nm/nm-pods.geojsonl",
    "nm-wells": "nm/nm-wells.geojsonl",
    "id-parcels": "id/parcels/id-parcels.geojsonl",
    "co-parcels": "co/parcels/co-parcels.geojsonl",
}


def line_count(path: str) -> int:
    with open(path, "rb") as handle:
        return sum(1 for line in handle if line.strip())


def committed_layers() -> dict:
    raw = subprocess.check_output(["git", "show", "HEAD:public/data/layers.json"], cwd=ROOT)
    return {layer["id"]: layer for layer in json.loads(raw)["layers"]}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--fetched", default=datetime.date.today().isoformat())
    args = parser.parse_args()
    with open(REGISTRY, encoding="utf-8") as handle:
        registry = json.load(handle)
    head = committed_layers()
    for index, layer in enumerate(registry["layers"]):
        layer_id = layer["id"]
        prefix = layer_id.split("-", 1)[0]
        if prefix in ("id", "co") and layer_id in head and layer_id not in ROWS:
            # Restore counts and dates only. Shared kind styles stay as just written.
            committed = head[layer_id]
            for key in ("count", "bytes", "fetched", "downloaded"):
                layer[key] = committed.get(key)
            if "ready" in committed:
                layer["ready"] = committed["ready"]
            else:
                layer.pop("ready", None)
            continue
        if not layer.get("tilePath"):
            continue
        if prefix not in ("ut", "mt", "wy", "or", "nv", "wa", "nm", "ca") and layer_id not in ROWS:
            continue
        tile = os.path.join(TILES, os.path.basename(layer["tilePath"]))
        if not os.path.isfile(tile):
            layer["ready"] = False
            continue
        layer["bytes"] = os.path.getsize(tile)
        rows = ROWS.get(layer_id)
        if rows and os.path.isfile(os.path.join(WORK, rows)):
            layer["count"] = line_count(os.path.join(WORK, rows))
        if layer_id in ROWS:
            layer["fetched"] = args.fetched
        # Wyoming parcels stay off in this pass. Colorado owner names are scrubbed.
        if layer_id == "wy-parcels":
            layer["ready"] = False
        else:
            layer.pop("ready", None)
    apply_kind_styles(registry)
    gap = {
        "label": "County not published",
        "color": "#6b7280",
        "shape": "square",
        "stroke": "#4b5563",
        "opacity": 0.45,
    }
    for layer in registry["layers"]:
        if layer["id"] not in ("id-parcels", "co-parcels"):
            continue
        legend = layer.setdefault("legend", [])
        if not any(item.get("label") == gap["label"] for item in legend):
            legend.append(gap)
    with open(REGISTRY, "w", encoding="utf-8") as handle:
        json.dump(registry, handle, indent=2, ensure_ascii=False)
        handle.write("\n")
    for layer in registry["layers"]:
        if layer["id"] in ROWS or layer["id"].split("-", 1)[0] in ("ut", "mt"):
            print(layer["id"], "ready" if layer.get("ready") is not False else "NOT BUILT", layer.get("count"), layer.get("bytes"))


if __name__ == "__main__":
    main()
