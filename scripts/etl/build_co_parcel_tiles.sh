#!/usr/bin/env bash
# Build Colorado owner-parcel PMTiles. Requires tippecanoe. Does not upload.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/data/etl-work/co/parcels/co-parcels.geojsonl"
OUT="$ROOT/public/data/tiles"
mkdir -p "$OUT"
if [[ ! -f "$SRC" ]]; then
  echo "missing $SRC" >&2
  exit 1
fi
tippecanoe -o "$OUT/co-parcels.pmtiles" -l parcels --force \
  --read-parallel -Z12 -z14 \
  --use-attribute-for-id=gid \
  --drop-densest-as-needed --coalesce-densest-as-needed \
  --extend-zooms-if-still-dropping \
  --simplify-only-low-zooms \
  --maximum-tile-bytes=1500000 \
  -n "Colorado parcels" \
  --attribution="State of Colorado Public parcels were accessed from https://gis.colorado.gov/public/rest/services/Address_and_Parcel" \
  "$SRC"
echo "Colorado parcel tile bytes:"
wc -c "$OUT/co-parcels.pmtiles"
