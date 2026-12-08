#!/usr/bin/env python3
"""Validate activity events, dedupe them, and write per-basin logs and Atom feeds.

Collectors drop JSON Lines that match docs/events-contract.md. This script does
not fetch anything. Email delivery is not implemented.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import defaultdict
from datetime import date, datetime, timezone
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[2]
TYPES = {
    "transfer_application",
    "new_application",
    "permit_issued",
    "license_issued",
    "change_of_ownership",
    "legal_notice",
    "other",
}
KINDS = {"right", "application"}
REQUIRED = (
    "id",
    "type",
    "record_id",
    "record_kind",
    "basin",
    "filed",
    "status",
    "summary",
    "source_url",
    "first_seen",
)
SAFE_ID = set("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._-")


class EventError(ValueError):
    pass


def parse_day(value: object, field: str) -> str:
    if not isinstance(value, str) or not value:
        raise EventError(f"{field} must be an ISO date")
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError as exc:
        raise EventError(f"{field} must be an ISO date") from exc


def validate_event(raw: object, where: str) -> dict:
    if not isinstance(raw, dict):
        raise EventError(f"{where}: event must be an object")
    missing = [key for key in REQUIRED if raw.get(key) in (None, "")]
    if missing:
        raise EventError(f"{where}: missing {', '.join(missing)}")
    event = {key: raw[key] for key in REQUIRED}
    event["id"] = str(event["id"]).strip()
    event["type"] = str(event["type"]).strip()
    event["record_id"] = str(event["record_id"]).strip()
    event["record_kind"] = str(event["record_kind"]).strip()
    event["basin"] = str(event["basin"]).strip()
    event["status"] = str(event["status"]).strip()
    event["summary"] = str(event["summary"]).strip()
    event["source_url"] = str(event["source_url"]).strip()
    if event["type"] not in TYPES:
        raise EventError(f"{where}: unknown type {event['type']}")
    if event["record_kind"] not in KINDS:
        raise EventError(f"{where}: record_kind must be right or application")
    if not event["id"] or not event["record_id"] or not event["basin"] or not event["status"]:
        raise EventError(f"{where}: id, record_id, basin, and status must be non-empty")
    event["filed"] = parse_day(event["filed"], "filed")
    event["first_seen"] = parse_day(event["first_seen"], "first_seen")
    if len(event["summary"]) > 280:
        raise EventError(f"{where}: summary is longer than 280 characters")
    if not (event["source_url"].startswith("https://") or event["source_url"].startswith("http://")):
        raise EventError(f"{where}: source_url must be an http(s) URL")
    lat, lon = raw.get("lat", None), raw.get("lon", None)
    if (lat is None) != (lon is None):
        raise EventError(f"{where}: lat and lon must both be set or both be omitted")
    if lat is not None:
        if isinstance(lat, bool) or isinstance(lon, bool):
            raise EventError(f"{where}: lat and lon must be numbers")
        try:
            lat_n, lon_n = float(lat), float(lon)
        except (TypeError, ValueError) as exc:
            raise EventError(f"{where}: lat and lon must be numbers") from exc
        if not (-90 <= lat_n <= 90 and -180 <= lon_n <= 180):
            raise EventError(f"{where}: lat or lon is out of range")
        event["lat"] = lat_n
        event["lon"] = lon_n
    if "example" in raw:
        event["example"] = bool(raw["example"])
    protest = raw.get("protest")
    if protest not in (None, ""):
        event["protest"] = parse_day(protest, "protest")
    application_date = raw.get("application_date")
    if application_date not in (None, ""):
        event["application_date"] = parse_day(application_date, "application_date")
    copy_transfer_fields(raw, event, where)
    return event


def copy_transfer_fields(raw: dict, event: dict, where: str) -> None:
    """Optional transfer facts. Other event types may omit them."""
    applicant = raw.get("applicant")
    if applicant not in (None, ""):
        if not isinstance(applicant, str):
            raise EventError(f"{where}: applicant must be text")
        name = applicant.strip()
        if not name or len(name) > 200:
            raise EventError(f"{where}: applicant must be 1–200 characters")
        event["applicant"] = name
    for key in ("current_rights", "proposed_rights"):
        value = raw.get(key)
        if value in (None, "", []):
            continue
        if not isinstance(value, list) or not value or len(value) > 40:
            raise EventError(f"{where}: {key} must be a short list of water-right numbers")
        rights = []
        for item in value:
            if not isinstance(item, str) or not re.fullmatch(r"\d{1,3}-[A-Za-z0-9]+", item.strip()):
                raise EventError(f"{where}: {key} has a water-right number this build cannot keep")
            token = item.strip()
            if token not in rights:
                rights.append(token)
        if rights:
            event[key] = rights
    for key in ("cfs", "acre_feet", "acres"):
        value = raw.get(key)
        if value in (None, ""):
            continue
        if isinstance(value, bool):
            raise EventError(f"{where}: {key} must be a number")
        try:
            number = float(value)
        except (TypeError, ValueError) as exc:
            raise EventError(f"{where}: {key} must be a number") from exc
        if number != number or abs(number) > 1e9:
            raise EventError(f"{where}: {key} must be a number")
        event[key] = int(number) if number.is_integer() else number
    docs = raw.get("docs_url")
    if docs not in (None, ""):
        if not isinstance(docs, str) or not (docs.startswith("https://") or docs.startswith("http://")):
            raise EventError(f"{where}: docs_url must be an http(s) URL")
        event["docs_url"] = docs.strip()
    places = raw.get("places")
    if places in (None, "", []):
        return
    if not isinstance(places, list) or len(places) > 80:
        raise EventError(f"{where}: places must be a short list of pod and pou points")
    kept = []
    for item in places:
        if not isinstance(item, dict):
            raise EventError(f"{where}: places must be pod and pou points")
        kind = item.get("kind")
        if kind not in ("pod", "pou"):
            raise EventError(f"{where}: places kind must be pod or pou")
        try:
            lon, lat = float(item["lon"]), float(item["lat"])
        except (KeyError, TypeError, ValueError) as exc:
            raise EventError(f"{where}: places lon and lat must be numbers") from exc
        if isinstance(item.get("lon"), bool) or isinstance(item.get("lat"), bool):
            raise EventError(f"{where}: places lon and lat must be numbers")
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            raise EventError(f"{where}: places lon or lat is out of range")
        point = {"lon": lon, "lat": lat, "kind": kind}
        if point not in kept:
            kept.append(point)
    if kept:
        event["places"] = kept
        if "lat" not in event or "lon" not in event:
            event["lon"] = kept[0]["lon"]
            event["lat"] = kept[0]["lat"]


def load_jsonl(paths: list[Path]) -> tuple[list[dict], list[str]]:
    events: list[dict] = []
    errors: list[str] = []
    for path in paths:
        text = path.read_text(encoding="utf-8")
        for number, line in enumerate(text.splitlines(), start=1):
            if not line.strip():
                continue
            where = f"{path}:{number}"
            try:
                events.append(validate_event(json.loads(line), where))
            except json.JSONDecodeError as exc:
                errors.append(f"{where}: {exc.msg}")
            except EventError as exc:
                errors.append(str(exc))
    return events, errors


def dedupe(events: list[dict]) -> list[dict]:
    """Keep the newest first_seen for an id. A later row wins a tie."""
    chosen: dict[str, dict] = {}
    order: dict[str, int] = {}
    for index, event in enumerate(events):
        current = chosen.get(event["id"])
        if current is None or (event["first_seen"], event["filed"], index) >= (
            current["first_seen"],
            current["filed"],
            order[event["id"]],
        ):
            chosen[event["id"]] = event
            order[event["id"]] = index
    return sorted(chosen.values(), key=lambda event: (event["filed"], event["id"]), reverse=True)


def merge_filings(events: list[dict]) -> list[dict]:
    """One row per application when a legal notice matches a new application.

    Both collectors read the same applications table. The kept row uses the
    later of the two dates as ``filed`` (the notice, when that is the recent
    public activity) and keeps the earlier application date in
    ``application_date``. The notice's protest deadline is copied onto the row.
    """
    apps: dict[str, dict] = {}
    notices: dict[str, dict] = {}
    rest: list[dict] = []
    for event in events:
        if event["type"] == "new_application" and event["record_kind"] == "application":
            current = apps.get(event["record_id"])
            if current is None or event["first_seen"] >= current["first_seen"]:
                apps[event["record_id"]] = event
        elif event["type"] == "legal_notice" and event["record_kind"] == "application":
            current = notices.get(event["record_id"])
            if current is None or event["first_seen"] >= current["first_seen"]:
                notices[event["record_id"]] = event
        else:
            rest.append(event)
    merged: list[dict] = []
    used: set[str] = set()
    for record_id, app in apps.items():
        row = dict(app)
        note = notices.get(record_id)
        if note:
            used.add(record_id)
            deadline = note.get("protest")
            if deadline:
                row["protest"] = deadline
            elif "Protest deadline " in note.get("status", ""):
                row["protest"] = note["status"].split("Protest deadline ", 1)[1][:10]
            if note["filed"] > row["filed"]:
                row["application_date"] = row["filed"]
                row["filed"] = note["filed"]
            elif note["filed"] < row["filed"]:
                row["application_date"] = note["filed"]
        merged.append(row)
    for record_id, note in notices.items():
        if record_id not in used:
            merged.append(note)
    return rest + merged


def safe_token(value: str) -> bool:
    return bool(value) and len(value) <= 80 and all(ch in SAFE_ID for ch in value)


def transfer_facts(event: dict) -> str:
    bits = []
    if event.get("applicant"):
        bits.append(f"Applicant: {event['applicant']}.")
    if event.get("protest"):
        bits.append(f"Protest deadline: {event['protest']}.")
    amounts = []
    if "cfs" in event:
        amounts.append(f"{event['cfs']} cfs")
    if "acre_feet" in event:
        amounts.append(f"{event['acre_feet']} acre-feet")
    if "acres" in event:
        amounts.append(f"{event['acres']} acres")
    if amounts:
        bits.append(", ".join(amounts) + ".")
    if event.get("current_rights"):
        bits.append("Current rights: " + ", ".join(event["current_rights"]) + ".")
    if event.get("proposed_rights"):
        bits.append("Proposed rights: " + ", ".join(event["proposed_rights"]) + ".")
    if event.get("docs_url"):
        bits.append(f"Documents: {event['docs_url']}.")
    return " ".join(bits)


def locate_transfer_events(events: list[dict]) -> list[dict]:
    """Fill missing transfer places from the Idaho POD and POU indexes."""
    links = ROOT / "public" / "data" / "links"
    if not links.is_dir():
        return events
    collectors = ROOT / "scripts" / "etl" / "event-collectors" / "collectors"
    if str(collectors) not in sys.path:
        sys.path.insert(0, str(collectors))
    from collect_transfers import attach_places

    return attach_places(events, links)


def atom(events: list[dict], title: str, self_path: str, site: str) -> str:
    self_url = site.rstrip("/") + self_path
    newest = events[0]["filed"] if events else date.today().isoformat()
    updated = f"{newest}T00:00:00Z"
    parts = [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<feed xmlns="http://www.w3.org/2005/Atom">',
        f"<title>{escape(title)}</title>",
        f"<id>{escape(self_url)}</id>",
        f"<updated>{updated}</updated>",
        f'<link rel="self" href="{escape(self_url)}"/>',
        "<subtitle>Discovery feed of published notices. Not a legal source of record. Email delivery is not provided.</subtitle>",
    ]
    for event in events:
        entry_id = f"urn:land-records:event:{event['id']}"
        label = event["summary"]
        facts = transfer_facts(event)
        summary = f"{label} {facts} " if facts else f"{label} "
        parts.extend([
            "<entry>",
            f"<title>{escape(label)}</title>",
            f"<id>{escape(entry_id)}</id>",
            f"<updated>{event['filed']}T00:00:00Z</updated>",
            f'<link rel="alternate" href="{escape(event["source_url"])}"/>',
            f"<summary>{escape(summary)}Status: {escape(event['status'])}. Record {escape(event['record_id'])}.</summary>",
            "</entry>",
        ])
    parts.append("</feed>")
    parts.append("")
    return "\n".join(parts)


def write_jsonl(path: Path, events: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        for event in events:
            fh.write(json.dumps(event, ensure_ascii=False, separators=(",", ":")))
            fh.write("\n")


def write_outputs(events: list[dict], out: Path, feeds: Path, site: str) -> dict:
    by_basin: dict[str, list[dict]] = defaultdict(list)
    for event in events:
        by_basin[event["basin"]].append(event)
    example = bool(events) and all(event.get("example") for event in events)
    generated = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    basins = []
    for basin in sorted(by_basin, key=lambda item: (len(item), item)):
        rows = by_basin[basin]
        log_name = f"b{basin}.jsonl"
        index_name = f"b{basin}.json"
        feed_path = f"/feeds/basin/{basin}.xml"
        write_jsonl(out / log_name, rows)
        types: dict[str, int] = defaultdict(int)
        for event in rows:
            types[event["type"]] += 1
        index = {
            "basin": basin,
            "count": len(rows),
            "newest": rows[0]["filed"],
            "types": dict(types),
            "log": f"/data/events/{log_name}",
            "feed": feed_path,
            "example": all(event.get("example") for event in rows),
        }
        (out / index_name).write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
        (feeds / "basin").mkdir(parents=True, exist_ok=True)
        (feeds / "basin" / f"{basin}.xml").write_text(
            atom(rows, f"Land Records activity, basin {basin}", feed_path, site),
            encoding="utf-8",
        )
        basins.append({
            "basin": basin,
            "count": len(rows),
            "log": f"/data/events/{log_name}",
            "index": f"/data/events/{index_name}",
            "feed": feed_path,
        })
    write_jsonl(out / "all.jsonl", events)
    catalog = {
        "generated": generated,
        "count": len(events),
        "example": example,
        "log": "/data/events/all.jsonl",
        "feed": "/feeds/idaho.xml",
        "basins": basins,
    }
    out.mkdir(parents=True, exist_ok=True)
    (out / "index.json").write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")
    feeds.mkdir(parents=True, exist_ok=True)
    (feeds / "idaho.xml").write_text(
        atom(events, "Land Records activity", "/feeds/idaho.xml", site),
        encoding="utf-8",
    )
    by_right: dict[str, list[dict]] = defaultdict(list)
    for event in events:
        if safe_token(event["record_id"]):
            by_right[event["record_id"]].append(event)
    right_dir = feeds / "right"
    right_dir.mkdir(parents=True, exist_ok=True)
    for record_id, rows in sorted(by_right.items()):
        path = f"/feeds/right/{record_id}.xml"
        (right_dir / f"{record_id}.xml").write_text(
            atom(rows, f"Land Records activity for {record_id}", path, site),
            encoding="utf-8",
        )
    return catalog


def input_paths(source: Path) -> list[Path]:
    if source.is_dir():
        return sorted(path for path in source.glob("*.jsonl") if path.is_file())
    return [source]


def build(source: Path, out: Path, feeds: Path, site: str) -> dict:
    paths = input_paths(source)
    if not paths:
        raise EventError(f"no jsonl files in {source}")
    events, errors = load_jsonl(paths)
    if errors:
        raise EventError("\n".join(errors))
    return write_outputs(locate_transfer_events(dedupe(merge_filings(events))), out, feeds, site)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build activity logs and Atom feeds")
    parser.add_argument("--input", required=True, type=Path, help="A JSON Lines file or a directory of them")
    parser.add_argument("--out", type=Path, default=ROOT / "public" / "data" / "events")
    parser.add_argument("--feeds", type=Path, default=ROOT / "public" / "feeds")
    parser.add_argument("--site", default="https://land-records.pages.dev")
    args = parser.parse_args(argv)
    try:
        catalog = build(args.input, args.out, args.feeds, args.site)
    except EventError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    print(f"Wrote {catalog['count']} events across {len(catalog['basins'])} basins")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
