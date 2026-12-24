#!/usr/bin/env python3
"""PII scan for public land-record extracts and JSON.

Checks (a) every GeoJSONL property key is on the allow list, (b) no value
looks like a formatted phone number, email, PO box, city/state/ZIP, or
private mailbox, (c) owner (`o`) values contain no street address or suite
except a name that includes one. A 10-digit parcel or schedule number is
not a phone. A bare 10-digit phone beside an owner name fails. A bare
street, with or without a suffix word, fails, including a CAMINO street.
A suite number, a PMB number, and a bare BOX number after a person fail.
Owner names themselves are agency-published and allowed.
Decisions use the same rules as state_fields.scrub_owner_text.
"""
import json, os, sys, collections

from state_fields import contact_hits, has_bare_box, has_suite_marker, street_address_status, wy_parcel_owner

ALLOW = {"o","wr","wrs","b","st","src","dv","u","pd","y","cfs","af","id","doc","cty","dep","swl","ac","a","gid","n","pid","name","unit","mname","mtype","oname","holder","purpose","num","mgr"}
# Fields where a URL may legitimately contain digits; skip pattern checks on doc.
SKIP_PATTERN = {"doc"}
_STREET_KEYS = {"o", "value"}

def check_string(k, s, stats, samples, label, wyoming=False):
    for name in contact_hits(s):
        stats["hits"][(k, name)] += 1
        samples.setdefault((k, name), (label, s[:100]))
    if k not in _STREET_KEYS:
        return
    status = street_address_status(s)
    # Wyoming keeps numbered trust and business names, and ATTN contacts, that
    # the generic address scrub would otherwise treat as a street.
    if (
        wyoming
        and k in _STREET_KEYS
        and status == "address"
        and wy_parcel_owner(s) == s
        and not (set(contact_hits(s)) & {"phone", "email", "pobox"})
    ):
        stats["entity_names"] = stats.get("entity_names", 0) + 1
        return
    if status == "address":
        stats["hits"][(k, "street")] += 1
        samples.setdefault((k, "street"), (label, s[:100]))
        if has_suite_marker(s):
            stats["hits"][(k, "suite")] += 1
            samples.setdefault((k, "suite"), (label, s[:100]))
        if has_bare_box(s):
            stats["hits"][(k, "pobox")] += 1
            samples.setdefault((k, "pobox"), (label, s[:100]))
    elif status == "name":
        stats["entity_names"] = stats.get("entity_names", 0) + 1


def scan_props(props, stats, samples, label, wyoming=False):
    for k, v in props.items():
        stats["keys"][k] += 1
        if k not in ALLOW:
            stats["bad_keys"][k] += 1
            samples.setdefault(("key", k), (label, str(v)[:80]))
        if k in SKIP_PATTERN or v is None:
            continue
        check_string(k, str(v), stats, samples, label, wyoming=wyoming)

def _stats():
    return {
        "rows": 0,
        "keys": collections.Counter(),
        "bad_keys": collections.Counter(),
        "hits": collections.Counter(),
        "entity_names": 0,
    }

def scan_geojsonl(path):
    stats = _stats()
    samples = {}
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            f = json.loads(line)
            stats["rows"] += 1
            scan_props(
                f.get("properties") or {},
                stats,
                samples,
                os.path.basename(path),
                wyoming=os.path.basename(path).startswith("wy-parcels"),
            )
    return stats, samples

def scan_json_tree(path):
    """Search/link JSON: arrays of dicts or dict of lists; scan every string."""
    stats = _stats()
    samples = {}
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    def walk(x):
        if isinstance(x, dict):
            stats["rows"] += 1
            for k, v in x.items():
                if isinstance(v, str):
                    check_string(k, v, stats, samples, os.path.basename(path))
                else:
                    walk(v)
        elif isinstance(x, list):
            for i in x:
                walk(i)
        elif isinstance(x, str):
            check_string("value", x, stats, samples, os.path.basename(path))
    walk(data)
    return stats, samples

def main(paths):
    bad = 0
    for p in paths:
        if p.endswith(".geojsonl"):
            st, sm = scan_geojsonl(p)
        else:
            st, sm = scan_json_tree(p)
        flag = bool(st["hits"] or st["bad_keys"])
        bad += flag
        print(f"{'FAIL' if flag else 'ok  '} {p}: rows={st['rows']} keys={dict(st['keys'])} address-named-entities-kept={st.get('entity_names', 0)}")
        for key, n in st["hits"].items():
            print(f"    HIT {key} x{n} e.g. {sm.get(key)}")
        for key, n in st["bad_keys"].items():
            print(f"    BAD KEY {key} x{n} e.g. {sm.get(('key', key))}")
    print("RESULT", "FAIL" if bad else "CLEAN", f"({len(paths)} files)")
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main(sys.argv[1:])
