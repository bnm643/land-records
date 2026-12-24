#!/usr/bin/env python3
"""Re-download Bonneville and Jefferson parcels with returnIdsOnly.

Those MapServers reject the OBJECTID walk used by arcgis_resume.object_ids,
but they still return the full id list and answer objectIds queries.
"""

from __future__ import annotations

import os
from concurrent.futures import ThreadPoolExecutor

from fetch_county_expansion import features_by_ids, layer_ids, valid_geometry, write_geojsonl
from fetch_id_parcels import SOURCES, WORK, convert_for


def recover(source_id: str) -> None:
    source = next(row for row in SOURCES if row["id"] == source_id)
    url = source["url"]
    ids = layer_ids(url)
    print(f"{source_id} ids {len(ids)}", flush=True)
    convert = convert_for(source)
    batch = int(source.get("batch") or 200)
    workers = 4
    written = []
    skipped = 0
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for start in range(0, len(ids), batch * workers):
            chunks = [ids[i:i + batch] for i in range(start, min(len(ids), start + batch * workers), batch)]
            pages = list(pool.map(lambda part: features_by_ids(url, part, source["fields"]), chunks))
            for page in pages:
                for feature in page:
                    mapped = convert(feature)
                    if not mapped or not valid_geometry(mapped.get("geometry")):
                        skipped += 1
                        continue
                    written.append(mapped)
            print(
                f"{source_id} {min(start + batch * workers, len(ids))}/{len(ids)} (+{len(written)})",
                flush=True,
            )
    out = os.path.join(WORK, source_id, f"{source_id}.geojsonl")
    write_geojsonl(out, written)
    owners = sum(1 for feature in written if feature["properties"].get("o"))
    print(f"{source_id} wrote {len(written)} owners {owners} skipped {skipped}", flush=True)


def main() -> None:
    recover("bonneville")
    recover("jefferson")


if __name__ == "__main__":
    main()
