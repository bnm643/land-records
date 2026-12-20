#!/usr/bin/env bash
# Build Arizona PMTiles from data/etl-work/az. Requires tippecanoe. Does not upload.
# Does not rewrite layers.json. After the archives exist, run
# python3 scripts/etl/finalize_registry.py so the panel offers the layers.
# Place-of-use polygons are not published statewide. Filing POU points are
# kept for search and are not tiled as polygons.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$ROOT/data/etl-work/az"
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
    --attribution="Arizona Department of Water Resources" \
    "$src"
}

tip "$WORK/az-pods-all.geojsonl" "$OUT/az-pods.pmtiles" pods "Arizona points of diversion" 4
tip "$WORK/az-wells.geojsonl" "$OUT/az-wells.pmtiles" wells "Arizona Wells 55 registry" 8
echo "Arizona tile bytes:"
wc -c "$OUT"/az-pods.pmtiles "$OUT"/az-wells.pmtiles 2>/dev/null || true
