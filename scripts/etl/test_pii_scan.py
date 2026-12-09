#!/usr/bin/env python3
"""The privacy scan agrees with scrub_owner_text. No network."""

import collections
import json
import os
import tempfile
import unittest

from pii_scan import check_string, scan_geojsonl, scan_json_tree
from state_fields import scrub_owner_text
from test_state_fields import ADDRESS_ONLY, APPENDED, ENTITY_NAMES


def _hits_for(key, value):
    stats = {"hits": collections.Counter(), "entity_names": 0}
    samples = {}
    check_string(key, value, stats, samples, "sample")
    return stats


class ScanAgreesWithScrub(unittest.TestCase):
    def test_scrubbed_owner_names_pass(self):
        owners = [scrub_owner_text(name) for name in ENTITY_NAMES]
        owners.extend(scrub_owner_text(raw) for raw in APPENDED)
        owners.append("Example Canal Co")
        for name in owners:
            stats = _hits_for("o", name)
            with self.subTest(name=name):
                self.assertFalse(stats["hits"], stats["hits"])

    def test_entity_streets_are_counted_as_names(self):
        for name in ENTITY_NAMES:
            stats = _hits_for("o", name)
            with self.subTest(name=name):
                self.assertEqual(stats["entity_names"], 1)
                self.assertFalse(stats["hits"])

    def test_phone_email_pobox_zip_and_street_still_fail(self):
        cases = {
            "Call 435-555-0100": "phone",
            "208.555.0199": "phone",
            "(307) 555-0100": "phone",
            "jane@example.com": "email",
            "PO BOX 12": "pobox",
            "P.O. Box 8": "pobox",
            "POB 15": "pobox",
            "WALLSBURG UT 84082": "zip",
            "BOISE ID 83702": "zip",
            "DENVER CO 80202": "zip",
            "KALISPELL MT 59901": "zip",
            "FLATHEAD COUNTY 59901": "zip",
        }
        for value, kind in cases.items():
            with self.subTest(value=value):
                stats = _hits_for("o", value)
                self.assertIn(("o", kind), stats["hits"])
        for value in ADDRESS_ONLY:
            with self.subTest(value=value):
                stats = _hits_for("o", value)
                self.assertIn(("o", "street"), stats["hits"])
        for raw in APPENDED:
            with self.subTest(raw=raw):
                stats = _hits_for("o", raw)
                self.assertIn(("o", "street"), stats["hits"])
                cleaned = scrub_owner_text(raw)
                self.assertFalse(_hits_for("o", cleaned)["hits"])

    def test_street_like_source_text_is_not_an_owner_address(self):
        stats = _hits_for("src", "Shaft #3 Deer Trail Mine")
        self.assertFalse(stats["hits"])
        self.assertEqual(stats["entity_names"], 0)

    def test_bare_street_left_in_an_owner_fails_and_a_schedule_number_does_not(self):
        bare = (
            "365 W ROW",
            "5011 ROCK HOLLOW",
            "755 SOUTH BROADWAY",
            "8000 PRENTICE C6",
            "4605 SOUTH LOWELL BLVD C",
            "906 EAST 60TH STREET BUILDING",
            "6657 COLORADO BOULEVARD / INC",
        )
        for value in bare:
            with self.subTest(value=value):
                self.assertIn(("o", "street"), _hits_for("o", value)["hits"])
                self.assertFalse(_hits_for("o", scrub_owner_text(value) or "Example Owner")["hits"])
        kept = (
            "18 CHESTNUT STREET L L C",
            "HDC 398 SKI IDLEWILD ROAD LLLP",
            "C/O 7 ELEVEN INC",
            "C/O 1963 TILNEY TRUST",
            "8002355409 REVOCABLE TRUST",
            "LEBERKNIGHT TERESA K",
            "PB AND J",
        )
        for value in kept:
            with self.subTest(value=value):
                stats = _hits_for("o", value)
                self.assertNotIn(("o", "phone"), stats["hits"])
                self.assertNotIn(("o", "street"), stats["hits"])
        self.assertIn(("o", "phone"), _hits_for("o", "435-555-0100")["hits"])
        for raw, kept in (
            ("PETUNINA INNA V / 3039951728", "PETUNINA INNA V"),
            ("TRUNNELL THOMAS L / 3035790592", "TRUNNELL THOMAS L"),
        ):
            with self.subTest(raw=raw):
                self.assertIn(("o", "phone"), _hits_for("o", raw)["hits"])
                self.assertFalse(_hits_for("o", kept)["hits"])
                self.assertEqual(scrub_owner_text(raw), kept)
        self.assertNotIn(("o", "phone"), _hits_for("o", "8002355409 REVOCABLE TRUST")["hits"])
        self.assertNotIn(("o", "phone"), _hits_for("o", "1234567890")["hits"])

    def test_city_zip_suite_and_pmb_fail_until_scrubbed(self):
        dba = "7903-7905 MEADE ST WESTMINSTER COLORADO 80030 / DBA GENERATIONAL WEALTH INVESTMENTS LLC"
        klein = "KLEIN, DEBORAH 1537 STE 101-104 DURANGO"
        pmb = (
            "PETRIE RUSSELL G PMB 124",
            "ROBERTS, MICHAEL J. & JOSANNE BRANDON J/T PMB 257",
        )
        bowles = "13982 W BOWLES AVE SUITE 100 LITTLETON LL"
        self.assertIn(("o", "zip"), _hits_for("o", dba)["hits"])
        self.assertIn(("o", "suite"), _hits_for("o", klein)["hits"])
        self.assertIn(("o", "suite"), _hits_for("o", bowles)["hits"])
        for value in pmb:
            self.assertIn(("o", "pmb"), _hits_for("o", value)["hits"])
        for value in (dba, klein, *pmb, bowles):
            cleaned = scrub_owner_text(value)
            stats = _hits_for("o", cleaned) if cleaned else {"hits": {}}
            self.assertFalse(stats["hits"], value)
        # A kept entity name may contain a unit. That is not a suite hit.
        kept = "1414 LYDIA DRIVE UNIT 92 LLLC"
        self.assertNotIn(("o", "suite"), _hits_for("o", kept)["hits"])
        self.assertNotIn(("o", "street"), _hits_for("o", kept)["hits"])

    def test_colorado_tile_leftovers_fail_until_scrubbed(self):
        pmb = (
            "BLACK FOREST SOARING SOCIETY / PMB 541",
            "TAMAYO CARLOS E, TAMAYO ANNA S PMB766",
        )
        streets = (
            "MCKNIGHT, REED H & JOANNE S / 361 S CAMINO DEL RIO",
            "MCKNIGHT, REED & JOANNE / 361 S CAMINO DEL RIO",
        )
        boxes = (
            "NEWBY KENNETH W BOX 830",
            "GENETTI DAVID P & CRISTY ANN BOX #352",
            "SKEATES RUSSELL T, SKEATES XIUQING BOX 16108",
            "SMITH, LINDA JEAN / PSC 3 BOX 933",
        )
        suite = "209 KALAMATH SUITE 2 AND 209 KALAMATH SUITE 2"
        units = (
            "GROTE DEBORAH L / BLDG 13 UNIT B",
            "LAWRENCE CAROLYN JOYCE BLDG 19 UNIT 103",
            "BERESFORD MARK W & SHERYL UNIT 6010",
        )
        for value in pmb:
            with self.subTest(value=value):
                self.assertIn(("o", "pmb"), _hits_for("o", value)["hits"])
        for value in streets:
            with self.subTest(value=value):
                self.assertIn(("o", "street"), _hits_for("o", value)["hits"])
        for value in boxes:
            with self.subTest(value=value):
                hits = _hits_for("o", value)["hits"]
                self.assertIn(("o", "pobox"), hits)
                self.assertIn(("o", "street"), hits)
        suite_hits = _hits_for("o", suite)["hits"]
        self.assertIn(("o", "street"), suite_hits)
        self.assertIn(("o", "suite"), suite_hits)
        for value in units:
            with self.subTest(value=value):
                hits = _hits_for("o", value)["hits"]
                self.assertIn(("o", "street"), hits)
                self.assertIn(("o", "suite"), hits)
        for value in (*pmb, *streets, *boxes, suite, *units):
            cleaned = scrub_owner_text(value)
            stats = _hits_for("o", cleaned) if cleaned else {"hits": {}}
            self.assertFalse(stats["hits"], (value, cleaned, stats["hits"]))
        for name in (
            "17859 HWY 20 LLC",
            "211 WEST RIM LLC",
            "801 KALAMATH INVESTMENT",
            "8002355409 REVOCABLE TRUST",
            "BOX 56 LLC",
            "GARBETT HOMES TERRASOL UNIT 38",
            "GARBETT HOMES/11 UNIT BUILDING",
            "1414 LYDIA DRIVE UNIT 92 LLLC",
            "STOCK WATER (MAIL BOX 1)",
            "KOHLER BUILDING SUPPLY",
        ):
            with self.subTest(name=name):
                self.assertFalse(_hits_for("o", name)["hits"])

    def test_phone_in_a_non_owner_field_still_fails(self):
        stats = _hits_for("src", "435-555-0100")
        self.assertIn(("src", "phone"), stats["hits"])
        self.assertNotIn(("src", "street"), stats["hits"])

    def test_geojsonl_of_scrubbed_owners_is_clean_and_raw_addresses_fail(self):
        with tempfile.TemporaryDirectory() as tmp:
            clean_path = os.path.join(tmp, "clean.geojsonl")
            dirty_path = os.path.join(tmp, "dirty.geojsonl")
            with open(clean_path, "w", encoding="utf-8") as fh:
                for name in list(ENTITY_NAMES) + [scrub_owner_text(raw) for raw in APPENDED]:
                    feature = {"type": "Feature", "properties": {"o": name, "pid": "1", "gid": "1"}, "geometry": None}
                    fh.write(json.dumps(feature) + "\n")
                fh.write(json.dumps({"type": "Feature", "properties": {"o": "Example Owner", "src": "Example"}, "geometry": None}) + "\n")
            clean_stats, _ = scan_geojsonl(clean_path)
            self.assertFalse(clean_stats["hits"])
            self.assertFalse(clean_stats["bad_keys"])
            self.assertGreater(clean_stats["entity_names"], 0)

            with open(dirty_path, "w", encoding="utf-8") as fh:
                for value in (
                    "Call 435-555-0100",
                    "jane@example.com",
                    "PO BOX 12",
                    "DENVER CO 80202",
                    ADDRESS_ONLY[0],
                    next(iter(APPENDED)),
                ):
                    fh.write(json.dumps({"type": "Feature", "properties": {"o": value}, "geometry": None}) + "\n")
            dirty_stats, _ = scan_geojsonl(dirty_path)
            kinds = {name for (_key, name) in dirty_stats["hits"]}
            self.assertEqual(kinds, {"phone", "email", "pobox", "zip", "street"})

    def test_json_tree_flags_a_street_left_in_an_owner_value(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "owners.json")
            with open(path, "w", encoding="utf-8") as fh:
                json.dump([{"o": "8797 MONTVIEW BOULEVARD"}, {"o": "E-470 PUBLIC HIGHWAY AUTHORITY"}], fh)
            stats, _ = scan_json_tree(path)
            self.assertEqual(stats["hits"][("o", "street")], 1)
            self.assertEqual(stats["entity_names"], 1)


if __name__ == "__main__":
    unittest.main()
