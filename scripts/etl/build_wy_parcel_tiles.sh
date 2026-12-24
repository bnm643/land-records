#!/usr/bin/env bash
# Build Wyoming owner-parcel PMTiles. Requires tippecanoe. Does not upload.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/data/etl-work/wy/wy-parcels.geojsonl"
OUT="${WY_PARCEL_TILE_DIR:-$ROOT/public/data/tiles}"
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
"$TIPPECANOE" -o "$OUT/wy-parcels.pmtiles" -l parcels --force \
  --read-parallel -Z12 -z14 \
  --use-attribute-for-id=gid \
  --drop-densest-as-needed --coalesce-densest-as-needed \
  --extend-zooms-if-still-dropping \
  --simplify-only-low-zooms \
  --maximum-tile-bytes=1500000 \
  -n "Wyoming parcels" \
  --attribution="Wyoming Department of Revenue, Property Tax Division" \
  "$SRC"
echo "Wyoming parcel tile bytes:"
wc -c "$OUT/wy-parcels.pmtiles"
