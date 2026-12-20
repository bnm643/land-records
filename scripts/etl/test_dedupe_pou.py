#!/usr/bin/env python3
import unittest

from dedupe_pou import dedupe, quantized_hash, exact_hash


def feat(wr, coords, **props):
    properties = {"wr": wr, "a": 0.16, "b": 55, **props}
    return {
        "type": "Feature",
        "geometry": {"type": "Polygon", "coordinates": [coords]},
        "properties": properties,
    }


RING = [[-114.5, 42.7], [-114.4, 42.7], [-114.4, 42.8], [-114.5, 42.8], [-114.5, 42.7]]
# same shape, vertices offset by ~0.3 m (inside 1e-5 deg quantization)
NEAR = [[-114.5 + 2e-6, 42.7], [-114.4, 42.7], [-114.4, 42.8], [-114.5, 42.8], [-114.5 + 2e-6, 42.7]]
OTHER = [[-115.0, 43.0], [-114.9, 43.0], [-114.9, 43.1], [-115.0, 43.1], [-115.0, 43.0]]


class DedupePou(unittest.TestCase):
    def test_identical_geometry_merges_rights(self):
        out, stats = dedupe([
            feat("55-1", RING, o="A"),
            feat("55-2", RING, o="B"),
            feat("55-1", RING, o="A"),  # duplicate right
        ])
        self.assertEqual(stats["output"], 1)
        self.assertEqual(stats["extra_copies"], 2)
        props = out[0]["properties"]
        self.assertEqual(props["wr"], "55-1")
        self.assertEqual(props["n"], 2)
        self.assertEqual(props["wrs"], "55-1,55-2")
        self.assertTrue(props["gid"])

    def test_shared_polygon_keeps_each_right_with_its_own_fields(self):
        out, _stats = dedupe([
            feat("47-2200", RING, pd="1956-06-01", y=1956, cfs=8.5, af=410, st="Decreed"),
            feat("47-1100", RING, pd="1891-04-12", y=1891, cfs=1.2, af=80, st="Licensed"),
        ])
        props = out[0]["properties"]
        self.assertEqual(props["wr"], "47-1100")
        self.assertEqual(props["wrs"], "47-1100,47-2200")
        self.assertEqual(props["pd"], "1891-04-12")
        self.assertEqual(props["cfs"], 1.2)
        self.assertEqual(props["af"], 80)
        self.assertEqual(props["st"], "Licensed")
        self.assertNotEqual(props["cfs"], 8.5)
        self.assertNotEqual(props["pd"], "1956-06-01")

    def test_near_identical_geometry_merges(self):
        out, stats = dedupe([feat("1-1", RING), feat("1-2", NEAR)])
        self.assertEqual(stats["output"], 1)
        self.assertEqual(out[0]["properties"]["n"], 2)
        self.assertEqual(quantized_hash({"type": "Polygon", "coordinates": [RING]}),
                         quantized_hash({"type": "Polygon", "coordinates": [NEAR]}))
        self.assertNotEqual(exact_hash({"type": "Polygon", "coordinates": [RING]}),
                            exact_hash({"type": "Polygon", "coordinates": [NEAR]}))

    def test_distinct_fields_stay_separate(self):
        out, stats = dedupe([feat("1-1", RING), feat("1-3", OTHER)])
        self.assertEqual(stats["output"], 2)
        self.assertEqual(stats["dup_groups"], 0)


if __name__ == "__main__":
    unittest.main()
