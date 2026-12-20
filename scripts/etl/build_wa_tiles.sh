#!/usr/bin/env bash
# Build Washington PMTiles from data/etl-work/wa. Requires tippecanoe. Does not upload.
# Does not rewrite layers.json. After the archives exist, run
# python3 scripts/etl/finalize_registry.py so the panel offers the layers.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$ROOT/data/etl-work/wa"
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
    --attribution="Washington State Department of Ecology" \
    "$src"
}

tip "$WORK/wa-pods.geojsonl" "$OUT/wa-pods.pmtiles" pods "Washington points of diversion" 4
tip "$WORK/wa-wells.geojsonl" "$OUT/wa-wells.pmtiles" wells "Washington well reports" 8
tip "$WORK/wa-pou.geojsonl" "$OUT/wa-pou.pmtiles" pou "Washington places of use" 8
if [[ -f "$WORK/wa-parcels.geojsonl" ]]; then
  tippecanoe -o "$OUT/wa-parcels.pmtiles" -l parcels --force \
    --read-parallel -Z12 -z14 \
    --use-attribute-for-id=gid \
    --drop-densest-as-needed --coalesce-densest-as-needed \
    --extend-zooms-if-still-dropping \
    --simplify-only-low-zooms \
    --maximum-tile-bytes=1500000 \
    -n "Washington parcels" \
    --attribution="Washington Technology Solutions (WaTech)" \
    "$WORK/wa-parcels.geojsonl"
fi
echo "Washington tile bytes:"
wc -c "$OUT"/wa-pods.pmtiles "$OUT"/wa-wells.pmtiles "$OUT"/wa-pou.pmtiles "$OUT"/wa-parcels.pmtiles 2>/dev/null || true
