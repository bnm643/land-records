#!/usr/bin/env python3
"""County expansion mapper keeps owner, pid, and acres and drops mailing fields."""

import unittest

from fetch_county_expansion import RESTRICTED_CO, SOURCES, convert_feature, normalize_props, valid_geometry


POLY = {
    "type": "Polygon",
    "coordinates": [[[-116.4, 44.4], [-116.3, 44.4], [-116.3, 44.5], [-116.4, 44.4]]],
}


class CountyExpansionTests(unittest.TestCase):
    def test_restricted_colorado_counties_are_not_in_the_source_list(self):
        names = {row["county"] for row in SOURCES}
        for county in RESTRICTED_CO:
            self.assertNotIn(county, names)
        self.assertEqual(len([row for row in SOURCES if row["state"] == "ID"]), 20)
        self.assertEqual(len([row for row in SOURCES if row["state"] == "CO"]), 4)

    def test_adams_maps_owner_pid_and_acres(self):
        source = next(row for row in SOURCES if row["id"] == "adams")
        props = normalize_props(
            source,
            {
                "OBJECTID": 99779,
                "PARCEL_ID": "RP13N01E180001",
                "PM_MAIL_NM": "EXAMPLE OWNER LLC",
                "PM_MAIL_A1": "100 MAIN ST",
                "Acres": 12.5,
            },
        )
        self.assertEqual(props["o"], "EXAMPLE OWNER LLC")
        self.assertEqual(props["pid"], "RP13N01E180001")
        self.assertEqual(props["cty"], "Adams")
        self.assertEqual(props["ac"], 12.5)
        self.assertNotIn("PM_MAIL_A1", props)
        self.assertTrue(props["gid"])

    def test_clark_is_boundaries_only(self):
        source = next(row for row in SOURCES if row["id"] == "clark")
        feature = convert_feature(
            source,
            {"properties": {"OBJECTID": 3, "PARCEL_ID": "BLM", "id": "BLM"}, "geometry": POLY},
        )
        self.assertIsNotNone(feature)
        self.assertNotIn("o", feature["properties"])
        self.assertEqual(feature["properties"]["cty"], "Clark")

    def test_costilla_gid_does_not_collide_with_oit_objectid(self):
        source = next(row for row in SOURCES if row["id"] == "costilla")
        props = normalize_props(
            source,
            {"OBJECTID": 12, "ParcelNum": "1234", "Owner_Name": "COSTILLA OWNER", "Total_Area": 3.2},
        )
        self.assertEqual(props["src"], "Costilla County")
        self.assertEqual(props["gid"], str(8023 * 100_000_000 + 12))
        self.assertEqual(props["o"], "COSTILLA OWNER")

    def test_rejects_empty_geometry(self):
        self.assertFalse(valid_geometry(None))
        self.assertFalse(valid_geometry({"type": "Polygon", "coordinates": []}))
        self.assertTrue(valid_geometry(POLY))


if __name__ == "__main__":
    unittest.main()
