#!/usr/bin/env python3
"""Build the simplified 2023 plant-hardiness overlay for Idaho, Colorado, Utah, and Montana.

Source: 2023 USDA Plant Hardiness Zone Map GIS datasets, USDA Agricultural Research
Service with the PRISM Climate Group at Oregon State University.
Download: https://prism.oregonstate.edu/phzm/data/2023/phzm_us_zones_shp_2023.zip
Terms (retrieved 2026-12-07 from https://prism.oregonstate.edu/phzm/):

    Under the terms of a Specific Cooperative Agreement between the US Department
    of Agriculture and Oregon State University (OSU), OSU retains ownership of the
    GIS datasets underlying the official 2023 and 2012 USDA Plant Hardiness Zone
    Maps. These datasets may be freely reproduced and redistributed, subject to
    the following conditions: (1) Both the USDA-ARS logo and OSU logo must be
    prominently displayed on any maps derived from the GIS datasets. (2) The data
    may not be altered in any way unless (a) there is an explicit and prominently
    displayed disclaimer that the map is not the official USDA Plant Hardiness
    Zone Map, and (b) the USDA-ARS and OSU logos are eliminated.

This script alters the data: it clips to the four published states, generalizes
the polygons, and the viewer recolors half-zones with the Cividis ramp. The map
therefore shows the disclaimer and does not show the USDA-ARS or OSU logos.

Requires GDAL and mapshaper (`npx mapshaper`). Writes public/data/phzm-2023.geojson.
The committed file is the output; re-run this only to refresh that file.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from urllib.request import urlretrieve

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "data" / "phzm-2023.geojson"
URL = "https://prism.oregonstate.edu/phzm/data/2023/phzm_us_zones_shp_2023.zip"
# Combined bounds of Idaho, Colorado, Utah, and Montana, plus a small margin.
EXTENT = (-117.40, 36.84, -101.89, 49.15)
ZONES = ["3a", "3b", "4a", "4b", "5a", "5b", "6a", "6b", "7a", "7b", "8a", "8b", "9a", "9b"]


def run(cmd: list[str]) -> None:
    subprocess.run(cmd, check=True)


def main() -> None:
    if shutil.which("gdal_rasterize") is None or shutil.which("gdal_polygonize.py") is None:
        sys.exit("GDAL is required (gdal_rasterize, gdal_polygonize.py, gdal_sieve.py).")
    with tempfile.TemporaryDirectory(prefix="phzm-") as tmp:
        work = Path(tmp)
        zip_path = work / "phzm.zip"
        urlretrieve(URL, zip_path)
        with zipfile.ZipFile(zip_path) as archive:
            archive.extractall(work)
        shp = next(work.glob("*.shp"))
        grid = work / "zones.tif"
        sieved = work / "zones-sieved.tif"
        polygons = work / "zones.geojson"
        dissolved = work / "dissolved.geojson"
        simplified = work / "simplified.geojson"
        xmin, ymin, xmax, ymax = EXTENT
        run([
            "gdal_rasterize", "-a", "gridcode", "-a_nodata", "255", "-init", "255",
            "-ot", "Byte", "-te", str(xmin), str(ymin), str(xmax), str(ymax),
            "-tr", "0.02", "0.02", str(shp), str(grid),
        ])
        run(["gdal_sieve.py", "-st", "4", "-8", str(grid), str(sieved)])
        run(["gdal_polygonize.py", "-8", str(sieved), "-f", "GeoJSON", str(polygons)])
        run([
            "npx", "-y", "mapshaper", str(polygons),
            "-dissolve", "DN",
            "-simplify", "12%", "planar", "keep-shapes",
            "-clean", "rewind",
            "-o", "format=geojson", "precision=0.001", str(simplified),
        ])
        raw = json.loads(simplified.read_text())
        features = []
        for feature in raw["features"]:
            zone = ZONES[int(feature["properties"]["DN"])]
            features.append({
                "type": "Feature",
                "properties": {"zone": zone},
                "geometry": feature["geometry"],
            })
        features.sort(key=lambda feature: ZONES.index(feature["properties"]["zone"]))
        OUT.write_text(json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")))
        print(f"Wrote {OUT} ({OUT.stat().st_size} bytes, {len(features)} zones)")


if __name__ == "__main__":
    main()
