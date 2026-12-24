#!/usr/bin/env python3
"""Re-download the already published Idaho parcel counties, keeping every polygon.

The original pull_layer path drops a second polygon that shares a parcel id.
The live tiles keep those rows, keyed by gid. This refresh does the same so a
rebuild cannot shrink Bingham, Lincoln, Ada, or the other published counties.
"""

from __future__ import annotations

import json
import os
from concurrent.futures import ThreadPoolExecutor

from fetch_county_expansion import features_by_ids, layer_ids, valid_geometry, write_geojsonl
from fetch_id_parcels import SOURCES, WORK, convert_for
from state_fields import id_parcel


def convert_keep(source, feature):
    mapped = convert_for(source)(feature)
    if mapped and valid_geometry(mapped.get("geometry")):
        return mapped
    raw = feature.get("properties") or {}
    props = id_parcel(
        raw,
        county=source.get("county") or "",
        fips=source.get("fips") or "",
        source=source.get("source") or "",
    )
    if source["id"] == "its-public":
        props["src"] = "Idaho ITS"
    if not props.get("gid") or not valid_geometry(feature.get("geometry")):
        return None
    if not props.get("pid"):
        props["pid"] = str(props["gid"])
    return {"type": "Feature", "properties": props, "geometry": feature.get("geometry")}


def refetch(source: dict) -> dict:
    url = source["url"]
    where = source.get("where") or "1=1"
    # layer_ids ignores where; filter ITS by county after download if needed.
    ids = layer_ids(url)
    if source["id"] == "its-public":
        # The ITS layer currently contains only the published counties.
        pass
    print(f"{source['id']} ids {len(ids)}", flush=True)
    batch = int(source.get("batch") or 200)
    workers = 4
    written = []
    seen = set()
    skipped = 0
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for start in range(0, len(ids), batch * workers):
            chunks = [ids[i:i + batch] for i in range(start, min(len(ids), start + batch * workers), batch)]
            pages = list(pool.map(lambda part: features_by_ids(url, part, source["fields"]), chunks))
            for page in pages:
                for feature in page:
                    mapped = convert_keep(source, feature)
                    if not mapped:
                        skipped += 1
                        continue
                    gid = str(mapped["properties"].get("gid") or "")
                    if not gid or gid in seen:
                        skipped += 1
                        continue
                    if source["id"] == "its-public":
                        county = mapped["properties"].get("cty")
                        if county not in {
                            "Valley", "Nez Perce", "Jerome", "Teton", "Minidoka", "Bear Lake",
                            "Boise", "Washington", "Oneida", "Gooding", "Camas", "Ada", "Lincoln",
                        }:
                            skipped += 1
                            continue
                    seen.add(gid)
                    written.append(mapped)
            print(f"{source['id']} {min(start + batch * workers, len(ids))}/{len(ids)} (+{len(written)})", flush=True)
    out = os.path.join(WORK, source["id"], f"{source['id']}.geojsonl")
    write_geojsonl(out, written)
    owners = sum(1 for feature in written if feature["properties"].get("o"))
    stats = {"id": source["id"], "written": len(written), "owners": owners, "skipped": skipped}
    print(stats, flush=True)
    return stats


def main() -> None:
    report = [refetch(source) for source in SOURCES]
    path = os.path.join(WORK, "refetch-existing-stats.json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2)
        fh.write("\n")


if __name__ == "__main__":
    main()
