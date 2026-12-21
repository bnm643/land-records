"""Automated sanity + privacy checks. Any ERROR makes the pipeline exit non-zero and leaves data/ untouched."""
from __future__ import annotations

import csv
import json
import math
import re
from datetime import date
from pathlib import Path

from . import common as C

# Column / key names that would indicate a person or business name slipped through.
FORBIDDEN_KEY_RE = re.compile(
    r"(lessee|permittee|incumbent|owner|tenant|customer|applicant|grantee|holder|operator|contract_admin|"
    r"(^|_)names?($|_)|rancher|producer|company|business|entity|party)", re.I)
# Business / person-name tokens that must never appear in free-text output columns.
NAME_TOKEN_RE = re.compile(
    r"\b(LLC|L\.L\.C\.?|INC\.?|CORP\.?|CORPORATION|LTD|LLP|LP|CO\.|COMPANY|PARTNERSHIP|TRUSTEES?|FAMILY TRUST|"
    r"REVOCABLE|JOINT TENANTS|ESTATE OF|LAND & LIVESTOCK|RANCHES|RANCH|FARMS|FARM|HOLDINGS|PROPERTIES|ASSOCIATES)\b", re.I)
# Legal descriptions legitimately contain "INC." (inclusive) so use a narrower token list there.
LEGAL_NAME_TOKEN_RE = re.compile(
    r"\b(LLC|L\.L\.C\.?|CORP\.?|CORPORATION|LTD|LLP|PARTNERSHIP|TRUSTEES?|FAMILY TRUST|REVOCABLE|JOINT TENANTS|"
    r"ESTATE OF|LAND & LIVESTOCK|HOLDINGS|PROPERTIES|ASSOCIATES)\b", re.I)
FREE_TEXT_COLS = ["county", "lease_id", "aliquot", "plss_legal", "land_use", "notes", "geometry_source", "geometry_precision"]
STATUSES = {"open_for_bid", "upcoming_auction", "auctioned", "expiring", "past"}
MIN_ROWS = {"MT": 1000, "NE": 300, "AZ": 500, "UT": 80}
MIN_GEOM_RATE = {"MT": 0.90, "NE": 0.90, "AZ": 0.90, "UT": 0.90}
ALLOWED_STATES = {"MT", "NE", "AZ", "UT"}
MAX_DROP = 0.30  # fail when a state shrinks >30% vs the previous published meta


class Report:
    def __init__(self):
        self.errors, self.warnings = [], []

    def err(self, m):
        self.errors.append(m)

    def warn(self, m):
        self.warnings.append(m)


def _ring_ok(ring) -> bool:
    return (len(ring) >= 4 and ring[0] == ring[-1] and all(
        isinstance(p, (list, tuple)) and len(p) >= 2 and all(math.isfinite(v) for v in p[:2]) and
        -125 <= p[0] <= -94 and 30 <= p[1] <= 50 for p in ring))


def check_geometry(g) -> str | None:
    if g is None:
        return None
    t = g.get("type")
    polys = [g["coordinates"]] if t == "Polygon" else g["coordinates"] if t == "MultiPolygon" else None
    if polys is None:
        return f"unsupported geometry type {t}"
    for poly in polys:
        if not poly or not all(_ring_ok(r) for r in poly):
            return "invalid ring"
    return None


def validate(out_dir: Path, rows: list[dict], rate_rows: list[dict], leak_terms: set[str], prev_meta: dict | None,
             allow_drop: bool = False, partial_ok_states: set[str] | None = None,
             expected_states: set[str] | None = None) -> Report:
    rep = Report()
    partial_ok_states = partial_ok_states or set()
    csv_p, gj_p = out_dir / "trust_land_leases.csv", out_dir / "trust_land_leases.geojson"
    # ---- CSV structure
    with open(csv_p, newline="") as fh:
        rd = csv.DictReader(fh)
        header = rd.fieldnames or []
        crows = list(rd)
    if header != C.COLUMNS:
        rep.err(f"CSV header differs from schema: {header}")
    for h in header:
        if FORBIDDEN_KEY_RE.search(h):
            rep.err(f"name-like CSV column: {h}")
    if len(crows) != len(rows):
        rep.err(f"CSV rows {len(crows)} != built rows {len(rows)}")
    by_state: dict[str, int] = {}
    for r in crows:
        by_state[r["state"]] = by_state.get(r["state"], 0) + 1
        if r["state"] not in ALLOWED_STATES:
            rep.err(f"unexpected state {r['state']!r}")
        if r["status"] not in STATUSES:
            rep.err(f"bad status {r['status']!r}")
        for k in ("state", "county", "source_url", "fetched_at_utc", "status"):
            if not r[k]:
                rep.err(f"empty required field {k} in {r['state']} {r['lease_id']}")
                break
        for k in C.NUMERIC:
            if r[k] and C.num(r[k]) is None:
                rep.err(f"non-numeric {k}={r[k]!r}")
        for k in ("expiration_date", "auction_date", "bid_deadline"):
            if r[k]:
                try:
                    date.fromisoformat(r[k])
                except ValueError:
                    rep.err(f"bad date {k}={r[k]!r}")
        for k in FREE_TEXT_COLS:
            v = r.get(k, "")
            v2 = re.sub(r"livestock=[^;]*;?", "", v) if k == "notes" else v
            rx = LEGAL_NAME_TOKEN_RE if k in ("aliquot", "plss_legal") else NAME_TOKEN_RE
            if rx.search(v2):
                rep.err(f"name-like token in {k}: {v[:60]!r}")
    for st, minimum in MIN_ROWS.items():
        if expected_states is not None and st not in expected_states:
            continue
        n = by_state.get(st, 0)
        if n < minimum and st not in partial_ok_states:
            rep.err(f"{st}: only {n} rows (< {minimum})")
    # ---- GeoJSON
    gj = json.loads(gj_p.read_text())
    feats = gj.get("features", [])
    if gj.get("type") != "FeatureCollection":
        rep.err("GeoJSON is not a FeatureCollection")
    if len(feats) != len(crows):
        rep.err(f"GeoJSON features {len(feats)} != CSV rows {len(crows)}")
    with_geom: dict[str, int] = {}
    for f in feats:
        for k in f.get("properties", {}):
            if FORBIDDEN_KEY_RE.search(k) or k not in C.COLUMNS:
                rep.err(f"disallowed GeoJSON property key {k!r}")
        e = check_geometry(f.get("geometry"))
        if e:
            rep.err(f"GeoJSON {f['properties'].get('state')} {f['properties'].get('lease_id')}: {e}")
        if f.get("geometry"):
            s = f["properties"]["state"]
            with_geom[s] = with_geom.get(s, 0) + 1
    for st, n in by_state.items():
        rate = with_geom.get(st, 0) / n if n else 0
        floor = MIN_GEOM_RATE.get(st)
        if floor is not None and rate < floor:
            (rep.err if rate < 0.5 else rep.warn)(f"{st}: geometry match rate {rate:.1%} below {floor:.0%}")
    # ---- rates file
    for k in (rate_rows[0] if rate_rows else {}):
        if FORBIDDEN_KEY_RE.search(k):
            rep.err(f"name-like rates column {k}")
    # ---- strong leak test: no incumbent/permittee string from any raw source in any output file
    blobs = {p.name: p.read_text(errors="replace").lower() for p in out_dir.iterdir() if p.is_file()}
    for term in leak_terms:
        t = term.lower()
        if len(t) < 5:
            continue
        for name, b in blobs.items():
            if t in b:
                rep.err(f"PRIVACY LEAK: raw-source name string {term!r} found in {name}")
    # ---- regression vs previous published run
    if prev_meta and not allow_drop:
        for st, prev in (prev_meta.get("counts_by_state") or {}).items():
            now = by_state.get(st, 0)
            if prev and now < prev * (1 - MAX_DROP) and st not in partial_ok_states:
                rep.err(f"{st}: row count fell {prev} -> {now} (> {MAX_DROP:.0%}); rerun with --accept-drop if real")
    return rep
