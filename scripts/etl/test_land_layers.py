#!/usr/bin/env python3
"""Parsers, clip, and simplify for the national land layers."""

import unittest

from land_common import (
    clip_geometry,
    esri_polygon_to_geojson,
    manager_class,
    parse_grazing,
    parse_nced,
    parse_padus,
    simplify_geometry,
)


SQUARE = {
    "type": "Polygon",
    "coordinates": [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]],
}
STATE = {
    "type": "Polygon",
    "coordinates": [[[1, -1], [3, -1], [3, 3], [1, 3], [1, -1]]],
}


class NcedParser(unittest.TestCase):
    def test_public_fields_and_purpose_label(self):
        parsed = parse_nced({
            "security": "NR",
            "esmthldr": "State land agency",
            "purpose": "FARM",
            "gis_acres": 12.345,
            "year_est": 1998,
            "sitename": "Valley farm",
        })
        self.assertEqual(parsed["holder"], "State land agency")
        self.assertEqual(parsed["purpose"], "Open Space - Farm")
        self.assertEqual(parsed["ac"], 12.35)
        self.assertEqual(parsed["y"], 1998)
        self.assertEqual(parsed["name"], "Valley farm")

    def test_identify_aliases_and_unknown_purpose_omitted(self):
        parsed = parse_nced({
            "Security": "No Restrictions",
            "Easement Holder": "State land agency",
            "Conservation Purpose": "Unknown",
            "GIS Acres": "15.5",
            "Year Established": "1962",
            "Site Name": " ",
        })
        self.assertEqual(parsed["holder"], "State land agency")
        self.assertNotIn("purpose", parsed)
        self.assertNotIn("name", parsed)
        self.assertEqual(parsed["y"], 1962)
        self.assertEqual(parsed["ac"], 15.5)

    def test_withheld_and_no_download_are_dropped(self):
        self.assertIsNone(parse_nced({"security": "W", "esmthldr": "Hidden"}))
        self.assertIsNone(parse_nced({"Security": "No Download", "esmthldr": "Hidden"}))


class PadusParser(unittest.TestCase):
    def test_blm_manager_class_and_labels(self):
        parsed = parse_padus({
            "Mang_Name": "BLM",
            "Mang_Type": "FED",
            "Own_Name": "BLM",
            "Unit_Nm": "Example field office",
            "GIS_Acres": 1000,
        })
        self.assertEqual(parsed["mgr"], "BLM")
        self.assertEqual(parsed["mname"], "Bureau of Land Management")
        self.assertEqual(parsed["mtype"], "Federal")
        self.assertEqual(parsed["unit"], "Example field office")
        self.assertNotIn("oname", parsed)
        self.assertEqual(manager_class("USFS", "FED"), "USFS")
        self.assertEqual(manager_class("SFW", "STAT"), "STATE")

    def test_local_manager_name_when_the_code_is_generic(self):
        parsed = parse_padus({
            "Mang_Name": "CITY",
            "Mang_Type": "LOC",
            "Loc_Mang": "Example city parks",
            "Own_Name": "CNTY",
            "GIS_Acres": 4,
        })
        self.assertEqual(parsed["mgr"], "LOCAL")
        self.assertEqual(parsed["mname"], "Example city parks")
        self.assertEqual(parsed["mtype"], "Local Government")
        self.assertEqual(parsed["oname"], "County Land")


class GrazingParser(unittest.TestCase):
    def test_name_and_number(self):
        parsed = parse_grazing({
            "ALLOT_NAME": "Example allotment",
            "ALLOT_NO": "01234",
            "ST_ALLOT": "ID01234",
            "GIS_ACRES": 640,
        })
        self.assertEqual(parsed["name"], "Example allotment")
        self.assertEqual(parsed["num"], "ID01234")
        self.assertEqual(parsed["ac"], 640)

    def test_placeholder_number_is_omitted(self):
        parsed = parse_grazing({
            "ALLOT_NAME": "Example allotment",
            "ALLOT_NO": "UNK",
            "ST_ALLOT": "XX00000",
        })
        self.assertEqual(parsed["name"], "Example allotment")
        self.assertNotIn("num", parsed)


class Geometry(unittest.TestCase):
    def test_clip_keeps_the_overlap_and_drops_the_outside(self):
        from shapely.geometry import shape

        state = shape(STATE)
        kept = clip_geometry(SQUARE, state)
        self.assertEqual(kept["type"], "Polygon")
        self.assertAlmostEqual(shape(kept).area, 2.0)
        outside = clip_geometry({
            "type": "Polygon",
            "coordinates": [[[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5], [0, 0]]],
        }, state)
        self.assertIsNone(outside)

    def test_invalid_ring_does_not_raise(self):
        from shapely.geometry import shape

        bowtie = {
            "type": "Polygon",
            "coordinates": [[[0, 0], [2, 2], [2, 0], [0, 2], [0, 0]]],
        }
        clip_geometry(bowtie, shape(STATE))

    def test_simplify_drops_colinear_points_and_keeps_the_ring(self):
        geom = simplify_geometry({
            "type": "Polygon",
            "coordinates": [[
                [0, 0], [1, 0], [2, 0], [3, 0], [3, 2], [0, 2], [0, 0],
            ]],
        }, 0.0001)
        self.assertLess(len(geom["coordinates"][0]), 7)
        self.assertEqual(geom["coordinates"][0][0], geom["coordinates"][0][-1])

    def test_esri_outer_ring_becomes_a_polygon(self):
        # Clockwise ring is an Esri outer.
        geom = esri_polygon_to_geojson({
            "rings": [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]],
        })
        self.assertEqual(geom["type"], "Polygon")
        self.assertEqual(len(geom["coordinates"]), 1)


if __name__ == "__main__":
    unittest.main()
