"""Nebraska BELF: expiring school-land lease parcels (county HTML) + county sale-ad PDFs."""
from __future__ import annotations

import html
import re
from datetime import datetime
from urllib.parse import urljoin

from . import common as C

INDEX = "https://belf.nebraska.gov/ag_lease_auctions.html"
STATE = "NE"
ROW_RE = re.compile(r"<tr[^>]*>(.*?)</tr>", re.S | re.I)
CELL_RE = re.compile(r"<td[^>]*>(.*?)</td>", re.S | re.I)
SECT_RE = re.compile(r"^(\d{1,2})-(\d{1,3})-(\d{1,3})\s*([EW])?$")
AD_ROW_RE = re.compile(r"^\s*(\d+[A-Za-z]?)\s+(.+?)\s+(\d{1,2}-\d{1,3}-\d{1,3})[EW]?\s+\$([\d,]+\.\d\d)\s+([A-Z][a-z]+ \d{1,2}, \d{4})")
AD_ACRES_RE = re.compile(r"\(\s*([\d,]+(?:\.\d+)?)\s+acres", re.I)
AD_VALUE_RE = re.compile(r"Total\s+Value:\s*\$?\s*([\d,]+\.\d\d)", re.I)


def county_links(index_html: str) -> list[str]:
    hs = sorted(set(re.findall(r'href="(leaseexp/[^"]+\.html)"', index_html)))
    return [urljoin(INDEX, h) for h in hs]


def parse_county_page(page: str) -> dict:
    h1 = re.search(r"<h1[^>]*>\s*([^<]+?)\s+County", page)
    county = h1.group(1).strip() if h1 else ""
    ad = re.search(r'href="([^"]*leasesales/[^"]+\.pdf)"', page)
    auc = re.search(r'Auctioned on\s*<span[^>]*>\s*([A-Za-z]+)\.?\s+(\d{1,2})\s*</span>', page, re.S)
    rows = []
    for tr in ROW_RE.findall(page):
        cells = [C.strip_tags(c) for c in CELL_RE.findall(tr)]
        if len(cells) != 6:
            continue
        plat, secl, lease, yr, acres, desc = cells
        m = SECT_RE.match(secl.replace(" ", ""))
        if not m or not (lease.isdigit() or re.fullmatch(r"[xX]+", lease)):
            continue
        if not lease.isdigit():
            lease = ""  # BELF prints xxxxxx when no lease number is published
        rows.append(dict(plat=plat, sec=int(m.group(1)), twp=int(m.group(2)), rge=int(m.group(3)),
                         dir=m.group(4) or "W", lease=lease, exp_yr=yr, acres=C.num(acres), desc=desc))
    return dict(county=county, ad_href=ad.group(1) if ad else "", auc=(auc.group(1), auc.group(2)) if auc else None, rows=rows)


def parse_ad(text: str) -> dict:
    """Return {'date': iso, 'tracts': {(sec,twp,rge): [{...}]}} from a county sale-ad PDF text."""
    out = {"date": "", "tracts": {}}
    m = re.search(r"DATE:\s*([A-Z][a-z]+ \d{1,2}, \d{4})", text)
    if m:
        out["date"] = datetime.strptime(m.group(1), "%B %d, %Y").date().isoformat()
    lines = text.splitlines()
    heads = [i for i, l in enumerate(lines) if AD_ROW_RE.match(l)]
    for n, i in enumerate(heads):
        m = AD_ROW_RE.match(lines[i])
        tract, desc, legal, rental, lease_exp = m.groups()
        end = heads[n + 1] if n + 1 < len(heads) else len(lines)
        block = "\n".join(lines[i:end])
        ac = AD_ACRES_RE.search(block)
        val = AD_VALUE_RE.search(block)
        s, t, r = (int(x) for x in legal.split("-"))
        out["tracts"].setdefault((s, t, r), []).append(dict(
            tract=tract, desc=desc.strip(), rental=C.num(rental), lease_exp=lease_exp,
            acres=C.num(ac.group(1)) if ac else None, improvements=C.num(val.group(1)) if val else None))
    return out


def run(warnings: list) -> tuple[list[dict], dict]:
    idx = C.fetch_text(INDEX, warnings=warnings)
    pages = county_links(idx)
    fetched = C.utcnow_iso()
    rows, meta = [], {"county_pages": len(pages), "ad_pdfs_parsed": 0, "ad_pdfs_missing": [], "ad_tracts": 0, "ad_tracts_unmatched": 0}
    for url in pages:
        try:
            page = C.fetch_text(url, warnings=warnings)
        except C.FetchError as e:
            warnings.append(f"NE: county page failed {url}: {e}")
            continue
        pc = parse_county_page(page)
        if not pc["rows"]:
            continue
        ad = {"date": "", "tracts": {}}
        if pc["ad_href"]:
            ad_url = urljoin(url, pc["ad_href"])
            try:
                ad = parse_ad(C.pdf_to_text(C.fetch(ad_url, warnings=warnings)))
                meta["ad_pdfs_parsed"] += 1
            except Exception as e:  # missing ad is normal outside sale season
                meta["ad_pdfs_missing"].append(pc["county"])
        else:
            meta["ad_pdfs_missing"].append(pc["county"])
        seen = set()
        for pr in pc["rows"]:
            key = (pr["sec"], pr["twp"], pr["rge"])
            cands = ad["tracts"].get(key, [])
            a = None
            if len(cands) == 1:
                a = cands[0]
            elif cands:
                a = next((c for c in cands if c["tract"].lower() == pr["plat"].lower()), None)
            seen.add(key)
            r = C.blank_row(STATE, url, fetched)
            exp_year = 2000 + int(pr["exp_yr"]) if pr["exp_yr"].isdigit() else ""
            auction = ad["date"]
            if not auction and pc["auc"] and exp_year:
                try:
                    auction = datetime.strptime(f"{pc['auc'][0][:3]} {pc['auc'][1]} {exp_year}", "%b %d %Y").date().isoformat()
                except ValueError:
                    pass
            r.update(
                county=pc["county"], lease_id=pr["lease"], township=f"{pr['twp']}N", range=f"{pr['rge']}{pr['dir']}",
                section=str(pr["sec"]), aliquot=pr["desc"], meridian="6th Principal Meridian",
                plss_legal=f"T{pr['twp']}N R{pr['rge']}{pr['dir']} Sec {pr['sec']} {pr['desc']}".strip(),
                acres_total=pr["acres"], expiration_year=exp_year,
                expiration_date=f"{exp_year}-12-31" if exp_year else "", auction_date=auction,
                min_bid_or_rental=a["rental"] if a else "", improvement_buyout=a["improvements"] if a else "",
                land_use="", notes=("min_bid_or_rental is the sale-ad 2027 annual rental; " if a else "")
                + f"plat={pr['plat']}; expiration assumed Dec 31 of exp. year (BELF convention)",
            )
            rows.append(r)
        meta["ad_tracts"] += sum(len(v) for v in ad["tracts"].values())
        meta["ad_tracts_unmatched"] += sum(len(v) for k, v in ad["tracts"].items() if k not in seen)
    return rows, meta
