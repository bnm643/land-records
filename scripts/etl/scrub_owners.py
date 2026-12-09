#!/usr/bin/env python3
"""Drop contact fragments and remove a street address appended to a person's name.

Rewrites GeoJSONL in place, atomically. Run before tiling when a file was
written before the current scrub. Prints how many owner values changed.
Entity names, including those that contain a street, are kept as published.
A phone, email, PO box, or city/state/ZIP still drops the whole owner value.

  python3 scripts/etl/scrub_owners.py data/etl-work/ut/ut-pods.geojsonl ...
"""
import json
import os
import sys

from state_fields import scrub_owner_text


def scrub(path: str) -> tuple[int, int]:
    tmp = path + ".scrub"
    rows = removed = 0
    with open(path, encoding="utf-8") as src, open(tmp, "w", encoding="utf-8") as out:
        for line in src:
            if not line.strip():
                continue
            feature = json.loads(line)
            props = feature.get("properties") or {}
            who = props.get("o")
            if isinstance(who, str):
                cleaned = scrub_owner_text(who)
                if cleaned != who:
                    removed += 1
                    if cleaned:
                        props["o"] = cleaned
                    else:
                        del props["o"]
            out.write(json.dumps(feature, separators=(",", ":"), ensure_ascii=False))
            out.write("\n")
            rows += 1
    os.replace(tmp, path)
    return rows, removed


if __name__ == "__main__":
    for target in sys.argv[1:]:
        rows, removed = scrub(target)
        print(f"{target}: {rows} rows, {removed} owner values changed")
