#!/usr/bin/env python3
import importlib.util
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "collectors"))
FIX = ROOT / "fixtures"
TODAY = __import__("kit").TODAY


def load(name):
    path = ROOT / "collectors" / f"{name}.py"
    if not path.exists():
        raise unittest.SkipTest(f"{name}.py not generated yet")
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class Transfers(unittest.TestCase):
    def setUp(self):
        self.mod = load("collect_transfers")
        blob = (FIX / "IDWR-newTransfers.xlsx").read_bytes()
        self.rows = self.mod.parse_transfers(blob, first_seen=TODAY)

    def test_count(self):
        self.assertGreaterEqual(len(self.rows), 10)

    def test_simplot(self):
        ev = next(e for e in self.rows if "90145" in str(e.get("id")) or e.get("record_id") == "90145")
        self.assertEqual(ev["type"], "transfer_application")
        self.assertEqual(ev["record_kind"], "application")
        self.assertEqual(str(ev["record_id"]), "90145")
        self.assertEqual(str(ev["basin"]), "61")
        self.assertEqual(ev["filed"], "2025-10-29")
        self.assertIn("90145", ev["source_url"])
        self.assertTrue(ev["source_url"].startswith("https://"))
        self.assertIn("SIMPLOT", ev["summary"].upper())
        self.assertLessEqual(len(ev["summary"]), 280)
        self.assertNotEqual(ev.get("example"), True)
        self.assertEqual(ev["first_seen"], TODAY)
        self.assertEqual(ev["applicant"], "J R SIMPLOT CO")
        self.assertEqual(ev["current_rights"], ["61-7088", "61-11747"])
        self.assertNotIn("proposed_rights", ev)
        self.assertEqual(ev["protest"], "2026-11-23")
        self.assertEqual(ev["status"], "Protest deadline 2026-11-23")
        self.assertEqual(ev["cfs"], 10.14)
        self.assertEqual(ev["acre_feet"], 2444)
        self.assertEqual(ev["acres"], 611)
        self.assertEqual(
            ev["docs_url"],
            "https://research.idwr.idaho.gov/apps/shared/LfRelatedDocs/Home/SearchTransferGet?TransferNumber=90145",
        )
        self.assertEqual(ev["docs_url"], ev["source_url"])

    def test_no_retired_relateddocs_links(self):
        for ev in self.rows:
            self.assertNotIn("RelatedDocs.asp", ev["source_url"])
            self.assertNotIn("RelatedDocs.asp", ev["docs_url"])
            self.assertIn("/LfRelatedDocs/Home/SearchTransferGet?TransferNumber=", ev["source_url"])

    def test_transfer_docs_url_rewrites_legacy_link(self):
        want = "https://research.idwr.idaho.gov/apps/shared/LfRelatedDocs/Home/SearchTransferGet?TransferNumber=90001"
        legacy = "https://research.idwr.idaho.gov/apps/ExtSearch/RelatedDocs.asp?TransferNumber=90001"
        self.assertEqual(self.mod.transfer_docs_url(legacy, "90001"), want)
        self.assertEqual(self.mod.transfer_docs_url(legacy.replace("ExtSearch", "waterrights/relateddocs"), ""), want)
        self.assertEqual(self.mod.transfer_docs_url(want, "90001"), want)
        self.assertEqual(self.mod.transfer_docs_url("", "90001"), want)
        self.assertEqual(self.mod.transfer_docs_url("https://example.org/doc", "90001"), "https://example.org/doc")

    def test_zero_amounts_stay(self):
        ev = next(e for e in self.rows if e.get("record_id") == "90694")
        self.assertEqual(ev["acre_feet"], 0)
        self.assertEqual(ev["acres"], 0)
        self.assertEqual(ev["cfs"], 1.92)
        self.assertIn("COYOTE BLUFF", ev["applicant"])

    def test_places_come_from_existing_indexes(self):
        ev = next(e for e in self.rows if e.get("record_id") == "90145")
        links = Path(__file__).resolve().parents[4] / "public" / "data" / "links"
        located = self.mod.attach_places([ev], links)[0]
        places = located["places"]
        self.assertTrue(any(place["kind"] == "pod" for place in places))
        self.assertTrue(any(place["kind"] == "pou" for place in places))
        self.assertEqual(set(places[0]), {"lon", "lat", "kind"})
        self.assertAlmostEqual(located["lon"], -116.0026, places=3)
        self.assertAlmostEqual(located["lat"], 43.03785, places=3)
        blob = json.dumps(located)
        self.assertNotIn("SIMPLOT SELF", blob)


class Applications(unittest.TestCase):
    def setUp(self):
        self.mod = load("collect_applications")
        html = (FIX / "applications-table.html").read_text()
        self.rows = self.mod.parse_applications(html, first_seen=TODAY)

    def test_count(self):
        self.assertGreaterEqual(len(self.rows), 10)

    def test_cooper_crossing(self):
        ev = next(e for e in self.rows if "63-35841" in str(e.get("record_id")) or "63-35841" in str(e.get("id")))
        self.assertEqual(ev["type"], "new_application")
        self.assertEqual(ev["record_kind"], "application")
        self.assertEqual(ev["record_id"], "63-35841")
        self.assertEqual(str(ev["basin"]), "63")
        self.assertEqual(ev["filed"], "2026-07-10")
        self.assertEqual(ev["status"], "Active")
        self.assertIn("Sequence=35841", ev["source_url"].replace("&amp;", "&"))
        self.assertTrue(ev["source_url"].startswith("https://"))
        self.assertLessEqual(len(ev["summary"]), 280)
        self.assertNotEqual(ev.get("example"), True)


class Permits(unittest.TestCase):
    def setUp(self):
        self.mod = load("collect_permits")
        body = (FIX / "permits-sample.json").read_text()
        self.rows = self.mod.parse_permits(body, first_seen=TODAY)

    def test_mountain_west(self):
        ev = next(e for e in self.rows if "29-14618" in str(e.get("record_id")))
        self.assertEqual(ev["type"], "permit_issued")
        self.assertEqual(ev["record_kind"], "application")
        self.assertEqual(ev["record_id"].strip(), "29-14618")
        self.assertEqual(str(ev["basin"]), "29")
        self.assertEqual(ev["filed"], "2022-12-01")
        self.assertTrue(ev["source_url"].startswith("https://"))
        self.assertIn("29", ev["source_url"])
        self.assertLessEqual(len(ev["summary"]), 280)
        self.assertNotEqual(ev.get("example"), True)


class LegalNotices(unittest.TestCase):
    def setUp(self):
        self.mod = load("collect_legal_notices")
        html = (FIX / "applications-table.html").read_text()
        self.rows = self.mod.parse_legal_notices(html, first_seen=TODAY)

    def test_listed_application(self):
        ev = next(e for e in self.rows if "63-35841" in str(e.get("record_id")) or "63-35841" in str(e.get("id")))
        self.assertEqual(ev["type"], "legal_notice")
        self.assertEqual(ev["record_kind"], "application")
        self.assertEqual(ev["record_id"], "63-35841")
        self.assertEqual(str(ev["basin"]), "63")
        self.assertEqual(ev["filed"], "2026-11-12")  # listing date
        self.assertIn("12/07/2026", ev["summary"].replace("2026-12-07", "12/07/2026") + ev.get("status", "") or ev["summary"])
        # allow either slash or iso in summary; just require 2026-12-07 or 12/07/2026
        text = ev["summary"] + " " + ev.get("status", "")
        self.assertTrue("2026-12-07" in text or "12/07/2026" in text)
        self.assertTrue(ev["source_url"].startswith("https://"))
        self.assertLessEqual(len(ev["summary"]), 280)


if __name__ == "__main__":
    unittest.main(verbosity=2)
