#!/usr/bin/env bash
# Build Texas owner-parcel PMTiles. Requires tippecanoe. Does not upload.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/data/etl-work/tx/parcels/tx-parcels.geojsonl"
OUT="${TX_PARCEL_TILE_DIR:-$ROOT/public/data/tiles}"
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
"$TIPPECANOE" -o "$OUT/tx-parcels.pmtiles" -l parcels --force \
  --read-parallel -Z12 -z14 \
  --use-attribute-for-id=gid \
  --drop-densest-as-needed --coalesce-densest-as-needed \
  --extend-zooms-if-still-dropping \
  --simplify-only-low-zooms \
  --maximum-tile-bytes=1500000 \
  -n "Texas parcels" \
  --attribution="Texas Geographic Information Office StratMap Land Parcels" \
  "$SRC"
echo "Texas parcel tile bytes:"
wc -c "$OUT/tx-parcels.pmtiles"
