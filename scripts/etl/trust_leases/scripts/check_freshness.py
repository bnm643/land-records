#!/usr/bin/env python3
"""Exit non-zero when the published dataset is stale or degraded. Cheap, no network, no inference.

  python3 scripts/check_freshness.py [--data data] [--max-age-days 10]
Prints one JSON line; a local agent or a health routine can read it.
"""
import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("--data", default=str(Path(__file__).resolve().parents[1] / "data"))
ap.add_argument("--max-age-days", type=float, default=10)
a = ap.parse_args()
meta = json.loads((Path(a.data) / "meta.json").read_text())
age = (datetime.now(timezone.utc) - datetime.strptime(meta["generatedAt"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)).total_seconds() / 86400
problems = []
if age > a.max_age_days:
    problems.append(f"stale: {age:.1f} days old")
if not meta.get("validation", {}).get("ok"):
    problems.append("last validation not ok")
az = (meta.get("sources") or {}).get("AZ", {})
if az.get("partial_seed"):
    problems.append("AZ is the partial seed snapshot (drop the full ASLD PDF in manual_inputs/az/)")
print(json.dumps({"age_days": round(age, 2), "rows": meta["counts_by_state"], "problems": problems}))
sys.exit(1 if problems else 0)
