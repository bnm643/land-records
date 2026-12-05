#!/usr/bin/env python3
"""
Published accounting for the five IDWR districts that run the program:
01, 11, 34, 63, and 65.

Workbooks and PDFs are discovered from each district page (filenames are not
trusted). WaterServices history is public JSON with no key. History is measured
flow, not an allocation.

Optionally refreshes public/data/support.json from an HTTP 402 payTo
response if SHOP_402_URL is set in the environment. That URL is not stored
in this repository.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_wd34_accounting import (  # noqa: E402
    PAGE as WD34_PAGE,
    choose_workbook,
    discover_page_urls,
    fetch_bytes,
    parse_storage_xlsx,
    probe_url,
    year_of,
)

UA = "LandRecords-ETL/1.0 (public records extract)"
SHOP_402 = os.environ.get("SHOP_402_URL", "").strip()
HISTORY = "https://research.idwr.idaho.gov/apps/Shared/WaterServices/Accounting/History"
SITES = "https://gis.idwr.idaho.gov/hosting/rest/services/Compliance/AccountingModel/FeatureServer/0/query"

DISTRICTS = [
    {"id": "01", "name": "Upper Snake River", "page": "https://idwr.idaho.gov/wr-administration/water-rights-accounting/wd01/"},
    {"id": "11", "name": "Bear River", "page": "https://idwr.idaho.gov/wr-administration/water-rights-accounting/wd11/"},
    {"id": "34", "name": "Big Lost River", "page": WD34_PAGE},
    {"id": "63", "name": "Boise River", "page": "https://idwr.idaho.gov/wr-administration/water-rights-accounting/wd63/"},
    {"id": "65", "name": "Payette River and Tributaries", "page": "https://idwr.idaho.gov/wr-administration/water-rights-accounting/wd65/"},
]

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(ROOT, "public", "data", "accounting")
SUPPORT = os.path.join(ROOT, "public", "data", "support.json")


def get_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=120) as resp:
        return json.loads(resp.read().decode("utf-8"))


def iso_date(text: str) -> str:
    text = (text or "").strip()
    for fmt in ("%m/%d/%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(text, fmt).date().isoformat()
        except ValueError:
            continue
    return text


def catalog_district(dist: dict) -> dict:
    urls = discover_page_urls(dist["page"], [])
    # Probe spreadsheets of any year, and recent PDFs. Older PDFs stay on the agency page.
    interesting = []
    for url in urls:
        low = url.lower()
        if low.endswith((".xlsx", ".xls")) or year_of(url) >= 2024:
            interesting.append(url)
    files = []
    for url in interesting:
        probed = probe_url(url)
        files.append({
            "title": url.rsplit("/", 1)[-1],
            "url": url,
            "kind": probed.get("kind") or "pdf",
            "status": probed.get("status"),
            "magic": probed.get("magic"),
            "available": probed.get("magic") in ("xlsx", "pdf") and probed.get("status") in (200, 206),
        })
        print(f"  WD{dist['id']} {probed.get('status')} {probed.get('magic')} {url.rsplit('/', 1)[-1]}", flush=True)
    workbook = choose_workbook(files)
    parsed = None
    if workbook:
        daily, canals, start, end = parse_storage_xlsx(fetch_bytes(workbook))
        parsed = {
            "url": workbook,
            "season": {"start": start, "end": end, "days": len(daily)},
            "latest": daily[-1] if daily else None,
            "recent": daily[-14:],
            "canals": canals,
            "note": "Values copied from the published storage workbook. This is not a determination of who may divert.",
        }
        print(f"  WD{dist['id']} workbook {workbook} days={len(daily)}", flush=True)
    return {
        "id": dist["id"],
        "name": dist["name"],
        "page": dist["page"],
        "files": files,
        "workbook": parsed,
    }


def fetch_sites() -> list[dict]:
    where = "WaterDistrictNumber IN ('01 ','11 ','34 ','63 ','65 ')"
    features = []
    offset = 0
    while True:
        params = {
            "where": where,
            "outFields": "SiteID,StationName,WaterDistrictNumber,SiteType,Active",
            "returnGeometry": "false",
            "f": "json",
            "resultOffset": str(offset),
            "resultRecordCount": "2000",
        }
        url = f"{SITES}?{urllib.parse.urlencode(params)}"
        data = get_json(url)
        rows = data.get("features") or []
        for feat in rows:
            attr = feat.get("attributes") or {}
            sid = attr.get("SiteID")
            if sid is None:
                continue
            features.append({
                "id": str(int(sid)) if isinstance(sid, (int, float)) else str(sid).strip(),
                "name": (attr.get("StationName") or "").strip(),
                "district": str(attr.get("WaterDistrictNumber") or "").strip(),
                "type": (attr.get("SiteType") or "").strip(),
            })
        if len(rows) < 2000:
            break
        offset += 2000
    print(f"accounting sites {len(features)}", flush=True)
    return features


def fetch_history(site_ids: list[str], year: int) -> list[dict]:
    rows = []
    step = 20
    for i in range(0, len(site_ids), step):
        batch = site_ids[i:i + step]
        qs = urllib.parse.urlencode({
            "sitelist": ",".join(batch),
            "yearlist": str(year),
            "yeartype": "IY",
        })
        try:
            data = get_json(f"{HISTORY}?{qs}")
        except Exception as exc:  # noqa: BLE001
            print(f"  history batch failed ({exc}); splitting", flush=True)
            if len(batch) == 1:
                continue
            rows.extend(fetch_history(batch[: len(batch) // 2], year))
            rows.extend(fetch_history(batch[len(batch) // 2 :], year))
            continue
        if isinstance(data, list):
            rows.extend(data)
        print(f"  IY{year} {min(i + step, len(site_ids))}/{len(site_ids)} rows={len(rows)}", flush=True)
    return rows


def compact_history(sites: list[dict], rows: list[dict], year: int) -> dict[str, dict]:
    by_site: dict[str, list] = {}
    for row in rows:
        sid = str(row.get("SiteID") or "").strip()
        if not sid:
            continue
        flow = row.get("Flow (CFS)")
        try:
            flow = None if flow is None else round(float(flow), 3)
        except (TypeError, ValueError):
            flow = None
        by_site.setdefault(sid, []).append([iso_date(str(row.get("HSTDate") or "")), flow])
    names = {s["id"]: s for s in sites}
    out = {}
    for sid, days in by_site.items():
        days.sort(key=lambda item: item[0])
        meta = names.get(sid, {})
        out[sid] = {
            "name": meta.get("name") or sid,
            "type": meta.get("type") or "",
            "days": days[-45:],
        }
    return {"year": year, "source": HISTORY, "note": "Measured history from IDWR WaterServices. Not an allocation and not a determination of who may divert.", "sites": out}


def write_support() -> None:
    if not SHOP_402:
        print("SHOP_402_URL unset; leaving support.json unchanged", flush=True)
        return
    req = urllib.request.Request(SHOP_402, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            status = resp.status
            body = resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        status = exc.code
        body = exc.read().decode("utf-8", errors="replace")
    if status != 402:
        raise SystemExit(f"expected HTTP 402 from the shop, got {status}")
    data = json.loads(body)
    address = data.get("payTo") or ""
    accepts = data.get("accepts") or []
    token = ""
    network = ""
    if accepts:
        address = accepts[0].get("payTo") or address
        token = accepts[0].get("asset") or ""
        network = accepts[0].get("network") or ""
    if not address.startswith("0x") or len(address) != 42:
        raise SystemExit("402 response did not include a payTo address")
    others = []
    if os.path.exists(SUPPORT):
        current = json.load(open(SUPPORT, encoding="utf-8"))
        for row in current.get("addresses") or []:
            if row.get("label") != "EVM" and row.get("address"):
                others.append({
                    "label": row["label"],
                    "note": row.get("note") or "",
                    "address": row["address"],
                })
    payload = {
        "readAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "warning": "Send each coin only on its listed network.",
        "addresses": [
            {
                "label": "EVM",
                "note": "USDC or ETH on Base, Ethereum, Arbitrum, or Optimism (EVM chains only)",
                "address": address,
                "network": "eip155:8453" if network in ("base", "eip155:8453") else network,
                "token": token,
            },
            *others,
        ],
    }
    with open(SUPPORT, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=2)
        fh.write("\n")
    print(f"Wrote support.json addresses={len(payload['addresses'])} token_set={bool(token)}", flush=True)


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    districts = [catalog_district(dist) for dist in DISTRICTS]
    sites = fetch_sites()
    by_district: dict[str, list[str]] = {}
    for site in sites:
        by_district.setdefault(site["district"], []).append(site["id"])
    # Irrigation year 2027 began 2026-11-01. Keep a short recent window per site.
    for dist in districts:
        ids = by_district.get(dist["id"], [])
        rows = []
        year = 2027
        # Newest irrigation year with a real series. A handful of rows must not
        # hide a fuller earlier year (WD34 answered 2024, not 2026 or 2027,
        # on 2026-12-02). Districts that are posting the current year are kept.
        for year_try in (2027, 2026, 2025, 2024):
            trial = fetch_history(ids, year_try) if ids else []
            site_ids = {str(row.get("SiteID") or "") for row in trial}
            if len(site_ids) >= 30 or len(trial) >= 1000:
                rows = trial
                year = year_try
                break
            if trial and not rows:
                rows = trial
                year = year_try
        hist = compact_history(sites, rows, year)
        path = os.path.join(OUT_DIR, f"hist-{dist['id']}.json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(hist, fh, separators=(",", ":"))
        dist["history"] = {
            "year": year,
            "path": f"/data/accounting/hist-{dist['id']}.json",
            "sites": len(hist["sites"]),
            "readings": len(rows),
            "note": hist["note"],
            "source": HISTORY,
        }
        print(f"WD{dist['id']} history sites={len(hist['sites'])} readings={len(rows)}", flush=True)
    index = {
        "fetched": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "note": "Published files and measured history for the five districts IDWR lists on its accounting program. Not a determination of who may divert.",
        "districts": districts,
    }
    with open(os.path.join(OUT_DIR, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, indent=2)
        fh.write("\n")
    print("Wrote accounting/index.json", flush=True)
    write_support()


if __name__ == "__main__":
    import urllib.error
    main()
