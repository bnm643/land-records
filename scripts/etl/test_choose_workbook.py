#!/usr/bin/env python3
"""Pure checks for workbook selection. No network."""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_wd34_accounting import choose_workbook, year_of  # noqa: E402


def main() -> None:
    probes = [
        {"url": "https://example.test/Big-lost-2026-storage-result.xlsx", "status": 404, "magic": "other"},
        {"url": "https://example.test/Big-lost-2025-storage-result.xlsx", "status": 200, "magic": "xlsx"},
        {"url": "https://example.test/2026-big-lost-wr-accounting-report.pdf", "status": 206, "magic": "pdf"},
    ]
    chosen = choose_workbook(probes)
    assert chosen.endswith("2025-storage-result.xlsx"), chosen
    assert year_of(probes[0]["url"]) == 2026
    html_ok = choose_workbook([
        {"url": "https://example.test/2026-storage.xlsx", "status": 200, "magic": "other"},
        {"url": "https://example.test/2024-storage.xlsx", "status": 200, "magic": "xlsx"},
    ])
    assert html_ok.endswith("2024-storage.xlsx"), html_ok
    assert choose_workbook([{"url": "https://example.test/nope.xlsx", "status": 404, "magic": "error"}]) is None
    print("choose_workbook ok")


if __name__ == "__main__":
    main()
