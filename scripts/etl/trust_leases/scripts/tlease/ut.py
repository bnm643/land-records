"""Utah SITLA: expiring grazing permits (HTML table) + SITLA's public permit-polygon layer.

PRIVACY: the table has an INCUMBENT PERMITTEE column and the polygon layer has customer_name and
contract_admin fields. We never read those columns and never request them from the ArcGIS layer
(explicit outFields whitelist).
"""
from __future__ import annotations

import re
from datetime import datetime, timezone

from . import common as C

STATE = "UT"
PAGE_TMPL = "https://gis.trustlands.utah.gov/applications/Grazing_Renewals/{yy}GPRenewals.html"
LAYER = "https://gis.trustlands.utah.gov/mapping/rest/services/Applications_Grazing_Renewal/MapServer/1"
SAFE_FIELDS = "leasegis,class,nbr,sufix,expiredt,record_status,lseacres,total_aum,label,classvalue"
TR_RE = re.compile(r"<tr[^>]*>(.*?)</tr>", re.S | re.I)
CELL_RE = re.compile(r"<t([dh])[^>]*?(?:colspan='?\"?(\d+)'?\"?)?[^>]*>(.*?)</t[dh]>", re.S | re.I)
PERMIT_RE = re.compile(r"^(GP\d+)-([A-Z]?\d{2})$")

# columns we keep from the HTML table (by header text). Everything else, incl. permittee, is dropped.
KEEP = {"GRAZING PERMIT": "permit", "FEE DESCRIPTION": "fee", "AUMs": "aums", "ACRES": "acres",
        "LIVESTOCK": "livestock", "SEASON": "season", "SECONDARY CO.": "secondary"}


def page_urls(year: int) -> list[tuple[str, str]]:
    return [(PAGE_TMPL.format(yy=str(y)[2:]), str(y)) for y in (year + 1, year, year - 1)]


def parse_table(page: str) -> list[dict]:
    out, county, header = [], "", None
    for tr in TR_RE.findall(page):
        if "colspan" in tr and "titlecell" in tr:
            county = C.strip_tags(tr)
            continue
        cells = [C.strip_tags(m.group(3)) for m in CELL_RE.finditer(tr)]
        if tr.count("<th") >= 5:
            header = cells
            continue
        if header and len(cells) == len(header):
            rec = dict(zip(header, cells))
            if not PERMIT_RE.match(rec.get("GRAZING PERMIT", "")):
                continue
            row = {KEEP[k]: v for k, v in rec.items() if k in KEEP}
            row["county"] = county
            out.append(row)
    return out


def layer_features(warnings) -> list[dict]:
    feats, offset = [], 0
    while True:
        url = LAYER + "/query"
        data = {"where": "1=1", "outFields": SAFE_FIELDS, "returnGeometry": "true", "outSR": "4326",
                "geometryPrecision": "5", "maxAllowableOffset": "0.0005", "resultOffset": str(offset),
                "resultRecordCount": "500", "orderByFields": "objectid", "f": "geojson"}
        gj = C.fetch_json(url, data=data, warnings=warnings)
        batch = gj.get("features", [])
        feats += batch
        if len(batch) < 500:
            break
        offset += 500
    return feats


def ms_to_date(ms):
    if not ms:
        return ""
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc).date().isoformat()


def run(warnings: list) -> tuple[list[dict], dict]:
    fetched = C.utcnow_iso()
    year = C.today().year
    page = url = None
    for u, y in page_urls(year):
        try:
            page, url = C.fetch_text(u, warnings=warnings), u
            break
        except C.FetchError:
            continue
    if page is None:
        raise RuntimeError("UT: no GPRenewals page found")
    table = parse_table(page)
    tm = re.search(r"Expiring\s+([A-Z][a-z]+ \d{1,2}, \d{4})", page)
    page_exp = datetime.strptime(tm.group(1), "%B %d, %Y").date().isoformat() if tm else ""
    if not page_exp:
        warnings.append("UT: could not read the expiry date from the page title")
    feats = layer_features(warnings)
    by_label = {}
    for f in feats:
        p = f["properties"]
        by_label[(p.get("label") or "").replace(" ", "")] = f
    rows, matched = [], 0
    for t in table:
        r = C.blank_row(STATE, url, fetched)
        permit = t["permit"]
        f = by_label.get(permit)
        p = f["properties"] if f else {}
        matched += bool(f)
        exp = ms_to_date(p.get("expiredt")) or page_exp  # the layer's expiredt is empty; the page title carries the date
        r.update(
            county=t["county"], lease_id=permit, plss_legal="", meridian="Salt Lake Meridian",
            acres_total=C.num(t["acres"]), acres_grazing=C.num(t["acres"]), aums=C.num(t["aums"]),
            expiration_date=exp, expiration_year=exp[:4], land_use="grazing",
            notes=f"fee_description={t['fee']}; livestock={t['livestock']}; season={t['season']}"
                  + (f"; secondary_county={t['secondary']}" if t["secondary"] else "")
                  + "; no PLSS legal published, geometry is the permit polygon",
        )
        r["_geom"] = f["geometry"] if f else None
        r["_geom_source"] = "sitla_grazing_renewal_permit_polygon" if f else ""
        rows.append(r)
    layer_only = [k for k in by_label if k not in {t["permit"] for t in table}]
    if layer_only:
        warnings.append(f"UT: {len(layer_only)} permit polygons in the GIS layer are not in the HTML table (e.g. {layer_only[:3]})")
    return rows, {"page": url, "table_rows": len(table), "layer_features": len(feats), "polygon_matches": matched,
                  "layer_only_labels": layer_only}
