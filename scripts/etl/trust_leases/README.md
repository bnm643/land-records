# Western state-trust grazing & ag lease openings

One owner-free, machine-readable table of state school-trust grazing and agricultural leases that are open
for bid, up for auction, or expiring, for **Montana, Nebraska and Utah** (Arizona is built too but held out of the default run until a full ASLD table is available), plus a small table comparing
state-trust grazing rates with private (USDA NASS) rates per AUM. Built by a zero-inference Python pipeline
(standard library + poppler `pdftotext`) from public agency sources. Every row links to its official source.

**No lessee, permittee or owner names are read, stored or published.** Lease / agreement numbers are kept.
The pipeline fails (non-zero exit, nothing published) if a name-like column, key or value, or any incumbent
name string from a raw source, shows up in an output file.

License: MIT + NO CLAUDE License (MITNC-1.0), see `LICENSE` and https://github.com/the-shop/mitnc

## Outputs (`data/`)

| File | What |
| --- | --- |
| `trust_land_leases.csv` | One row per lease tract (see schema) |
| `trust_land_leases.geojson` | Same rows with geometry (`--per-state` also writes `trust_land_leases_<st>.geojson`) |
| `grazing_rates.csv` / `.json` | State-trust $/AUM next to private NASS $/AUM, with source URLs |
| `meta.json` | Counts per state, geometry match rate, per-source details, warnings, validation result |

Schema (CSV order): `state, county, lease_id, plss_legal, township, range, section, aliquot, acres_total,
acres_grazing, acres_ag, aums, expiration_date, auction_date, min_bid_or_rental, improvement_buyout, status,
source_url, fetched_at_utc`, then extras `meridian, expiration_year, bid_deadline, aus, land_use,
geometry_source, geometry_precision, notes`. `status` is `open_for_bid`, `upcoming_auction`, `auctioned`
(sale held, lease term not ended), `expiring`, or `past`, computed against the run date.

## Sources and what each state provides

| State | Source | Rows are | Geometry |
| --- | --- | --- | --- |
| MT | DNRC "Renewal Tracts Open For Competitive Bid", statewide lessee-free PDF | one per tract (an agreement can have several) | DNRC `Trust_Lands_Surface_Tracts` polygons joined on township/range/section, else BLM section |
| NE | BELF county "expiring leases" pages + county sale-ad PDFs (rental, improvement value, auction date) | one per parcel | BLM PLSS section |
| AZ | ASLD "Expiring Grazing Leases" PDF | one per land number | BLM PLSS section |
| UT | SITLA "Grazing Permits Expiring" table + SITLA permit-polygon layer | one per permit | SITLA permit polygon |

Notes: Utah's table and polygon layer carry the incumbent's name; we never read that column and the ArcGIS query uses a
field whitelist. Utah publishes no PLSS legal, so `plss_legal` is blank. AZ publishes animal units; `aums = AUs x 12`.
MT publishes a renewal year and a bid postmark deadline, not an exact expiry date. NE expiry is assumed to be Dec 31 of the
listed year. Geometry is the whole section (or the state-owned parcels in it), not the clipped aliquot part.

**Arizona (held out):** land.az.gov puts a Cloudflare challenge in front of scripted requests. The pipeline does not try to get
past it. Default runs skip AZ unless a full table is dropped into `manual_inputs/az/`; the committed seed is partial and only
used with an explicit `--only ...,az` (flagged in `meta.json` as `sources.AZ.partial_seed`).

## Run

```bash
python3 scripts/refresh_trust_leases.py              # MT, NE, UT (+AZ if manual_inputs/az/ has a file); fetch (20 h cache), parse, join geometry, validate, publish to data/
python3 scripts/refresh_trust_leases.py --offline    # rebuild from cache/seeds only
python3 scripts/refresh_trust_leases.py --only mt,ne --out /tmp/x   # an explicit list always runs exactly those states
python3 scripts/check_freshness.py                   # non-zero if stale (>10 d), invalid, or AZ is partial
python3 -m unittest discover -s tests
```

Exit codes: 0 published; 1 validation failed (previous `data/` untouched, staged output in `data/.staging`);
2 a source failed hard. Unchanged data is byte-identical between runs (timestamps are kept per state when content is
unchanged), so downstream change detection stays quiet.

Politeness: one process, 0.4 s between live requests, identifying User-Agent, on-disk cache (HTTP 20 h; PLSS geometry 30 d).

## Not legal or survey advice
Agency postings change. Verify against the linked agency record before relying on a lease number, acreage or date.
