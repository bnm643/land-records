#!/usr/bin/env python3
"""Filters for sage-grouse classes and Utah winter seasons."""

import unittest

from fetch_wildlife_habitat import class_label, keep_utah_season, state_for_eis


class WildlifeFilters(unittest.TestCase):
    def test_keeps_priority_general_and_important(self):
        self.assertEqual(class_label("PHMA"), "Priority habitat")
        self.assertEqual(class_label("ghma"), "General habitat")
        self.assertEqual(class_label("IHMA"), "Important habitat")
        self.assertEqual(class_label("LCHMA"), "")
        self.assertEqual(class_label("CHMA"), "")

    def test_assigns_the_four_states_from_the_plan_name(self):
        self.assertEqual(state_for_eis("Idaho_PH_ROD"), "ID")
        self.assertEqual(state_for_eis("NWCO_GH_ROD"), "CO")
        self.assertEqual(state_for_eis("MTDK_PH_ROD"), "MT")
        self.assertEqual(state_for_eis("Utah_GH_ROD"), "UT")
        self.assertEqual(state_for_eis("Wyoming_PH_ROD"), "")

    def test_keeps_utah_winter_seasons_only(self):
        self.assertTrue(keep_utah_season("winter"))
        self.assertTrue(keep_utah_season("Winter/Spring"))
        self.assertFalse(keep_utah_season("year-long"))
        self.assertFalse(keep_utah_season("summer"))
        self.assertFalse(keep_utah_season("transition"))


if __name__ == "__main__":
    unittest.main()
