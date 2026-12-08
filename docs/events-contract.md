# Activity events

Collectors write one JSON object per line. `scripts/etl/build_events.py` checks the lines, keeps one row per event id, and writes the files the map and the feeds read. The map hides Recent activity when the catalog is missing or empty.

This is a discovery feed of published notices. It is not a legal source of record. Email alerts are not part of this version. The Atom feeds are the subscription point. A later mailer can read the same files. Do not add addresses or a mail provider here.

## Fields

| Field | Required | Rule |
| --- | --- | --- |
| `id` | yes | Stable id for this notice. A later line with the same id replaces it when `first_seen` is newer. If `first_seen` ties, the later line wins. |
| `type` | yes | One of `transfer_application`, `new_application`, `permit_issued`, `license_issued`, `change_of_ownership`, `legal_notice`, `other`. |
| `record_id` | yes | The water-right number or application id, as published. |
| `record_kind` | yes | `right` or `application`. |
| `basin` | yes | Basin number as published, as text. |
| `filed` | yes | Date filed, `YYYY-MM-DD`. |
| `status` | yes | Short status, as published. |
| `summary` | yes | One short sentence, at most 280 characters. |
| `source_url` | yes | `http` or `https` link to the official notice. |
| `lat`, `lon` | no | Decimal degrees. Set both or omit both. |
| `first_seen` | yes | Date this notice was first collected, `YYYY-MM-DD`. |
| `example` | no | `true` only on the labeled fixture. Real notices omit it. |
| `protest` | no | Protest deadline, `YYYY-MM-DD`, when the notice publishes one. |
| `application_date` | no | Application date, `YYYY-MM-DD`, when a merged row's `filed` date is the later legal-notice date. |
| `applicant` | no | Applicant name, as published. Transfer applications keep it. Other notices omit it. |
| `current_rights` | no | Current water-right numbers on a transfer, as published. |
| `proposed_rights` | no | Proposed water-right numbers, when the workbook lists any. |
| `cfs`, `acre_feet`, `acres` | no | Totals from the transfer workbook. Zero is kept. Omitted when the cell is empty. |
| `docs_url` | no | Related-documents link, `http` or `https`. On the new-transfers workbook this is the same link as `source_url`. |
| `places` | no | Points already on the Idaho POD and POU indexes for `current_rights`. Each item is `lon`, `lat`, and `kind` (`pod` or `pou`). The build does not invent a point when the right is not in those indexes. Owner names on the index are not copied. |

A transfer's `lat` and `lon`, when present, are the first place above (a diversion point when the index has one). The map does not draw these places until a person selects that transfer.

A legal notice and a new application for the same `record_id` are the same filing. `build_events.py` keeps one row, type `new_application`. `filed` is the later of the application date and the notice date. When the application date is earlier, it is kept in `application_date`. The notice's deadline is kept in `protest`.

## Files the build writes

Drop collector files in a directory of `*.jsonl`, or pass one file.

```bash
python3 scripts/etl/build_events.py --input path/to/events.jsonl
```

Defaults: `--out public/data/events`, `--feeds public/feeds`, `--site https://land-records.pages.dev`.

| Output | Contents |
| --- | --- |
| `public/data/events/all.jsonl` | Every kept event, newest `filed` first. |
| `public/data/events/index.json` | Count, example flag, statewide feed, and one row per basin. |
| `public/data/events/b<basin>.jsonl` | That basin's events. |
| `public/data/events/b<basin>.json` | Count, newest date, type counts, and the feed path. |
| `public/feeds/idaho.xml` | Statewide Atom feed. |
| `public/feeds/basin/<basin>.xml` | One Atom feed for that basin. |
| `public/feeds/right/<record_id>.xml` | One Atom feed for a record id that appears in the log. The id may contain letters, digits, `.`, `_`, and `-`, up to 80 characters. |

A bad line stops the build and leaves the previous outputs in place. The script does not fetch notices.

`public/data/events/` and `public/feeds/` are gitignored. Run the script before `npm run build` when there is a log to publish. `npm run build` copies whatever is in `public/` into `dist/`.

## Fixture

`fixtures/events/example.jsonl` has 20 fictional notices. Every summary contains `EXAMPLE`, and `example` is true. Use it for tests and for a local preview. Do not publish it as if it were an agency record.

```bash
python3 scripts/etl/build_events.py --input fixtures/events/example.jsonl
python3 -m unittest discover -s scripts/etl -p 'test_build_events.py'
```

## Watch a right that has no static file yet

`functions/feeds/right/[id].js` answers `/feeds/right/<id>.xml` when the static file is absent. It reads `/data/events/all.jsonl` on the same site and returns Atom, including an empty feed. A static file from the build is served instead when one exists. `wrangler pages deploy dist` from the repo root picks up `functions/`. Email is still not sent.
