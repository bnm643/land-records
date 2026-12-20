#!/usr/bin/env bash
# Build California PMTiles from data/etl-work/ca. Requires tippecanoe. Does not upload.
# Does not rewrite layers.json. After the archives exist, run
# python3 scripts/etl/finalize_registry.py so the panel offers the layers.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$ROOT/data/etl-work/ca"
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
    --attribution="California State Water Resources Control Board; California Department of Water Resources" \
    "$src"
}

tip "$WORK/ca-pods.geojsonl" "$OUT/ca-pods.pmtiles" pods "California points of diversion" 4
tip "$WORK/ca-wells.geojsonl" "$OUT/ca-wells.pmtiles" wells "California well completion reports" 8
echo "California tile bytes:"
wc -c "$OUT"/ca-pods.pmtiles "$OUT"/ca-wells.pmtiles 2>/dev/null || true
