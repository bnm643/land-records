"""Shared helpers: polite cached HTTP, pdftotext, schema, status logic.

Standard library only (plus the poppler 'pdftotext' binary). No inference, no API keys.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "cache"
SEEDS = ROOT / "seeds"
MANUAL = ROOT / "manual_inputs"
DATA = ROOT / "data"

UA = "trust-land-lease-refresh/1.0 (open public-records dataset; github.com/bnm643/land-records)"
MIN_DELAY = 0.4  # seconds between live requests to the same process (polite)

OFFLINE = False  # set by --offline: never touch the network, use cache/seeds only
_last_request = 0.0

# Unified output schema. Required columns first, extras after.
COLUMNS = [
    "state", "county", "lease_id", "plss_legal", "township", "range", "section", "aliquot",
    "acres_total", "acres_grazing", "acres_ag", "aums", "expiration_date", "auction_date",
    "min_bid_or_rental", "improvement_buyout", "status", "source_url", "fetched_at_utc",
    # extras
    "meridian", "expiration_year", "bid_deadline", "aus", "land_use", "geometry_source",
    "geometry_precision", "notes",
]

NUMERIC = {"acres_total", "acres_grazing", "acres_ag", "aums", "min_bid_or_rental",
           "improvement_buyout", "aus"}


class FetchError(Exception):
    def __init__(self, url, status, msg=""):
        super().__init__(f"{url} -> {status} {msg}")
        self.url, self.status = url, status


class Blocked(FetchError):
    """A bot challenge / 403. We do not try to spoof our way past these."""


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def today() -> date:
    override = os.environ.get("TRUST_LEASES_TODAY")  # tests / reproducible runs
    return date.fromisoformat(override) if override else date.today()


def _ck(url: str, data: bytes | None) -> Path:
    h = hashlib.sha1(url.encode() + (data or b"")).hexdigest()[:20]
    return CACHE / "http" / h


def fetch(url: str, *, ttl_hours: float = 20, data: dict | None = None,
          warnings: list | None = None, accept: str = "*/*") -> bytes:
    """GET (or POST form when data is given) with an on-disk cache.

    Fresh cache -> returned without a request. On network failure a stale cache is used
    (with a warning). A 403 / Cloudflare challenge raises Blocked.
    """
    global _last_request
    body = urllib.parse.urlencode(data).encode() if data else None
    base = _ck(url, body)
    meta_p, bin_p = base.with_suffix(".json"), base.with_suffix(".bin")
    cached = bin_p.exists() and meta_p.exists()
    if cached:
        age_h = (time.time() - meta_p.stat().st_mtime) / 3600
        if OFFLINE or age_h <= ttl_hours:
            return bin_p.read_bytes()
    if OFFLINE:
        raise FetchError(url, "offline", "no cache")
    wait = MIN_DELAY - (time.time() - _last_request)
    if wait > 0:
        time.sleep(wait)
    last = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, data=body, headers={"User-Agent": UA, "Accept": accept})
            _last_request = time.time()
            with urllib.request.urlopen(req, timeout=60) as resp:
                blob = resp.read()
            if blob[:400].lower().find(b"just a moment") >= 0:
                raise Blocked(url, 403, "bot challenge")
            base.parent.mkdir(parents=True, exist_ok=True)
            bin_p.write_bytes(blob)
            meta_p.write_text(json.dumps({"url": url, "fetched_at_utc": utcnow_iso()}))
            return blob
        except urllib.error.HTTPError as e:
            last = FetchError(url, e.code, str(e.reason))
            if e.code in (401, 403):
                last = Blocked(url, e.code, "forbidden / challenge")
                break
            if e.code in (404, 410):
                break
        except Blocked as e:
            last = e
            break
        except Exception as e:  # timeouts, resets
            last = FetchError(url, "net", repr(e))
        time.sleep(1.5 * (attempt + 1))
    if cached and not isinstance(last, Blocked):
        if warnings is not None:
            warnings.append(f"stale cache used for {url}: {last}")
        return bin_p.read_bytes()
    raise last


def fetch_text(url: str, **kw) -> str:
    return fetch(url, **kw).decode("utf-8", "replace")


def fetch_json(url: str, **kw):
    return json.loads(fetch(url, **kw).decode("utf-8", "replace"))


def pdf_to_text(blob: bytes) -> str:
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "x.pdf"
        p.write_bytes(blob)
        out = subprocess.run(["pdftotext", "-layout", str(p), "-"], capture_output=True, check=True)
    return out.stdout.decode("utf-8", "replace")


def strip_tags(s: str) -> str:
    import html
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def num(s) -> float | None:
    if s is None:
        return None
    s = str(s).replace("$", "").replace(",", "").strip()
    try:
        return float(s)
    except ValueError:
        return None


def blank_row(state: str, source_url: str, fetched_at: str) -> dict:
    r = {c: "" for c in COLUMNS}
    r.update(state=state, source_url=source_url, fetched_at_utc=fetched_at)
    return r


def compute_status(row: dict, ref: date | None = None) -> str:
    """open_for_bid | upcoming_auction | auctioned | expiring | past, relative to ref (default: today).

    auctioned = the sale date has passed but the current lease term has not yet ended."""
    ref = ref or today()

    def d(k):
        v = row.get(k)
        try:
            return date.fromisoformat(v) if v else None
        except ValueError:
            return None

    bid, auc, exp = d("bid_deadline"), d("auction_date"), d("expiration_date")
    if bid and bid >= ref:
        return "open_for_bid"
    if auc and auc >= ref:
        return "upcoming_auction"
    if exp and exp >= ref:
        return "auctioned" if auc else "expiring"
    ey = row.get("expiration_year")
    if not exp and ey and str(ey).isdigit() and int(ey) >= ref.year:
        return "expiring"
    return "past"


def fmt_num(v):
    if v == "" or v is None:
        return ""
    if isinstance(v, float):
        return ("%.2f" % v).rstrip("0").rstrip(".")
    return v
