#!/usr/bin/env python3
"""Field mapping for Utah and Montana. No network."""

import unittest

from state_fields import (
    ca_pod,
    ca_well,
    co_parcel,
    flatten_props,
    id_parcel,
    is_contact_fragment,
    mt_parcel,
    mt_pod,
    mt_well,
    nv_pod,
    nv_well,
    or_pod,
    or_well,
    wa_parcel,
    wa_pod,
    wa_pou,
    wa_well,
    owner,
    owner_names,
    scrub_owner_text,
    street_address_status,
    ut_parcel,
    ut_pod,
    ut_pou,
    ut_well,
    wy_parcel,
    wy_parcel_owner,
    wy_permit,
    az_pod,
    az_well,
    nm_pod,
    nm_well,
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



    def test_owner_keys_include_owner1(self):
        self.assertEqual(owner({"owner1": "Example Owner"}), "Example Owner")
        self.assertEqual(
            owner_names({"OWNER1": "Pat Example", "OWNER2": "Example Farms"}),
            "Pat Example / Example Farms",
        )

    def test_idaho_jefferson_qualified_fields_drop_mail(self):
        props = id_parcel({
            "FABRICADMIN.Tax.OBJECTID": 12,
            "FABRICADMIN.Tax.Name": "RP001",
            "DBO.T_PARCEL.PIN": "RP001",
            "DBO.T_PARCEL.OWNER": "Example Owner",
            "DBO.T_PARCEL.SECONDARY_OWNERS": "Example Trust",
            "DBO.T_PARCEL.ACRES": 40.2,
            "DBO.T_PARCEL.MAILAD1": "1 Main St",
            "DBO.T_PARCEL.MAILADCITY": "Rigby",
            "DBO.T_PARCEL.MAILADST": "ID",
            "DBO.T_PARCEL.MAILADZIP": "83442",
            "DBO.T_PARCEL.VALUETOT": 987654,
            "DBO.T_PARCEL.CONTACT": "208-555-0100",
        }, county="Jefferson", fips="16051", source="Jefferson County")
        self.assertEqual(props["o"], "Example Owner / Example Trust")
        self.assertEqual(props["pid"], "RP001")
        self.assertEqual(props["cty"], "Jefferson")
        self.assertEqual(props["ac"], 40.2)
        self.assertEqual(props["src"], "Jefferson County")
        self.assertTrue(props["gid"].isdigit())
        blob = " ".join(str(value) for value in props.values())
        self.assertNotIn("Main", blob)
        self.assertNotIn("83442", blob)
        self.assertNotIn("987654", blob)
        self.assertNotIn("555", blob)

    def test_idaho_its_and_bingham_owner_fields(self):
        its = id_parcel({
            "OBJECTID": 9,
            "PARCEL_ID": "RP99",
            "County": "Teton",
            "FIPS": "16081",
            "ASR_ACRES": 12,
            "OWNER1": "Example Irrigation District",
            "WEBSITE": "https://www.tetoncountyidaho.gov/assessor",
        }, source="Idaho ITS")
        self.assertEqual(its["o"], "Example Irrigation District")
        self.assertEqual(its["cty"], "Teton")
        self.assertEqual(its["src"], "Idaho ITS")
        self.assertNotIn("doc", its)  # county homepage, not a parcel record
        bingham = id_parcel({
            "OBJECTID": 3,
            "RP_Num": "RP03N27E190100",
            "Owner": "Example Owner",
            "Owner2": "Example Owner",
            "Calc_Ac": 159.25,
            "Mail_Add1": "PO Box 1",
        }, county="Bingham", fips="16011", source="Bingham County")
        self.assertEqual(bingham["o"], "Example Owner")
        self.assertEqual(bingham["pid"], "RP03N27E190100")
        self.assertNotIn("PO Box", " ".join(str(v) for v in bingham.values()))

    def test_colorado_parcel_drops_mailing_and_values(self):
        props = co_parcel({
            "OBJECTID": 55,
            "countyName": "Mesa",
            "countyFips": "077",
            "parcel_id": "1234567890",
            "owner": "Example Owner",
            "owner2": "",
            "ownerAdd": "99 Mail Rd",
            "ownAddCty": "Grand Junction",
            "ownAddStt": "CO",
            "ownAddZip": "81501",
            "situsAdd": "10 River Rd",
            "landAcres": 8.5,
            "apprValTot": "250000",
            "URL": "https://example.co.gov/parcel/1234567890",
        })
        self.assertEqual(props["o"], "Example Owner")
        self.assertEqual(props["pid"], "1234567890")
        self.assertEqual(props["cty"], "Mesa")
        self.assertEqual(props["ac"], 8.5)
        self.assertEqual(props["src"], "Colorado OIT")
        self.assertEqual(props["gid"], "55")
        self.assertTrue(props["doc"].startswith("https://example.co.gov/"))
        blob = " ".join(str(value) for value in props.values())
        self.assertNotIn("Mail", blob)
        self.assertNotIn("81501", blob)
        self.assertNotIn("250000", blob)
        self.assertNotIn("River", blob)


    def test_flatten_props_uses_the_last_segment(self):
        flat = flatten_props({"DBO.T_PARCEL.OWNER": "Example Owner", "PIN": "A"})
        self.assertEqual(flat["OWNER"], "Example Owner")
        self.assertEqual(flat["PIN"], "A")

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

    def test_arizona_keeps_published_names_and_drops_mail_and_driller_fields(self):
        props = az_pod({
            "PROGRAM": "36",
            "FILENO": "36-000269.0000",
            "APPNAME": "ARIZONA STATE LAND DEPARTMENT",
            "STATUS": "ACTIVE - ACTIVE",
            "WATERSOURCE": "DEAD HORSE TANK",
            "PRIOR_DT": "12/31/1880",
            "H20_AMT_1": 0.22,
            "H20_UNITS_1": "Acre-Feet Per Annum",
            "WS_DESCR": "LITTLE COLORADO RIVER",
            "ADDRESS1": "1 Main Street",
            "CITY": "Phoenix",
            "ZIP": "85001",
        })
        self.assertEqual(props["o"], "ARIZONA STATE LAND DEPARTMENT")
        self.assertEqual(props["wr"], "36-000269.0000")
        self.assertEqual(props["pd"], "1880-12-31")
        self.assertEqual(props["af"], 0.22)
        blob = " ".join(str(value) for value in props.values())
        self.assertNotIn("Main", blob)
        self.assertNotIn("85001", blob)
        soc = az_pod({"FILE_NO": "15961", "SEQ": "POD", "STATUS": "ACTIVE ACTIVE", "WATERSHED": "SAN PEDRO RIVER"})
        self.assertEqual(soc["wr"], "39-15961")
        self.assertNotIn("pd", soc)
        well = az_well({
            "REGISTRY_ID": "084664",
            "OWNER_NAME": "Example Owner",
            "WELL_DEPTH": 125,
            "WATER_LEVEL": 80,
            "PUMPRATE": 35,
            "COUNTY": "MOHAVE",
            "BASIN_NAME": "LAKE MOHAVE",
            "ADDRESS1": "1 Main Street",
            "CITY": "Topock",
            "ZIP": "86436",
            "DLIC_NUM": "341",
            "WELL_CANCELLED": "N",
        }, {"LAKE MOHAVE": "LMH"})
        self.assertEqual(well["o"], "Example Owner")
        self.assertEqual(well["id"], "55-084664")
        self.assertEqual(well["b"], "LMH")
        self.assertEqual(well["dep"], 125)
        self.assertIn("WellRegistry/Detail.aspx?RegID=84664", well["doc"])
        joined = " ".join(str(value) for value in well.values())
        self.assertNotIn("Main", joined)
        self.assertNotIn("341", joined)

    def test_washington_keeps_published_names_and_drops_mail_and_well_streets(self):
        pod = wa_pod({
            "WR_Doc_NR": "S4-84321-J",
            "business_n": "Example Irrigation District",
            "first_nm": "Pat",
            "last_nm": "Lee",
            "doc_cfs_qt": 1.25,
            "doc_acre_f": 80,
            "acres_irr_": 40,
            "purpose_li": "Irrigation",
            "WR_Doc_Typ": "CE",
            "doc_type_c": "Cert",
            "WR_REPORT_STATUS": "Active",
            "FeatureDetailURL": "https://appswr.ecology.wa.gov/waterrighttrackingsystem/WaterRights/WaterRightSearch.aspx",
            "line1_ad": "100 MAIN ST",
            "mail_ad": "PO BOX 12",
            "city_nm": "Yakima",
            "zip_cd": "98901",
        })
        self.assertEqual(pod["o"], "Example Irrigation District")
        self.assertEqual(pod["wr"], "S4-84321-J")
        self.assertEqual(pod["cfs"], 1.25)
        self.assertEqual(pod["src"], "Surface")
        encoded = " ".join(str(value) for value in pod.values())
        self.assertNotIn("MAIN ST", encoded)
        self.assertNotIn("PO BOX", encoded)
        self.assertNotIn("98901", encoded)

        pou = wa_pou({
            "WR_Doc_NR": "G3-162636CL",
            "PersonLastOrOrganizationNM": "WAGNER",
            "PriorityDate": -2761430400000,
            "InstantaneousQuantity": 50,
            "InstantaneousUnitCode": "GPM",
            "AnnualVolumeQuantity": 12,
            "IrrigatedAreaQuantity": 4,
            "PurposeOfUseTypeCodes": "DG ST IR",
            "WR_Doc_Type_CD": "CL",
            "WaRecProcessStatusTypeCode": "Active",
            "PartyRoleTypeCode": "Owner",
        })
        self.assertEqual(pou["o"], "WAGNER")
        self.assertEqual(pou["gpm"], 50)
        self.assertEqual(pou["src"], "Groundwater")
        self.assertEqual(pou["pd"], "1882-06-30")
        self.assertNotIn("Owner", pou.values())

        well = wa_well({
            "ID": 779987,
            "WellTagNr": "BCJ058",
            "OwnerName": "Sound Transit",
            "CompletedDepth": "19.5",
            "StaticWaterLvl": "8",
            "FlowRateGPM": 12,
            "CountyName": "Pierce",
            "WRIA": "10",
            "WellProjectType": "Water",
            "WellAddress": "South Tacoma Way, Tacoma, 98409",
            "ParcelNumber": "123",
            "DrillerLicenseNumber": "9999",
        })
        self.assertEqual(well["o"], "Sound Transit")
        self.assertEqual(well["id"], "BCJ058")
        self.assertEqual(well["dep"], 19.5)
        self.assertEqual(well["b"], 10)
        encoded = " ".join(str(value) for value in well.values())
        self.assertNotIn("Tacoma Way", encoded)
        self.assertNotIn("9999", encoded)

        parcel = wa_parcel({
            "OBJECTID": 9,
            "PARCEL_ID_NR": "033-123",
            "COUNTY_NM": "33",
            "SITUS_ADDRESS": "100 MAIN ST",
            "VALUE_LAND": 1000,
            "DATA_LINK": "https://blue.kingcounty.com/Assessor/eRealProperty/Detail.aspx?ParcelNbr=123",
        })
        self.assertEqual(parcel["pid"], "033-123")
        self.assertEqual(parcel["cty"], "King")
        self.assertNotIn("o", parcel)
        encoded = " ".join(str(value) for value in parcel.values())
        self.assertNotIn("MAIN ST", encoded)
        self.assertNotIn("1000", encoded)

        named = wa_parcel({
            "OBJECTID": 10,
            "PARCEL_ID_NR": "1",
            "COUNTY_NM": "GraysHarbor",
            "OWNER": "RODRIGUEZ, ALBERT J & ROSEANNE M 47 COMSTOCK COURT",
        })
        self.assertEqual(named["cty"], "Grays Harbor")
        self.assertEqual(named["o"], "RODRIGUEZ, ALBERT J & ROSEANNE M")
        self.assertNotIn("COMSTOCK", named["o"])

    def test_new_mexico_pod_keeps_owner_and_drops_contact_fields(self):
        props = nm_pod({
            "pod_file": "B-00928",
            "own_fname": "Bennie G",
            "own_lname": "Gallegos",
            "addr1": "408 W Santa Fe",
            "city": "Grants",
            "zip": "87020",
            "contact_fn": "Pat",
            "contact_ln": "Lee",
            "status": "PMT",
            "use_": "DOM",
            "total_div": 3,
            "depth_well": 138,
            "depth_wate": 100,
            "basin": "B",
            "county": "CI",
            "grnd_wtr_s": "S",
        })
        self.assertEqual(props["o"], "Bennie G Gallegos")
        self.assertEqual(props["wr"], "B-00928")
        self.assertEqual(props["st"], "Permit")
        self.assertEqual(props["u"], "Domestic")
        self.assertEqual(props["af"], 3)
        self.assertEqual(props["b"], "B")
        self.assertEqual(props["cty"], "Cibola")
        self.assertEqual(props["dep"], 138)
        self.assertEqual(props["swl"], 100)
        blob = " ".join(str(value) for value in props.values())
        self.assertNotIn("Santa Fe", blob)
        self.assertNotIn("87020", blob)
        self.assertNotIn("Pat", blob)

        well = nm_well({
            "pod_file": "RG-12",
            "own_lname": "Tri-State Assoc., Inc.",
            "depth_well": 275,
            "well_tag": "RG01234",
        })
        self.assertEqual(well["id"], "RG01234")
        self.assertEqual(well["dv"], "Well")
        self.assertEqual(well["o"], "Tri-State Assoc., Inc.")

    def test_california_keeps_right_type_priority_and_face_value(self):
        props = ca_pod({
            "APPL_ID": "A010767",
            "FIRST_NAME": "Pat",
            "LAST_NAME": "Lee",
            "WR_STATUS": "Licensed",
            "WR_TYPE": "Appropriative",
            "WR_APP_CLAIM_TYPE": "Pre-1914 Appropriative",
            "WR_APP_SUBTYPE": "Licenses",
            "DIVERSION_TYPE": "Direct Diversion",
            "SOURCE_NAME": "Example Creek",
            "WR_APP_CLAIM_PRIORITYDATE": "1912-06-01",
            "WR_APP_FACEVALUE": 2.8,
            "WR_APP_FACEVALUE_UNIT": "Cubic Feet per Second",
            "FACE_VALUE_AMOUNT": 99,
            "COUNTY": "Sacramento",
            "region": "Sacramento River",
            "PARCEL_NUMBER": "123-456-789",
            "LAST_UPDATE_USER_ID": 9,
            "WellLocation": "1 Main Street",
        })
        self.assertEqual(props["o"], "Pat Lee")
        numbered = ca_pod({
            "APPL_ID": "C003612",
            "LAST_NAME": "U S CLEVELAND NATL FOREST",
            "WR_APP_CLAIM_NAME": "C003612",
        })
        self.assertEqual(numbered["o"], "U S CLEVELAND NATL FOREST")
        self.assertEqual(props["wr"], "A010767")
        self.assertEqual(props["st"], "Licensed")
        self.assertIn("Pre-1914 Appropriative", props["dv"])
        self.assertEqual(props["pd"], "1912-06-01")
        self.assertEqual(props["y"], 1912)
        self.assertEqual(props["cfs"], 2.8)
        self.assertEqual(props["b"], 5)
        blob = " ".join(str(value) for value in props.values())
        self.assertNotIn("123-456", blob)
        self.assertNotIn("Main", blob)
        statement = ca_pod({
            "APPL_ID": "S000115",
            "WR_APP_CLAIM_TYPE": "Riparian",
            "WR_APP_FACEVALUE": 40,
            "WR_APP_FACEVALUE_UNIT": "Acre-feet per Year",
            "LAST_NAME": "Example Ranch",
        })
        self.assertEqual(statement["dv"], "Riparian")
        self.assertEqual(statement["af"], 40)
        well = ca_well({
            "WCRNumber": "WCR2020-001234",
            "CountyName": "Nevada",
            "PlannedUseFormerUse": "Unknown Domestic",
            "RecordType": "New",
            "TotalCompletedDepth": 180,
            "StaticWaterLevel": 22,
            "WellYield": 15,
            "WellYieldUnitofMeasure": "GPM",
            "WCRLinks": "https://cadwr.app.box.com/v/WellCompletionReports/file/670555903181",
            "DrillerName": "Pat Driller",
            "City": "Grass Valley",
            "WellLocation": "11607 View DR",
            "APN": "012-600-017",
            "region": "Sacramento River",
        })
        self.assertEqual(well["id"], "WCR2020-001234")
        self.assertEqual(well["dep"], 180)
        self.assertEqual(well["gpm"], 15)
        self.assertEqual(well["b"], 5)
        joined = " ".join(str(value) for value in well.values())
        self.assertNotIn("Driller", joined)
        self.assertNotIn("View", joined)
        self.assertNotIn("012-600", joined)
        self.assertNotIn("Grass Valley", joined)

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

    def test_wyoming_parcel_keeps_names_and_drops_addresses(self):
        def owner_of(first, second=""):
            return wy_parcel({"ownername1": first, "ownername2": second}).get("o", "")

        self.assertEqual(
            owner_of("EXAMPLE RESERVOIR CORP", "100 SAMPLE ROAD WY 192"),
            "EXAMPLE RESERVOIR CORP",
        )
        self.assertEqual(
            owner_of("EXAMPLE, ALEX B & SAM C", "C/O ABC #12345"),
            "EXAMPLE, ALEX B & SAM C",
        )
        self.assertEqual(
            owner_of("EXAMPLE CREEK RESERVOIR CO", "ATTN: EXAMPLE CREEK CATTLE CO"),
            "EXAMPLE CREEK RESERVOIR CO; ATTN: EXAMPLE CREEK CATTLE CO",
        )
        self.assertEqual(
            owner_of("SAMPLE, DANA L ET AL", "ATTN: SAMPLE, ROBIN"),
            "SAMPLE, DANA L ET AL; ATTN: SAMPLE, ROBIN",
        )
        self.assertEqual(
            owner_of("EXAMPLE IRON RANCH", "ATTN JORDAN SAMPLE"),
            "EXAMPLE IRON RANCH; ATTN JORDAN SAMPLE",
        )
        self.assertEqual(
            owner_of("TESTER, DON", "ATTN : KAY TESTER"),
            "TESTER, DON; ATTN : KAY TESTER",
        )
        self.assertEqual(
            owner_of("EXAMPLE RESERVOIR CORP", "C/O DOE, JANE"),
            "EXAMPLE RESERVOIR CORP; C/O DOE, JANE",
        )
        self.assertEqual(
            owner_of("EXAMPLE REFINING CO", "C/O INDUSTRIAL VALUATION SERVICES"),
            "EXAMPLE REFINING CO; C/O INDUSTRIAL VALUATION SERVICES",
        )
        self.assertEqual(
            owner_of("SAMPLE, BERNIE I TRUSTEE C/O BECKY SAMPLE"),
            "SAMPLE, BERNIE I TRUSTEE C/O BECKY SAMPLE",
        )
        self.assertEqual(
            owner_of("EXAMPLE VILLAGE LLC", "C/O 1022 SAMPLE AVE MHP LLC"),
            "EXAMPLE VILLAGE LLC; C/O 1022 SAMPLE AVE MHP LLC",
        )
        self.assertEqual(
            owner_of("TESTER, REBECCA R", "ATTN: 1200 N 4TH ST LLC"),
            "TESTER, REBECCA R; ATTN: 1200 N 4TH ST LLC",
        )
        self.assertEqual(
            owner_of("TESTER, NEIL D ET UX", "ATTN: 4000 E 12TH ST TRUST 2/13/2024"),
            "TESTER, NEIL D ET UX; ATTN: 4000 E 12TH ST TRUST 2/13/2024",
        )
        self.assertEqual(
            owner_of("EXAMPLE LANDSCAPING LLC", "3075550100"),
            "EXAMPLE LANDSCAPING LLC",
        )
        self.assertEqual(
            owner_of("EXAMPLE DEVELOPERS WYOMING LLC", "(307)555-0100"),
            "EXAMPLE DEVELOPERS WYOMING LLC",
        )
        self.assertEqual(
            owner_of("EXAMPLE CATTLE, INC.", "555-0100"),
            "EXAMPLE CATTLE, INC.",
        )
        self.assertEqual(
            owner_of("EXAMPLE CHURCH CORP", "EXAMPLE CHURCH LDS 555-0101"),
            "EXAMPLE CHURCH CORP; EXAMPLE CHURCH LDS",
        )
        self.assertEqual(
            owner_of("SAMPLE, CLIVE JAMES; JANI LYNN", "ELMWOOD, SAMPLE ROAD, ASH VALE"),
            "SAMPLE, CLIVE JAMES; JANI LYNN",
        )
        self.assertEqual(owner_of("EXAMPLE, PAT Q.", "480 SAMPLE"), "EXAMPLE, PAT Q.")
        self.assertEqual(
            owner_of("EXAMPLE NATIONAL BANK", "C/O LOCATION #1234"),
            "EXAMPLE NATIONAL BANK",
        )
        self.assertEqual(
            owner_of("SAMPLE, CHRIS RAY & LINDA MARIE TRUSTEES", "EXAMPLE ROAD REV LIV TR DTD OCT 6 2017"),
            "SAMPLE, CHRIS RAY & LINDA MARIE TRUSTEES; EXAMPLE ROAD REV LIV TR DTD OCT 6 2017",
        )
        self.assertEqual(
            owner_of("CONNIE J SAMPLE LIVING TRUST", "8/19/2014"),
            "CONNIE J SAMPLE LIVING TRUST; 8/19/2014",
        )
        self.assertEqual(
            owner_of("EXAMPLE AND SAGE REAL ESTATE", "822 SAMPLE STREET LLC"),
            "EXAMPLE AND SAGE REAL ESTATE; 822 SAMPLE STREET LLC",
        )
        self.assertEqual(owner_of("P.O.E.X. LLC", "PARCS PERK SAMPLE"), "P.O.E.X. LLC; PARCS PERK SAMPLE")
        self.assertEqual(owner_of("SAMPLE @ NINE TRUST 8/22/2015", "TESTER LANCE D TTE"), "SAMPLE @ NINE TRUST 8/22/2015; TESTER LANCE D TTE")
        self.assertEqual(owner_of("jane@example.com", "PO BOX 12"), "")
        self.assertEqual(owner_of("Example Owner", "jane.owner@example.com"), "Example Owner")
        self.assertEqual(owner_of("JOHN SMITH", "LARAMIE WY 82070"), "JOHN SMITH")
        self.assertEqual(owner_of("JOHN SMITH PO BOX 12"), "JOHN SMITH")
        self.assertEqual(
            wy_parcel_owner("EXAMPLE RESERVOIR CORP; 100 SAMPLE ROAD WY 192"),
            "EXAMPLE RESERVOIR CORP",
        )
        self.assertEqual(
            wy_parcel_owner("EXAMPLE, ALEX B & SAM C; C/O ABC #12345"),
            "EXAMPLE, ALEX B & SAM C",
        )

    def test_wyoming_parcel_keeps_numbered_trust_and_business_names(self):
        def published(text):
            return wy_parcel_owner(text)

        for name in (
            "904 SAMPLE TR",
            "910 EXAMPLE CT TR",
            "1217 SAMPLE DR TR",
            "20 SAMPLE TEAM TR",
            "2101 SAMPLE TR",
            "1409 EXAMPLE TR",
            "794 SAMPLE TR",
            "16517 EXAMPLE LOOP TR",
            "2018 SAMPLE FAM TR",
            "333 FINANCIAL GROUP",
            "2017 SAMPLE FAM LIV TR",
            "649 SAMPLE LANE TRUST",
            "2020 REVOCABLE TRUSTS",
            "2011 TRUSTS",
        ):
            self.assertEqual(published(name), name, name)
        self.assertEqual(
            published("915 SOUTH SAMPLE IRREVOCABLE; TRUST 7/15/2019"),
            "915 SOUTH SAMPLE IRREVOCABLE; TRUST 7/15/2019",
        )
        self.assertEqual(
            published("1626 SAMPLE TR; C/O DOE, ALBERT JR"),
            "1626 SAMPLE TR; C/O DOE, ALBERT JR",
        )
        self.assertEqual(
            published("SAMPLE, JACOB M. & SAMPLE, MEGHAN L.; 2020 REVOCABLE TRUSTS"),
            "SAMPLE, JACOB M. & SAMPLE, MEGHAN L.; 2020 REVOCABLE TRUSTS",
        )
        self.assertEqual(
            published("TESTER, ROMAS E. & JENNIFER L.; 2011 TRUSTS"),
            "TESTER, ROMAS E. & JENNIFER L.; 2011 TRUSTS",
        )
        self.assertEqual(published("100 SAMPLE ROAD WY 192"), "")
        self.assertEqual(published("480 SAMPLE"), "")
        self.assertEqual(published("C/O ABC #12345"), "")
        self.assertEqual(published("C/O LOCATION #1234"), "")
        self.assertEqual(
            published("EXAMPLE RESERVOIR CORP; 100 SAMPLE ROAD WY 192"),
            "EXAMPLE RESERVOIR CORP",
        )
        self.assertEqual(
            published("SAMPLE, JUAN D; JONI S LIV TRST; SAMPLE, JUAN D; JONI S TRSTEES"),
            "SAMPLE, JUAN D; JONI S LIV TRST; SAMPLE, JUAN D; JONI S TRSTEES",
        )
        self.assertEqual(published("EXAMPLE NAME,"), "EXAMPLE NAME")
        self.assertEqual(published("EXAMPLE NAME-"), "EXAMPLE NAME")
        self.assertEqual(published("EXAMPLE NAME/"), "EXAMPLE NAME")


# Distinct owner values the privacy scan flagged on the Idaho and Colorado extracts.
# Entity names that contain a street stay. Address-only values are dropped.
# A person's name keeps the name and loses the appended address.
ENTITY_NAMES = (
    "18 CHESTNUT STREET L L C",
    "1818 G STREET L L C",
    "183 STATE STREET RIG",
    "407 MAIN ST L L C",
    "823 D STREET L L C",
    "1001 UTE AVE HOA",
    "10150 E VIRGINIA AVENUE 6-104 TR DTD 7/1/2021",
    "10699 CARROL LN LCC",
    "11214 ALLENDALE DRIVE LIMITED",
    "1190-1195 RIVERSIDE DRIVE OWNERS ASSOC",
    "13340 W 8TH AVENUE INTERVIVOS REVOCABLE T",
    "1414 LYDIA DRIVE UNIT 92 LLLC",
    "1544 ZENOBIA STREET COMMON AREA",
    "1870 VINE STREET TOWNHOMES",
    "2051 S FILLMORE ST INVESTMENTS",
    "2080 KIPLING ST INTERVIVOS REVOCABLE TRUS",
    "2163 28TH ST ASSOCIATES",
    "2601 W FLOYD AVE/3295 S BRYANT ST LIMITED",
    "2601 W FLOYD AVE/3295 S BRYANT ST LMT",
    "3155 104TH AVE 16D LLCLES AND / 3155 104TH AVE 16D LLCAP",
    "338 CHERRY DRIVE TOWNHOMES",
    "3400 GRAPE STREET TOWNHOMES",
    "3513 18TH STREET LIMITED",
    "420 WRIGHT ST UNIT 201 REVOCABLE TR",
    "426 OAK ST CONDOS HOMEOWNERS ASSOC",
    "5300 W 56TH AVE JOINT VENTURE",
    "5735 E 13TH AVE COMMON AREA",
    "6375 6377 W 11TH AVE LC",
    "6438 NEWCOMBE STREET HOMEOWNERS ASSN",
    "6527 OTIS STREET RLLP",
    "7085 DOVER WAY LIMITED",
    "7095 BRAUN COURT LIMITED",
    "7273 E 96TH AVE LL / C/O GCRE MANAGEMENT",
    "736 VIVIAN COURT LIMITED",
    "8225 20TH STREET CONDOS UNIT OWNERS",
    "8500 E ORCHARD ROAD RLLP",
    "E-470 PUBLIC HIGHWAY AUTHORITY",
    "GCE FOR 11689 PROGRESS LANE CONDOS",
    "LEGACY LIV 7357 GRANDVIEW AVE UNIT 204 LL",
    "SOUTHLANDS METROPOLITAN DISTRICT #1, CITY OF AURORA, E-470 PUBLIC HIGHWAY AUTHORITY",
    "UNIT OWNERS OF 934 MAIN AVE CONDOS",
)
ADDRESS_ONLY = (
    "12111 MELODY DRIVE 102",
    "1463 FLATTOP CIRCLE UNIT 203, STEAMBOAT SPRINGS, C",
    "1523-1539 XENIA STREET",
    "1723 ROBB STREET 29",
    "2727 IOWA DR UNIT 203",
    "2851-53 S LINCOLN ST",
    "4501 NELSON ROAD 2205",
    "5325 HERITAGE WAY NE",
    "8797 MONTVIEW BOULEVARD",
    "730 17TH ST #340",
    "8751 E HAMPDEN AVE UNIT LL1-4",
    "13982 W BOWLES AVE SUITE 100 LITTLETON LL",
)
APPENDED = {
    "MACCANNELL, LINDA ROSS / 3016 CONRAD DR NW": "MACCANNELL, LINDA ROSS",
    "RODRIGUEZ, ALBERT J & ROSEANNE M 47 COMSTOCK COURT": "RODRIGUEZ, ALBERT J & ROSEANNE M",
}


class OwnerPrivacyTests(unittest.TestCase):

    def test_flagged_set_covers_every_distinct_value(self):
        self.assertEqual(len(ENTITY_NAMES) + len(ADDRESS_ONLY) + len(APPENDED), 55)
        self.assertEqual(len(set(ENTITY_NAMES) | set(ADDRESS_ONLY) | set(APPENDED)), 55)

    def test_entity_names_that_contain_a_street_stay(self):
        for name in ENTITY_NAMES:
            with self.subTest(name=name):
                self.assertEqual(scrub_owner_text(name), name)
                self.assertEqual(owner({"OWNER": name}), name)
                self.assertFalse(is_contact_fragment(name))
                self.assertEqual(street_address_status(name), "name")

    def test_address_only_owner_values_are_dropped(self):
        for name in ADDRESS_ONLY:
            with self.subTest(name=name):
                self.assertEqual(scrub_owner_text(name), "")
                self.assertEqual(owner({"OWNER": name}), "")
                self.assertTrue(is_contact_fragment(name))
                self.assertEqual(street_address_status(name), "address")

    def test_address_appended_to_a_person_is_removed(self):
        for raw, kept in APPENDED.items():
            with self.subTest(raw=raw):
                self.assertEqual(scrub_owner_text(raw), kept)
                self.assertEqual(owner({"OWNER": raw}), kept)
                self.assertTrue(is_contact_fragment(raw))
                self.assertEqual(street_address_status(raw), "address")
                self.assertEqual(street_address_status(kept), "")
                self.assertFalse(is_contact_fragment(kept))

    def test_slash_and_semicolon_lists_drop_only_the_address_segment(self):
        self.assertEqual(
            scrub_owner_text("Example Owner / 749 N HILLTOP ROAD"),
            "Example Owner",
        )
        self.assertEqual(
            scrub_owner_text("ACME LLC; 151 BOLINGER RD; Example Trust"),
            "ACME LLC; Example Trust",
        )
        # A slash between two names keeps the published spacing.
        self.assertEqual(
            scrub_owner_text("STATE OF IDAHO  /  RIVERSIDE INC"),
            "STATE OF IDAHO  /  RIVERSIDE INC",
        )

    def test_structure_names_that_end_like_a_street_stay(self):
        for name in (
            "POTTER SP NO 1 2 PUMP PL",
            "CREEK PUMP 116 QUARTZ LANE",
            "HARMONY D 2 RAMSEY DR",
            "EGGER PIT NO 501 PUMP ST",
            "WELL NO 1 BUKOVEC PLACE",
        ):
            with self.subTest(name=name):
                self.assertEqual(scrub_owner_text(name), name)
                self.assertNotEqual(street_address_status(name), "address")

    def test_bare_streets_without_a_suffix_or_with_a_unit_are_dropped(self):
        samples = (
            "365 W ROW",
            "251 N CREIGHTON",
            "5011 ROCK HOLLOW",
            "475 NORTH THIRD WEST",
            "906 EAST 60TH STREET BUILDING",
            "755 SOUTH BROADWAY",
            "14904 EAST HAMPDEN CIRCLE C2",
            "730 17TH ST #340",
            "12111 MELODY DRIVE 102",
            "2727 IOWA DR UNIT 203",
            "4501 NELSON ROAD 2205",
            "5325 HERITAGE WAY NE",
            "8797 MONTVIEW BOULEVARD",
            "4605 SOUTH LOWELL BLVD C",
            "1723 ROBB STREET 29",
            "8000 PRENTICE C6",
            "5757 S RAPP",
            "5363 S PRESCOTT",
            "2851-53 S LINCOLN ST",
            "1523-1539 XENIA STREET",
        )
        for name in samples:
            with self.subTest(name=name):
                self.assertEqual(scrub_owner_text(name), "")
                self.assertEqual(street_address_status(name), "address")
                self.assertTrue(is_contact_fragment(name))

    def test_street_before_or_after_a_name_keeps_the_name(self):
        cases = {
            "412 EAST FIRST STREE / LEBERKNIGHT TERESA K": "LEBERKNIGHT TERESA K",
            "MACCANNELL, LINDA ROSS / 3016 CONRAD DR NW": "MACCANNELL, LINDA ROSS",
            "RODRIGUEZ, ALBERT J & ROSEANNE M 47 COMSTOCK COURT": "RODRIGUEZ, ALBERT J & ROSEANNE M",
            "HAWKINS DOUGLAS COYLE, 23450 E MORAINE PLACE": "HAWKINS DOUGLAS COYLE",
            "OSBORNE ROGER 3208 PARKSIDE PACIFIC PLACE": "OSBORNE ROGER",
            "PB AND J 13806 E 25TH PL": "PB AND J",
        }
        for raw, kept in cases.items():
            with self.subTest(raw=raw):
                self.assertEqual(scrub_owner_text(raw), kept)
                self.assertEqual(street_address_status(raw), "address")
                self.assertNotEqual(street_address_status(kept), "address")

    def test_suffix_only_remainder_is_dropped(self):
        self.assertEqual(scrub_owner_text("6657 COLORADO BOULEVARD / INC"), "")
        self.assertEqual(street_address_status("6657 COLORADO BOULEVARD / INC"), "address")

    def test_care_of_and_entity_names_that_contain_a_street_stay(self):
        for name in (
            "18 CHESTNUT STREET L L C",
            "HDC 398 SKI IDLEWILD ROAD LLLP",
            "1870 VINE STREET TOWNHOMES",
            "C/O 7 ELEVEN INC",
            "C/O 1963 TILNEY TRUST",
            "7273 E 96TH AVE LL / C/O GCRE MANAGEMENT",
        ):
            with self.subTest(name=name):
                self.assertEqual(scrub_owner_text(name), name)
                self.assertNotEqual(street_address_status(name), "address")
                self.assertFalse(is_contact_fragment(name))

    def test_numbered_structure_and_business_names_stay(self):
        for name in (
            "25 MESA RESERVOIR",
            "7 N DITCH",
            "4 S WELL NO. 1",
            "160 PUMP STATION",
            "POTTER SP NO 1 2 PUMP PL",
            "7 ELEVEN",
            "100 FOLD STUDIO",
            "84 LUMBER",
            "2000 MAIN",
            "41 ROAD",
            "41 RES",
            "32 D",
            "5680 BURGESS NNT DAWSON",
            "4 H CLUB",
            "2 NORTH HOMES",
            "7-11 STORE",
            "100 FOLD STUDIO; CHERI D REDFIELD",
            "HANDLEBAR RANCH PWS UTAH 10035",
            "GARBETT HOMES/11 UNIT BUILDING",
        ):
            with self.subTest(name=name):
                self.assertEqual(scrub_owner_text(name), name)
                self.assertNotEqual(street_address_status(name), "address")

    def test_bare_phone_beside_a_name_is_removed(self):
        cases = {
            "PETUNINA INNA V / 3039951728": "PETUNINA INNA V",
            "TRUNNELL THOMAS L / 3035790592": "TRUNNELL THOMAS L",
        }
        for raw, kept in cases.items():
            with self.subTest(raw=raw):
                self.assertEqual(scrub_owner_text(raw), kept)
                self.assertTrue(is_contact_fragment(raw))
                self.assertFalse(is_contact_fragment(kept))
        self.assertEqual(scrub_owner_text("8002355409 REVOCABLE TRUST"), "8002355409 REVOCABLE TRUST")
        self.assertEqual(scrub_owner_text("1234567890"), "1234567890")

    def test_colorado_entity_names_stay(self):
        for name in (
            "180 DEVELOPMENT INCORPORATED",
            "2334 BROADWAY INVESTORS",
            "1125 BUILDING PARNTERSHIP",
            "801 KALAMATH INVESTMENT",
            "2025 DUMMY PARCEL",
            "2340 S BROADWAY KKC",
            "3200 SOUTH FEDERAL TOWNHOUSES",
            "4839 E COLFAX ASSOCS",
            "3727 GILPIN INCORPORATED",
            "1800 MEDICINE BOW",
            "1800 INGALLS DEVELOPERS",
            "460 SOUTH COLLEGE PLANNED / COMMUNITY ASSOCIATION",
            "1725 EAST PROSPECT BUILDING / PARTNERSHIP RLLP",
        ):
            with self.subTest(name=name):
                self.assertEqual(scrub_owner_text(name), name)
                self.assertNotEqual(street_address_status(name), "address")
                self.assertFalse(is_contact_fragment(name))

    def test_grid_address_is_trimmed_or_dropped(self):
        self.assertEqual(
            scrub_owner_text("115 EAST 900 NORTH USA FOREST SERVICE"),
            "USA FOREST SERVICE",
        )
        self.assertEqual(street_address_status("115 EAST 900 NORTH USA FOREST SERVICE"), "address")
        self.assertEqual(scrub_owner_text("208 W 200 N"), "")
        self.assertEqual(street_address_status("208 W 200 N"), "address")
        self.assertEqual(scrub_owner_text("2000 MAIN"), "2000 MAIN")
        self.assertEqual(scrub_owner_text("41 ROAD"), "41 ROAD")

    def test_bingham_row_pid_is_a_parcel_label(self):
        row = id_parcel({
            "OBJECTID": 4,
            "RP_Num": "365 W ROW",
            "Owner": "365 W ROW",
        }, county="Bingham", fips="16011", source="Bingham County")
        self.assertNotIn("o", row)
        self.assertEqual(row["pid"], "365 W ROW")
        hwy = id_parcel({
            "OBJECTID": 5,
            "RP_Num": "HWY 39 ROW",
            "Owner": "193 N ROW",
        }, county="Bingham", fips="16011", source="Bingham County")
        self.assertEqual(hwy["pid"], "HWY 39 ROW")
        self.assertNotIn("o", hwy)

    def test_colorado_tile_leftovers_keep_the_name(self):
        cases = {
            "BLACK FOREST SOARING SOCIETY / PMB 541": "BLACK FOREST SOARING SOCIETY",
            "TAMAYO CARLOS E, TAMAYO ANNA S PMB766": "TAMAYO CARLOS E, TAMAYO ANNA S",
            "MCKNIGHT, REED H & JOANNE S / 361 S CAMINO DEL RIO": "MCKNIGHT, REED H & JOANNE S",
            "MCKNIGHT, REED & JOANNE / 361 S CAMINO DEL RIO": "MCKNIGHT, REED & JOANNE",
            "NEWBY KENNETH W BOX 830": "NEWBY KENNETH W",
            "GENETTI DAVID P & CRISTY ANN BOX #352": "GENETTI DAVID P & CRISTY ANN",
            "SKEATES RUSSELL T, SKEATES XIUQING BOX 16108": "SKEATES RUSSELL T, SKEATES XIUQING",
            "SMITH, LINDA JEAN / PSC 3 BOX 933": "SMITH, LINDA JEAN",
            "209 KALAMATH SUITE 2 AND 209 KALAMATH SUITE 2": "",
            "GROTE DEBORAH L / BLDG 13 UNIT B": "GROTE DEBORAH L",
            "LAWRENCE CAROLYN JOYCE BLDG 19 UNIT 103": "LAWRENCE CAROLYN JOYCE",
            "BERESFORD MARK W & SHERYL UNIT 6010": "BERESFORD MARK W & SHERYL",
        }
        for raw, kept in cases.items():
            with self.subTest(raw=raw):
                self.assertEqual(scrub_owner_text(raw), kept)
                self.assertTrue(is_contact_fragment(raw))
                self.assertEqual(street_address_status(raw), "address")
                if kept:
                    self.assertFalse(is_contact_fragment(kept))
                    self.assertNotEqual(street_address_status(kept), "address")
        for name in (
            "17859 HWY 20 LLC",
            "211 WEST RIM LLC",
            "801 KALAMATH INVESTMENT",
            "8002355409 REVOCABLE TRUST",
            "BOX 56 LLC",
            "GARBETT HOMES TERRASOL UNIT 38",
            "STOCK WATER (MAIL BOX 1)",
            "KOHLER BUILDING SUPPLY",
        ):
            with self.subTest(name=name):
                self.assertEqual(scrub_owner_text(name), name)
                self.assertFalse(is_contact_fragment(name))
                self.assertNotEqual(street_address_status(name), "address")

    def test_mailing_address_leftovers_keep_the_name(self):
        cases = {
            "7903-7905 MEADE ST WESTMINSTER COLORADO 80030 / DBA GENERATIONAL WEALTH INVESTMENTS LLC": "DBA GENERATIONAL WEALTH INVESTMENTS LLC",
            "KLEIN, DEBORAH 1537 STE 101-104 DURANGO": "KLEIN, DEBORAH",
            "PETRIE RUSSELL G PMB 124": "PETRIE RUSSELL G",
            "ROBERTS, MICHAEL J. & JOSANNE BRANDON J/T PMB 257": "ROBERTS, MICHAEL J. & JOSANNE BRANDON J/T",
            "13982 W BOWLES AVE SUITE 100 LITTLETON LL": "",
        }
        for raw, kept in cases.items():
            with self.subTest(raw=raw):
                self.assertEqual(scrub_owner_text(raw), kept)
                self.assertTrue(is_contact_fragment(raw))
                self.assertEqual(street_address_status(raw), "address")
                if kept:
                    self.assertFalse(is_contact_fragment(kept))
                    self.assertNotEqual(street_address_status(kept), "address")

    def test_schedule_number_with_a_trust_is_not_a_phone(self):
        name = "8002355409 REVOCABLE TRUST"
        self.assertEqual(scrub_owner_text(name), name)
        self.assertFalse(is_contact_fragment(name))
        self.assertEqual(street_address_status(name), "")

    def test_phone_email_pobox_and_zip_are_still_removed(self):
        samples = (
            "Call 435-555-0100",
            "208.555.0199",
            "(307) 555-0100",
            "jane@example.com",
            "PO BOX 12",
            "P.O. Box 8",
            "POB 15",
            "WALLSBURG UT 84082",
            "LOGAN UT 84321-1234",
            "BOISE ID 83702",
            "DENVER CO 80202",
            "KALISPELL MT 59901",
            "FLATHEAD COUNTY 59901",
        )
        for value in samples:
            with self.subTest(value=value):
                self.assertEqual(scrub_owner_text(value), "")
                self.assertEqual(owner({"OWNER": value}), "")
                self.assertTrue(is_contact_fragment(value))

    def test_parcel_mappers_keep_names_and_drop_addresses(self):
        idaho = id_parcel({
            "OBJECTID": 1,
            "PARCEL_ID": "RP1",
            "OWNER": "18 CHESTNUT STREET L L C",
            "OWNER2": "12111 MELODY DRIVE 102",
        }, county="Ada", fips="16001", source="Ada County")
        self.assertEqual(idaho["o"], "18 CHESTNUT STREET L L C")
        self.assertNotIn("MELODY", " ".join(str(value) for value in idaho.values()))

        trimmed = co_parcel({
            "OBJECTID": 2,
            "parcel_id": "99",
            "countyName": "Denver",
            "owner": "RODRIGUEZ, ALBERT J & ROSEANNE M 47 COMSTOCK COURT",
        })
        self.assertEqual(trimmed["o"], "RODRIGUEZ, ALBERT J & ROSEANNE M")
        self.assertNotIn("COMSTOCK", trimmed["o"])

        bare = co_parcel({
            "OBJECTID": 3,
            "parcel_id": "100",
            "countyName": "Denver",
            "owner": "8797 MONTVIEW BOULEVARD",
        })
        self.assertNotIn("o", bare)
        self.assertEqual(bare["pid"], "100")

    def test_colorado_trust_date_street_and_mail_locators(self):
        # A trust date glued to a house number still keeps the date.
        # Suites, mail stops, hash numbers, and spaced lockboxes are locators.
        # An ATTN tail is removed only when it is a mail code. A contact name
        # or department stays, including a second name after that contact.
        # Names, interest clauses, and a street that is itself the entity name
        # stay. Idaho entity-street names stay.
        cases = {
            "OLIVER, SCOTT & LEAH TRUST DTD 5/14/181725 GLENCOE ST": "OLIVER, SCOTT & LEAH TRUST DTD 5/14/18",
            "VILLAGE HILL TRUST SUITE C18432": "VILLAGE HILL TRUST",
            "SRP SUB LLC / C/O INVITATION HOMES STE 300": "SRP SUB LLC / C/O INVITATION HOMES",
            "PENNEY PROPERTY SUB HOLDINGS LLC MS 5213": "PENNEY PROPERTY SUB HOLDINGS LLC",
            "WAL-MART REAL ESTATE BUSINESS TRUST MS 0555": "WAL-MART REAL ESTATE BUSINESS TRUST",
            "SAM'S REAL ESTATE BUSINESS TRUST MS 0555": "SAM'S REAL ESTATE BUSINESS TRUST",
            "MDC COAST 12 LLC / ATTN PM DEPT #17504": "MDC COAST 12 LLC",
            "WOODHAMS SCOTT A / #20591": "WOODHAMS SCOTT A",
            "DILL, FRED H & RUSSELL K (1/2 UND INTEREST EACH) ATTN: #2.44 (14)": "DILL, FRED H & RUSSELL K (1/2 UND INTEREST EACH)",
            "RANGELY & RAVEN PAT. PLACER CLAIMS ETAL / C/O WHITING PETROLEUM LB 78": "RANGELY & RAVEN PAT. PLACER CLAIMS ETAL / C/O WHITING PETROLEUM",
            "SSC PROPERTY HOLDINGS INC / C/O DEPT PT CO 08215": "SSC PROPERTY HOLDINGS INC",
            "PARTNERS PREFERRED YIELD II INC / C/O DEPT-PT-CO 23206": "PARTNERS PREFERRED YIELD II INC",
        }
        self.assertEqual(scrub_owner_text("PETUNINA INNA V / 3039951728"), "PETUNINA INNA V")
        self.assertFalse(is_contact_fragment("PETUNINA INNA V"))
        for raw, kept in cases.items():
            with self.subTest(raw=raw):
                self.assertEqual(scrub_owner_text(raw), kept)
                self.assertEqual(owner({"OWNER": raw}), kept)
                self.assertTrue(is_contact_fragment(raw))
                self.assertEqual(street_address_status(raw), "address")
                self.assertFalse(is_contact_fragment(kept))
                self.assertNotEqual(street_address_status(kept), "address")
        parcel = co_parcel({
            "OBJECTID": 18,
            "parcel_id": "glencoe",
            "countyName": "Denver",
            "owner": "OLIVER, SCOTT & LEAH TRUST DTD 5/14/181725 GLENCOE ST",
        })
        self.assertEqual(parcel["o"], "OLIVER, SCOTT & LEAH TRUST DTD 5/14/18")
        self.assertNotIn("GLENCOE", parcel["o"])
        self.assertNotIn("1725", parcel["o"])
        phone = co_parcel({
            "OBJECTID": 19,
            "parcel_id": "phone",
            "countyName": "Broomfield",
            "owner": "PETUNINA INNA V",
            "owner2": "3039951728",
        })
        self.assertEqual(phone["o"], "PETUNINA INNA V")
        self.assertNotIn("3039951728", phone["o"])
        for name in (
            "7705 W 108TH AVE SUITE 300 LLC",
            "LARAMIE ENERGY, LLC 10433",
            "10150 E VIRGINIA AVENUE 6-104 TR DTD 7/1/2021",
            "HARRIS ALAN W HFP PARTNERS LTD. LB-293",
            "C/O 7 ELEVEN INC",
            "C/O 1963 TILNEY TRUST",
            "18 CHESTNUT STREET L L C",
            "KIMPTOM ACRES WATER ASSOC UNIT #3",
            "CITY OF AURORA / ATTN REAL PROPERTY SERVICES",
            "VOLK RANCH LLLP ATTN: GARY VOLK",
            "DMTST TRUST THE / ATTN SCOTT OPIE TRUSTEE OF DMTST TRUST",
            "US WEST INC / ATTN PROPERTY TAX (, QWEST CORPORATION",
        ):
            with self.subTest(name=name):
                self.assertEqual(scrub_owner_text(name), name)
                self.assertFalse(is_contact_fragment(name))
                self.assertNotEqual(street_address_status(name), "address")
        idaho = id_parcel({
            "OBJECTID": 7,
            "PARCEL_ID": "RP7",
            "OWNER": "US WEST INC / ATTN PROPERTY TAX (, QWEST CORPORATION",
        }, county="Ada", fips="16001", source="Ada County")
        self.assertEqual(idaho["o"], "US WEST INC / ATTN PROPERTY TAX (, QWEST CORPORATION")
        self.assertIn("QWEST CORPORATION", idaho["o"])
        self.assertIn("ATTN PROPERTY TAX", idaho["o"])

    def test_new_mexico_pod_keeps_owner_and_drops_contact_fields(self):
        props = nm_pod({
            "pod_file": "B-00928",
            "own_fname": "Bennie G",
            "own_lname": "Gallegos",
            "addr1": "408 W Santa Fe",
            "city": "Grants",
            "zip": "87020",
            "contact_fn": "Pat",
            "contact_ln": "Lee",
            "status": "PMT",
            "use_": "DOM",
            "total_div": 3,
            "depth_well": 138,
            "depth_wate": 100,
            "basin": "B",
            "county": "CI",
            "grnd_wtr_s": "S",
        })
        self.assertEqual(props["o"], "Bennie G Gallegos")
        self.assertEqual(props["wr"], "B-00928")
        self.assertEqual(props["st"], "Permit")
        self.assertEqual(props["u"], "Domestic")
        self.assertEqual(props["af"], 3)
        self.assertEqual(props["b"], "B")
        self.assertEqual(props["cty"], "Cibola")
        self.assertEqual(props["dep"], 138)
        self.assertEqual(props["swl"], 100)
        blob = " ".join(str(value) for value in props.values())
        self.assertNotIn("Santa Fe", blob)
        self.assertNotIn("87020", blob)
        self.assertNotIn("Pat", blob)

        well = nm_well({
            "pod_file": "RG-12",
            "own_lname": "Tri-State Assoc., Inc.",
            "depth_well": 275,
            "well_tag": "RG01234",
        })
        self.assertEqual(well["id"], "RG01234")
        self.assertEqual(well["dv"], "Well")
        self.assertEqual(well["o"], "Tri-State Assoc., Inc.")


if __name__ == "__main__":
    unittest.main()
