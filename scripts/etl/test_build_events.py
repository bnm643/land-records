#!/usr/bin/env python3
import json
import tempfile
import unittest
from pathlib import Path

from build_events import EventError, build, dedupe, merge_filings, validate_event

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = ROOT / "fixtures" / "events" / "example.jsonl"


def event(**over):
    base = {
        "id": "ex-1",
        "type": "legal_notice",
        "record_id": "99-1",
        "record_kind": "right",
        "basin": "99",
        "filed": "2026-11-01",
        "status": "published",
        "summary": "EXAMPLE notice",
        "source_url": "https://example.invalid/n",
        "first_seen": "2026-11-02",
    }
    base.update(over)
    return base


class BuildEvents(unittest.TestCase):
    def test_fixture_is_labeled_example(self):
        rows = [json.loads(line) for line in FIXTURE.read_text(encoding="utf-8").splitlines() if line.strip()]
        self.assertGreaterEqual(len(rows), 20)
        self.assertLessEqual(len(rows), 24)
        self.assertTrue(all("EXAMPLE" in row["summary"] and row["example"] is True for row in rows))

    def test_fixture_builds_basin_files_and_feeds(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            catalog = build(FIXTURE, root / "events", root / "feeds", "https://land-records.pages.dev")
            self.assertEqual(catalog["count"], 20)
            self.assertTrue(catalog["example"])
            self.assertEqual({item["basin"] for item in catalog["basins"]}, {"98", "99"})
            self.assertTrue((root / "feeds" / "idaho.xml").read_text(encoding="utf-8").startswith("<?xml"))
            basin = (root / "feeds" / "basin" / "99.xml").read_text(encoding="utf-8")
            self.assertIn("EXAMPLE: Fictional transfer of right 99-1001.", basin)
            self.assertIn("https://example.invalid/notices/ex-001", basin)
            right = (root / "feeds" / "right" / "99-1001.xml").read_text(encoding="utf-8")
            self.assertIn("urn:land-records:event:ex-001", right)
            index = json.loads((root / "events" / "b99.json").read_text(encoding="utf-8"))
            self.assertGreater(index["count"], 0)
            self.assertEqual(index["feed"], "/feeds/basin/99.xml")

    def test_dedupe_keeps_the_newer_first_seen(self):
        older = event(id="ex-9", summary="EXAMPLE first", first_seen="2026-01-01")
        newer = event(id="ex-9", summary="EXAMPLE second", first_seen="2026-02-01")
        kept = dedupe([validate_event(older, "a"), validate_event(newer, "b")])
        self.assertEqual(len(kept), 1)
        self.assertEqual(kept[0]["summary"], "EXAMPLE second")

    def test_merges_a_notice_into_its_application(self):
        app = validate_event(event(
            id="app-1",
            type="new_application",
            record_kind="application",
            record_id="63-9",
            filed="2026-03-01",
            status="Active",
            summary="EXAMPLE application",
        ), "app")
        notice = validate_event(event(
            id="notice-1",
            type="legal_notice",
            record_kind="application",
            record_id="63-9",
            filed="2026-03-15",
            status="Protest deadline 2026-04-01",
            protest="2026-04-01",
            summary="EXAMPLE notice",
        ), "notice")
        kept = merge_filings([app, notice])
        self.assertEqual(len(kept), 1)
        self.assertEqual(kept[0]["type"], "new_application")
        self.assertEqual(kept[0]["filed"], "2026-03-15")
        self.assertEqual(kept[0]["application_date"], "2026-03-01")
        self.assertEqual(kept[0]["protest"], "2026-04-01")

    def test_rejects_a_bad_type_and_a_half_coordinate(self):
        with self.assertRaises(EventError):
            validate_event(event(type="shutoff"), "row")
        with self.assertRaises(EventError):
            validate_event(event(lat=42.7), "row")

    def test_transfer_fields_reach_the_log_and_the_feed(self):
        row = event(
            id="tr-1",
            type="transfer_application",
            record_kind="application",
            record_id="90145",
            basin="99",
            filed="2026-10-29",
            status="Protest deadline 2026-12-21",
            summary="EXAMPLE transfer",
            applicant="EXAMPLE WATER CO",
            current_rights=["99-1001"],
            cfs=1.5,
            acre_feet=10,
            acres=2,
            protest="2026-12-21",
            docs_url="https://example.invalid/docs",
            places=[{"lon": -116.1, "lat": 43.5, "kind": "pod"}],
        )
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "in.jsonl"
            source.write_text(json.dumps(row) + "\n", encoding="utf-8")
            build(source, root / "events", root / "feeds", "https://land-records.pages.dev")
            kept = (root / "events" / "all.jsonl").read_text(encoding="utf-8")
            self.assertIn("EXAMPLE WATER CO", kept)
            self.assertIn("99-1001", kept)
            self.assertIn('"cfs":1.5', kept)
            feed = (root / "feeds" / "idaho.xml").read_text(encoding="utf-8")
            self.assertIn("Applicant: EXAMPLE WATER CO.", feed)
            self.assertIn("Protest deadline: 2026-12-21.", feed)
            self.assertIn("1.5 cfs", feed)
            self.assertIn("https://example.invalid/docs", feed)

    def test_build_writes_nothing_when_a_row_is_invalid(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            bad = root / "bad.jsonl"
            bad.write_text(json.dumps(event(type="nope")) + "\n", encoding="utf-8")
            with self.assertRaises(EventError):
                build(bad, root / "events", root / "feeds", "https://land-records.pages.dev")
            self.assertFalse((root / "events" / "index.json").exists())


if __name__ == "__main__":
    unittest.main()
