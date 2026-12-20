#!/usr/bin/env python3
"""Parser checks for Idaho dispute sources. Live pages stay out of this file."""

from __future__ import annotations

import unittest

from fetch_disputes import (
    parse_admin_actions,
    parse_docket,
    parse_objection_index,
    parse_status_report,
)


DOCKET = """
REGISTER OF ACTION LIST SHOWING ALL UPCOMING HEARINGS FOR THE PERIOD 12/01/2026 THRU 3/31/2027.
12/15/2026 1:30 (PT) 92-11158 NOTICE RESETTING HEARING ON MOTION TO FILE Y00014
LATE NOTICE OF CLAIM
HEARD BY SPECIAL MASTER: ERIC J WILDMAN
1/13/2027 9:00 (PT) 87-12157 NOTICE SETTING HEARING
00-39576 1:30 monthly conference
REGISTER OF ACTION LIST SHOWING ALL OBJECTIONS AND RESPONSES, FOR THE PERIOD 11/01/2026 THRU 11/30/2026.
NOTHING TO REPORT FOR THIS TIME PERIOD.
REGISTER OF ACTION LIST SHOWING ALL ORDERS, PLEADING AND OTHER DOCUMENTS (EXCEPT OBJECTIONS AND RESPONSES)
95-18274 11/30/2026 RETURNED MAIL: THE DAVID L HAMAN TRUST
65-24319 11/17/2026 ORDER ON PARTIAL DECREE
"""

OBJECTIONS = """
37-23474 12/07/2026 OBJ 01 F/B UNITED STATES OF AMERICA
CLAIMANT: CASA DEL NORTE, LP
CLAIMANT ATTY: SEMANKO, NORMAN M
800 W MAIN STREET STE 1300
BOISE ID 83702 208-562-4900
"""

STATUS = """
61-12440 CASA DEL NORTE, LP AT ISSUE
61-12396 CASA DEL NORTE, LP OBJECTION DUE
37-23474 CASA DEL NORTE, LP AT ISSUE
97-00001 UNITED STATES OF AMERICA RESPONSES DUE
91-07755 UNITED STATES OF AMERICA AS TRIAL SET
00-92095 MOTION TO ADJUDICATE DEFERRED STAYED
63-00161AC WILLIAMS, ROGER PD ISSUED
"""

ACTIONS = """
<table>
<tr><th>Status</th><th>Docket</th><th>Title</th><th>Link</th></tr>
<tr>
<td>Active</td><td>N/A</td>
<td>In re Apps. for Permit Nos. 63-34403, 63-34652, 63-34897, 63-34900, &amp; 63-35522, in the Name of Cat Creek Energy, LLC</td>
<td><a href="https://idwr.idaho.gov/admin-actions/cat-creek-energy/">Learn More</a></td>
</tr>
<tr>
<td>Active</td><td>N/A</td>
<td>Snake River Basin Moratorium</td>
<td><a href="https://idwr.idaho.gov/admin-actions/snake-river-basin-moratorium/">Learn More</a></td>
</tr>
<tr>
<td>Archived</td><td></td>
<td>Application for Transfer No. 84441 in the Name of Example</td>
<td><a href="https://idwr.idaho.gov/admin-actions/example/">Learn More</a></td>
</tr>
</table>
"""


class IdahoDisputeParsers(unittest.TestCase):
    def test_docket_reads_pacific_hearings_and_skips_admin_cases(self):
        hearings, objections = parse_docket(DOCKET)
        self.assertEqual([row["wr"] for row in hearings], ["87-12157", "92-11158"])
        self.assertEqual(hearings[1]["date"], "2026-12-15")
        self.assertIn("LATE NOTICE OF CLAIM", hearings[1]["detail"])
        self.assertNotIn("WILDMAN", hearings[1]["detail"])
        self.assertNotIn("Y00014", hearings[1]["detail"])
        self.assertEqual(objections, [])
        self.assertNotIn("HAMAN", str(hearings) + str(objections))

    def test_objection_index_keeps_the_water_right_and_drops_party_lines(self):
        rows = parse_objection_index(OBJECTIONS)
        self.assertEqual(rows, [{
            "wr": "37-23474",
            "date": "2026-12-07",
            "detail": "Objection filed.",
        }])
        blob = str(rows)
        self.assertNotIn("CASA DEL NORTE", blob)
        self.assertNotIn("SEMANKO", blob)
        self.assertNotIn("208-562-4900", blob)
        self.assertNotIn("MAIN STREET", blob)

    def test_status_report_keeps_open_contested_rows(self):
        rows = parse_status_report(STATUS)
        kinds = {(row["wr"], row["kind"], row["status"]) for row in rows}
        self.assertEqual(kinds, {
            ("61-12440", "court-case", "AT ISSUE"),
            ("37-23474", "court-case", "AT ISSUE"),
            ("97-00001", "filed-objection", "RESPONSES DUE"),
            ("91-07755", "court-case", "TRIAL SET"),
        })
        self.assertTrue(all("CASA" not in row["detail"] for row in rows))

    def test_admin_actions_keep_active_named_water_rights(self):
        rows = parse_admin_actions(ACTIONS)
        self.assertEqual(
            [row["wr"] for row in rows],
            ["63-34403", "63-34652", "63-34897", "63-34900", "63-35522"],
        )
        self.assertTrue(all(row["url"].startswith("https://idwr.idaho.gov/") for row in rows))
        self.assertTrue(all("Cat Creek" not in row["detail"] for row in rows))


if __name__ == "__main__":
    unittest.main()
