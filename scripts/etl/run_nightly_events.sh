#!/usr/bin/env bash
# Nightly IDWR activity collectors for the land-records map.
# Collect + build always. Deploy only when CLOUDFLARE_API_TOKEN is already set
# (do not read a generic Cloudflare token file; the collect host token may be
# a different account). Avoid 19:45-21:30 America/Boise (data shop collect).
set -euo pipefail
export TZ=America/Boise

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COLLECT="$ROOT/scripts/etl/event-collectors/collectors"
VAR="${LAND_RECORDS_VAR:-$HOME/var/land-records}"
LOG="$VAR/cron.log"
mkdir -p "$VAR/incoming" "$VAR/state" "$VAR/incoming"
exec >> >(tee -a "$LOG") 2>&1

TODAY="$(date +%F)"
STAMP="$(date +%F-%H%M%S)"
echo "=== land-records events $STAMP ==="
cd "$ROOT"
export PYTHONPATH="$COLLECT${PYTHONPATH:+:$PYTHONPATH}"

python3 - << PY
import json, sys
from pathlib import Path

sys.path.insert(0, "$COLLECT")
from collect_transfers import fetch_transfers
from collect_applications import fetch_applications
from collect_legal_notices import fetch_legal_notices
from collect_permits import fetch_permits
from kit import validate_event, write_jsonl, TODAY

var = Path("$VAR")
incoming = var / "incoming"
state_path = var / "state" / "seen-permits.json"

def save(name, rows):
    path = incoming / f"{name}.jsonl"
    n = write_jsonl(path, rows)
    print(f"  {name}: {n} written ({len(rows)} parsed) -> {path}")
    return n

print("today", TODAY)
save("transfers", fetch_transfers(TODAY))
save("applications", fetch_applications(TODAY))
save("legal_notices", fetch_legal_notices(TODAY))

# Permits: if the inventory fetch fails, do not overwrite seen-state.
# First successful run seeds ids and emits nothing. Later runs emit only new ids.
permits = fetch_permits(TODAY)
if not permits:
    print("  permits: fetch returned 0; leaving seen-state unchanged and emitting 0")
    save("permits", [])
else:
    seen = set()
    seeded = False
    if state_path.exists():
        try:
            loaded = json.loads(state_path.read_text())
            if loaded:
                seen = set(loaded)
                seeded = True
        except Exception:
            seen = set()
            seeded = False
    new_permits = []
    all_ids = set()
    for ev in permits:
        ev = validate_event(ev, first_seen=TODAY) or ev
        rid = ev.get("id") or ev.get("record_id")
        if not rid:
            continue
        all_ids.add(rid)
        if seeded and rid not in seen:
            new_permits.append(ev)
    if not seeded:
        print(f"  permits: seeding {len(all_ids)} existing ids, emitting 0")
        save("permits", [])
    else:
        print(f"  permits: {len(new_permits)} new of {len(all_ids)} current")
        save("permits", new_permits)
    state_path.parent.mkdir(parents=True, exist_ok=True)
    state_path.write_text(json.dumps(sorted(all_ids), indent=0) + "\n")

combined = []
for name in ("transfers", "applications", "permits", "legal_notices"):
    p = incoming / f"{name}.jsonl"
    if p.exists():
        for line in p.read_text().splitlines():
            line = line.strip()
            if line:
                combined.append(json.loads(line))
out = var / "events.jsonl"
n = write_jsonl(out, combined)
print(f"  combined {n} -> {out}")

PY

# Never use the labeled example fixture as if it were an agency record.
if grep -q '"example": true' "$VAR/events.jsonl" 2>/dev/null; then
  echo "refusing to publish rows marked example=true" >&2
  exit 2
fi

python3 "$ROOT/scripts/etl/build_events.py" --input "$VAR/events.jsonl" \
  --out "$ROOT/public/data/events" --feeds "$ROOT/public/feeds" \
  --site https://land-records.pages.dev

# Snapshot counts
python3 - << PY
import json
from pathlib import Path
idx = Path("$ROOT/public/data/events/index.json")
if idx.exists():
    j = json.loads(idx.read_text())
    print("index", {k: j.get(k) for k in ("count", "example", "newest") if k in j or True})
    print("keys", list(j.keys()))
    print(json.dumps({k: j[k] for k in j if k in ("count","example","newest","updated") or k=="count"}, indent=2)[:800])
else:
    print("no index.json")
PY

if [[ -z "${CLOUDFLARE_API_TOKEN:-}" ]]; then
  echo "collect and build done; deploy skipped (CLOUDFLARE_API_TOKEN not set)"
  exit 0
fi

echo "deploying Pages project land-records"
cd "$ROOT"
npm test
VITE_TILE_BASE=https://pub-3b137df492f0441da681070e77bf4091.r2.dev npm run build
rm -f dist/data/tiles/*.pmtiles
# Guard: never ship the fictional example log
if grep -R --quiet '"example": true' dist/data/events 2>/dev/null; then
  echo "refusing to deploy dist with example=true events" >&2
  exit 2
fi
npx wrangler pages deploy dist --project-name land-records --branch main
echo "deploy finished"
