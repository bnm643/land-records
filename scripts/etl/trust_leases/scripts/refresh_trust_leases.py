#!/usr/bin/env python3
"""Fetch -> parse -> normalize -> validate the Western state-trust grazing/ag lease dataset.

Zero-inference, standard library + poppler's pdftotext. Safe to run from cron/systemd:
  * builds into data/.staging, validates, then atomically swaps into data/;
  * exit 0 = published, 1 = validation failed (data/ untouched), 2 = a source failed hard.

  python3 scripts/refresh_trust_leases.py                # full live refresh (uses cache < 20 h old)
  python3 scripts/refresh_trust_leases.py --offline      # cache/seeds only
  python3 scripts/refresh_trust_leases.py --only mt,ne   # subset (geometry + checks still run)

Default (--only auto): MT, NE and UT, plus AZ only when a full ASLD table has been dropped into
manual_inputs/az/ (*.pdf, *.md or *.txt). The partial AZ seed is never published in auto mode.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import shutil
import sys
import traceback
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tlease import az, common as C, geo, mt, ne, rates, ut, validate  # noqa: E402

VERSION = "1.0.0"
STATES = {"mt": mt, "ne": ne, "az": az, "ut": ut}
LICENSE = {"spdx": "LicenseRef-MITNC-1.0", "name": "MIT + NO CLAUDE License (MITNC-1.0)",
           "url": "https://github.com/the-shop/mitnc"}


def resolve_states(only: str) -> tuple[list[str], bool]:
    """('auto' | 'mt,ne,...') -> (state keys to run, explicit). AZ joins 'auto' only with a manual input file."""
    if only.strip().lower() != "auto":
        return [k.strip().lower() for k in only.split(",") if k.strip()], True
    keys = ["mt", "ne", "ut"]
    mdir = C.MANUAL / "az"
    if mdir.is_dir() and any(p.suffix.lower() in (".pdf", ".md", ".txt") for p in mdir.iterdir()):
        keys.append("az")
    return keys, False


def ut_leak_terms() -> set[str]:
    """Incumbent names from the raw UT table, used ONLY to prove they are absent from every output."""
    import re
    terms = set()
    for p in (C.CACHE / "http").glob("*.bin"):
        b = p.read_bytes()
        if b"INCUMBENT PERMITTEE" not in b[:200000] and b"INCUMBENT PERMITTEE" not in b:
            continue
        page = b.decode("utf-8", "replace")
        for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", page, re.S | re.I):
            cells = [C.strip_tags(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S | re.I)]
            if len(cells) == 9 and re.match(r"GP\d+-", cells[0]):
                terms.add(cells[7])
    return {t for t in terms if t}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--offline", action="store_true")
    ap.add_argument("--only", default="auto", help="auto (MT,NE,UT + AZ if manual_inputs/az/ has a file) or a list like mt,ne")
    ap.add_argument("--skip-geometry", action="store_true")
    ap.add_argument("--out", default=str(C.DATA))
    ap.add_argument("--per-state", action="store_true", help="also write trust_land_leases_<st>.geojson per state")
    ap.add_argument("--accept-drop", action="store_true", help="allow >30%% row-count drop vs previous run")
    ap.add_argument("--allow-partial", action="store_true", help="publish even if a state source failed (it is omitted)")
    a = ap.parse_args(argv)
    C.OFFLINE = a.offline
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    stage = C.ROOT / ".staging"  # never inside the published folder, so a failed run cannot ship half-built files
    shutil.rmtree(stage, ignore_errors=True)
    stage.mkdir()
    warnings: list[str] = []
    state_meta, rows, failed = {}, [], []
    ref = C.today()

    keys, explicit = resolve_states(a.only)
    ran: set[str] = set()
    for key in keys:
        try:
            r, m = STATES[key].run(warnings)
            if key == "az" and m.get("partial_seed") and not explicit:
                warnings.append("AZ: manual input gave no rows; partial seed NOT published in auto mode")
                continue
            ran.add(key.upper())
            rows += r
            state_meta[key.upper()] = m
            print(f"[{key.upper()}] {len(r)} rows", file=sys.stderr)
        except Exception as e:
            failed.append(key.upper())
            warnings.append(f"{key.upper()} FAILED: {e!r}")
            traceback.print_exc()
    if failed and not a.allow_partial:
        print(f"source failure(s): {failed}; data/ untouched", file=sys.stderr)
        return 2

    geo_stats = {}
    if not a.skip_geometry:
        try:
            geo_stats = geo.attach(rows, warnings)
        except Exception as e:
            warnings.append(f"geometry join FAILED: {e!r}")
            traceback.print_exc()
            return 2
    for r in rows:
        r["status"] = C.compute_status(r, ref)
        r["geometry_source"] = r.pop("_geom_source", "") or ("" if not r.get("_geom") else r.get("geometry_source", ""))
    rows.sort(key=lambda r: (r["state"], r["county"], r["lease_id"], r["township"], r["range"], r["section"].zfill(2), r["aliquot"]))

    # ---- stable timestamps: if a state's content is unchanged since the last published run, keep its old
    # fetched_at_utc so unchanged data is byte-identical (the media-box change detector then sees no change).
    prev = json.loads((out / "meta.json").read_text()) if (out / "meta.json").exists() else None
    state_sha, state_ts = {}, {}
    for st in sorted({r["state"] for r in rows}):
        sr = [r for r in rows if r["state"] == st]
        h = hashlib.sha256(json.dumps([[C.fmt_num(r.get(c, "")) for c in C.COLUMNS if c != "fetched_at_utc"] + [r.get("geometry_source", ""), json.dumps(r.get("_geom"), sort_keys=True)] for r in sr]).encode()).hexdigest()
        state_sha[st] = h
        if prev and (prev.get("state_content_sha256") or {}).get(st) == h:
            ts = prev["state_fetched_at_utc"][st]
            for r in sr:
                r["fetched_at_utc"] = ts
        else:
            ts = sr[0]["fetched_at_utc"]
        state_ts[st] = ts

    # ---- write CSV / GeoJSON
    with open(stage / "trust_land_leases.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(C.COLUMNS)
        for r in rows:
            w.writerow([C.fmt_num(r.get(c, "")) for c in C.COLUMNS])
    feats = []
    for r in rows:
        props = {c: (C.fmt_num(r[c]) if c in C.NUMERIC else r[c]) for c in C.COLUMNS if r.get(c, "") != ""}
        feats.append({"type": "Feature", "geometry": r.get("_geom"), "properties": props})
    (stage / "trust_land_leases.geojson").write_text(json.dumps(
        {"type": "FeatureCollection", "name": "western_state_trust_land_leases",
         "metadata": {"license": LICENSE, "owner_free": True}, "features": feats}, separators=(",", ":")))

    # optional per-state files (the site loads the combined file)
    for st in sorted({r["state"] for r in rows} if a.per_state else set()):
        (stage / f"trust_land_leases_{st.lower()}.geojson").write_text(json.dumps(
            {"type": "FeatureCollection", "name": f"{st.lower()}_state_trust_land_leases",
             "metadata": {"license": LICENSE, "owner_free": True},
             "features": [f for f in feats if f["properties"]["state"] == st]}, separators=(",", ":")))

    # ---- rates
    rate_rows = []
    try:
        rate_rows, rate_meta = rates.run(warnings)
        state_meta["RATES"] = rate_meta
    except Exception as e:
        warnings.append(f"rates FAILED: {e!r}")
        if not a.allow_partial:
            return 2
    rates_sha = hashlib.sha256(json.dumps([{k: v for k, v in r.items() if k != "fetched_at_utc"} for r in rate_rows], sort_keys=True).encode()).hexdigest()
    if prev and prev.get("rates_content_sha256") == rates_sha:
        for r in rate_rows:
            r["fetched_at_utc"] = prev["rates_fetched_at_utc"]
    rates_ts = rate_rows[0]["fetched_at_utc"] if rate_rows else ""
    with open(stage / "grazing_rates.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=rates.FIELDS)
        w.writeheader()
        w.writerows(rate_rows)
    (stage / "grazing_rates.json").write_text(json.dumps(
        {"unit": "USD per animal unit month (AUM)", "license": LICENSE, "rows": rate_rows}, indent=1))

    # ---- meta
    counts = Counter(r["state"] for r in rows)
    meta = {
        "pipeline_version": VERSION, "generatedAt": C.utcnow_iso(),
        "state_content_sha256": state_sha, "state_fetched_at_utc": state_ts,
        "rates_content_sha256": rates_sha, "rates_fetched_at_utc": rates_ts, "reference_date": ref.isoformat(),
        "license": LICENSE, "owner_free": True,
        "owner_free_note": "No lessee/permittee/owner/customer names are read, stored or published. Lease/agreement numbers are kept.",
        "counts_by_state": dict(counts), "total_rows": len(rows),
        "unique_leases_by_state": {s: len({r["lease_id"] for r in rows if r["state"] == s}) for s in counts},
        "counties_by_state": {s: len({r["county"] for r in rows if r["state"] == s}) for s in counts},
        "status_by_state": {s: dict(Counter(r["status"] for r in rows if r["state"] == s)) for s in counts},
        "geometry": {s: {"rows": counts[s], "with_geometry": sum(1 for r in rows if r["state"] == s and r.get("_geom")),
                         "match_rate": round(sum(1 for r in rows if r["state"] == s and r.get("_geom")) / counts[s], 4),
                         "by_source": dict(Counter(r["geometry_source"] for r in rows if r["state"] == s and r.get("_geom")))}
                     for s in counts},
        "geometry_stats": geo_stats,
        "geometry_match_rate_overall": round(sum(1 for r in rows if r.get("_geom")) / max(len(rows), 1), 4),
        "states_included": sorted(counts), "sources": state_meta, "failed_states": failed, "warnings": warnings,
    }
    (stage / "meta.json").write_text(json.dumps(meta, indent=1))

    leak = ut_leak_terms()
    meta["privacy_leak_terms_checked"] = len(leak)
    (stage / "meta.json").write_text(json.dumps(meta, indent=1))
    rep = validate.validate(stage, rows, rate_rows, leak, prev, allow_drop=a.accept_drop,
                            partial_ok_states=set(failed), expected_states=ran)
    meta["validation"] = {"errors": rep.errors, "warnings": rep.warnings, "ok": not rep.errors}
    (stage / "meta.json").write_text(json.dumps(meta, indent=1))
    for m in rep.warnings:
        print("WARN ", m, file=sys.stderr)
    if rep.errors:
        for m in rep.errors[:40]:
            print("ERROR", m, file=sys.stderr)
        print(f"validation FAILED ({len(rep.errors)} errors); staged output left in {stage}, data/ untouched", file=sys.stderr)
        return 1
    meta["file_sizes_bytes"] = {p.name: p.stat().st_size for p in sorted(stage.iterdir()) if p.is_file() and p.name != "meta.json"}
    (stage / "meta.json").write_text(json.dumps(meta, indent=1))
    for p in stage.iterdir():  # staging may be on another filesystem: copy beside the target, then rename atomically
        tmp = out / (p.name + ".tmp")
        shutil.copyfile(p, tmp)
        tmp.replace(out / p.name)
    shutil.rmtree(stage, ignore_errors=True)
    # drop files for states that are not part of this publish (e.g. a stale AZ file from an earlier run)
    for st in STATES:
        if not (a.per_state and st.upper() in counts):
            (out / f"trust_land_leases_{st}.geojson").unlink(missing_ok=True)
    print(json.dumps({"published": str(out), "rows": dict(counts), "geometry_overall": meta["geometry_match_rate_overall"]}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
