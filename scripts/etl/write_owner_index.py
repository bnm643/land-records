#!/usr/bin/env python3
"""Build compact statewide owner-name search shards from per-area search files.

A record is stored once, in `public/data/search/owners/{state}-{p|w}-{xx}.json`,
where xx is the first two characters of the collapsed owner key. The map loads
only the shards a query needs. Rows are compact arrays:
[owner, water-right, lat, lon, area, id]. No network.

  python3 scripts/etl/write_owner_index.py
"""
from __future__ import annotations

import json
import os
import re
from collections import defaultdict

from owner_name import owner_key

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SEARCH = os.path.join(ROOT, "public", "data", "search")
OUT = os.path.join(SEARCH, "owners")

SOURCES = (
    ("id", "p", re.compile(r"^p([^.]+)\.json$")),
    ("id", "w", re.compile(r"^w([^.]+)\.json$")),
    ("co", "p", re.compile(r"^co-p([^.]+)\.json$")),
    ("co", "w", re.compile(r"^co-w([^.]+)\.json$")),
    ("ut", "p", re.compile(r"^ut-p([^.]+)\.json$")),
    ("ut", "w", re.compile(r"^ut-w([^.]+)\.json$")),
    ("mt", "p", re.compile(r"^mt-p([^.]+)\.json$")),
    ("mt", "w", re.compile(r"^mt-w([^.]+)\.json$")),
)


def row_of(item: dict, area: str) -> tuple[str, list] | None:
    name = item.get("o")
    if not name or not isinstance(name, (str, int)):
        return None
    name = str(name)
    if "lat" not in item or "lon" not in item:
        return None
    key = owner_key(name)
    if len(key) < 2:
        return None
    return key[:2], [
        name,
        item.get("wr") or "",
        item["lat"],
        item["lon"],
        area,
        item.get("id") or "",
    ]


def main() -> None:
    shards: dict[tuple[str, str, str], list] = defaultdict(list)
    seen: dict[tuple[str, str, str], set] = defaultdict(set)
    files = 0
    for name in os.listdir(SEARCH):
        for state, kind, pattern in SOURCES:
            match = pattern.match(name)
            if not match:
                continue
            area = match.group(1)
            raw = json.load(open(os.path.join(SEARCH, name), encoding="utf-8"))
            if not isinstance(raw, list):
                continue
            files += 1
            for item in raw:
                parsed = row_of(item, area)
                if not parsed:
                    continue
                shard, row = parsed
                key = (state, kind, shard)
                dedupe = f"{row[1]}|{row[5]}|{row[2]}|{row[3]}"
                if dedupe in seen[key]:
                    continue
                seen[key].add(dedupe)
                shards[key].append(row)
            break
    os.makedirs(OUT, exist_ok=True)
    for name in os.listdir(OUT):
        if name.endswith(".json"):
            os.remove(os.path.join(OUT, name))
    written = 0
    records = 0
    for (state, kind, shard), rows in sorted(shards.items()):
        dest = os.path.join(OUT, f"{state}-{kind}-{shard}.json")
        with open(dest, "w", encoding="utf-8") as handle:
            json.dump(rows, handle, separators=(",", ":"))
            handle.write("\n")
        written += 1
        records += len(rows)
    print(f"read {files} area files, wrote {written} shards, {records} rows")


if __name__ == "__main__":
    main()
