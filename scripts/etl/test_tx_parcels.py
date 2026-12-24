#!/usr/bin/env python3
"""TxGIO StratMap parcel mapper. No network."""

import unittest

from fetch_tx_parcels import KEEP_FIELDS
from state_fields import tx_parcel, tx_parcel_gid


class TexasParcelTests(unittest.TestCase):
    def test_maps_owner_pid_county_acres_and_drops_contact_fields(self):
        props = tx_parcel({
            "OBJECTID": 42,
            "Prop_ID": "102191",
            "GEO_ID": "102050151",
            "OWNER_NAME": "NORTH STREET DESIGN BUILD LLC",
            "NAME_CARE": "PAT LEE",
            "LEGAL_AREA": "1.63",
            "LGL_AREA_UNIT": "Acres",
            "GIS_AREA": "1.62655101",
            "GIS_AREA_UNIT": "Acres",
            "LAND_VALUE": "0",
            "IMP_VALUE": "0",
            "MKT_VALUE": "90541",
            "SITUS_ADDR": "100 SAMPLE ST, AUSTIN, TX 78704",
            "MAIL_ADDR": "5303 AVENUE G BLDG 2, AUSTIN, TX 78751",
            "MAIL_LINE1": "5303 AVENUE G BLDG 2",
            "COUNTY": "TRAVIS",
            "FIPS": "48453",
            "SOURCE": "TRAVIS APPRAISAL DISTRICT",
        })
        self.assertEqual(props["o"], "NORTH STREET DESIGN BUILD LLC")
        self.assertEqual(props["pid"], "102191")
        self.assertEqual(props["cty"], "TRAVIS")
        self.assertEqual(props["ac"], 1.63)
        self.assertEqual(props["src"], "TxGIO StratMap")
        self.assertEqual(props["gid"], tx_parcel_gid("48453", 42, "Travis", "102191"))
        self.assertEqual(set(props), {"o", "pid", "cty", "ac", "src", "gid"})
        blob = " ".join(str(value) for value in props.values()).lower()
        self.assertNotIn("avenue", blob)
        self.assertNotIn("78751", blob)
        self.assertNotIn("90541", blob)
        self.assertNotIn("pat lee", blob)
        self.assertNotIn("sample st", blob)

    def test_gis_acres_fill_when_legal_area_is_blank(self):
        props = tx_parcel({
            "OBJECTID": 7,
            "Prop_ID": "88",
            "OWNER_NAME": "EXAMPLE RANCH LLC",
            "LEGAL_AREA": " ",
            "LGL_AREA_UNIT": "Acres",
            "GIS_AREA": "12.5",
            "GIS_AREA_UNIT": "Acres",
            "COUNTY": "Harris",
            "FIPS": "48201",
        })
        self.assertEqual(props["ac"], 12.5)
        self.assertEqual(props["cty"], "Harris")

    def test_pmb_mailbox_owner_is_dropped(self):
        props = tx_parcel({
            "OBJECTID": 9,
            "Prop_ID": "12",
            "OWNER_NAME": "PMB7822 LLC",
            "COUNTY": "HARRIS",
            "FIPS": "48201",
        })
        self.assertNotIn("o", props)
        self.assertEqual(props["pid"], "12")

    def test_street_in_owner_field_is_dropped(self):
        props = tx_parcel({
            "OBJECTID": 3,
            "Prop_ID": "100",
            "OWNER_NAME": "8797 MONTVIEW BOULEVARD",
            "COUNTY": "Dallas",
            "FIPS": "48113",
        })
        self.assertNotIn("o", props)
        self.assertEqual(props["pid"], "100")

    def test_select_list_omits_mailing_situs_and_values(self):
        joined = ",".join(KEEP_FIELDS).lower()
        for banned in ("mail", "situs", "value", "phone", "email", "care"):
            self.assertNotIn(banned, joined)


if __name__ == "__main__":
    unittest.main()
