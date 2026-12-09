#!/usr/bin/env python3
"""Per-county counts and owner fill rates for the Idaho and Colorado parcel extracts."""

from __future__ import annotations

import json
import os
import sys
from collections import Counter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def summarize(path: str) -> dict:
    rows = 0
    owners = 0
    acres = 0
    by_county = Counter()
    owners_by_county = Counter()
    by_source = Counter()
    owners_by_source = Counter()
    keys = Counter()
    if not os.path.isfile(path):
        return {"path": path, "missing": True}
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            props = (json.loads(line).get("properties") or {})
            rows += 1
            keys.update(props)
            cty = props.get("cty") or "(none)"
            src = props.get("src") or "(none)"
            by_county[cty] += 1
            by_source[src] += 1
            if props.get("o"):
                owners += 1
                owners_by_county[cty] += 1
                owners_by_source[src] += 1
            if props.get("ac") is not None:
                acres += 1
    def table(counts, owner_counts):
        out = []
        for name, n in counts.most_common():
            o = owner_counts[name]
            out.append({"name": name, "count": n, "with_owner": o, "owner_pct": round(100.0 * o / n, 1) if n else 0})
        return out
    return {
        "path": path,
        "rows": rows,
        "with_owner": owners,
        "owner_pct": round(100.0 * owners / rows, 1) if rows else 0,
        "with_acres": acres,
        "keys": sorted(keys),
        "by_county": table(by_county, owners_by_county),
        "by_source": table(by_source, owners_by_source),
    }


def main() -> None:
    paths = sys.argv[1:] or [
        os.path.join(ROOT, "data", "etl-work", "id", "parcels", "id-parcels.geojsonl"),
        os.path.join(ROOT, "data", "etl-work", "co", "parcels", "co-parcels.geojsonl"),
    ]
    report = [summarize(path) for path in paths]
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
