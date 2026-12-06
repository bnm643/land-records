#!/usr/bin/env bash
# Build Montana PMTiles from data/etl-work/mt. Requires tippecanoe. Does not upload.
# Archives are gitignored. Expected sizes are in the fetch_mt_*.py headers.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$ROOT/data/etl-work/mt"
OUT="$ROOT/public/data/tiles"
mkdir -p "$OUT"

tip() {
  local src="$1" dest="$2" layer="$3" name="$4" credit="$5" minzoom="$6"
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
    --attribution="$credit" \
    "$src"
}

tip "$WORK/mt-pods.geojsonl" "$OUT/mt-pods.pmtiles" pods "Montana points of diversion" "Montana DNRC" 4
tip "$WORK/wells/mt-wells.geojsonl" "$OUT/mt-wells.pmtiles" wells "Montana GWIC wells" "Montana Bureau of Mines and Geology" 8
if [[ -f "$WORK/mt-pou.geojsonl" ]]; then
  tippecanoe -o "$OUT/mt-pou.pmtiles" -l pou --force \
    --read-parallel -Z8 -z14 \
    --use-attribute-for-id=gid \
    --drop-densest-as-needed --coalesce-densest-as-needed \
    --extend-zooms-if-still-dropping \
    --simplify-only-low-zooms \
    --maximum-tile-bytes=1500000 \
    -n "Montana places of use" \
    --attribution="Montana DNRC" \
    "$WORK/mt-pou.geojsonl"
fi
if [[ -f "$WORK/parcels/mt-parcels.geojsonl" ]]; then
  tippecanoe -o "$OUT/mt-parcels.pmtiles" -l parcels --force \
    --read-parallel -Z12 -z14 \
    --use-attribute-for-id=gid \
    --drop-densest-as-needed --coalesce-densest-as-needed \
    --extend-zooms-if-still-dropping \
    --simplify-only-low-zooms \
    --maximum-tile-bytes=1500000 \
    -n "Montana parcels" \
    --attribution="Montana State Library / Department of Revenue" \
    "$WORK/parcels/mt-parcels.geojsonl"
fi

python3 "$ROOT/scripts/etl/write_layer_registry.py"
echo "Montana tile bytes:"
wc -c "$OUT"/mt-*.pmtiles 2>/dev/null || true
