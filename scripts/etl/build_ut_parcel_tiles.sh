#!/usr/bin/env bash
# Build Utah parcel PMTiles. Requires tippecanoe. Does not upload.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/data/etl-work/ut/parcels/ut-parcels.geojsonl"
OUT="${UT_PARCEL_TILE_DIR:-$ROOT/public/data/tiles}"
TIPPECANOE="${TIPPECANOE:-tippecanoe}"
if [[ ! -x "$TIPPECANOE" ]] && command -v tippecanoe >/dev/null 2>&1; then
  TIPPECANOE="$(command -v tippecanoe)"
fi
if [[ ! -x "$TIPPECANOE" && -x /tmp/tippecanoe-bin/tippecanoe ]]; then
  TIPPECANOE=/tmp/tippecanoe-bin/tippecanoe
fi
mkdir -p "$OUT"
if [[ ! -f "$SRC" ]]; then
  echo "missing $SRC" >&2
  exit 1
fi
"$TIPPECANOE" -o "$OUT/ut-parcels.pmtiles" -l parcels --force \
  --read-parallel -Z12 -z14 \
  --use-attribute-for-id=gid \
  --drop-densest-as-needed --coalesce-densest-as-needed \
  --extend-zooms-if-still-dropping \
  --simplify-only-low-zooms \
  --maximum-tile-bytes=1500000 \
  -n "Utah parcels" \
  --attribution="Utah Geospatial Resource Center" \
  "$SRC"
echo "Utah parcel tile bytes:"
wc -c "$OUT/ut-parcels.pmtiles"
