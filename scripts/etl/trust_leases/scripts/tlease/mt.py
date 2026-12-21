"""Montana DNRC: 2027 Ag & Grazing Tract Renewal List (statewide, lessee-free PDF)."""
from __future__ import annotations

import re
from datetime import datetime
from urllib.parse import urljoin

from . import common as C

PAGE = "https://dnrc.mt.gov/TrustLand/surface-leasing-licensing/AgricultureGrazing/RenewalTractsOpenBid"
STATE = "MT"

COUNTY_RE = re.compile(r"^\s*([A-Z][A-Za-z .'-]+?) County\s*$")
AGR_RE = re.compile(r"Agreement Number:\s*(\S+)")
TRACT_LEGAL_RE = re.compile(r"^\s*(\d{1,3})([NS])\s+(\d{1,3})([EW])\s+(\d{1,2})(?:\s+(.*?))?\s*$")
NUMS_RE = re.compile(r"^\s*(\d[\d,]*\.\d+)((?:\s+\d[\d,]*\.?\d*){7})\s*$")


def find_statewide_pdf(html_text: str) -> str:
    links = re.findall(r'href="([^"]+\.pdf)"', html_text, re.I)
    for l in links:
        if "comprehensive" in l.lower():
            return urljoin(PAGE, l)
    raise RuntimeError("MT statewide comprehensive PDF link not found on renewal page")


def bid_deadline(html_text: str) -> str:
    m = re.search(r"postmarked no later than\s+([A-Z][a-z]+ \d{1,2}, \d{4})", C.strip_tags(html_text))
    if not m:
        return ""
    return datetime.strptime(m.group(1), "%B %d, %Y").date().isoformat()


def renewal_year(html_text: str, pdf_url: str) -> str:
    m = re.search(r"(20\d\d)-Comprehensive", pdf_url) or re.search(r"expire in (20\d\d)", C.strip_tags(html_text))
    return m.group(1) if m else ""


def parse_text(text: str, source_url: str, fetched_at: str, *, deadline="", year="") -> list[dict]:
    rows, county, agr = [], "", ""
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        ln = lines[i]
        m = COUNTY_RE.match(ln)
        if m and "Agreement" not in ln:
            county = m.group(1).strip()
        m = AGR_RE.search(ln)
        if m:
            agr = m.group(1)
        if ln.strip() == "Tract:":
            # next non-empty line is the legal; then a numbers line a few lines later
            j = i + 1
            while j < len(lines) and not lines[j].strip():
                j += 1
            lm = TRACT_LEGAL_RE.match(lines[j]) if j < len(lines) else None
            k = j + 1
            nm = None
            while k < min(len(lines), j + 12):
                nm = NUMS_RE.match(lines[k])
                if nm:
                    break
                k += 1
            if lm and nm and agr:
                tw, td, rg, rd, sec, desc = lm.groups()
                vals = [C.num(nm.group(1))] + [C.num(x) for x in nm.group(2).split()]
                total, ag, crp, hay, graze, unsuit, g_aum, aft_aum = vals
                r = C.blank_row(STATE, source_url, fetched_at)
                r.update(
                    county=county, lease_id=agr, township=f"{int(tw)}{td}", range=f"{int(rg)}{rd}",
                    section=str(int(sec)), aliquot=(desc or "").strip(), meridian="Principal Meridian Montana",
                    plss_legal=f"T{int(tw)}{td} R{int(rg)}{rd} Sec {int(sec)}" + (f" {desc.strip()}" if desc else ""),
                    acres_total=total, acres_grazing=graze, acres_ag=round(ag + hay, 3), aums=g_aum + aft_aum,
                    expiration_year=year, bid_deadline=deadline,
                    land_use="grazing" if graze >= max(ag + hay, 0.0001) else "ag/grazing",
                    notes=f"crp_acres={crp:g}; hay_acres={hay:g}; unsuitable_acres={unsuit:g}; "
                          f"grazing_aums={g_aum:g}; aftermath_aums={aft_aum:g}; acres_ag includes hay",
                )
                rows.append(r)
                i = k
        i += 1
    return rows


def run(warnings: list) -> tuple[list[dict], dict]:
    page = C.fetch_text(PAGE, warnings=warnings)
    pdf_url = find_statewide_pdf(page)
    fetched = C.utcnow_iso()
    blob = C.fetch(pdf_url, ttl_hours=20, warnings=warnings)
    text = C.pdf_to_text(blob)
    n_decl = len(re.findall(r"^\s*Tract:\s*$", text, re.M))
    rows = parse_text(text, pdf_url, fetched, deadline=bid_deadline(page), year=renewal_year(page, pdf_url))
    if len(rows) < n_decl:
        warnings.append(f"MT: {n_decl} 'Tract:' blocks in PDF but only {len(rows)} parsed")
    return rows, {"source_pdf": pdf_url, "tract_blocks_in_pdf": n_decl, "tracts_parsed": len(rows),
                  "agreement_headers": len(re.findall(r"Agreement Number:", text)),
                  "unique_agreements": len({r["lease_id"] for r in rows})}
