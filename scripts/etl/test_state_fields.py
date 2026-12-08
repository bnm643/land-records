#!/usr/bin/env python3
"""Field mapping for Utah and Montana. No network."""

import unittest

from state_fields import (
    is_contact_fragment, owner, mt_parcel, mt_pod, mt_well,
    nv_pod, nv_well, or_pod, or_well, ut_parcel, ut_pod, ut_pou, ut_well,
    wy_parcel, wy_permit,
)


class FieldTests(unittest.TestCase):
    def test_utah_diversion_keeps_owner_and_drops_contact_fields(self):
        props = ut_pod({
            "WRNUM": "01-1127",
            "OWNER": "Example Canal Co",
            "STATUS": "Certificated",
            "SOURCE": "Logan River",
            "TYPE": "Surface",
            "USES": "IS",
            "PRIORITY": "18890501",
            "CFS": 2.5,
            "ACFT": 0,
            "WIN": 0,
            "WebLink": "https://www.waterrights.utah.gov/search/?q=01-1127",
            "Phone": "801-555-0100",
            "Email": "person@example.com",
            "Contact": "Pat Lee",
        })
        self.assertEqual(props["o"], "Example Canal Co")
        self.assertEqual(props["wr"], "01-1127")
        self.assertEqual(props["b"], 1)
        self.assertEqual(props["pd"], "1889-05-01")
        self.assertEqual(props["cfs"], 2.5)
        self.assertNotIn("af", props)
        self.assertEqual(props["u"], "Irrigation, Stockwatering")
        self.assertTrue(props["doc"].startswith("https://www.waterrights.utah.gov/search/"))
        blob = " ".join(str(value) for value in props.values()).lower()
        self.assertNotIn("555", blob)
        self.assertNotIn("pat lee", blob)
        self.assertNotIn("@", blob)

    def test_utah_place_links_the_first_right(self):
        props = ut_pou({"WRNUMS": " 01-1127, 01-20", "POLYGON_ACRES": 12.25, "recordID": "9"})
        self.assertEqual(props["wr"], "01-1127")
        self.assertEqual(props["n"], 2)
        self.assertEqual(props["ac"], 12.25)
        self.assertIn("q=01-1127", props["doc"])

    def test_utah_well_uses_the_log_page(self):
        props = ut_well({"WIN": 42, "Owner": "Example Owner", "LINK": "https://waterrights.utah.gov/wellinfo/welldrilling/wlbrowse.asp?WIN=42"})
        self.assertEqual(props["id"], "42")
        self.assertEqual(props["o"], "Example Owner")
        self.assertIn("WIN=42", props["doc"])

    def test_utah_parcel_owner_only_when_the_source_has_one(self):
        bare = ut_parcel({
            "PARCEL_ID": "00-00-000-001",
            "County": "Salt Lake",
            "CoParcel_URL": "https://apps.saltlakecounty.gov/assessor/",
            "OWN_TYPE": "Private",
            "RECORDER": "801-555-0100",
        })
        self.assertNotIn("o", bare)
        self.assertEqual(bare["pid"], "00-00-000-001")
        self.assertEqual(bare["cty"], "Salt Lake")
        self.assertNotIn("555", " ".join(bare.values()))
        joined = ut_parcel(
            {"PARCEL_ID": "00-00-000-001", "County": "Salt Lake"},
            {"PARCEL_ACRES": 3.5, "ASSESSOR_SRC": "https://example.gov/parcel", "OWNER_NAME": "Example Owner"},
        )
        self.assertEqual(joined["o"], "Example Owner")
        self.assertEqual(joined["ac"], 3.5)
        self.assertEqual(joined["doc"], "https://example.gov/parcel")

    def test_montana_diversion_prefers_the_scan_page(self):
        props = mt_pod({
            "WR_NUMBER": "76L 30144554",
            "OWNERS": "Example Ranch",
            "WR_STATUS": "ACTIVE",
            "SOURCE_NAME": "Example Creek",
            "MEANS_OF_DIV": "HEADGATE",
            "PURPOSES": "IRRIGATION",
            "ENF_PRTY_DT_CHAR": "1890-06-01",
            "MAX_FLOW_CFS": 1.25,
            "MAX_VOL": 40,
            "COUNTY": "SANDERS",
            "URL_ABSTRACT": "Abstract not available, contact the office",
            "URL_SCAN": "https://dnrwaterrightdocuments.mt.gov/execute-search?Basin=76L&WR_Number=30144554",
            "Phone": "406-555-0100",
        })
        self.assertEqual(props["b"], "76L")
        self.assertEqual(props["o"], "Example Ranch")
        self.assertTrue(props["doc"].startswith("https://dnrwaterrightdocuments.mt.gov/"))
        self.assertNotIn("406", " ".join(str(value) for value in props.values()))

    def test_montana_parcel_names_the_county_and_skips_the_mailing_address(self):
        props = mt_parcel({
            "PARCELID": "56382732101040000",
            "Geocode": "56-3827-32-1-01-04-0000",
            "COUNTYCD": 56,
            "TotalAcres": 27.73,
            "OwnerName": "Example Owner",
            "OwnerAddress1": "1 Main",
            "OwnerCity": "Libby",
            "OwnerZipCode": "59923",
            "PropertyCardLink": "https://svc.mt.gov/msl/cadastral/?page=PropertyDetails&geocode=56382732101040000",
        })
        self.assertEqual(props["o"], "Example Owner")
        self.assertEqual(props["cty"], "Lincoln")
        self.assertEqual(props["ac"], 27.73)
        self.assertEqual(props["pid"], "56382732101040000")
        blob = " ".join(str(value) for value in props.values())
        self.assertNotIn("Main", blob)
        self.assertNotIn("59923", blob)

    def test_gwic_well_links_the_site_summary(self):
        props = mt_well({
            "gwicid": 1,
            "site_name": "Example well",
            "county": "GALLATIN",
            "site_type": "WELL",
            "report_link": "https://mbmggwic.mtech.edu/reports/SiteSummary.asp?gwicid=1",
            "driller": "Pat Lee",
            "phone": "406-555-0199",
        })
        self.assertEqual(props["id"], "1")
        self.assertEqual(props["cty"], "Gallatin")
        self.assertNotIn("o", props)
        self.assertNotIn("Pat", " ".join(props.values()))

    def test_contact_fragments_are_not_owner_names(self):
        self.assertEqual(owner({"OWNER": "WALLSBURG UT 84082"}), "")
        self.assertEqual(owner({"OWNER": "PO BOX 12, LOGAN UT 84321"}), "")
        self.assertEqual(owner({"OWNER": "jane@example.com"}), "")
        self.assertEqual(owner({"OWNER": "Call 435-555-0100"}), "")
        # A company named for its street address is still a name.
        self.assertEqual(owner({"OWNER": "1703 S. MANZANITA DR. LLC"}), "1703 S. MANZANITA DR. LLC")
        self.assertEqual(owner({"OWNERS": "Example Canal Co"}), "Example Canal Co")
        self.assertTrue(is_contact_fragment("MOAB UT 84532-1234"))
        self.assertEqual(owner({"OWNER": "749 N HILLTOP ROAD"}), "")
        self.assertEqual(owner({"OWNER": "360 TETRAULT RD KALISPELL MT 59901 LAND TRUST"}), "")
        self.assertEqual(owner({"OWNER": "133 PRAY RD LLC; LEA A FAIRCHILD"}), "133 PRAY RD LLC; LEA A FAIRCHILD")
        self.assertEqual(owner({"OWNER": "ACME LLC; 151 BOLINGER RD"}), "ACME LLC")
        self.assertEqual(owner({"OWNER": "FLATHEAD COUNTY 59901 2372 MISSION DR N LAND TR"}), "")
        self.assertEqual(owner({"OWNER": "1308 3RD AVE SOUTH CONDO"}), "1308 3RD AVE SOUTH CONDO")

    def test_oregon_keeps_the_published_name_and_drops_the_street(self):
        props = or_pod({
            "name_company": "Example Irrigation",
            "name_first": "Pat",
            "name_last": "Lee",
            "priority_date": 772761600000,
            "rate_cfs": 2.5,
            "acre_feet": 0,
            "source": "Example Creek",
            "use_code_description": "Irrigation",
            "wr_type": "Surface",
            "cert_nbr": "12345",
            "wris_link": "https://apps.wrd.state.or.us/apps/wr/wrinfo/wr_details.aspx?snp_id=2095",
            "street_of_well": "1 Main Street",
            "technician_initials": "PL",
        })
        self.assertEqual(props["o"], "Example Irrigation; Pat Lee")
        self.assertEqual(props["wr"], "Cert 12345")
        self.assertEqual(props["pd"], "1994-06-28")
        self.assertEqual(props["cfs"], 2.5)
        self.assertNotIn("af", props)
        blob = " ".join(str(value) for value in props.values())
        self.assertNotIn("Main", blob)
        self.assertNotIn("PL", blob)
        well = or_well({
            "wl_id": 9,
            "owner_name": "jane@example.com",
            "street_of_well": "1 Main Street",
            "bonded_full_name": "Pat Driller",
            "completed_depth": 120,
            "yield_gpm": 15,
        })
        self.assertNotIn("o", well)
        self.assertEqual(well["id"], "9")
        self.assertNotIn("Main", " ".join(str(value) for value in well.values()))
        self.assertNotIn("Driller", " ".join(str(value) for value in well.values()))

    def test_nevada_owner_is_the_joined_name_only(self):
        props = nv_pod({
            "app": "26208",
            "app_status": "CAN",
            "mou": "IRR",
            "source": "SPR",
            "basin": "007",
            "priority_date": 48240000000,
            "diversion_rate": 2.5,
            "pou_acre_total": 200,
            "permit_record": "https://tools.water.nv.gov/permitinformation.aspx?app=26208",
            "OwnerAddress": "1 Main Street",
            "phone": "775-555-0100",
        }, "Example Ranch")
        self.assertEqual(props["o"], "Example Ranch")
        self.assertEqual(props["st"], "Cancelled")
        self.assertEqual(props["u"], "Irrigation")
        self.assertEqual(props["src"], "Spring")
        self.assertEqual(props["b"], 7)
        self.assertEqual(nv_pod({"basin": "030A", "app": "1"}, "")["b"], 30)
        self.assertEqual(props["pd"], "1971-07-13")
        blob = " ".join(str(value) for value in props.values())
        self.assertNotIn("Main", blob)
        self.assertNotIn("555", blob)
        well = nv_well({
            "WellLog": "123",
            "OwnerCurrent": "Example Owner",
            "OwnerAddress": "1 Main Street",
            "ContractorName": "Pat Driller",
            "ContractorAddress": "2 Side Street",
            "DepthDrilled": 80,
            "StaticWaterLevel": -4,
            "yield": 10,
            "BasinID": "007",
            "WellLogReport": "https://tools.water.nv.gov/welllog.aspx?id=123",
        })
        self.assertEqual(well["o"], "Example Owner")
        self.assertEqual(well["b"], 7)
        self.assertEqual(well["swl"], -4)
        joined = " ".join(str(value) for value in well.values())
        self.assertNotIn("Main", joined)
        self.assertNotIn("Driller", joined)
        self.assertNotIn("Side", joined)

    def test_wyoming_drops_mail_and_the_mixed_rate(self):
        props = wy_permit({
            "permitnumber": "P1",
            "wr_number": "WR1",
            "prioritydate": -372556800000,
            "company": "Example Co",
            "firstname": "Pat",
            "lastname": "Lee",
            "uses": "MIS",
            "facilitytype": "Well",
            "staticwaterlevel_ft": -4,
            "appropriation_gpm": 12,
            "totalflow_cfs_appropriation_gpm": 99,
            "createdby": "staff",
        })
        self.assertEqual(props["o"], "Example Co; Pat Lee")
        self.assertEqual(props["pd"], "1958-03-13")
        self.assertEqual(props["u"], "MIS")
        self.assertEqual(props["swl"], -4)
        self.assertEqual(props["gpm"], 12)
        self.assertNotIn("cfs", props)
        self.assertNotIn("staff", " ".join(str(value) for value in props.values()))
        parcel = wy_parcel({
            "ownername1": "Example Owner",
            "ownername2": "Second Owner",
            "parcelnb": "12-34",
            "jurisdicti": "Albany",
            "landgrossa": 40,
            "mailaddres": "1 Main Street",
            "mailcity": "Laramie",
            "mailstate": "WY",
            "mailzipcod": "82070",
            "locationad": "2 Side Street",
        })
        self.assertEqual(parcel["o"], "Example Owner; Second Owner")
        self.assertEqual(parcel["pid"], "12-34")
        self.assertEqual(parcel["ac"], 40)
        blob = " ".join(str(value) for value in parcel.values())
        self.assertNotIn("Main", blob)
        self.assertNotIn("Laramie", blob)
        self.assertNotIn("82070", blob)
        self.assertNotIn("Side", blob)


if __name__ == "__main__":
    unittest.main()
