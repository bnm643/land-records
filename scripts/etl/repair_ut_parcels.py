#!/usr/bin/env python3
"""Rewrite an already downloaded Utah parcels GeoJSONL with the county-name LIR join and numeric ids.

The first download keyed the LIR by "beaver county|id" and the parcels by "beaver|id", so acres and
assessor links were not joined, and the gid was "County:parcel", which tippecanoe cannot use as a
feature id. This re-joins from `lir.json` and numbers rows 1..N. No network.

  python3 scripts/etl/repair_ut_parcels.py data/etl-work/ut/parcels
"""
import json
import os
import sys

from fetch_ut_parcels import county_key
from state_fields import ut_parcel


def main(work: str) -> None:
    lir = {}
    for key, value in json.load(open(os.path.join(work, "lir.json"), encoding="utf-8")).items():
        county, _, pid = key.partition("|")
        lir[f"{county_key(county)}|{pid}"] = value
    src = os.path.join(work, "ut-parcels.geojsonl")
    tmp = src + ".repair"
    rows = joined = 0
    with open(src, encoding="utf-8") as fh, open(tmp, "w", encoding="utf-8") as out:
        for line in fh:
            if not line.strip():
                continue
            feature = json.loads(line)
            props = feature["properties"]
            raw = {"PARCEL_ID": props.get("pid"), "County": props.get("cty"), "CoParcel_URL": props.get("doc")}
            extra = lir.get(f"{county_key(props.get('cty') or '')}|{props.get('pid')}")
            fixed = ut_parcel(raw, extra)
            rows += 1
            joined += 1 if extra else 0
            fixed["gid"] = str(rows)
            feature["properties"] = fixed
            out.write(json.dumps(feature, separators=(",", ":"), ensure_ascii=False))
            out.write("\n")
    os.replace(tmp, src)
    print(f"{rows} parcels, {joined} joined to a county LIR row")


if __name__ == "__main__":
    main(sys.argv[1])
