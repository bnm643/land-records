#!/usr/bin/env bash
# Build Colorado PMTiles. Requires tippecanoe. Does not upload.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$ROOT/data/etl-work"
OUT="$ROOT/public/data/tiles"
mkdir -p "$OUT"

tippecanoe -o "$OUT/co-pods.pmtiles" -l pods --force \
  --read-parallel -Z4 -z14 \
  --drop-densest-as-needed --extend-zooms-if-still-dropping \
  --maximum-tile-bytes=1500000 \
  -n "Colorado points of diversion" \
  --attribution="Colorado Division of Water Resources" \
  "$WORK/co-pods.geojsonl"

tippecanoe -o "$OUT/co-wells.pmtiles" -l wells --force \
  --read-parallel -Z5 -z14 \
  --drop-densest-as-needed --extend-zooms-if-still-dropping \
  --maximum-tile-bytes=1500000 \
  -n "Colorado wells" \
  --attribution="Colorado Division of Water Resources" \
  "$WORK/co-wells.geojsonl"

if [[ -f "$WORK/co-pou.geojsonl" ]]; then
  tippecanoe -o "$OUT/co-pou.pmtiles" -l pou --force \
    --read-parallel -Z5 -z14 \
    --use-attribute-for-id=gid \
    --drop-densest-as-needed --coalesce-densest-as-needed \
    --extend-zooms-if-still-dropping \
    --simplify-only-low-zooms \
    --maximum-tile-bytes=1500000 \
    -n "Colorado places of use" \
    --attribution="Colorado Division of Water Resources" \
    "$WORK/co-pou.geojsonl"
fi

python3 "$ROOT/scripts/etl/write_layer_registry.py"
echo "Colorado tile bytes:"
wc -c "$OUT"/co-*.pmtiles
