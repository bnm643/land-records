"""Shared helpers for IDWR event collectors. Stdlib only."""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone, timedelta
from typing import Any
from urllib.parse import urljoin, unquote

TYPES = {
    "transfer_application",
    "new_application",
    "permit_issued",
    "license_issued",
    "change_of_ownership",
    "legal_notice",
    "other",
}
RECORD_KINDS = {"right", "application"}
UA = "Land-Records-ETL (public notices collector; contact via land-records.pages.dev)"
TODAY = datetime.now(timezone(timedelta(hours=-7))).date().isoformat()  # America/Boise


def iso_date(value: Any) -> str | None:
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        n = float(value)
        if n > 1e11:  # epoch milliseconds
            return datetime.fromtimestamp(n / 1000, tz=timezone(timedelta(hours=-7))).date().isoformat()
        if n > 1e9:  # epoch seconds
            return datetime.fromtimestamp(n, tz=timezone(timedelta(hours=-7))).date().isoformat()
        if 20000 < n < 80000:  # Excel serial
            return (datetime(1899, 12, 30) + timedelta(days=n)).date().isoformat()
    s = str(value).strip()
    if not s:
        return None
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4})", s)
    if m:
        mo, d, y = map(int, m.groups())
        return f"{y:04d}-{mo:02d}-{d:02d}"
    m = re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", s)
    if m:
        return s
    m = re.fullmatch(r"(\d{4})(\d{2})(\d{2})", s)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
    return None


def basin_of(record_id: str) -> str:
    m = re.match(r"(\d+)", str(record_id).strip())
    return m.group(1) if m else ""


def clean_url(url: str) -> str:
    url = unquote(str(url).replace("&amp;", "&")).strip()
    return url


def validate_event(ev: dict, first_seen: str | None = None) -> dict | None:
    if not isinstance(ev, dict):
        return None
    out = dict(ev)
    if first_seen and "first_seen" not in out:
        out["first_seen"] = first_seen
    if "example" in out and out["example"] is not True:
        out.pop("example", None)
    if out.get("example") is True:
        return None  # real collectors must not emit fixture rows
    required = ["id", "type", "record_id", "record_kind", "basin", "filed", "status", "summary", "source_url", "first_seen"]
    if any(k not in out or out[k] in (None, "") for k in required):
        return None
    if out["type"] not in TYPES or out["record_kind"] not in RECORD_KINDS:
        return None
    if not iso_date(out["filed"]) or not iso_date(out["first_seen"]):
        return None
    out["filed"] = iso_date(out["filed"])
    out["first_seen"] = iso_date(out["first_seen"])
    src = clean_url(out["source_url"])
    if not (src.startswith("http://") or src.startswith("https://")):
        return None
    out["source_url"] = src
    out["basin"] = str(out["basin"])
    out["record_id"] = str(out["record_id"]).strip()
    out["id"] = str(out["id"]).strip()
    out["summary"] = str(out["summary"]).strip()[:280]
    if "lat" in out or "lon" in out:
        if out.get("lat") is None or out.get("lon") is None:
            out.pop("lat", None)
            out.pop("lon", None)
    return out


def write_jsonl(path, events) -> int:
    from pathlib import Path
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    n = 0
    with p.open("w", encoding="utf-8") as fh:
        for ev in events:
            ok = validate_event(ev)
            if not ok:
                continue
            fh.write(json.dumps(ok, ensure_ascii=False) + "\n")
            n += 1
    return n
