#!/usr/bin/env python3
import unittest

from owner_name import owner_key, owner_matches, shard_ids_for_name


class OwnerNameTests(unittest.TestCase):
    def test_synthetic_name_matches_collapsed_and_reordered_queries(self):
        published = "MC BRIDE, JANE Q"
        self.assertEqual(owner_key(published), "mcbridejaneq")
        for query in ("mcbride", "mc bride", "McBride", "MC BRIDE, JANE", "jane mcbride"):
            self.assertTrue(owner_matches(published, query), query)
        self.assertFalse(owner_matches(published, "st cloud"))
        self.assertEqual(shard_ids_for_name(published), ["mc", "br", "ja"])


if __name__ == "__main__":
    unittest.main()
