import csv
import json
import re
import shutil
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from tlease import az, common as C, mt, ne, rates, ut, validate  # noqa: E402

FX = ROOT / "tests" / "fixtures"


class Parsers(unittest.TestCase):
    def test_mt(self):
        rows = mt.parse_text((FX / "mt_sample.txt").read_text(), "u", "t", deadline="2027-01-28", year="2027")
        self.assertGreaterEqual(len(rows), 3)
        r = rows[0]
        self.assertEqual((r["state"], r["lease_id"], r["township"], r["range"], r["section"]), ("MT", "AG-10226", "18N", "40E", "36"))
        self.assertEqual((r["acres_total"], r["acres_grazing"], r["aums"]), (640.0, 640.0, 129.0))
        self.assertEqual(r["bid_deadline"], "2027-01-28")
        self.assertTrue(all(x["county"] == "Garfield" for x in rows))

    def test_ne_county_and_ad(self):
        pc = ne.parse_county_page((FX / "ne_county_sample.html").read_text())
        self.assertEqual(pc["county"], "Cherry")
        self.assertEqual(pc["rows"][0]["lease"], "112031")
        self.assertEqual((pc["rows"][0]["sec"], pc["rows"][0]["twp"], pc["rows"][0]["rge"]), (36, 25, 25))
        ad = ne.parse_ad((FX / "ne_ad_sample.txt").read_text())
        self.assertEqual(ad["date"], "2026-11-18")
        t = ad["tracts"][(36, 25, 25)][0]
        self.assertEqual((t["rental"], t["improvements"]), (16714.02, 7150.0))

    def test_az_including_blank_au(self):
        rows = az.parse_text((FX / "az_sample.md").read_text(), "u", "t")
        self.assertGreaterEqual(len(rows), 8)
        self.assertEqual(rows[0]["township"], "10N")
        self.assertEqual(rows[0]["aums"], 108.0)  # 9 AU x 12
        self.assertEqual(rows[-1]["aus"], None)
        self.assertEqual(rows[0]["expiration_date"], "2026-02-28")

    def test_ut_drops_permittee(self):
        html_text = (FX / "ut_sample.html").read_text()
        t = ut.parse_table(html_text)
        self.assertEqual([x["permit"] for x in t], ["GP90001-26", "GP90002-A26"])
        blob = json.dumps(t).lower()
        self.assertNotIn("synthetic test", blob)
        self.assertNotIn("jane", blob)
        self.assertNotIn("joint tenants", blob)
        self.assertNotIn("incumbent", " ".join(ut.SAFE_FIELDS.split(",")).lower())
        for forbidden in ("customer_name", "contract_admin"):
            self.assertNotIn(forbidden, ut.SAFE_FIELDS)

    def test_status(self):
        ref = date(2026, 12, 21)
        self.assertEqual(C.compute_status({"bid_deadline": "2027-01-28"}, ref), "open_for_bid")
        self.assertEqual(C.compute_status({"auction_date": "2026-11-18", "expiration_date": "2026-12-31"}, ref), "auctioned")
        self.assertEqual(C.compute_status({"auction_date": "2027-02-01"}, ref), "upcoming_auction")
        self.assertEqual(C.compute_status({"expiration_date": "2026-02-28"}, ref), "past")

    def test_plssid(self):
        from tlease import geo
        self.assertEqual(geo.plssid("MT", "15S", "10W"), "MT200150S0100W0")
        self.assertEqual(geo.plssid("NE", "25N", "25W"), "NE060250N0250W0")
        self.assertIsNone(geo.plssid("AZ", "16.5N", "16W"))


def _good_row(**kw):
    r = C.blank_row("MT", "https://example.org/x.pdf", "2026-12-21T00:00:00Z")
    r.update(county="Alpha", lease_id="AG-1", township="1N", range="1E", section="1", status="open_for_bid",
             plss_legal="T1N R1E Sec 1 ALL", aliquot="ALL", acres_total=640.0)
    r.update(kw)
    return r


def _write(d: Path, rows, extra_cols=(), notes_override=None):
    cols = list(C.COLUMNS) + list(extra_cols)
    with open(d / "trust_land_leases.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(cols)
        for r in rows:
            w.writerow([C.fmt_num(r.get(c, "")) for c in cols])
    feats = [{"type": "Feature", "geometry": None, "properties": {c: r[c] for c in C.COLUMNS if r.get(c, "") != ""}} for r in rows]
    (d / "trust_land_leases.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}))


class Privacy(unittest.TestCase):
    def setUp(self):
        self.d = Path(tempfile.mkdtemp())
        validate.MIN_ROWS = {}
        validate.MIN_GEOM_RATE = {}

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def run_validate(self, rows, leak=()):
        return validate.validate(self.d, rows, [], set(leak), None)

    def test_clean_passes(self):
        rows = [_good_row()]
        _write(self.d, rows)
        self.assertEqual(self.run_validate(rows).errors, [])

    def test_name_column_fails(self):
        rows = [_good_row()]
        _write(self.d, rows, extra_cols=("lessee",))
        rep = self.run_validate(rows)
        self.assertTrue(any("CSV header differs" in e or "name-like CSV column" in e for e in rep.errors), rep.errors)

    def test_name_like_value_fails(self):
        rows = [_good_row(notes="holder=SYNTHETIC TEST HOLDINGS LLC")]
        _write(self.d, rows)
        self.assertTrue(any("name-like token" in e for e in self.run_validate(rows).errors))

    def test_raw_source_name_leak_fails(self):
        rows = [_good_row(notes="see SYNTHETIC TEST PERMITTEE")]
        _write(self.d, rows)
        rep = self.run_validate(rows, leak={"synthetic test permittee"})
        self.assertTrue(any("PRIVACY LEAK" in e for e in rep.errors), rep.errors)

    def test_geojson_name_key_fails(self):
        rows = [_good_row()]
        _write(self.d, rows)
        gj = json.loads((self.d / "trust_land_leases.geojson").read_text())
        gj["features"][0]["properties"]["permittee"] = "X"
        (self.d / "trust_land_leases.geojson").write_text(json.dumps(gj))
        self.assertTrue(any("disallowed GeoJSON property" in e for e in self.run_validate(rows).errors))

    def test_inclusive_abbrev_in_legal_is_not_a_name(self):
        rows = [_good_row(aliquot="LOTS 1-14 INC., NW4", plss_legal="T1N R1E Sec 1 LOTS 1-14 INC., NW4")]
        _write(self.d, rows)
        self.assertEqual(self.run_validate(rows).errors, [])


class Hygiene(unittest.TestCase):
    """No home-area place names and no cross-domain references in code/tests/docs (data files are excluded)."""

    BANNED = [("Mo" + "ore"), ("Mac" + "kay"), ("Alder" + " Creek"), ("Big Lost" + " River"), ("Basin" + " 34"),
              ("Ar" + "co"), ("Idaho" + " Falls"), ("bnm" + ".farm")]

    def test_no_banned_strings(self):
        hits = []
        for p in list(ROOT.glob("scripts/**/*.py")) + list(ROOT.glob("tests/**/*.py")) + list(ROOT.glob("docs/**/*")) + \
                [ROOT / "README.md", ROOT / "deploy" / "README.md"] + list((ROOT / "deploy").glob("*")):
            if not p.is_file():
                continue
            txt = p.read_text(errors="replace")
            for b in self.BANNED:
                if re.search(r"\b" + re.escape(b) + r"\b", txt, re.I):
                    hits.append((str(p.relative_to(ROOT)), b))
        self.assertEqual(hits, [])

    def test_license_reference_present(self):
        self.assertIn("github.com/the-shop/mitnc", (ROOT / "README.md").read_text())
        self.assertTrue((ROOT / "LICENSE").read_text().startswith("MIT + NO CLAUDE License"))




class StateSelection(unittest.TestCase):
    def test_auto_holds_az_out_without_manual_file(self):
        import refresh_trust_leases as R
        old = C.MANUAL
        with tempfile.TemporaryDirectory() as d:
            C.MANUAL = Path(d)
            try:
                self.assertEqual(R.resolve_states("auto"), (["mt", "ne", "ut"], False))
                (Path(d) / "az").mkdir()
                self.assertEqual(R.resolve_states("auto")[0], ["mt", "ne", "ut"])
                (Path(d) / "az" / "full.pdf").write_bytes(b"%PDF")
                self.assertEqual(R.resolve_states("auto")[0], ["mt", "ne", "ut", "az"])
                self.assertEqual(R.resolve_states("mt,az"), (["mt", "az"], True))
            finally:
                C.MANUAL = old


if __name__ == "__main__":
    unittest.main()
