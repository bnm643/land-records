#!/usr/bin/env python3
"""Merge existing Idaho/Colorado parcel extracts with the county expansion.

Never drops a county already present in the base extract. The base file is
id-parcels-base.geojsonl / co-parcels-base.geojsonl so a re-run cannot read
the destination while writing it.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def merge(paths: list[str], dest: str) -> dict:
    seen = set()
    counties = {}
    count = 0
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + ".tmp"
    with open(tmp, "w", encoding="utf-8") as out:
        for path in paths:
            if not os.path.isfile(path):
                continue
            with open(path, encoding="utf-8") as fh:
                for line in fh:
                    line = line.strip()
                    if not line:
                        continue
                    feature = json.loads(line)
                    props = feature.get("properties") or {}
                    gid = str(props.get("gid") or "")
                    if not gid or gid in seen:
                        continue
                    seen.add(gid)
                    county = props.get("cty") or "(none)"
                    row = counties.setdefault(county, {"count": 0, "with_owner": 0})
                    row["count"] += 1
                    if props.get("o"):
                        row["with_owner"] += 1
                    out.write(json.dumps(feature, separators=(",", ":"), ensure_ascii=False))
                    out.write("\n")
                    count += 1
    shutil.move(tmp, dest)
    return {"path": dest, "count": count, "counties": counties}


def ensure_base(current: str, base: str) -> None:
    if os.path.isfile(base):
        return
    if os.path.isfile(current):
        shutil.copy2(current, base)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--state", choices=("ID", "CO", "both"), default="both")
    args = parser.parse_args()
    reports = []
    if args.state in ("ID", "both"):
        current = os.path.join(ROOT, "data", "etl-work", "id", "parcels", "id-parcels.geojsonl")
        base = os.path.join(ROOT, "data", "etl-work", "id", "parcels", "id-parcels-base.geojsonl")
        ensure_base(current, base)
        reports.append(
            merge(
                [
                    base,
                    os.path.join(ROOT, "data", "etl-work", "id", "parcels", "expansion", "id-expansion.geojsonl"),
                ],
                current,
            )
        )
    if args.state in ("CO", "both"):
        current = os.path.join(ROOT, "data", "etl-work", "co", "parcels", "co-parcels.geojsonl")
        base = os.path.join(ROOT, "data", "etl-work", "co", "parcels", "co-parcels-base.geojsonl")
        ensure_base(current, base)
        reports.append(
            merge(
                [
                    base,
                    os.path.join(ROOT, "data", "etl-work", "co", "parcels", "expansion", "co-expansion.geojsonl"),
                ],
                current,
            )
        )
    print(json.dumps(reports, indent=2))


if __name__ == "__main__":
    main()
