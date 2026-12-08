#!/usr/bin/env bash
# Build Nevada PMTiles from data/etl-work/nv. Requires tippecanoe. Does not upload.
# Does not rewrite layers.json. After the archives exist, run
# python3 scripts/etl/finalize_registry.py so the panel offers the layers.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$ROOT/data/etl-work/nv"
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
    --attribution="Nevada Division of Water Resources" \
    "$src"
}

tip "$WORK/nv-pods.geojsonl" "$OUT/nv-pods.pmtiles" pods "Nevada points of diversion" 4
tip "$WORK/nv-wells.geojsonl" "$OUT/nv-wells.pmtiles" wells "Nevada well driller reports" 8
tip "$WORK/nv-pou.geojsonl" "$OUT/nv-pou.pmtiles" pou "Nevada places of use" 8
echo "Nevada tile bytes:"
wc -c "$OUT"/nv-pods.pmtiles "$OUT"/nv-wells.pmtiles "$OUT"/nv-pou.pmtiles 2>/dev/null || true
