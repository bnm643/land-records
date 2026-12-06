"""Collector for IDWR public water-right transfer notices."""
import io
import json
import re
import sys
import zipfile
from datetime import date, datetime, timedelta
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

URL = "https://research.idwr.idaho.gov/apps/waterrights/querynewtransfers/Home/DownloadExcel"
UA = "Land-Records-ETL (public notices collector; contact via land-records.pages.dev)"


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
                filed_raw = val("ReceivedDate")
                deadline_raw = val("ProtestDeadline")
                if not app_id or not applicant or not current or not filed_raw:
                    continue
                filed = _parse_date(filed_raw)
                if not filed:
                    continue
                m = re.match(r"(\d+)", current.split(",", 1)[0].strip())
                if not m:
                    continue
                basin = m.group(1)
                status = "Pending"
                if deadline_raw:
                    d = _parse_date(deadline_raw)
                    if d:
                        status = "Protest deadline " + d
                summary = applicant + " applied for a water right transfer; current water rights: " + current + "."
                if len(summary) > 280:
                    summary = summary[:277].rstrip() + "..."
                url = url.replace("&amp;", "&").strip()
                if not url:
                    continue
                out.append({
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
                })
            except Exception:
                continue
    except Exception:
        return []
    return out


def fetch_transfers(first_seen: str) -> list[dict]:
    req = Request(URL, headers={"User-Agent": UA})
    with urlopen(req, timeout=60) as resp:
        blob = resp.read()
    return parse_transfers(blob, first_seen)


if __name__ == "__main__":
    records = fetch_transfers(datetime.utcnow().date().isoformat())
    if len(sys.argv) > 1:
        with open(sys.argv[1], "w", encoding="utf-8") as f:
            for r in records:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    else:
        for r in records:
            print(json.dumps(r, ensure_ascii=False))
