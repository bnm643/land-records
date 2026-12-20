#!/usr/bin/env bash
# Build New Mexico PMTiles from data/etl-work/nm. Requires tippecanoe. Does not upload.
# Does not rewrite layers.json. After the archives exist, run
# python3 scripts/etl/finalize_registry.py so the panel offers the layers.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$ROOT/data/etl-work/nm"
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
    --attribution="New Mexico Office of the State Engineer" \
    "$src"
}

tip "$WORK/nm-pods.geojsonl" "$OUT/nm-pods.pmtiles" pods "New Mexico points of diversion" 4
tip "$WORK/nm-wells.geojsonl" "$OUT/nm-wells.pmtiles" wells "New Mexico wells" 8
echo "New Mexico tile bytes:"
wc -c "$OUT"/nm-pods.pmtiles "$OUT"/nm-wells.pmtiles 2>/dev/null || true
