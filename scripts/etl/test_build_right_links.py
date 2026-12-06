#!/usr/bin/env python3
import unittest

from build_right_links import geometry_anchor, pod_links, pou_links, rights_of

SQUARE = [[-114.5, 42.7], [-114.4, 42.7], [-114.4, 42.8], [-114.5, 42.8], [-114.5, 42.7]]
BIG = [[-114.5, 42.7], [-114.3, 42.7], [-114.3, 42.9], [-114.5, 42.9], [-114.5, 42.7]]


def pod(wr, lon, lat, owner="", basin=63):
    props = {"wr": wr, "b": basin}
    if owner:
        props["o"] = owner
    return {"type": "Feature", "geometry": {"type": "Point", "coordinates": [lon, lat]}, "properties": props}


def pou(wrs, ring, basin=63):
    props = {"b": basin, "wrs": wrs, "wr": wrs.split(",")[0], "n": wrs.count(",") + 1}
    return {"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [ring]}, "properties": props}


class BuildRightLinks(unittest.TestCase):
    def test_every_diversion_for_a_right_is_kept(self):
        index = pod_links([
            pod("63-10", -116.2, 43.61, "ADA CANAL"),
            pod("63-10", -116.4, 43.70, "ADA CANAL"),
            pod("63-10", -116.2, 43.61, "ADA CANAL"),
            pod("34-1", -113.5, 43.8, "LOST", basin=34),
        ])
        rows = index[63]["63-10"]
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0][2], "ADA CANAL")
        self.assertEqual(list(index[34]), ["34-1"])

    def test_place_centroid_is_listed_on_each_right(self):
        self.assertEqual(rights_of({"wrs": "55-1,55-2", "wr": "55-1"}), ["55-1", "55-2"])
        anchor = geometry_anchor({"type": "Polygon", "coordinates": [SQUARE]})
        self.assertAlmostEqual(anchor[0], -114.45, places=4)
        self.assertAlmostEqual(anchor[1], 42.75, places=4)
        bigger = geometry_anchor({"type": "MultiPolygon", "coordinates": [[SQUARE], [BIG]]})
        self.assertAlmostEqual(bigger[0], -114.4, places=4)
        index = pou_links([pou("63-10,63-11", SQUARE)])
        self.assertEqual(index[63]["63-10"], index[63]["63-11"])
        self.assertEqual(len(index[63]["63-10"]), 1)


if __name__ == "__main__":
    unittest.main()
