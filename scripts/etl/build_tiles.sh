#!/usr/bin/env bash
# Build PMTiles from the statewide GeoJSONL extract. Requires tippecanoe.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$ROOT/data/etl-work"
OUT="$ROOT/public/data/tiles"
mkdir -p "$OUT"

tippecanoe -o "$OUT/id-pods.pmtiles" -l pods --force \
  --read-parallel -Z4 -z14 \
  --drop-densest-as-needed --extend-zooms-if-still-dropping \
  --maximum-tile-bytes=1500000 \
  -n "Idaho points of diversion" \
  --attribution="Idaho Department of Water Resources" \
  "$WORK/pods.geojsonl"

tippecanoe -o "$OUT/id-wells.pmtiles" -l wells --force \
  --read-parallel -Z5 -z14 \
  --drop-densest-as-needed --extend-zooms-if-still-dropping \
  --maximum-tile-bytes=1500000 \
  -n "Idaho wells" \
  --attribution="Idaho Department of Water Resources" \
  "$WORK/wells.geojsonl"

# One feature per unique field shape. IDWR repeats the same polygon once
# per water right; stacking those fills made some fields look solid.
python3 "$ROOT/scripts/etl/dedupe_pou.py" "$WORK/pou.geojsonl" "$WORK/pou.deduped.geojsonl"
python3 "$ROOT/scripts/etl/build_right_links.py" \
  --pods "$WORK/pods.geojsonl" \
  --pou "$WORK/pou.deduped.geojsonl" \
  --out "$ROOT/public/data/links"
tippecanoe -o "$OUT/id-pou.pmtiles" -l pou --force \
  --read-parallel -Z5 -z14 \
  --drop-densest-as-needed --coalesce-densest-as-needed \
  --extend-zooms-if-still-dropping \
  --simplify-only-low-zooms \
  --maximum-tile-bytes=1500000 \
  -n "Idaho places of use" \
  --attribution="Idaho Department of Water Resources" \
  "$WORK/pou.deduped.geojsonl"

python3 "$ROOT/scripts/etl/write_layer_registry.py"
echo "Tile bytes:"
wc -c "$OUT"/*.pmtiles
