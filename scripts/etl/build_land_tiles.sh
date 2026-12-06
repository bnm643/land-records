#!/usr/bin/env bash
# Rebuild land-layer PMTiles from GeoJSONL already written by the fetch scripts.
# Flags match scripts/etl/build_tiles.sh. Does not download.
#
#   STATE=ID bash scripts/etl/build_land_tiles.sh
#   STATE=MT bash scripts/etl/build_land_tiles.sh public-land
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
STATE="$(echo "${STATE:-ID}" | tr '[:lower:]' '[:upper:]')"
state="$(echo "$STATE" | tr '[:upper:]' '[:lower:]')"
WORK="$ROOT/data/etl-work/land"
OUT="$ROOT/public/data/tiles"
mkdir -p "$OUT"

tile_one() {
  local tile="$1"
  local layer="$2"
  local name="$3"
  local attribution="$4"
  local src="$WORK/${state}-${tile}.geojsonl"
  if [[ ! -s "$src" ]]; then
    echo "Skipping ${tile}: ${src} is missing. Run the fetch script first."
    return 0
  fi
  tippecanoe -o "$OUT/${state}-${tile}.pmtiles" -l "$layer" --force \
    --read-parallel -Z4 -z14 \
    --drop-densest-as-needed --coalesce-densest-as-needed \
    --extend-zooms-if-still-dropping \
    --simplify-only-low-zooms \
    --maximum-tile-bytes=1500000 \
    --use-attribute-for-id=gid \
    -n "$name" \
    --attribution="$attribution" \
    "$src"
}

wanted="${1:-all}"
if [[ "$wanted" == "all" || "$wanted" == "easements" ]]; then
  tile_one easements easements "$STATE conservation easements" "National Conservation Easement Database"
fi
if [[ "$wanted" == "all" || "$wanted" == "public-land" ]]; then
  tile_one public-land publicland "$STATE public land" "U.S. Geological Survey Gap Analysis Project"
fi
if [[ "$wanted" == "all" || "$wanted" == "grazing" ]]; then
  tile_one grazing grazing "$STATE grazing allotments" "Bureau of Land Management"
fi

python3 "$ROOT/scripts/etl/write_layer_registry.py"
echo "Tile bytes:"
wc -c "$OUT/${state}-easements.pmtiles" "$OUT/${state}-public-land.pmtiles" "$OUT/${state}-grazing.pmtiles" 2>/dev/null || true
