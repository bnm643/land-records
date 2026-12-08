#!/usr/bin/env bash
# Build Oregon PMTiles from data/etl-work/or. Requires tippecanoe. Does not upload.
# Does not rewrite layers.json. After the archives exist, run
# python3 scripts/etl/finalize_registry.py so the panel offers the layers.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$ROOT/data/etl-work/or"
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
    --attribution="Oregon Water Resources Department" \
    "$src"
}

tip "$WORK/or-pods.geojsonl" "$OUT/or-pods.pmtiles" pods "Oregon points of diversion" 4
tip "$WORK/or-wells.geojsonl" "$OUT/or-wells.pmtiles" wells "Oregon well reports" 8
tip "$WORK/or-pou.geojsonl" "$OUT/or-pou.pmtiles" pou "Oregon places of use" 8
echo "Oregon tile bytes:"
wc -c "$OUT"/or-pods.pmtiles "$OUT"/or-wells.pmtiles "$OUT"/or-pou.pmtiles 2>/dev/null || true
