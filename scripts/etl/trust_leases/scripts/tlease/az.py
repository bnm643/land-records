"""Arizona ASLD: CY expiring grazing leases (PDF table, no names).

land.az.gov sits behind a Cloudflare managed challenge, so plain scripted GETs get a 403. We do NOT
spoof browsers or try to solve the challenge. Order of attempts:
  1. plain polite GET of AZ_PDF_URLS (works if the challenge is ever relaxed / from another network);
  2. a file dropped by a human into manual_inputs/az/ (*.pdf or *.md/*.txt table);
  3. the committed seed snapshot in seeds/ (PARTIAL: a web-fetch copy truncated at 100 kB).
Whichever source wins is recorded in meta.json and a warning is raised when it is not the live one.
"""
from __future__ import annotations

import re
from datetime import datetime

from . import common as C

AZ_PDF_URLS = [
    "https://land.az.gov/sites/default/files/2026-04/CY2026%20Expiring%20Grazing%20Leases.pdf",
]
STATE = "AZ"
ROW_RE = re.compile(
    r"^\W*([A-Za-z .'-]+?)\W+(\d{3}-\d{6}-\d{2})\W+(\d+(?:\.\d+)?)\s*([NS])\s+(\d+(?:\.\d+)?)\s*([EW])\s+(\d{1,2})\s+(\d+)\s+(\d+)\W+"
    r"([\d,]+\.\d+)\W+(?:([\d,]+\.\d+)\W+)?(\d{1,2}/\d{1,2}/\d{4})"
)


def fmt_tr(v: str, d: str) -> str:
    f = float(v)
    return f"{int(f)}{d}" if f == int(f) else f"{f:g}{d}"


def parse_text(text: str, source_url: str, fetched_at: str) -> list[dict]:
    rows = []
    for ln in text.splitlines():
        m = ROW_RE.match(ln)
        if not m:
            continue
        county, lease, tw, td, rg, rd, sec, c1, c2, acres, aus, exp = m.groups()
        r = C.blank_row(STATE, source_url, fetched_at)
        T, Rg = fmt_tr(tw, td), fmt_tr(rg, rd)
        au = C.num(aus)  # may be blank in the source table
        r.update(
            county=county.strip(), lease_id=lease, township=T, range=Rg, section=str(int(sec)),
            meridian="Gila and Salt River Meridian", plss_legal=f"T{T} R{Rg} Sec {int(sec)}",
            acres_total=C.num(acres), acres_grazing=C.num(acres), aus=au,
            aums=round(au * 12, 2) if au is not None else "",
            expiration_date=datetime.strptime(exp, "%m/%d/%Y").date().isoformat(), land_use="grazing",
            notes=f"aums = AUs x 12 (ASLD publishes animal units); land_number_codes={c1}/{c2}",
        )
        rows.append(r)
    return rows


def run(warnings: list) -> tuple[list[dict], dict]:
    fetched = C.utcnow_iso()
    meta = {"source": None, "partial_seed": False}
    attempts = []
    for url in AZ_PDF_URLS:
        try:
            text = C.pdf_to_text(C.fetch(url, ttl_hours=72, warnings=warnings))
            rows = parse_text(text, url, fetched)
            if rows:
                meta.update(source="live_pdf", url=url)
                return rows, meta
        except C.FetchError as e:
            attempts.append(f"{e.status}")
        except Exception as e:  # pdftotext failure etc.
            attempts.append(repr(e))
    warnings.append(f"AZ: live fetch of ASLD PDF failed ({', '.join(attempts) or 'no rows'}); Cloudflare challenge expected")
    mdir = C.MANUAL / "az"
    for p in sorted(mdir.glob("*")) if mdir.exists() else []:
        if p.suffix.lower() == ".pdf":
            text = C.pdf_to_text(p.read_bytes())
        elif p.suffix.lower() in (".md", ".txt"):
            text = p.read_text("utf-8", "replace")
        else:
            continue
        rows = parse_text(text, AZ_PDF_URLS[0], fetched)
        if rows:
            meta.update(source=f"manual_inputs/az/{p.name}", url=AZ_PDF_URLS[0])
            return rows, meta
    seed = C.SEEDS / "az_cy2026_expiring_grazing_leases.partial.md"
    rows = parse_text(seed.read_text("utf-8"), AZ_PDF_URLS[0], fetched)
    counties = sorted({r["county"] for r in rows})
    meta.update(source="seed_snapshot", url=AZ_PDF_URLS[0], partial_seed=True, seed_counties=counties)
    warnings.append(f"AZ: using PARTIAL seed snapshot ({len(rows)} rows, counties {counties}); "
                    "drop the full PDF in manual_inputs/az/ to complete coverage")
    return rows, meta
