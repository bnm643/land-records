#!/usr/bin/env bash
# Build Wyoming PMTiles from data/etl-work/wy. Requires tippecanoe. Does not upload.
# Does not rewrite layers.json. After the archives exist, run
# python3 scripts/etl/finalize_registry.py so the panel offers the layers.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$ROOT/data/etl-work/wy"
OUT="$ROOT/public/data/tiles"
mkdir -p "$OUT"

tip() {
  local src="$1" dest="$2" layer="$3" name="$4" minzoom="$5" attribution="$6"
  if [[ ! -f "$src" ]]; then
    echo "skip $dest (no $src)"
    return
  fi
  tippecanoe -o "$dest" -l "$layer" --force \
    --read-parallel -Z"$minzoom" -z14 \
    --use-attribute-for-id=gid \
    --drop-densest-as-needed --extend-zooms-if-still-dropping \
    --maximum-tile-bytes=1500000 \
    -n "$name" \
    --attribution="$attribution" \
    "$src"
}

tip "$WORK/wy-wells.geojsonl" "$OUT/wy-wells.pmtiles" wells "Wyoming groundwater permits" 8 "Wyoming State Engineer's Office"
tip "$WORK/wy-springs.geojsonl" "$OUT/wy-springs.pmtiles" pods "Wyoming spring permits" 8 "Wyoming State Engineer's Office"
if [[ -f "$WORK/wy-parcels.geojsonl" ]]; then
  tippecanoe -o "$OUT/wy-parcels.pmtiles" -l parcels --force \
    --read-parallel -Z12 -z14 \
    --use-attribute-for-id=gid \
    --drop-densest-as-needed --coalesce-densest-as-needed \
    --extend-zooms-if-still-dropping \
    --simplify-only-low-zooms \
    --maximum-tile-bytes=1500000 \
    -n "Wyoming parcels" \
    --attribution="Wyoming Office of State Lands and Investments" \
    "$WORK/wy-parcels.geojsonl"
fi
echo "Wyoming tile bytes:"
wc -c "$OUT"/wy-wells.pmtiles "$OUT"/wy-springs.pmtiles "$OUT"/wy-parcels.pmtiles 2>/dev/null || true
