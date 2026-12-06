import json
import sys
import time
import urllib.request
from datetime import datetime, timezone, timedelta

BASE_URL = "https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/AppropriationPermitPods/FeatureServer/0/query"
USER_AGENT = "Land-Records-ETL (public notices collector; contact via land-records.pages.dev)"
BOISE = timezone(timedelta(hours=-7))


def _valid_url(u):
    return isinstance(u, str) and (u.startswith("http://") or u.startswith("https://"))


def _fmt_date(ms):
    try:
        ms = int(ms)
    except (TypeError, ValueError):
        return None
    try:
        dt = datetime.fromtimestamp(ms / 1000, tz=BOISE)
    except Exception:
        return None
    return dt.strftime("%Y-%m-%d")


def _summary(owner, uses, source):
    parts = []
    if owner:
        parts.append("Owner: " + owner)
    if uses:
        parts.append("Uses: " + uses)
    if source:
        parts.append("Source: " + source)
    text = ". ".join(parts)
    if text and not text.endswith("."):
        text += "."
    return text[:280]


def parse_permits(body: str, first_seen: str) -> list[dict]:
    out = []
    try:
        data = json.loads(body)
    except Exception:
        return out
    if not isinstance(data, dict):
        return out
    features = data.get("features")
    if not isinstance(features, list):
        return out
    for feat in features:
        try:
            if not isinstance(feat, dict):
                continue
            attrs = feat.get("attributes")
            if not isinstance(attrs, dict):
                continue
            wr = attrs.get("WaterRightNumber")
            if not isinstance(wr, str) or not wr.strip():
                continue
            rec_id = wr.strip()
            filed = _fmt_date(attrs.get("PriorityDate"))
            if filed is None:
                continue
            basin = attrs.get("BasinNumber")
            basin = str(basin).strip() if basin is not None else ""
            status = attrs.get("Status")
            status = str(status).strip() if status is not None else ""
            owner = attrs.get("Owner")
            owner = str(owner).strip() if owner is not None else ""
            source = attrs.get("Source")
            source = str(source).strip() if source is not None else ""
            uses = attrs.get("Uses")
            uses = str(uses).strip() if uses is not None else ""
            report = attrs.get("WRReport")
            docs = attrs.get("WRDocs")
            if _valid_url(report):
                source_url = report.strip()
            elif _valid_url(docs):
                source_url = docs.strip()
            else:
                continue
            summary = _summary(owner, uses, source)
            out.append({
                "id": "idwr-permit-" + rec_id,
                "type": "permit_issued",
                "record_id": rec_id,
                "record_kind": "application",
                "basin": basin,
                "filed": filed,
                "status": status,
                "summary": summary,
                "source_url": source_url,
                "first_seen": first_seen,
            })
        except Exception:
            continue
    return out


def _fetch_page(offset):
    url = (BASE_URL + "?where=1%%3D1&f=json&returnGeometry=false&outFields=*"
           "&resultRecordCount=2000&resultOffset=%d") % offset
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return resp.read().decode("utf-8", "replace")


def fetch_permits(first_seen: str) -> list[dict]:
    records = []
    offset = 0
    while True:
        try:
            body = _fetch_page(offset)
        except Exception:
            break
        page = parse_permits(body, first_seen)
        records.extend(page)
        try:
            data = json.loads(body)
            exceeded = bool(data.get("exceededTransferLimit"))
            feats = data.get("features") if isinstance(data, dict) else None
            n = len(feats) if isinstance(feats, list) else 0
        except Exception:
            break
        if not exceeded or n == 0:
            break
        offset += n
        time.sleep(0.6)
    return records


if __name__ == "__main__":
    recs = fetch_permits("1970-01-01")
    target = sys.argv[1] if len(sys.argv) > 1 else None
    fh = open(target, "w") if target else sys.stdout
    try:
        for r in recs:
            fh.write(json.dumps(r) + "\n")
    finally:
        if fh is not sys.stdout:
            fh.close()
