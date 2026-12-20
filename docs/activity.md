# Area activity

The map's Area activity button opens a feed for the selected state and area. Newest first. A row shows the date, the kind of notice, a short title, and the place. Choosing a row closes the feed, moves the map when the notice has a point, and opens the water-right record when the notice is one.

Smart Feeds is the named watch-area workflow, opened from the header. A new feed stays empty until a pin or polygon and at least one topic are set. `/api/feed` remains the basin, district, or radius subscription. Its title is area activity. It includes the water-right changes and the other notice types below. It does not include mailing addresses, phone numbers, or email.

## Static files

| Path | Contents |
| --- | --- |
| `/data/activity/notices.json` | The catalog: notices, plus `notAdded` for sources that were not collected. |
| `/data/activity/ID.json` | Idaho notices. `CO.json`, `UT.json`, and `MT.json` are the other states. |
| `/data/activity/ID.xml` | Idaho Atom. The same pattern is `CO.xml`, `UT.xml`, `MT.xml`, and `all.xml`. |
| `/data/activity/ID.rss` | Idaho RSS. The same pattern is `CO.rss`, `UT.rss`, `MT.rss`, and `all.rss`. |
| `/data/activity/index.json` | The paths above. |

These files are the feed a later paid door could sell. This repo does not take payment.

## Refresh

```bash
node --experimental-strip-types scripts/etl/build_activity.ts
```

Run that weekly, and again after `scripts/etl/run_nightly_events.sh`, so Idaho filings stay current with the event log. Do not install cron. The script reads `public/data/events/all.jsonl` when that file is present, and otherwise the copy published at `https://land-records.pages.dev/data/events/all.jsonl`.

A legal notice and a new application for the same water right are one row. The date is the later of the two, so a new notice of an older application stays in the recent window. Idaho filings are not shown for another state that uses the same area number.

## Notice types in this build

| Type | Source |
| --- | --- |
| New application, transfer application | Idaho Department of Water Resources event log |
| Land sale, land lease, public land order, mineral lease | Federal Register notices, placed in a water area when the notice prints a township and that township falls in one area |
| Mineral lease | BLM Idaho geothermal lease-sale press release, September 17, 2026. Eight counties, so it stays on the Idaho list and is not assigned to one basin |
| Land sale | Utah Trust Lands Administration auction dates on the land-sales page. No sale prices and no parcel names |

## Not added

- County tax sales and tax-deed notices. There is no single official statewide feed for these four states.
- Colorado State Land Board auctions. `https://slb.colorado.gov/` returned HTTP 403 and published no JSON or RSS feed.
- Idaho Department of Lands auctions. The leasing page has no dated list with a place.
- Montana DNRC trust-land sales. The trust-land page does not list dated notices with a place.
- GSA surplus auctions. `https://gsaauctions.gov/` is a personal-property application and did not return land auctions.
- Forest Service timber sales. No timber-sale notice for these states turned up in the Federal Register window.
- Utah Trust Lands parcel results. That page lists sale prices, so the parcel rows are left out. The auction dates are kept.
