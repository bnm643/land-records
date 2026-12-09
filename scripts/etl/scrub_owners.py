#!/usr/bin/env python3
"""Drop contact fragments and remove a street address appended to a person's name.

Rewrites GeoJSONL in place, atomically. Run before tiling when a file was
written before the current scrub. Prints how many owner values changed.
Entity names, including those that contain a street, are kept as published.
A phone, email, PO box, or city/state/ZIP still drops the whole owner value.

Wyoming parcels use wy_parcel_owner. That drops a street address, care-of
mailbox, phone, or email inside the owner field and keeps the published name
and any ATTN contact. Other files still use scrub_owner_text.

  python3 scripts/etl/scrub_owners.py data/etl-work/ut/ut-pods.geojsonl ...
  python3 scripts/etl/scrub_owners.py data/etl-work/wy/wy-parcels.geojsonl
"""
import json
import os
import sys

from state_fields import scrub_owner_text, wy_parcel_owner


def _clean_owner(path: str, who: str) -> str:
    if os.path.basename(path).startswith("wy-parcels"):
        return wy_parcel_owner(who)
    return scrub_owner_text(who)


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
                cleaned = _clean_owner(path, who)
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
