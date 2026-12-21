"""State-trust vs private (USDA NASS) grazing $/AUM table.

Private side: NASS 2025 Land Values private non-irrigated grazing rates, read from the saveusfarms.com
republication (NASS itself publishes them in PDF/QuickStats only). Trust side: curated rows in
seeds/trust_rates_manual.csv, each with a source URL and a verified_on date (a stale-seed warning is raised
after 400 days). Fully scripted, no inference.
"""
from __future__ import annotations

import csv
import re
from datetime import date

from . import common as C

PRIVATE_URL = "https://saveusfarms.com/cash-rent/grazing-rates/"
ABBR = {"Arizona": "AZ", "California": "CA", "Colorado": "CO", "Idaho": "ID", "Kansas": "KS", "Montana": "MT",
        "Nebraska": "NE", "Nevada": "NV", "New Mexico": "NM", "North Dakota": "ND", "Oklahoma": "OK",
        "Oregon": "OR", "South Dakota": "SD", "Texas": "TX", "Utah": "UT", "Washington": "WA", "Wyoming": "WY"}
FOCUS = ["MT", "NE", "AZ", "UT", "CO", "WY", "NM"]
FIELDS = ["state", "state_label", "trust_rate_per_aum_usd", "trust_rate_year", "trust_basis", "trust_source_url",
          "trust_verified_on", "private_nass_per_aum_usd", "private_nass_per_head_usd", "private_nass_year",
          "private_source_url", "trust_minus_private_usd", "notes", "fetched_at_utc"]


def parse_private(html_text: str) -> tuple[dict, str]:
    year_m = re.search(r"(20\d\d) USDA NASS", html_text) or re.search(r"by state,\s*(20\d\d)", html_text, re.I)
    year = year_m.group(1) if year_m else ""
    out = {}
    tables = [t for t in re.findall(r"<table.*?</table>", html_text, re.S | re.I) if "Per pair" in t]
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", tables[0] if tables else "", re.S | re.I):
        cells = [C.strip_tags(c) for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, re.S | re.I)]
        if len(cells) >= 4 and cells[0] in ABBR:
            out[ABBR[cells[0]]] = {"name": cells[0], "aum": C.num(cells[1]) if cells[1][:1] == "$" else None,
                                   "head": C.num(cells[3]) if cells[3][:1] == "$" else None}
    return out, year


def run(warnings: list) -> tuple[list[dict], dict]:
    fetched = C.utcnow_iso()
    priv, year = parse_private(C.fetch_text(PRIVATE_URL, warnings=warnings))
    if len(priv) < 15:
        raise RuntimeError(f"rates: expected 17 NASS states, parsed {len(priv)}")
    trust = {}
    with open(C.SEEDS / "trust_rates_manual.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            trust[r["state"]] = r
            age = (C.today() - date.fromisoformat(r["verified_on"])).days
            if age > 400:
                warnings.append(f"rates: trust rate for {r['state']} last verified {r['verified_on']} ({age} days) - re-check")
    rows = []
    order = FOCUS + sorted(s for s in priv if s not in FOCUS)
    for st in order:
        p, t = priv.get(st), trust.get(st)
        if not p and not t:
            continue
        row = dict.fromkeys(FIELDS, "")
        row.update(state=st, state_label=(p or {}).get("name", st), fetched_at_utc=fetched,
                   private_nass_per_aum_usd=(p or {}).get("aum") if p and p.get("aum") is not None else "",
                   private_nass_per_head_usd=(p or {}).get("head") if p and p.get("head") is not None else "",
                   private_nass_year=year if p and (p.get("aum") is not None or p.get("head") is not None) else "",
                   private_source_url=PRIVATE_URL if p else "")
        if t:
            row.update(trust_rate_per_aum_usd=float(t["trust_rate_per_aum_usd"]), trust_rate_year=t["trust_rate_year"],
                       trust_basis=t["trust_basis"], trust_source_url=t["trust_source_url"],
                       trust_verified_on=t["verified_on"], notes=t["note"])
        else:
            row["notes"] = "trust rate not verified for this state (no row in seeds/trust_rates_manual.csv)"
        if t and row["private_nass_per_aum_usd"] != "":
            row["trust_minus_private_usd"] = round(row["trust_rate_per_aum_usd"] - row["private_nass_per_aum_usd"], 2)
        elif p and p.get("aum") is None:
            row["notes"] = (row["notes"] + "; " if row["notes"] else "") + "NASS did not publish a private per-AUM rate"
        rows.append(row)
    return rows, {"private_states_parsed": len(priv), "private_year": year, "trust_rows": len(trust)}
