"""Collector for IDWR public water-right transfer notices."""
import io
import json
import re
import sys
import zipfile
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

URL = "https://research.idwr.idaho.gov/apps/waterrights/querynewtransfers/Home/DownloadExcel"
TRANSFER_DOCS_URL = "https://research.idwr.idaho.gov/apps/shared/LfRelatedDocs/Home/SearchTransferGet?TransferNumber="
UA = "Land-Records-ETL (public notices collector; contact via land-records.pages.dev)"


def transfer_docs_url(url, app_id=""):
    """Return the live IDWR related-documents URL for a transfer application.

    The IDWR spreadsheet still carries the retired ExtSearch/RelatedDocs.asp link,
    which now redirects to a page that always says "No Results Found". The working
    search is the LfRelatedDocs SearchTransferGet endpoint.
    """
    url = (url or "").replace("&amp;", "&").strip()
    match = re.search(r"[?&]TransferNumber=(\d+)", url, re.I)
    number = match.group(1) if match else (str(app_id).strip() if str(app_id).strip().isdigit() else "")
    if number and (match or not url):
        return TRANSFER_DOCS_URL + number
    return url


def _local(tag):
    return tag.rsplit("}", 1)[-1]


def _read_shared(blob):
    out = []
    try:
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            if "xl/sharedStrings.xml" not in z.namelist():
                return out
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
        for si in root.iter():
            if _local(si.tag) != "si":
                continue
            out.append("".join(t.text or "" for t in si.iter() if _local(t.tag) == "t"))
    except Exception:
        return []
    return out


def _sheet_bytes(blob):
    try:
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            names = [n for n in z.namelist()
                      if re.fullmatch(r"xl/worksheets/[^/]+\.xml", n)]
            if not names:
                return None
            def key(n):
                m = re.search(r"(\d+)(?=\.xml$)", n)
                return (int(m.group(1)) if m else 0, n)
            names.sort(key=key)
            return z.read(names[0])
    except Exception:
        return None


def _cell_text(c, shared):
    t = c.get("t")
    if t == "inlineStr":
        return "".join(tt.text or "" for tt in c.iter() if _local(tt.tag) == "t").strip()
    v = None
    is_text = None
    for child in c:
        name = _local(child.tag)
        if name == "v":
            v = child.text
        elif name == "is":
            is_text = "".join(tt.text or "" for tt in child.iter() if _local(tt.tag) == "t")
    if is_text is not None:
        return is_text.strip()
    if t == "s":
        try:
            idx = int(v)
            if 0 <= idx < len(shared):
                return shared[idx].strip()
        except Exception:
            return ""
        return ""
    return (v or "").strip()


def _col_letter(ref):
    m = re.match(r"([A-Za-z]+)", ref or "")
    return m.group(1).upper() if m else ""


def _parse_xlsx(blob):
    data = _sheet_bytes(blob)
    if not data:
        return []
    try:
        root = ET.fromstring(data)
    except Exception:
        return []
    shared = _read_shared(blob)
    rows = []
    for row in root.iter():
        if _local(row.tag) != "row":
            continue
        cells = {}
        for c in row:
            if _local(c.tag) != "c":
                continue
            letter = _col_letter(c.get("r"))
            if not letter:
                continue
            cells[letter] = _cell_text(c, shared)
        if cells:
            rows.append(cells)
    return rows


_RIGHT = re.compile(r"\d{1,3}-[A-Za-z0-9]+")


def _rights(text):
    found = []
    seen = set()
    for token in _RIGHT.findall(text or ""):
        if token in seen:
            continue
        seen.add(token)
        found.append(token)
    return found


def _number(text):
    text = (text or "").strip().replace(",", "")
    if not text:
        return None
    try:
        value = float(text)
    except ValueError:
        return None
    if value != value or value in (float("inf"), float("-inf")) or abs(value) > 1e9:
        return None
    if value.is_integer():
        return int(value)
    return value


def _round5(value):
    return round(float(value) * 1e5) / 1e5


def _parse_date(s):
    s = (s or "").strip()
    if not s:
        return None
    if re.fullmatch(r"\d+(\.\d+)?", s):
        try:
            serial = float(s)
            return (date(1899, 12, 30) + timedelta(days=int(serial))).isoformat()
        except Exception:
            return None
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%m-%d-%Y", "%Y/%m/%d",
                "%Y-%m-%d %H:%M:%S", "%m/%d/%Y %H:%M:%S"):
        try:
            return datetime.strptime(s, fmt).date().isoformat()
        except Exception:
            pass
    return None


def parse_transfers(blob: bytes, first_seen: str) -> list[dict]:
    out = []
    try:
        if not blob:
            return []
        rows = _parse_xlsx(blob)
        if not rows:
            return []
        columns = {}
        for letter, name in rows[0].items():
            name = (name or "").strip()
            if name and name not in columns:
                columns[name] = letter
        if "ApplicationId" not in columns:
            return []
        for row in rows[1:]:
            try:
                def val(colname):
                    letter = columns.get(colname)
                    return (row.get(letter) or "").strip() if letter else ""
                app_id = val("ApplicationId")
                url = val("ApplicationIdUrl")
                applicant = val("TransferApplicant")
                current = val("CurrentWaterRightNumbers")
                proposed = val("ProposedWaterRightNumbers")
                filed_raw = val("ReceivedDate")
                deadline_raw = val("ProtestDeadline")
                status_raw = val("Status") or val("ApplicationStatus") or val("TransferStatus")
                if not app_id or not applicant or not current or not filed_raw:
                    continue
                filed = _parse_date(filed_raw)
                if not filed:
                    continue
                current_rights = _rights(current)
                if not current_rights:
                    continue
                m = re.match(r"(\d+)", current_rights[0])
                if not m:
                    continue
                basin = m.group(1)
                protest = _parse_date(deadline_raw) if deadline_raw else None
                if status_raw:
                    status = status_raw[:80]
                elif protest:
                    status = "Protest deadline " + protest
                else:
                    status = "Pending"
                summary = applicant + " applied for a water right transfer; current water rights: " + current + "."
                if len(summary) > 280:
                    summary = summary[:277].rstrip() + "..."
                url = transfer_docs_url(url, app_id)
                if not url:
                    continue
                record = {
                    "id": "idwr-transfer-" + app_id,
                    "type": "transfer_application",
                    "record_id": app_id,
                    "record_kind": "application",
                    "basin": basin,
                    "filed": filed,
                    "status": status,
                    "summary": summary,
                    "source_url": url,
                    "first_seen": first_seen,
                    "applicant": applicant,
                    "current_rights": current_rights,
                    "docs_url": url,
                }
                proposed_rights = _rights(proposed)
                if proposed_rights:
                    record["proposed_rights"] = proposed_rights
                if protest:
                    record["protest"] = protest
                for key, column in (("cfs", "TotalRateCfs"), ("acre_feet", "TotalVolumeAf"), ("acres", "TotalAcres")):
                    number = _number(val(column))
                    if number is not None:
                        record[key] = number
                out.append(record)
            except Exception:
                continue
    except Exception:
        return []
    return out


def _load_index(cache, links_dir: Path, prefix: str, basin: str):
    key = (prefix, basin)
    if key not in cache:
        path = links_dir / f"{prefix}{basin}.json"
        loaded = {}
        if path.is_file():
            try:
                loaded = json.loads(path.read_text(encoding="utf-8"))
            except Exception:
                loaded = {}
        cache[key] = loaded if isinstance(loaded, dict) else {}
    return cache[key]


def _index_points(index, wr: str):
    rows = index.get(wr)
    if rows is None:
        rows = index.get(wr.replace(" ", ""))
    if not isinstance(rows, list):
        return []
    out = []
    for row in rows:
        if not isinstance(row, (list, tuple)) or len(row) < 2:
            continue
        try:
            lon = float(row[0])
            lat = float(row[1])
        except (TypeError, ValueError):
            continue
        if not (-170 <= lon <= -60 and 24 <= lat <= 55):
            continue
        out.append((_round5(lon), _round5(lat)))
    return out


def attach_places(rows: list[dict], links_dir) -> list[dict]:
    """Join current right numbers to existing Idaho POD and POU index points.

    The third value on a POD row is an owner name from the index. It is not copied.
    """
    links = Path(links_dir)
    cache = {}
    out = []
    for row in rows:
        row = dict(row)
        kind = row.get("type") or row.get("kind")
        if kind not in ("transfer_application", "transfer") or row.get("places"):
            out.append(row)
            continue
        rights = row.get("current_rights") or row.get("current") or []
        if isinstance(rights, str):
            rights = _rights(rights)
        places = []
        seen = set()
        for kind_name, prefix in (("pod", "p"), ("pou", "u")):
            for wr in rights:
                if not isinstance(wr, str) or not wr.strip():
                    continue
                match = re.match(r"(\d+)", wr.strip())
                if not match:
                    continue
                basin = str(int(match.group(1)))
                for lon, lat in _index_points(_load_index(cache, links, prefix, basin), wr.strip()):
                    token = (kind_name, lon, lat)
                    if token in seen or len(places) >= 80:
                        continue
                    seen.add(token)
                    places.append({"lon": lon, "lat": lat, "kind": kind_name})
        if places:
            row["places"] = places
            if row.get("lat") is None or row.get("lon") is None:
                row["lon"] = places[0]["lon"]
                row["lat"] = places[0]["lat"]
        out.append(row)
    return out


def _default_links() -> Path:
    return Path(__file__).resolve().parents[4] / "public" / "data" / "links"


def fetch_transfers(first_seen: str) -> list[dict]:
    req = Request(URL, headers={"User-Agent": UA})
    with urlopen(req, timeout=60) as resp:
        blob = resp.read()
    rows = parse_transfers(blob, first_seen)
    links = _default_links()
    if links.is_dir():
        rows = attach_places(rows, links)
    return rows


if __name__ == "__main__":
    records = fetch_transfers(datetime.utcnow().date().isoformat())
    if len(sys.argv) > 1:
        with open(sys.argv[1], "w", encoding="utf-8") as f:
            for r in records:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    else:
        for r in records:
            print(json.dumps(r, ensure_ascii=False))
