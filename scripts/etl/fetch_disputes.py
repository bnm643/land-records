#!/usr/bin/env python3
"""Snapshot filed water-right disputes from official public tables.

Montana DNRC WRQS Cases (MapServer layer 8): open rows whose case type is
WATER COURT CASE. Compact numbers that start with WC- are omitted. The Water
Court compact list and this open flag disagree on those numbers (WC-2015-05
is closed on the court list and still open in WRQS).

Nevada Division of Water Resources: app_status RFP, published as
"READY FOR ACTION PROTESTED (pending)".

Idaho basin adjudications: current docket sheets, the rolling objections
index, and subcase status reports for SRBA, CSRBA, PRBA, CFPRBA, and BRBA.
Hearings on a water-right subcase are court dates. A filed objection, an
AT ISSUE subcase, a trial setting, a responses-due row, and a master's
report still on the status list are disputes. Partial decrees, unobjected
claims, late-claim motions, and the administrative 00- cases stay off this
list. A protest deadline stays on the Idaho notice.

Idaho Department of Water Resources: an Active administrative action is a
filed protest when the official page names a water right that matches an
IDWR point of diversion. ArcGIS Status on applications, permits, and rights
is Active, so that field is not a protest flag.

  python3 scripts/etl/fetch_disputes.py
"""

from __future__ import annotations

import json
import re
import ssl
import urllib.parse
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date
from html import unescape

MT_CASES = "https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/8/query"
MT_PODS = "https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/1/query"
NV_PODS = (
    "https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/"
    "Water_Rights_Points_of_Diversion/FeatureServer/0/query"
)
NV_POU = (
    "https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/"
    "Water_Rights_Places_of_Use/FeatureServer/0/query"
)
ID_CLAIM_PODS = (
    "https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/"
    "AdjudicationClaimPods/FeatureServer/0/query"
)
ID_REC_PODS = (
    "https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/"
    "AdjudicationRecommendationPods/FeatureServer/0/query"
)
ID_RIGHT_PODS = (
    "https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/"
    "WaterRightPods/FeatureServer/0/query"
)
ID_APP_PODS = (
    "https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/"
    "AppropriationApplicationPods/FeatureServer/0/query"
)
ID_PERMIT_PODS = (
    "https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/"
    "AppropriationPermitPods/FeatureServer/0/query"
)
ID_POINT_LAYERS = (
    ID_CLAIM_PODS,
    ID_REC_PODS,
    ID_RIGHT_PODS,
    ID_APP_PODS,
    ID_PERMIT_PODS,
)
SRBA_HOME = "https://srba.idaho.gov/SREPT.HTM"
COURT = "http://www.srba.state.id.us"
IDWR_ACTIONS = "https://idwr.idaho.gov/legal-matters/administrative-actions/"

ADJUDICATIONS = (
    {
        "id": "srba",
        "name": "Snake River Basin Adjudication",
        "docket": f"{COURT}/docket.htm",
        "objections": f"{COURT}/SOBJINX.HTM",
        "status_index": f"{COURT}/STSINX.HTM",
        "status_prefix": "STS",
    },
    {
        "id": "csrba",
        "name": "Coeur d'Alene-Spokane River Basin Adjudication",
        "docket": f"{COURT}/CSRBA_DCKT.HTM",
        "objections": f"{COURT}/COBJINX.HTM",
        "status_index": f"{COURT}/CTSINX.HTM",
        "status_prefix": "CTS",
    },
    {
        "id": "prba",
        "name": "Palouse River Basin Adjudication",
        "docket": f"{COURT}/PRBA_DCKT.HTM",
        "objections": f"{COURT}/POBJINX.HTM",
        "status_index": f"{COURT}/PTSINX.HTM",
        "status_prefix": "PTS",
    },
    {
        "id": "cfprba",
        "name": "Clark Fork-Pend Oreille River Basin Adjudication",
        "docket": f"{COURT}/FRBA_DCKT.HTM",
        "objections": f"{COURT}/FOBJINX.HTM",
        "status_index": f"{COURT}/FTSINX.HTM",
        "status_prefix": "FTS",
    },
    {
        "id": "brba",
        "name": "Bear River Basin Adjudication",
        "docket": f"{COURT}/BRBA_DCKT.HTM",
        "objections": f"{COURT}/BOBJINX.HTM",
        "status_index": f"{COURT}/BTSINX.HTM",
        "status_prefix": "BTS",
    },
)

MT_WHERE = (
    "CASE_TYPE='WATER COURT CASE' AND CASE_STATUS='OPEN' "
    "AND CASE_NUMBER NOT LIKE 'WC%'"
)
HEARING_LINE = re.compile(
    r"^(\d{1,2}/\d{1,2}/\d{4})\s+(\d{1,2}:\d{2})(?:\s+\([^)]+\))?\s+"
    r"(\d+-\d+[A-Z0-9]*)\s+(.+)$"
)
OBJECTION_LINE = re.compile(
    r"^(\d+-\d+[A-Z0-9]*)\s+(\d{1,2}/\d{1,2}/\d{4})\s+(.+)$"
)
FILED_OBJECTION = re.compile(
    r"^(\d+-\d+[A-Z0-9]*)\s+(\d{1,2}/\d{1,2}/\d{4})\s+OBJ\b",
    re.I,
)
STATUS_LINE = re.compile(r"^(\d{2}-\d+[A-Z0-9]*)\s+(.*)$")
WATER_RIGHT = re.compile(r"^\d+-\d+[A-Z0-9]*$")
WATER_RIGHT_IN_TEXT = re.compile(r"\b(\d{2}-\d{3,6}[A-Z]{0,3})\b")
ROA_CODE = re.compile(r"\s+Y\d{4,}\b")
OPEN_COURT_STATUSES = (
    "AT ISSUE",
    "TRIAL SET",
    "M/R/R FILED",
    "STAYED",
)
OPEN_OBJECTION_STATUSES = (
    "RESPONSES DUE",
    "RESPONSE DUE",
)
KNOWN_STATUSES = OPEN_COURT_STATUSES + OPEN_OBJECTION_STATUSES + (
    "DECREED DISALLOWED",
    "UNCLAIMED DISALLOWED",
    "PD UNDELIVERED",
    "PD ISSUED",
    "CLAIM WITHDRAWN",
    "WAITING DIR'S RPT",
    "OBJECTION DUE",
    "CLOSED",
    "WITHDRAWN",
    "DISMISSED",
)


def fetch_json(url: str, params: dict | None = None, data: dict | None = None) -> dict:
    if data is not None:
        body = urllib.parse.urlencode(data).encode()
        req = urllib.request.Request(url, data=body)
    else:
        req = urllib.request.Request(url + "?" + urllib.parse.urlencode(params or {}))
    with urllib.request.urlopen(req, timeout=90) as response:
        payload = json.load(response)
    if isinstance(payload, dict) and payload.get("error"):
        raise RuntimeError(f"{url} {payload['error']}")
    return payload


def fetch_text(url: str) -> str:
    context = ssl._create_unverified_context()
    req = urllib.request.Request(url, headers={"User-Agent": "LandRecords-ETL/1.0"})
    with urllib.request.urlopen(req, timeout=40, context=context) as response:
        return response.read().decode("utf-8", "replace")


def pages(url: str, where: str, fields: str, count: int = 2000) -> list[dict]:
    rows: list[dict] = []
    offset = 0
    while True:
        payload = fetch_json(url, {
            "where": where,
            "outFields": fields,
            "returnGeometry": "false",
            "resultOffset": str(offset),
            "resultRecordCount": str(count),
            "f": "json",
        })
        batch = payload.get("features") or []
        for feature in batch:
            rows.append(feature.get("attributes") or {})
        if not batch:
            break
        offset += len(batch)
        if not payload.get("exceededTransferLimit") and len(batch) < count:
            break
    return rows


def clean(value) -> str:
    return " ".join(str(value or "").split())


def https_url(value) -> str:
    text = clean(value)
    if text.lower().startswith("https://") or text.lower().startswith("http://"):
        return text
    return ""


def round_coord(value: float) -> float:
    return round(float(value), 5)


def plain_lines(html: str) -> list[str]:
    text = re.sub(r"<[^>]+>", "\n", html)
    lines = [" ".join(unescape(line).split()) for line in text.splitlines()]
    return [line for line in lines if line]


def water_right(value: str) -> str:
    text = clean(value).upper()
    return text if WATER_RIGHT.match(text) and not text.startswith("00-") else ""


def parse_docket(html: str) -> tuple[list[dict], list[dict]]:
    """Hearings and filed objections from a current adjudication docket sheet."""
    lines = plain_lines(html)
    hearings: list[dict] = []
    objections: list[dict] = []
    section = ""
    pending: dict | None = None

    def close() -> None:
        nonlocal pending
        if not pending:
            return
        if section == "hearings":
            hearings.append(pending)
        elif section == "objections":
            objections.append(pending)
        pending = None

    for line in lines:
        upper = line.upper()
        if "REGISTER OF ACTION LIST SHOWING ALL UPCOMING HEARINGS" in upper:
            close()
            section = "hearings"
            continue
        if "REGISTER OF ACTION LIST SHOWING ALL OBJECTIONS AND RESPONSES" in upper:
            close()
            section = "objections"
            continue
        if upper.startswith("REGISTER OF ACTION LIST"):
            close()
            section = ""
            continue
        if section == "hearings":
            match = HEARING_LINE.match(line)
            if match:
                close()
                subcase = water_right(match.group(3))
                if not subcase:
                    continue
                pending = {
                    "wr": subcase,
                    "date": iso_date(match.group(1)),
                    "detail": ROA_CODE.sub("", match.group(4)).strip(" ."),
                }
                continue
            if pending and not line.startswith("HEARD BY") and "PAGE:" not in line and "DOCKET SHEET" not in upper:
                extra = ROA_CODE.sub("", line).strip(" .")
                if extra:
                    pending["detail"] = f"{pending['detail']} {extra}"
        elif section == "objections":
            if "NOTHING TO REPORT" in upper:
                close()
                continue
            match = OBJECTION_LINE.match(line)
            wr = water_right(match.group(1)) if match else ""
            if match and wr:
                close()
                objections.append({
                    "wr": wr,
                    "date": iso_date(match.group(2)),
                    "detail": "Objection or response filed.",
                })
    close()
    return dedupe_rows(hearings), dedupe_rows(objections)


def parse_objection_index(html: str) -> list[dict]:
    """Filed objections from the rolling 30-day index. Party names stay off the row."""
    rows: list[dict] = []
    for line in plain_lines(html):
        match = FILED_OBJECTION.match(line)
        wr = water_right(match.group(1)) if match else ""
        if match and wr:
            rows.append({
                "wr": wr,
                "date": iso_date(match.group(2)),
                "detail": "Objection filed.",
            })
    return dedupe_rows(rows)


def status_from_rest(rest: str) -> str:
    text = clean(rest).upper()
    for status in sorted(KNOWN_STATUSES, key=len, reverse=True):
        if text.endswith(status):
            return status
    return ""


def parse_status_report(html: str) -> list[dict]:
    """Open contested subcases from a status report. Claimant names stay off the row."""
    rows: list[dict] = []
    for line in plain_lines(html):
        match = STATUS_LINE.match(line)
        wr = water_right(match.group(1)) if match else ""
        if not match or not wr:
            continue
        status = status_from_rest(match.group(2))
        if status in OPEN_OBJECTION_STATUSES:
            rows.append({
                "wr": wr,
                "kind": "filed-objection",
                "status": status,
                "detail": f"Subcase status {status}.",
            })
        elif status in OPEN_COURT_STATUSES:
            rows.append({
                "wr": wr,
                "kind": "court-case",
                "status": status,
                "detail": f"Subcase status {status}.",
            })
    return rows


def parse_admin_actions(html: str) -> list[dict]:
    """Active IDWR administrative actions that name water-right numbers."""
    rows: list[dict] = []
    for row_html in re.findall(r"<tr[^>]*>(.*?)</tr>", html, flags=re.I | re.S):
        cells = [
            clean(unescape(re.sub(r"<[^>]+>", " ", cell)))
            for cell in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row_html, flags=re.I | re.S)
        ]
        hrefs = re.findall(r'href="([^"]+)"', row_html, flags=re.I)
        if len(cells) < 3 or cells[0].lower() != "active":
            continue
        rights = []
        for match in WATER_RIGHT_IN_TEXT.finditer(cells[2].upper()):
            wr = water_right(match.group(1))
            if wr and wr not in rights:
                rights.append(wr)
        if not rights:
            continue
        url = https_url(hrefs[0] if hrefs else "")
        docket = cells[1] if cells[1] and cells[1].upper() != "N/A" else ""
        for wr in rights:
            rows.append({
                "wr": wr,
                "caseNumber": docket or wr,
                "url": url,
                "detail": "IDWR lists this water right in an active contested administrative case.",
            })
    return rows


def iso_date(value: str) -> str:
    month, day, year = value.split("/")
    return f"{year}-{int(month):02d}-{int(day):02d}"


def dedupe_rows(rows: list[dict]) -> list[dict]:
    grouped: dict[str, dict] = {}
    for row in rows:
        current = grouped.get(row["wr"])
        if not current:
            grouped[row["wr"]] = dict(row)
            continue
        if row["detail"].lower() not in current["detail"].lower():
            current["detail"] = f"{current['detail']}. {row['detail']}"
        if row.get("date") and current.get("date") and row["date"] < current["date"]:
            current["date"] = row["date"]
        elif row.get("date") and not current.get("date"):
            current["date"] = row["date"]
    return [grouped[key] for key in sorted(grouped)]


def point_features(url: str, where: str, fields: str) -> list[dict]:
    features: list[dict] = []
    offset = 0
    while True:
        payload = fetch_json(url, {
            "where": where,
            "outFields": fields,
            "returnGeometry": "true",
            "outSR": "4326",
            "resultOffset": str(offset),
            "resultRecordCount": "2000",
            "f": "geojson",
        })
        batch = payload.get("features") or []
        features.extend(batch)
        if not batch or len(batch) < 2000:
            break
        offset += len(batch)
    return features


def mt_points(numbers: list[str]) -> list[dict]:
    found: list[dict] = []
    chunk = 40
    for start in range(0, len(numbers), chunk):
        group = numbers[start:start + chunk]
        quoted = ",".join("'" + item.replace("'", "''") + "'" for item in group)
        payload = fetch_json(MT_PODS, data={
            "where": f"WR_NUMBER IN ({quoted})",
            "outFields": "WR_NUMBER,URL_SCAN",
            "returnGeometry": "true",
            "outSR": "4326",
            "f": "geojson",
        })
        found.extend(payload.get("features") or [])
        print(f"  montana points {min(start + chunk, len(numbers))}/{len(numbers)}", flush=True)
    return found


def idaho_points(numbers: list[str]) -> dict[str, list[tuple[float, float]]]:
    """Official IDWR points for each water right. Later layers fill unmatched rights."""
    remaining = {clean(item) for item in numbers if clean(item)}
    found: dict[str, list[tuple[float, float]]] = defaultdict(list)
    seen: set[tuple[str, float, float]] = set()
    for url in ID_POINT_LAYERS:
        todo = sorted(remaining)
        hit: set[str] = set()
        for start in range(0, len(todo), 40):
            group = todo[start:start + 40]
            quoted = ",".join("'" + item.replace("'", "''") + "'" for item in group)
            payload = fetch_json(url, {
                "where": f"WaterRightNumber IN ({quoted})",
                "outFields": "WaterRightNumber",
                "returnGeometry": "true",
                "outSR": "4326",
                "f": "geojson",
            })
            for feature in payload.get("features") or []:
                wr = clean((feature.get("properties") or {}).get("WaterRightNumber"))
                spot = as_point(feature)
                if wr not in remaining or not spot:
                    continue
                key = (wr, spot[0], spot[1])
                if key in seen:
                    continue
                seen.add(key)
                found[wr].append(spot)
                hit.add(wr)
        remaining -= hit
        if not remaining:
            break
        print(f"  idaho unmatched after layer {len(remaining)}", flush=True)
    return found


def as_point(feature: dict) -> tuple[float, float] | None:
    geometry = feature.get("geometry") or {}
    if geometry.get("type") != "Point":
        return None
    coords = geometry.get("coordinates") or []
    if len(coords) < 2:
        return None
    lon, lat = float(coords[0]), float(coords[1])
    if not (-130 < lon < -100 and 30 < lat < 50):
        return None
    return round_coord(lon), round_coord(lat)


def status_pages(index_url: str, prefix: str) -> list[str]:
    html = fetch_text(index_url)
    names = sorted(set(re.findall(rf"{prefix}\d+\.HTM", html, flags=re.I)))
    return [f"{COURT}/{name}" for name in names]


def collect_idaho() -> tuple[list[dict], list[dict], list[dict]]:
    records: list[dict] = []
    sources: list[dict] = []
    seen: set[tuple[str, str, str]] = set()

    def add(record: dict) -> None:
        key = (record["wr"], record["kind"], record["source"])
        if key in seen:
            return
        seen.add(key)
        records.append(record)

    for basin in ADJUDICATIONS:
        print(f"Idaho {basin['name']} docket", flush=True)
        hearings, objections = parse_docket(fetch_text(basin["docket"]))
        print(f"  hearings {len(hearings)} filed objections {len(objections)}", flush=True)
        sources.append({
            "id": f"id-{basin['id']}-docket",
            "title": f"{basin['name']} docket sheet",
            "url": basin["docket"],
            "note": "Upcoming hearings and objections filed in the current docket month. Partial decrees are omitted.",
        })
        for row in hearings:
            add({
                "state": "ID",
                "wr": row["wr"],
                "kind": "court-case",
                "caseNumber": row["wr"],
                "url": basin["docket"] + "#IWT055",
                "source": f"{basin['name']} docket sheet",
                "detail": f"Hearing {row['date']}. {row['detail']}.",
            })
        for row in objections:
            add({
                "state": "ID",
                "wr": row["wr"],
                "kind": "filed-objection",
                "caseNumber": row["wr"],
                "url": basin["docket"] + "#IWT040",
                "source": f"{basin['name']} docket sheet",
                "detail": f"Objection or response filed {row['date']}.",
            })

        print(f"Idaho {basin['name']} objections index", flush=True)
        filed = parse_objection_index(fetch_text(basin["objections"]))
        print(f"  filed objections {len(filed)}", flush=True)
        sources.append({
            "id": f"id-{basin['id']}-objections",
            "title": f"{basin['name']} objections and responses",
            "url": basin["objections"],
            "note": "Objections filed in the rolling 30-day register. Party names and addresses are omitted.",
        })
        for row in filed:
            add({
                "state": "ID",
                "wr": row["wr"],
                "kind": "filed-objection",
                "caseNumber": row["wr"],
                "url": basin["objections"],
                "source": f"{basin['name']} objections and responses",
                "detail": f"Objection filed {row['date']}.",
            })

        print(f"Idaho {basin['name']} status reports", flush=True)
        pages_for_basin = status_pages(basin["status_index"], basin["status_prefix"])
        print(f"  status pages {len(pages_for_basin)}", flush=True)
        status_rows: list[dict] = []
        if pages_for_basin:
            with ThreadPoolExecutor(max_workers=8) as pool:
                futures = {pool.submit(fetch_text, url): url for url in pages_for_basin}
                done = 0
                for future in as_completed(futures):
                    status_rows.extend(parse_status_report(future.result()))
                    done += 1
                    if done % 50 == 0 or done == len(pages_for_basin):
                        print(f"  status pages read {done}/{len(pages_for_basin)}", flush=True)
        sources.append({
            "id": f"id-{basin['id']}-status",
            "title": f"{basin['name']} subcase status reports",
            "url": basin["status_index"],
            "note": "Open AT ISSUE, trial-set, stayed, responses-due, and master's-report subcases. Objection-due rows stay on the notice as a protest window.",
        })
        print(f"  open contested rows {len(status_rows)}", flush=True)
        for row in status_rows:
            add({
                "state": "ID",
                "wr": row["wr"],
                "kind": row["kind"],
                "caseNumber": row["wr"],
                "url": basin["status_index"],
                "source": f"{basin['name']} subcase status report",
                "detail": row["detail"],
            })

    print("Idaho IDWR administrative actions", flush=True)
    actions = parse_admin_actions(fetch_text(IDWR_ACTIONS))
    print(f"  named water rights {len(actions)}", flush=True)
    sources.append({
        "id": "id-idwr-actions",
        "title": "Idaho Department of Water Resources administrative actions",
        "url": IDWR_ACTIONS,
        "note": "Active contested cases that name a water right matching an IDWR point of diversion.",
    })
    return records, sources, actions


def main() -> None:
    print("Montana cases", flush=True)
    case_rows = pages(MT_CASES, MT_WHERE, "WR_NUMBER,CASE_NUMBER,CASE_STATUS,CASE_TYPE")
    by_right: dict[str, list[str]] = defaultdict(list)
    for row in case_rows:
        wr = clean(row.get("WR_NUMBER"))
        case_number = clean(row.get("CASE_NUMBER"))
        if not wr or not case_number or case_number.upper().startswith("WC"):
            continue
        if case_number not in by_right[wr]:
            by_right[wr].append(case_number)
    print(f"  {len(case_rows)} open rows, {len(by_right)} water rights", flush=True)

    print("Montana diversion points", flush=True)
    mt_geometry = mt_points(sorted(by_right))
    docs: dict[str, str] = {}
    points: list[dict] = []
    seen_points: set[tuple] = set()
    for feature in mt_geometry:
        props = feature.get("properties") or {}
        wr = clean(props.get("WR_NUMBER"))
        if wr not in by_right:
            continue
        spot = as_point(feature)
        if not spot:
            continue
        doc = https_url(props.get("URL_SCAN"))
        if doc and wr not in docs:
            docs[wr] = doc
        key = ("MT", wr, spot[0], spot[1])
        if key in seen_points:
            continue
        seen_points.add(key)
        points.append({
            "state": "MT",
            "wr": wr,
            "kind": "court-case",
            "caseNumber": "; ".join(by_right[wr]),
            "url": doc,
            "lon": spot[0],
            "lat": spot[1],
        })

    print("Nevada protested permits", flush=True)
    nv_attrs = pages(NV_POU, "app_status='RFP'", "app,permit_record")
    nv_rights: dict[str, str] = {}
    for row in nv_attrs:
        wr = clean(row.get("app"))
        if wr:
            nv_rights.setdefault(wr, https_url(row.get("permit_record")))
    for feature in point_features(NV_PODS, "app_status='RFP'", "app,permit_record"):
        props = feature.get("properties") or {}
        wr = clean(props.get("app"))
        if not wr:
            continue
        url = https_url(props.get("permit_record")) or nv_rights.get(wr, "")
        nv_rights.setdefault(wr, url)
        if url and not nv_rights.get(wr):
            nv_rights[wr] = url
        spot = as_point(feature)
        if not spot:
            continue
        key = ("NV", wr, spot[0], spot[1])
        if key in seen_points:
            continue
        seen_points.add(key)
        points.append({
            "state": "NV",
            "wr": wr,
            "kind": "filed-protest",
            "caseNumber": "",
            "url": nv_rights.get(wr, ""),
            "lon": spot[0],
            "lat": spot[1],
        })
    print(f"  {len(nv_rights)} protested permits", flush=True)

    idaho_records, idaho_sources, admin_actions = collect_idaho()
    admin_rights = sorted({row["wr"] for row in admin_actions})
    idaho_rights = sorted({row["wr"] for row in idaho_records} | set(admin_rights))
    print("Idaho diversion points", flush=True)
    idaho_geometry = idaho_points(idaho_rights)
    print(f"  rights with points {len(idaho_geometry)}/{len(idaho_rights)}", flush=True)

    verified_admin = []
    for row in admin_actions:
        if row["wr"] not in idaho_geometry:
            continue
        verified_admin.append(row)
        idaho_records.append({
            "state": "ID",
            "wr": row["wr"],
            "kind": "filed-protest",
            "caseNumber": row["caseNumber"],
            "url": row["url"],
            "source": "Idaho Department of Water Resources administrative actions",
            "detail": row["detail"],
        })
    print(f"  verified contested water rights {len(verified_admin)}", flush=True)

    records = []
    for wr in sorted(by_right):
        for case_number in by_right[wr]:
            records.append({
                "state": "MT",
                "wr": wr,
                "kind": "court-case",
                "caseNumber": case_number,
                "url": docs.get(wr, ""),
                "source": "Montana DNRC Water Right Query System, Cases",
                "detail": "",
            })
    for wr in sorted(nv_rights):
        records.append({
            "state": "NV",
            "wr": wr,
            "kind": "filed-protest",
            "caseNumber": "",
            "url": nv_rights[wr],
            "source": "Nevada Division of Water Resources",
            "detail": "",
        })
    idaho_records.sort(key=lambda row: (row["wr"], row["kind"], row["source"]))
    for row in idaho_records:
        records.append({key: row[key] for key in ("state", "wr", "kind", "caseNumber", "url", "source", "detail")})
        for lon, lat in idaho_geometry.get(row["wr"], []):
            key = ("ID", row["wr"], row["kind"], lon, lat)
            if key in seen_points:
                continue
            seen_points.add(key)
            points.append({
                "state": "ID",
                "wr": row["wr"],
                "kind": row["kind"],
                "caseNumber": row["caseNumber"],
                "url": row["url"],
                "detail": row["detail"],
                "lon": lon,
                "lat": lat,
            })

    features = []
    for point in points:
        props = {
            "wr": point["wr"],
            "kind": point["kind"],
        }
        if point.get("caseNumber"):
            props["case"] = point["caseNumber"]
        if point.get("url"):
            props["doc"] = point["url"]
        if point.get("detail"):
            props["detail"] = point["detail"]
        features.append({
            "type": "Feature",
            "properties": props,
            "geometry": {"type": "Point", "coordinates": [point["lon"], point["lat"]]},
        })

    index = {
        "fetched": date.today().isoformat(),
        "sources": [
            {
                "id": "mt-cases",
                "title": "Montana DNRC Water Right Query System, Cases",
                "url": "https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/8",
                "note": "Open WATER COURT CASE rows. Compact case numbers that start with WC- are omitted.",
            },
            {
                "id": "nv-rfp",
                "title": "Nevada Division of Water Resources places of use and points of diversion",
                "url": "https://arcgis.water.nv.gov/arcgis/rest/services/NDWR/Water_Rights_Points_of_Diversion/FeatureServer/0",
                "note": "app_status RFP, Ready for action, protested.",
            },
            *idaho_sources,
        ],
        "records": records,
    }
    root = "public/data"
    with open(f"{root}/disputes.json", "w", encoding="utf-8") as handle:
        json.dump(index, handle, separators=(",", ":"))
        handle.write("\n")
    with open(f"{root}/disputes.geojson", "w", encoding="utf-8") as handle:
        json.dump({"type": "FeatureCollection", "features": features}, handle, separators=(",", ":"))
        handle.write("\n")
    idaho_count = sum(1 for row in records if row["state"] == "ID")
    print(f"Wrote {len(records)} records and {len(features)} points ({idaho_count} Idaho)", flush=True)
    print("SRBA home for the subcase report:", SRBA_HOME)


if __name__ == "__main__":
    main()
