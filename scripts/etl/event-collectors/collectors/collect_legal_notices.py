"""Collector for IDWR public "New Water Right Applications" legal notices."""
from __future__ import annotations

import json
import re
import sys
from datetime import datetime
from html import unescape
from urllib.request import Request, urlopen
from urllib.parse import urlencode

PAGE_URL = "https://research.idwr.idaho.gov/apps/waterrights/wrapplicationresults/"
USER_AGENT = "Land-Records-ETL (public notices collector; contact via land-records.pages.dev)"


def _parse_date(value):
    s = (value or "").strip()
    if not s:
        return None
    try:
        return datetime.strptime(s, "%m/%d/%Y").strftime("%Y-%m-%d")
    except ValueError:
        return None


def parse_legal_notices(html: str, first_seen: str) -> list[dict]:
    out = []
    if not html:
        return out
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.I | re.S):
        tds = re.findall(r"<td[^>]*>(.*?)</td>", row, re.I | re.S)
        try:
            if len(tds) < 13:
                continue
            basin = unescape(re.sub(r"<[^>]+>", "", tds[1])).strip()
            sequence = unescape(re.sub(r"<[^>]+>", "", tds[2])).strip()
            suffix = unescape(re.sub(r"<[^>]+>", "", tds[3])).strip()
            status_raw = unescape(re.sub(r"<[^>]+>", "", tds[5])).strip()
            owner = unescape(re.sub(r"<[^>]+>", "", tds[10])).strip()
            protest_raw = unescape(re.sub(r"<[^>]+>", "", tds[11])).strip()
            listing_raw = unescape(re.sub(r"<[^>]+>", "", tds[12])).strip()
            if not basin or not sequence or not listing_raw:
                continue
            listing = _parse_date(listing_raw)
            if not listing:
                continue
            protest = _parse_date(protest_raw)
            rec_id = f"{basin}-{sequence}"
            if suffix:
                rec_id += suffix
            hid = re.search(r'href="([^"]+)"', tds[0], re.I)
            source_url = unescape(hid.group(1)).strip() if hid else ""
            if protest:
                status = f"Protest deadline {protest}"
            else:
                status = status_raw or "Active"
            summary = f"Published notice for application {rec_id}. Protest deadline {protest_raw or protest}."
            if owner:
                summary += f" Owner: {owner}."
            if len(summary) > 280:
                summary = summary[:277].rstrip() + "..."
            row = {
                "id": f"idwr-legal-{basin}-{sequence}{suffix}",
                "type": "legal_notice",
                "record_id": rec_id,
                "record_kind": "application",
                "basin": basin,
                "filed": listing,
                "status": status,
                "summary": summary,
                "source_url": source_url,
                "first_seen": first_seen,
            }
            if protest:
                row["protest"] = protest
            out.append(row)
        except Exception:
            continue
    return out


def fetch_legal_notices(first_seen: str) -> list[dict]:
    try:
        req = Request(PAGE_URL, headers={"User-Agent": USER_AGENT})
        html = urlopen(req, timeout=60).read().decode("utf-8", "replace")
        fields = {}
        for name in ("__VIEWSTATE", "__VIEWSTATEGENERATOR", "__EVENTVALIDATION"):
            m = re.search(rf'name="{name}"[^>]*value="([^"]*)"', html, re.I)
            fields[name] = unescape(m.group(1)) if m else ""
        fields["Button1"] = "Button"
        data = urlencode(fields).encode()
        req2 = Request(PAGE_URL, data=data, headers={"User-Agent": USER_AGENT,
                                                    "Content-Type": "application/x-www-form-urlencoded"})
        html2 = urlopen(req2, timeout=60).read().decode("utf-8", "replace")
        return parse_legal_notices(html2 or html, first_seen)
    except Exception:
        return []


if __name__ == "__main__":
    events = fetch_legal_notices(sys.argv[1] if len(sys.argv) > 1 else "1970-01-01")
    target = None
    if len(sys.argv) > 2:
        target = sys.argv[2]
    out = open(target, "w") if target else sys.stdout
    for ev in events:
        out.write(json.dumps(ev) + "\n")
    if target:
        out.close()
