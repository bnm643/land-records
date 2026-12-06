#!/usr/bin/env bash
# Build Utah PMTiles from data/etl-work/ut. Requires tippecanoe. Does not upload.
# Archives are gitignored. Expected sizes are in scripts/etl/fetch_ut_water.py
# and scripts/etl/fetch_ut_parcels.py.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$ROOT/data/etl-work/ut"
OUT="$ROOT/public/data/tiles"
mkdir -p "$OUT"

tip() {
  local src="$1" dest="$2" layer="$3" name="$4" minzoom="$5"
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
    --attribution="Utah Division of Water Rights" \
    "$src"
}

tip "$WORK/ut-pods.geojsonl" "$OUT/ut-pods.pmtiles" pods "Utah points of diversion" 4
tip "$WORK/ut-wells.geojsonl" "$OUT/ut-wells.pmtiles" wells "Utah well logs" 8
tip "$WORK/ut-pou.geojsonl" "$OUT/ut-pou.pmtiles" pou "Utah places of use" 8
if [[ -f "$WORK/parcels/ut-parcels.geojsonl" ]]; then
  tippecanoe -o "$OUT/ut-parcels.pmtiles" -l parcels --force \
    --read-parallel -Z12 -z14 \
    --use-attribute-for-id=gid \
    --drop-densest-as-needed --coalesce-densest-as-needed \
    --extend-zooms-if-still-dropping \
    --simplify-only-low-zooms \
    --maximum-tile-bytes=1500000 \
    -n "Utah parcels" \
    --attribution="Utah Geospatial Resource Center" \
    "$WORK/parcels/ut-parcels.geojsonl"
fi

python3 "$ROOT/scripts/etl/write_layer_registry.py"
echo "Utah tile bytes:"
wc -c "$OUT"/ut-*.pmtiles 2>/dev/null || true
