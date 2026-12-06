#!/usr/bin/env python3
"""Map Utah and Montana source rows onto the shared land-records fields.

Phone numbers, emails, mailing addresses, and contact-person fields are never
copied. Owner names are copied only from an owner field the agency publishes.
"""

from __future__ import annotations

import math
import re

UT_USES = {
    "D": "Domestic",
    "I": "Irrigation",
    "M": "Municipal",
    "S": "Stockwatering",
    "P": "Power",
    "X": "Mining",
}

# Montana Department of Revenue county codes on the cadastral service.
MT_COUNTIES = {
    1: "Silver Bow",
    2: "Cascade",
    3: "Yellowstone",
    4: "Missoula",
    5: "Lewis and Clark",
    6: "Gallatin",
    7: "Flathead",
    8: "Fergus",
    9: "Powder River",
    10: "Carbon",
    11: "Phillips",
    12: "Hill",
    13: "Ravalli",
    14: "Custer",
    15: "Lake",
    16: "Dawson",
    17: "Roosevelt",
    18: "Beaverhead",
    19: "Chouteau",
    20: "Valley",
    21: "Toole",
    22: "Big Horn",
    23: "Musselshell",
    24: "Blaine",
    25: "Madison",
    26: "Pondera",
    27: "Richland",
    28: "Powell",
    29: "Rosebud",
    30: "Deer Lodge",
    31: "Teton",
    32: "Stillwater",
    33: "Treasure",
    34: "Sheridan",
    35: "Sanders",
    36: "Judith Basin",
    37: "Daniels",
    38: "Glacier",
    39: "Fallon",
    40: "Sweet Grass",
    41: "McCone",
    42: "Carter",
    43: "Broadwater",
    44: "Wheatland",
    45: "Prairie",
    46: "Granite",
    47: "Meagher",
    48: "Liberty",
    49: "Park",
    50: "Garfield",
    51: "Jefferson",
    52: "Wibaux",
    53: "Golden Valley",
    54: "Mineral",
    55: "Petroleum",
    56: "Lincoln",
}

_EMPTY = {"", "unk", "unknown", "none", "null", "n/a", "na"}
_OWNER_KEYS = ("OWNER", "OWNER_NAME", "OWN_NAME", "OwnerName", "OWNERS", "Owner")


def clean(value) -> str:
    if value is None:
        return ""
    text = " ".join(str(value).split())
    if text.lower() in _EMPTY:
        return ""
    return text


def http_url(value) -> str:
    text = clean(value)
    if text.lower().startswith("https://") or text.lower().startswith("http://"):
        return text
    return ""


def number(value):
    if value is None or value == "":
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(num):
        return None
    return num


def acres(value):
    num = number(value)
    if num is None or num <= 0:
        return None
    rounded = round(num, 2)
    return rounded if rounded > 0 else None


def positive(value):
    num = number(value)
    if num is None or num <= 0:
        return None
    rounded = round(num, 3)
    return rounded if rounded > 0 else None


def year_from_priority(value):
    text = clean(value)
    match = re.match(r"^(\d{4})", text)
    if not match:
        return None
    year = int(match.group(1))
    if year < 1800 or year > 2100:
        return None
    return year


def date_from_priority(value) -> str:
    text = clean(value)
    compact = re.match(r"^(\d{4})(\d{2})(\d{2})$", text)
    if compact:
        year = int(compact.group(1))
        if 1800 <= year <= 2100:
            return f"{compact.group(1)}-{compact.group(2)}-{compact.group(3)}"
    iso = re.match(r"^(\d{4})-(\d{2})-(\d{2})", text)
    if iso:
        year = int(iso.group(1))
        if 1800 <= year <= 2100:
            return f"{iso.group(1)}-{iso.group(2)}-{iso.group(3)}"
    return ""


_PHONE = re.compile(r"(?<!\d)(\(\d{3}\)\s?|\d{3}[-. ])\d{3}[-. ]\d{4}(?!\d)")
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
_POBOX = re.compile(r"\bP\.?\s?O\.?\s*Box\b|\bPOB\s*\d", re.I)
# "CITY ST 12345" anywhere in the value: a mailing-address fragment, not a name.
_CITY_STATE_ZIP = re.compile(r"\b(?:[A-Z]{2}|COUNTY)\s+\d{5}(?:-\d{4})?\b")
_ENTITY_WORD = re.compile(r"\b(LLC|LLLP|CONDO|CONDOMINIUMS?|L\.L\.C|INC|CO|CORP|CORPORATION|LTD|LP|LLP|TRUST|COMPANY|PARTNERSHIP|ASSOCIATION|HOLDINGS|PROPERTIES|ESTATE|FARMS?|RANCH)\b", re.I)
_BARE_STREET = re.compile(
    r"^\d{1,6}\s+(?:[NSEW]{1,2}\.?\s+)?[A-Z0-9 .'#-]+\s"
    r"(?:ST|STREET|RD|ROAD|DR|DRIVE|LN|LANE|AVE|AVENUE|BLVD|WAY|CT|COURT|HWY|HIGHWAY|TRL|TRAIL|CIR|CIRCLE|PL|PLACE)\.?$",
    re.I,
)


def is_bare_street_address(text: str) -> bool:
    """A value that is only a street address ("749 N HILLTOP ROAD"), not a company named for one."""
    text = text.strip()
    return bool(_BARE_STREET.match(text)) and not _ENTITY_WORD.search(text)


def is_contact_fragment(text: str) -> bool:
    """True for a phone number, email, PO box, city/state/ZIP, or bare street address in a name field.
    Business names that start with a street number (an LLC named for its address) are names and stay."""
    return bool(
        _PHONE.search(text) or _EMAIL.search(text) or _POBOX.search(text)
        or _CITY_STATE_ZIP.search(text) or is_bare_street_address(text)
    )


def scrub_owner_text(text: str) -> str:
    """Owner text safe to publish: '' when it is a contact fragment. In a ';' list, bare-address segments are dropped."""
    if not text:
        return ""
    if _PHONE.search(text) or _EMAIL.search(text) or _POBOX.search(text) or _CITY_STATE_ZIP.search(text):
        return ""
    parts = [s.strip() for s in text.split(";")]
    kept = [s for s in parts if s and not is_bare_street_address(s)]
    return "; ".join(kept)


def owner(props: dict) -> str:
    for key in _OWNER_KEYS:
        text = clean(props.get(key))
        if text:
            return scrub_owner_text(text)
    return ""


def ut_uses(value) -> str:
    letters = clean(value).upper()
    words = []
    for letter in letters:
        word = UT_USES.get(letter)
        if word and word not in words:
            words.append(word)
    return ", ".join(words)


def ut_area(wr: str):
    match = re.match(r"^(\d+)\s*-\s*\d+", clean(wr))
    if not match:
        return None
    return int(match.group(1))


def mt_area(wr: str) -> str:
    match = re.match(r"^(\d+[A-Za-z])\b", clean(wr))
    return match.group(1).upper() if match else ""


def _base(props: dict) -> dict:
    out = {}
    who = owner(props)
    if who:
        out["o"] = who
    return out


def ut_pod(props: dict) -> dict:
    out = _base(props)
    wr = clean(props.get("WRNUM"))
    if wr:
        out["wr"] = wr
    area = ut_area(wr)
    if area:
        out["b"] = area
    status = clean(props.get("STATUS"))
    if status:
        out["st"] = status
    source = clean(props.get("SOURCE"))
    if source:
        out["src"] = source
    kind = clean(props.get("TYPE"))
    if kind:
        out["dv"] = kind
    uses = ut_uses(props.get("USES"))
    if uses:
        out["u"] = uses
    when = date_from_priority(props.get("PRIORITY"))
    if when:
        out["pd"] = when
        out["y"] = int(when[:4])
    rate = positive(props.get("CFS"))
    if rate is not None:
        out["cfs"] = rate
    volume = positive(props.get("ACFT"))
    if volume is not None:
        out["af"] = volume
    win = positive(props.get("WIN"))
    if win is not None:
        out["id"] = str(int(win))
    doc = http_url(props.get("WebLink"))
    if not doc and wr:
        doc = f"https://www.waterrights.utah.gov/search/?q={wr}"
    if doc:
        out["doc"] = doc
    return out


def ut_pou(props: dict) -> dict:
    out = {}
    rights = [part.strip() for part in clean(props.get("WRNUMS")).split(",") if part.strip()]
    if rights:
        out["wrs"] = ", ".join(rights)
        out["wr"] = rights[0]
        out["n"] = len(rights)
        area = ut_area(rights[0])
        if area:
            out["b"] = area
        out["doc"] = f"https://www.waterrights.utah.gov/search/?q={rights[0]}"
    size = acres(props.get("POLYGON_ACRES")) or acres(props.get("DOCUMENT_ACRES")) or acres(props.get("ACRES"))
    if size is not None:
        out["ac"] = size
        out["a"] = size
    source = clean(props.get("SOURCE"))
    if source:
        out["src"] = source
    gid = clean(props.get("recordID") or props.get("RECORD_ID"))
    if gid:
        out["gid"] = gid
    return out


def ut_well(props: dict) -> dict:
    out = _base(props)
    win = positive(props.get("WIN"))
    if win is not None:
        out["id"] = str(int(win))
    right = clean(props.get("WRCHEX"))
    if right:
        out["wr"] = right
    kind = clean(props.get("Log_Type"))
    if kind:
        out["dv"] = kind
    doc = http_url(props.get("LINK"))
    if not doc and win is not None:
        doc = f"https://waterrights.utah.gov/wellinfo/welldrilling/wlbrowse.asp?WIN={int(win)}"
    if doc:
        out["doc"] = doc
    return out


def ut_parcel(props: dict, lir: dict | None = None) -> dict:
    joined = dict(props)
    if lir:
        joined.update({key: value for key, value in lir.items() if value not in (None, "")})
    out = _base(joined)
    pid = clean(joined.get("PARCEL_ID") or joined.get("SERIAL_NUM"))
    if pid:
        out["pid"] = pid
    county = clean(joined.get("COUNTY_NAME") or joined.get("County"))
    if county:
        out["cty"] = county
    size = acres(joined.get("PARCEL_ACRES"))
    if size is not None:
        out["ac"] = size
    doc = http_url(joined.get("ASSESSOR_SRC") or joined.get("CoParcel_URL"))
    if doc:
        out["doc"] = doc
    # Tippecanoe feature ids must be numeric, so the object id wins over "County:parcel".
    gid = clean(joined.get("OBJECTID")) or clean(pid and county and f"{county}:{pid}")
    if gid:
        out["gid"] = gid
    return out


def mt_pod(props: dict) -> dict:
    out = _base(props)
    wr = clean(props.get("WR_NUMBER"))
    if wr:
        out["wr"] = wr
    area = mt_area(wr) or clean(props.get("BOCA_CD")).upper()
    if area:
        out["b"] = area
    status = clean(props.get("WR_STATUS"))
    if status:
        out["st"] = status
    source = clean(props.get("SOURCE_NAME"))
    if source:
        out["src"] = source
    kind = clean(props.get("MEANS_OF_DIV"))
    if kind:
        out["dv"] = kind
    uses = clean(props.get("PURPOSES") or props.get("PURPOSE"))
    if uses:
        out["u"] = uses
    when = date_from_priority(props.get("ENF_PRTY_DT_CHAR"))
    if when:
        out["pd"] = when
        out["y"] = int(when[:4])
    elif year_from_priority(props.get("ENF_PRTY_DT_CHAR")):
        out["y"] = year_from_priority(props.get("ENF_PRTY_DT_CHAR"))
    rate = positive(props.get("MAX_FLOW_CFS"))
    if rate is not None:
        out["cfs"] = rate
    volume = positive(props.get("MAX_VOL"))
    if volume is not None:
        out["af"] = volume
    county = clean(props.get("COUNTY"))
    if county:
        out["cty"] = county.title()
    doc = http_url(props.get("URL_SCAN")) or http_url(props.get("URL_ABSTRACT"))
    if doc:
        out["doc"] = doc
    return out


def mt_pou(props: dict) -> dict:
    out = mt_pod(props)
    size = acres(props.get("ACREAGE")) or acres(props.get("MAX_ACRES"))
    if size is not None:
        out["ac"] = size
        out["a"] = size
    gid = clean(props.get("PURS_ID_SEQ") or props.get("OBJECTID"))
    if gid:
        out["gid"] = gid
    return out


def mt_well(props: dict) -> dict:
    """GWIC site. site_name is a location name. Contact fields are not on this layer."""
    out = {}
    gwic = positive(props.get("gwicid"))
    if gwic is not None:
        out["id"] = str(int(gwic))
    county = clean(props.get("county"))
    if county:
        out["cty"] = county.title()
    kind = clean(props.get("site_type"))
    if kind:
        out["dv"] = kind
    depth = positive(props.get("total_depth"))
    if depth is not None:
        out["dep"] = depth
    level = positive(props.get("swl"))
    if level is not None:
        out["swl"] = level
    doc = http_url(props.get("report_link"))
    if not doc and gwic is not None:
        doc = f"https://mbmggwic.mtech.edu/reports/SiteSummary.asp?gwicid={int(gwic)}"
    if doc:
        out["doc"] = doc
    return out


def mt_parcel(props: dict) -> dict:
    out = _base(props)
    pid = clean(props.get("PARCELID") or props.get("Geocode"))
    if pid:
        out["pid"] = pid
    code = props.get("COUNTYCD")
    try:
        county = MT_COUNTIES.get(int(code), "")
    except (TypeError, ValueError):
        county = ""
    if county:
        out["cty"] = county
    size = acres(props.get("TotalAcres"))
    if size is not None:
        out["ac"] = size
    doc = http_url(props.get("PropertyCardLink"))
    if not doc:
        geocode = clean(props.get("Geocode") or props.get("PARCELID")).replace("-", "")
        if geocode:
            doc = f"https://svc.mt.gov/msl/cadastral/?page=PropertyDetails&geocode={geocode}"
    if doc:
        out["doc"] = doc
    gid = clean(props.get("PARCELID") or props.get("Geocode"))
    if gid:
        out["gid"] = gid
    return out


def record_id(props: dict, *keys: str) -> str:
    parts = [clean(props.get(key)) for key in keys]
    parts = [part for part in parts if part]
    return "|".join(parts)
