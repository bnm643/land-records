#!/usr/bin/env python3
"""Merge POU features that share the same field shape.

IDWR stores one place-of-use polygon per water right. Identical (or
near-identical) copies stack in the vector tiles and the fills add up to a
solid color. This keeps one feature per unique geometry and lists the rights
on it.
"""

from __future__ import annotations

import hashlib
import json
import sys
from collections import defaultdict
from typing import Any

# About 1 m at mid latitudes — same scale as the earlier map's pouGeomKey.
QUANTIZE = 5


def quantize_coords(obj: Any, ndigits: int = QUANTIZE) -> Any:
    if isinstance(obj, list):
        if obj and isinstance(obj[0], (int, float)):
            out = [round(float(obj[0]), ndigits), round(float(obj[1]), ndigits)]
            if len(obj) > 2:
                out.extend(obj[2:])
            return out
        return [quantize_coords(item, ndigits) for item in obj]
    return obj


def quantized_geom(geom: dict) -> dict:
    return {"type": geom.get("type"), "coordinates": quantize_coords(geom.get("coordinates"))}


def exact_hash(geom: dict) -> str:
    raw = json.dumps(geom, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha1(raw.encode()).hexdigest()


def quantized_hash(geom: dict) -> str:
    return exact_hash(quantized_geom(geom))


def wr_sort_key(wr: str) -> tuple:
    return wr.split("-") if wr else ("",)


def merge_group(feats: list[dict], gid: str) -> dict:
    rights: list[str] = []
    seen = set()
    for feat in feats:
        wr = str((feat.get("properties") or {}).get("wr") or "").strip()
        if wr and wr not in seen:
            seen.add(wr)
            rights.append(wr)
    rights.sort(key=wr_sort_key)
    primary = rights[0] if rights else str((feats[0].get("properties") or {}).get("wr") or "")
    base = next(
        (feat for feat in feats if str((feat.get("properties") or {}).get("wr") or "").strip() == primary),
        feats[0],
    )
    props = dict(base.get("properties") or {})
    props["wr"] = primary
    props["n"] = len(rights) if rights else len(feats)
    if rights:
        props["wrs"] = ",".join(rights)
    props["gid"] = gid
    return {"type": "Feature", "geometry": base.get("geometry"), "properties": props}


def dedupe(records: list[dict], key: str = "quantized") -> tuple[list[dict], dict]:
    groups: dict[str, list[dict]] = defaultdict(list)
    hasher = quantized_hash if key == "quantized" else exact_hash
    for feat in records:
        geom = feat.get("geometry") or {}
        groups[hasher(geom)].append(feat)
    out = [merge_group(feats, gid) for gid, feats in groups.items()]
    sizes = [len(v) for v in groups.values()]
    stats = {
        "input": len(records),
        "output": len(out),
        "dup_groups": sum(1 for n in sizes if n > 1),
        "extra_copies": sum(n - 1 for n in sizes if n > 1),
        "max_stack": max(sizes) if sizes else 0,
        "key": key,
    }
    return out, stats


def iter_geojsonl(path: str):
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            yield json.loads(line)


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if len(args) < 2:
        print("usage: dedupe_pou.py IN.geojsonl OUT.geojsonl", file=sys.stderr)
        return 2
    src, dest = args[0], args[1]
    groups: dict[str, list[dict]] = defaultdict(list)
    exact_groups: dict[str, int] = defaultdict(int)
    total = 0
    for feat in iter_geojsonl(src):
        total += 1
        geom = feat.get("geometry") or {}
        groups[quantized_hash(geom)].append(feat)
        exact_groups[exact_hash(geom)] += 1
        if total % 50000 == 0:
            print(f"read {total}", flush=True)

    exact_sizes = list(exact_groups.values())
    q_sizes = [len(v) for v in groups.values()]

    def pack(sizes: list[int], n: int) -> dict:
        return {
            "input": n,
            "unique": len(sizes),
            "dup_groups": sum(1 for s in sizes if s > 1),
            "extra_copies": sum(s - 1 for s in sizes if s > 1),
            "max_stack": max(sizes) if sizes else 0,
        }

    stats = {
        "input": total,
        "output": len(groups),
        "exact": pack(exact_sizes, total),
        "quantized": pack(q_sizes, total),
    }

    written = 0
    with open(dest, "w", encoding="utf-8") as fh:
        for gid, feats in groups.items():
            feat = merge_group(feats, gid)
            fh.write(json.dumps(feat, separators=(",", ":"), ensure_ascii=False))
            fh.write("\n")
            written += 1

    stats["output"] = written
    print(json.dumps(stats, indent=2), flush=True)
    side = dest + ".stats.json"
    with open(side, "w", encoding="utf-8") as fh:
        json.dump(stats, fh, indent=2)
        fh.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
