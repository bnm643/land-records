#!/usr/bin/env python3
"""Search files and right→place lookups from a mapped GeoJSONL extract.

File names match the map: `ut-p1.json` for Utah area 1, `mt-p76L.json` for a
Montana basin. Idaho keeps its unprefixed files; these writers are for the
states added after Colorado.
"""

from __future__ import annotations

import json
import os

from arcgis_resume import point_of


def _dump(path: str, value) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(value, fh, separators=(",", ":"))
        fh.write("\n")


def _key(wr: str) -> str:
    return "".join(str(wr).split()).upper()


def write_from_geojsonl(path: str, state: str, kind: str, root: str) -> dict:
    """kind is `pods`, `pou`, or `wells`."""
    search_root = os.path.join(root, "public", "data", "search")
    link_root = os.path.join(root, "public", "data", "links")
    prefix = state.lower()
    search_name = {"pods": "p", "wells": "w"}.get(kind)
    link_name = {"pods": "p", "pou": "u"}.get(kind)
    counts = {}
    if not os.path.exists(path):
        return counts
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            feature = json.loads(line)
            props = feature.get("properties") or {}
            area = props.get("b")
            if area is None or area == "":
                area = "0"
            area = str(area)
            point = point_of(feature.get("geometry"))
            rights = []
            if props.get("wrs"):
                rights = [part.strip() for part in str(props["wrs"]).split(",") if part.strip()]
            elif props.get("wr"):
                rights = [str(props["wr"])]
            if search_name and point and (rights or props.get("id")):
                bucket = counts.setdefault(("search", area), [])
                row = {"lat": point[1], "lon": point[0]}
                if rights:
                    row["wr"] = rights[0]
                if props.get("id"):
                    row["id"] = props["id"]
                if props.get("o"):
                    row["o"] = props["o"]
                if props.get("y"):
                    row["y"] = props["y"]
                bucket.append(row)
            if link_name and point and rights:
                bucket = counts.setdefault(("link", area), {})
                row = [point[0], point[1]]
                if props.get("o"):
                    row.append(props["o"])
                for right in rights:
                    key = _key(right)
                    bucket.setdefault(key, [])
                    if row not in bucket[key]:
                        bucket[key].append(row)
    written = 0
    for (kind_name, area), value in list(counts.items()):
        if kind_name == "search" and search_name:
            _dump(os.path.join(search_root, f"{prefix}-{search_name}{area}.json"), value)
            written += 1
        elif kind_name == "link" and link_name:
            _dump(os.path.join(link_root, f"{prefix}-{link_name}{area}.json"), value)
            written += 1
    counts["files"] = written
    return {"files": written}
