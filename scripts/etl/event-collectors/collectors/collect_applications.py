"""Collect IDWR New Water Right Applications."""
from __future__ import annotations

import re
import sys
from datetime import datetime
from html import unescape
from urllib import request
from urllib.parse import urlencode

BASE_URL = "https://research.idwr.idaho.gov/apps/waterrights/wrapplicationresults/"
USER_AGENT = "idwr-application-collector/1.0"


def _clean(s: str) -> str:
    return re.sub(r"\s+", " ", unescape(s)).strip()


def _parse_date(s: str) -> str:
    s = s.strip()
    if not s:
        return ""
    for fmt in ("%m/%d/%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(s, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return ""


def _tds(row_html: str) -> list[str]:
    return re.findall(r"<td[^>]*>(.*?)</td>", row_html, flags=re.IGNORECASE | re.DOTALL)


def parse_applications(html: str, first_seen: str) -> list[dict]:
    out = []
    try:
        rows = re.findall(r"<tr[^>]*>(.*?)</tr>", html, flags=re.IGNORECASE | re.DOTALL)
    except Exception:
        return []
    for row in rows:
        try:
            if "<th" in row.lower():
                continue
            cells = _tds(row)
            if len(cells) < 13:
                continue
            link = re.search(r'href="([^"]+)"', cells[0], flags=re.IGNORECASE)
            href = _clean(link.group(1)) if link else ""
            if not href:
                continue
            basin = _clean(cells[1])
            seq = _clean(cells[2])
            suffix = _clean(cells[3])
            app_type = _clean(cells[4])
            status = _clean(cells[5])
            priority = _clean(cells[6])
            rate = _clean(cells[7])
            source = _clean(cells[8])
            use = _clean(cells[9])
            owner = _clean(cells[10])
            protest = _clean(cells[11])
            listing = _clean(cells[12])
            if not basin or not seq:
                continue
            suffix_stripped = suffix.strip()
            rec_id = f"{basin}-{seq}" + (suffix_stripped if suffix_stripped else "")
            date = _parse_date(priority)
            if not date:
                continue
            summary = (f"{app_type} application for {use} ({source}) owned by {owner}.").strip()
            if len(summary) > 280:
                summary = summary[:277].rstrip() + "..."
            row = {
                "id": f"idwr-application-{basin}-{seq}{suffix_stripped}",
                "type": "new_application",
                "record_id": rec_id,
                "record_kind": "application",
                "basin": basin,
                "filed": date,
                "status": status,
                "summary": summary,
                "source_url": href,
                "first_seen": first_seen,
            }
            protest_day = _parse_date(protest)
            if protest_day:
                row["protest"] = protest_day
            out.append(row)
        except Exception:
            continue
    return out


def fetch_applications(first_seen: str) -> list[dict]:
    req = request.Request(BASE_URL, headers={"User-Agent": USER_AGENT})
    with request.urlopen(req, timeout=60) as resp:
        html = resp.read().decode("utf-8", errors="replace")
    fields = {}
    for name in ("__VIEWSTATE", "__VIEWSTATEGENERATOR", "__EVENTVALIDATION"):
        m = re.search(rf'name="{name}"[^>]*value="([^"]*)"', html, flags=re.IGNORECASE)
        if not m:
            m = re.search(rf'value="([^"]*)"[^>]*name="{name}"', html, flags=re.IGNORECASE)
        fields[name] = unescape(m.group(1)) if m else ""
    data = dict(fields)
    data["Button1"] = "Button"
    post_req = request.Request(
        BASE_URL,
        data=urlencode(data).encode("utf-8"),
        headers={
            "User-Agent": USER_AGENT,
            "Content-Type": "application/x-www-form-urlencoded",
        },
        method="POST",
    )
    with request.urlopen(post_req, timeout=60) as resp:
        body = resp.read().decode("utf-8", errors="replace")
    return parse_applications(body, first_seen)


if __name__ == "__main__":
    import json

    records = fetch_applications(__import__("datetime").datetime.utcnow().strftime("%Y-%m-%d"))
    out = sys.argv[1] if len(sys.argv) > 1 else None
    fh = open(out, "w") if out else sys.stdout
    try:
        for r in records:
            fh.write(json.dumps(r) + "\n")
    finally:
        if out:
            fh.close()
