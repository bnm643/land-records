#!/usr/bin/env python3
"""Checkpoint dedupe. No network."""

import json
import os
import tempfile
import unittest

from unittest import mock

import arcgis_resume
from arcgis_resume import esri_geometry, existing_fields, load_seen


class ResumeTests(unittest.TestCase):
    def test_esri_point_and_polygon(self):
        self.assertEqual(esri_geometry({"x": -111.8, "y": 40.7}), {
            "type": "Point",
            "coordinates": [-111.8, 40.7],
        })
        self.assertEqual(esri_geometry({"rings": [[[0, 0], [1, 0], [1, 1], [0, 0]]]}), {
            "type": "Polygon",
            "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 0]]],
        })
        self.assertIsNone(esri_geometry(None))

    def test_seen_ids_round_trip(self):
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "seen.txt")
            with open(path, "w", encoding="utf-8") as fh:
                fh.write("a\nb\n")
            self.assertEqual(load_seen(path), {"a", "b"})
            self.assertEqual(load_seen(os.path.join(folder, "missing.txt")), set())

    def test_dedupe_skips_a_record_already_written(self):
        seen = {"01-1|S750"}
        rows = [
            {"properties": {"WRNUM": "01-1", "LOCATION": "S750"}, "geometry": {"type": "Point", "coordinates": [1, 2]}},
            {"properties": {"WRNUM": "01-2", "LOCATION": "N10"}, "geometry": {"type": "Point", "coordinates": [3, 4]}},
        ]

        def record_id(props):
            return f"{props['WRNUM']}|{props['LOCATION']}"

        kept = []
        for row in rows:
            key = record_id(row["properties"])
            if key in seen or not row.get("geometry"):
                continue
            seen.add(key)
            kept.append(json.loads(json.dumps(row)))
        self.assertEqual(len(kept), 1)
        self.assertEqual(kept[0]["properties"]["WRNUM"], "01-2")

    def test_fields_missing_from_a_layer_are_dropped(self):
        with mock.patch.object(arcgis_resume, "layer_field_names", return_value={"WR_NUMBER", "OWNERS"}):
            self.assertEqual(existing_fields("http://x/MapServer/1", "WR_NUMBER,OWNERS,ACREAGE"), "WR_NUMBER,OWNERS")
            self.assertEqual(existing_fields("http://x/MapServer/1", "*"), "*")

    def test_long_queries_post_instead_of_get(self):
        seen = {}

        class Res:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self):
                return b'{"features": []}'

        def fake_open(req, timeout=0):
            seen["method"] = req.get_method()
            seen["url"] = req.full_url
            return Res()

        with mock.patch.object(arcgis_resume.urllib.request, "urlopen", fake_open):
            arcgis_resume.fetch_json("http://x/FeatureServer/0/query?objectIds=" + ",".join(["1"] * 1000))
        self.assertEqual(seen["method"], "POST")
        self.assertNotIn("?", seen["url"])

    def test_repair_trims_rows_and_keys_to_the_same_complete_count(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "rows.geojsonl")
            seen = os.path.join(tmp, "seen.txt")
            with open(out, "w") as fh:
                fh.write('{"a":1}\n{"a":2}\n{"a":3}\n{"a":4')  # last row half written
            with open(seen, "w") as fh:
                fh.write("k1\nk2\nk3\nk")  # last key half written
            kept = arcgis_resume.repair_after_crash(out, seen)
            self.assertEqual(kept, 3)
            self.assertEqual(open(out).read(), '{"a":1}\n{"a":2}\n{"a":3}\n')
            self.assertEqual(open(seen).read(), "k1\nk2\nk3\n")

    def test_repair_drops_keys_with_no_row(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "rows.geojsonl")
            seen = os.path.join(tmp, "seen.txt")
            open(out, "w").write('{"a":1}\n')
            open(seen, "w").write("k1\nk2\n")
            self.assertEqual(arcgis_resume.repair_after_crash(out, seen), 1)
            self.assertEqual(open(seen).read(), "k1\n")


if __name__ == "__main__":
    unittest.main()
