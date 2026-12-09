#!/usr/bin/env bash
# Build Idaho owner-parcel PMTiles. Requires tippecanoe. Does not upload.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/data/etl-work/id/parcels/id-parcels.geojsonl"
OUT="$ROOT/public/data/tiles"
mkdir -p "$OUT"
if [[ ! -f "$SRC" ]]; then
  echo "missing $SRC" >&2
  exit 1
fi
tippecanoe -o "$OUT/id-parcels.pmtiles" -l parcels --force \
  --read-parallel -Z12 -z14 \
  --use-attribute-for-id=gid \
  --drop-densest-as-needed --coalesce-densest-as-needed \
  --extend-zooms-if-still-dropping \
  --simplify-only-low-zooms \
  --maximum-tile-bytes=1500000 \
  -n "Idaho parcels" \
  --attribution="Idaho counties and the Idaho Office of Information Technology Services" \
  "$SRC"
echo "Idaho parcel tile bytes:"
wc -c "$OUT/id-parcels.pmtiles"
