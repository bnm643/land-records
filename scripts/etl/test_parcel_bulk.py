#!/usr/bin/env python3
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))

from fetch_wy_parcels import county_name
from parcel_bulk import alias_props
from state_fields import mt_parcel


class ParcelBulkTests(unittest.TestCase):
    def test_alias_props_copies_gdb_field_names(self):
        raw = alias_props(
            {"ParcelID": "123", "OwnerName": "Example Owner", "CountyName": "Gallatin", "GISAcres": 12.5},
            {
                "PARCELID": ("PARCELID", "ParcelID"),
                "CountyName": ("CountyName", "COUNTYNAME"),
                "TotalAcres": ("TotalAcres", "GISAcres"),
            },
        )
        props = mt_parcel(raw)
        self.assertEqual(props["pid"], "123")
        self.assertEqual(props["o"], "Example Owner")
        self.assertEqual(props["cty"], "Gallatin")
        self.assertEqual(props["ac"], 12.5)

    def test_montana_parcel_keeps_gis_acres_when_total_acres_is_missing(self):
        props = mt_parcel({"PARCELID": "1", "COUNTYCD": 16, "GISAcres": 4.5, "OwnerName": "Example Owner"})
        self.assertEqual(props["ac"], 4.5)
        self.assertEqual(props["cty"], "Dawson")

    def test_wyoming_county_names_are_readable(self):
        self.assertEqual(county_name("HOTSPRINGS"), "Hot Springs")
        self.assertEqual(county_name("BIGHORN"), "Big Horn")
        self.assertEqual(county_name("ALBANY"), "Albany")


if __name__ == "__main__":
    unittest.main()
