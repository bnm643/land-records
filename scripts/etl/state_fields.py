#!/usr/bin/env python3
"""Map state source rows onto the shared land-records fields.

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
_OWNER_KEYS = (
    "OWNER", "OWNER_NAME", "OWN_NAME", "OwnerName", "OWNERS", "Owner",
    "owner",
    "OWNER1", "Owner1", "owner1",
    "OWNER2", "Owner2", "owner2",
    "SECONDARY_OWNERS", "secondary_owners",
    "ADDITIONAL", "Additional", "additional",
)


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
# A bare NANP number (area code and exchange cannot start with 0 or 1).
_NANP = re.compile(r"[2-9]\d{2}[2-9]\d{6}")
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
_POBOX = re.compile(r"\bP\.?\s?O\.?\s*Box\b|\bPOB\s*\d", re.I)
# "BOX 830" and "BOX #352" after a name, without the letters PO.
_BARE_BOX = re.compile(r"\bBOX\s+#?\d+", re.I)
_BARE_BOX_TAIL = re.compile(
    r"(?:^|\s+)((?:PSC\s+\d+\s+)?BOX\s+#?\d+)\s*$",
    re.I,
)
_MAILBOX_PREFIX = re.compile(r"(?:P\.?\s*O\.?|POB|PSC(?:\s+\d+)?)", re.I)
# "CITY ST 12345" or "WESTMINSTER COLORADO 80030": a mailing-address fragment, not a name.
_STATE_NAMES = (
    "ALABAMA|ALASKA|ARIZONA|ARKANSAS|CALIFORNIA|COLORADO|CONNECTICUT|DELAWARE|"
    "FLORIDA|GEORGIA|HAWAII|IDAHO|ILLINOIS|INDIANA|IOWA|KANSAS|KENTUCKY|LOUISIANA|"
    "MAINE|MARYLAND|MASSACHUSETTS|MICHIGAN|MINNESOTA|MISSISSIPPI|MISSOURI|MONTANA|"
    "NEBRASKA|NEVADA|NEW HAMPSHIRE|NEW JERSEY|NEW MEXICO|NEW YORK|NORTH CAROLINA|"
    "NORTH DAKOTA|OHIO|OKLAHOMA|OREGON|PENNSYLVANIA|RHODE ISLAND|SOUTH CAROLINA|"
    "SOUTH DAKOTA|TENNESSEE|TEXAS|UTAH|VERMONT|VIRGINIA|WASHINGTON|WEST VIRGINIA|"
    "WISCONSIN|WYOMING|DISTRICT OF COLUMBIA"
)
# Two-letter state or COUNTY plus ZIP. A spelled state name is handled in _zip_hit.
_CITY_STATE_ZIP = re.compile(r"\b(?:[A-Z]{2}|COUNTY)\s+\d{5}(?:-\d{4})?\b")
_STATE_ZIP = re.compile(rf"\b(?:{_STATE_NAMES})\s+\d{{5}}(?:-\d{{4}})?\b")
# Private mailbox ("PMB 124") and a suite marker ("STE 101", "SUITE 100").
_PMB = re.compile(r"\bPMB\s*#?\d+", re.I)
_PMB_TAIL = re.compile(r"(?:^|\s+)PMB\s*#?\d+[A-Z]?\s*$", re.I)
_SUITE_MARK = re.compile(r"\b(?:STE|SUITE|UNIT|APT|APARTMENT)\b\.?\s+#?\s*[A-Z0-9]", re.I)
# Organization words, including spaced or truncated suffixes from assessor rolls
# ("L L C", "LCC", "LLLC", "LC", "LL", "RLLP", "LMT", "TR", "TRUS").
_ENTITY_WORD = re.compile(
    r"\b("
    r"L\s+L\s+C"
    r"|L\.L\.C\.?"
    r"|CONDOMINIUMS?"
    r"|CONDOS?"
    r"|CORPORATION"
    r"|ASSOCIATES"
    r"|ASSOCIATION"
    r"|PARTNERSHIP"
    r"|PROPERTIES"
    r"|HOLDINGS"
    r"|COMPANY"
    r"|LIMITED"
    r"|TOWNHOMES"
    r"|INCORPORATED"
    r"|INVESTORS?"
    r"|INVESTMENTS?"
    r"|DEVELOPERS?"
    r"|TOWNHOUSES?"
    r"|ASSOCS"
    r"|PARNTERSHIP"
    r"|PARTNERS"
    r"|HOMEOWNERS"
    r"|INTERVIVOS"
    r"|REVOCABLE"
    r"|JOINT\s+VENTURE"
    r"|METROPOLITAN\s+DISTRICT"
    r"|COMMON\s+AREA"
    r"|AUTHORITY"
    r"|LLLC"
    r"|LLLP"
    r"|RLLP"
    r"|LCC"
    r"|LLP"
    r"|LLC(?:[A-Z]+)?"
    r"|INC"
    r"|CORP"
    r"|CO"
    r"|LTD"
    r"|LMT"
    r"|LP"
    r"|LC"
    r"|LL"
    r"|TRUST"
    r"|TRUS"
    r"|TR"
    r"|HOA"
    r"|ASSOC"
    r"|ASSN"
    r"|ESTATE"
    r"|FARMS?"
    r"|RANCH"
    r")\b",
    re.I,
)
_DIR = (
    r"(?:NORTHEAST|NORTHWEST|SOUTHEAST|SOUTHWEST|NORTH|SOUTH|EAST|WEST|"
    r"NE|NW|SE|SW|N|S|E|W)"
)
_SUFFIX = (
    r"BOULEVARD|BOULEVAR|AVENUE|AVENU|STREET|STREE|STRE|CIRCLE|CIRCL|PARKWAY|"
    r"HIGHWAY|TRAIL|COURT|DRIVE|DRIV|PLACE|ROAD|LANE|BLVD|PKWY|HWY|AVE|CIR|TRL|"
    r"WAY|CT|ST|RD|DR|LN|PL"
)
_UNIT = (
    r"(?:"
    r"\#\s*[A-Z0-9][A-Z0-9-]*"
    r"|(?:UNIT|SUITE|STE|APT|APARTMENT|BLDG|BLD|FL|FLOOR|RM|ROOM)\s+[A-Z0-9][A-Z0-9-]*"
    r"|\d{1,6}[A-Z]?"
    r")"
)
_ADDRESS_BODY = (
    rf"(?P<num>\d{{1,6}})(?:\s*-\s*\d{{1,6}})?\s+"
    rf"(?:{_DIR}\b\.?\s+)?"
    rf"[A-Z0-9][A-Z0-9.'#-]*"
    rf"(?:\s+[A-Z0-9][A-Z0-9.'#-]*){{0,4}}\s+"
    rf"\b(?:{_SUFFIX})\b\.?"
    rf"(?:\s+{_DIR}\b\.?)?"
    rf"(?:\s+{_UNIT})?"
    rf"(?:\s*,\s*[A-Z][A-Z .'-]*)*"
)
# Original full-string form ("749 N HILLTOP ROAD"), kept so those values still drop.
_LEGACY_BARE = re.compile(
    r"^\d{1,6}\s+(?:[NSEW]{1,2}\.?\s+)?[A-Z0-9 .'#-]+\s"
    r"(?:ST|STREET|RD|ROAD|DR|DRIVE|LN|LANE|AVE|AVENUE|BLVD|WAY|CT|COURT|HWY|HIGHWAY|TRL|TRAIL|CIR|CIRCLE|PL|PLACE)\.?$",
    re.I,
)
_BARE_STREET = re.compile(rf"^(?:{_ADDRESS_BODY})$", re.I)
_STREET_TEXT = re.compile(_ADDRESS_BODY, re.I)
_ADDRESS_TAIL = re.compile(rf"(?P<addr>{_ADDRESS_BODY})\s*$", re.I)
# Salt Lake grid: "208 W 200 N", or that grid followed by an agency name.
_LEADING_GRID = re.compile(
    rf"^(?P<num>\d{{1,6}})\s+{_DIR}\b\.?\s+\d{{1,6}}\s+{_DIR}\b\.?(?:\s+(?P<rest>.+))?$",
    re.I,
)
# Spanish street type leads the name: "361 S CAMINO DEL RIO".
_CAMINO_TAIL = re.compile(
    rf"(?P<num>\d{{1,6}})\s+(?:{_DIR}\b\.?\s+)?CAMINO\b(?:\s+[A-Z0-9][A-Z0-9'.-]*){{1,5}}$",
    re.I,
)
# "BLDG 13 UNIT B", "BLDG 19 UNIT 103", or "UNIT 6010" after a person's name.
_UNIT_TAIL = re.compile(
    r"(?:^|\s+)(?:"
    r"(?:BLDG|BUILDING)\s+\d+[A-Z]?(?:\s+UNIT\s+[A-Z0-9-]+)?"
    r"|"
    r"UNIT\s+\d+[A-Z]?"
    r")\s*$",
    re.I,
)
# A development or business name, not a person, even when a unit number follows.
_BUSINESS_NAME = {
    "HOMES", "BUILDING", "BLDG", "SUPPLY", "SYSTEMS", "SYSTEM", "WELL", "WELLS",
    "PRODUCTS", "PRODUCT", "CONTRACTOR", "CONTRACTORS", "SOCIETY", "SOLUTIONS",
    "SERVICES", "SERVICE", "GROUP", "CENTER", "MATERIALS", "WHOLESALE",
    "MAINTENANCE", "TERRASOL",
}
# "KLEIN, DEBORAH 1537 STE 101-104 DURANGO": a suite and city after the name.
_SUITE_TAIL = re.compile(
    r"(?P<num>\d{1,6})\s+(?:STE|SUITE|APT|APARTMENT)\b\.?\s+"
    r"[A-Z0-9][A-Z0-9-]*"
    r"(?:\s+[A-Z][A-Z'.-]*)*$",
    re.I,
)
# "13982 W BOWLES AVE SUITE 100 LITTLETON LL": street, suite, and city, then a cut-off LL.
_CUTOFF_LL_ADDRESS = re.compile(
    rf"^\d{{1,6}}(?:\s*-\s*\d{{1,6}})?\s+"
    rf"(?:{_DIR}\b\.?\s+)?"
    rf"(?:[A-Z0-9][A-Z0-9.'#-]*\s+){{1,4}}"
    rf"(?:{_SUFFIX})\b\.?\s+"
    rf"(?:SUITE|STE|UNIT|APT|APARTMENT)\b\.?\s+[A-Z0-9][A-Z0-9-]*"
    rf"(?:\s+[A-Z][A-Z'.-]*){{1,3}}"
    rf"\s+LL$",
    re.I,
)
_PERSON_COMMA = re.compile(
    r"^[A-Z][A-Z'.-]*\s*,\s*[A-Z][A-Z'.-]*(?:\s+(?:&|[A-Z][A-Z'.-]*))*$",
    re.I,
)
_SLASH_LIST = re.compile(r"\s+/\s+")


def _formatted_phone(text: str) -> bool:
    """A phone has separators or parentheses. A 10-digit parcel or schedule number does not."""
    if not text or not _PHONE.search(text):
        return False
    digits = re.sub(r"\D", "", text)
    if re.fullmatch(r"\d{9,12}", digits) and not re.search(r"[-.(]", text):
        return False
    return True


def _bare_phone_segment(text: str) -> bool:
    return bool(_NANP.fullmatch(text.strip()))


def _bare_phone_beside_name(text: str) -> bool:
    """A 10-digit phone that is its own list segment next to an owner name.

    "PETUNINA INNA V / 3039951728" is a phone. "8002355409 REVOCABLE TRUST"
    is one name, and a lone 10-digit schedule number is not a phone.
    """
    phones = 0
    names = 0
    for semi in text.split(";"):
        for part in _SLASH_LIST.split(semi):
            raw = part.strip()
            if not raw:
                continue
            if _bare_phone_segment(raw):
                phones += 1
            else:
                names += 1
    return phones > 0 and names > 0


def _strip_bare_phones(text: str) -> str:
    """Drop a bare phone segment and keep the owner name beside it."""
    if not _bare_phone_beside_name(text):
        return text
    groups = []
    for semi in text.split(";"):
        parts = [part.strip() for part in _SLASH_LIST.split(semi) if part.strip()]
        kept = [part for part in parts if not _bare_phone_segment(part)]
        if kept:
            groups.append(" / ".join(kept))
    return "; ".join(groups)


def _zip_hit(text: str) -> bool:
    """City/state/ZIP. A spelled state counts when the segment is also a street."""
    if not text:
        return False
    if _CITY_STATE_ZIP.search(text):
        return True
    return bool(_STATE_ZIP.search(text) and _STREET_TEXT.search(text))


def contact_hits(text: str) -> list[str]:
    """Phone, email, PO box, and city/state/ZIP patterns present in text."""
    if not text:
        return []
    found = []
    if _formatted_phone(text) or _bare_phone_beside_name(text):
        found.append("phone")
    if _EMAIL.search(text):
        found.append("email")
    if _POBOX.search(text):
        found.append("pobox")
    if _zip_hit(text):
        found.append("zip")
    if _PMB.search(text):
        found.append("pmb")
    return found


def has_bare_box(text: str) -> bool:
    """A BOX number that is not the PO Box phrase. "BOX 56 LLC" is a name, not this."""
    return bool(text and _BARE_BOX.search(text) and not _ENTITY_WORD.search(text))


def has_suite_marker(text: str) -> bool:
    """True when text contains a suite or unit marker such as STE or SUITE."""
    return bool(text and _SUITE_MARK.search(text))


_DIR_WORDS = {
    "N", "S", "E", "W", "NE", "NW", "SE", "SW",
    "NORTH", "SOUTH", "EAST", "WEST",
    "NORTHEAST", "NORTHWEST", "SOUTHEAST", "SOUTHWEST",
}
_SUFFIX_WORDS = {
    "ST", "STREET", "STREE", "STRE", "RD", "ROAD", "DR", "DRIVE", "DRIV",
    "LN", "LANE", "AVE", "AVENUE", "AVENU", "BLVD", "BOULEVARD", "BOULEVAR",
    "WAY", "CT", "COURT", "HWY", "HIGHWAY", "TRL", "TRAIL", "CIR", "CIRCLE",
    "CIRCL", "PL", "PLACE", "PKWY", "PARKWAY",
}
_UNIT_ALONE = {"BUILDING", "BLDG", "BLD"}
_UNIT_NEEDS_ID = {"UNIT", "SUITE", "STE", "APT", "APARTMENT", "FL", "FLOOR", "RM", "ROOM"}
_HOUSE = re.compile(r"^\d{1,6}(?:-\d{1,6})?$")
_STREET_WORD = re.compile(r"^[A-Z0-9][A-Z0-9.'#-]*$", re.I)
_UNIT_ID = re.compile(
    r"^(?:#\s*[A-Z0-9][A-Z0-9-]*|#[A-Z0-9][A-Z0-9-]*|\d{1,6}[A-Z]?|[A-Z]\d{1,4}[A-Z0-9-]*|[A-Z]{1,3}\d[\w-]*|[A-Z])$",
    re.I,
)
_NAME_TOKEN = re.compile(r"^(?:[A-Z]\.?|[A-Z][A-Z'.-]*|&|AND)$", re.I)
_ONLY_SUFFIX = re.compile(
    r"^(?:INC|INCORPORATED|LLC|L\.L\.C\.?|LLLC|LCC|CORP|CORPORATION|LTD|LIMITED|CO|LP|LLP|LL|LC|LMT|COMPANY)\.?$",
    re.I,
)
_CARE_OF = re.compile(r"^C\s*/\s*O\b", re.I)
# Words that mark a ditch, spring, or well name rather than a person.
_STRUCTURE_WORDS = {
    "NO", "NOS", "NUM", "NUMBER", "SP", "SPG", "SPGS", "SPR", "SPRING", "SPRINGS",
    "PUMP", "PUMPS", "PIT", "PITS", "WELL", "WELLS", "DOM", "DITCH", "CANAL",
    "LATERAL", "DRAIN", "DRAINS", "SEEP", "SEEPS", "HEADGATE", "PIPELINE",
    "RESERVOIR", "DIV", "DIVERSION", "PLANT", "INTAKE", "WASTE", "CREEK",
    "GULCH", "DRAW", "FORK",
}
# A number plus these words is a published structure or business name, not a street,
# unless a street suffix is also present ("151 BOLINGER RD" still drops).
_NOT_A_STREET = _STRUCTURE_WORDS | {
    "RES", "POND", "PONDS", "STATION", "TANK", "TANKS", "SYSTEM", "AUG", "PD", "CR",
    "STUDIO", "STORE", "HOMES", "BUILDERS", "CONSTRUCTION", "CONSTRUCTON", "LUMBER",
    "DISTRIBUTOR", "EXCAVATION", "PRODUCTS", "DAIRY", "CLUB", "LIVESTOCK", "COLONY",
    "CENTER", "CTR", "LEASING", "CONCRETE", "IRRIGATION", "CAMPGROUND", "RANCHETTE",
    "BUSINESS", "NNT", "SWPL", "DUMMY", "PARCEL", "MEDICINE",
}
_ALPHA_NAME = re.compile(r"[A-Z][A-Z'.-]{1,}", re.I)
_ORDINAL_NAME = re.compile(r"\d{1,4}(?:ST|ND|RD|TH)", re.I)
_STRONG_UNIT = re.compile(r"[A-Z]{1,3}\d[\w-]*", re.I)


def _token_key(token: str) -> str:
    return token.strip(".").upper()


def _is_direction(token: str) -> bool:
    return _token_key(token) in _DIR_WORDS


def _is_suffix(token: str) -> bool:
    return _token_key(token) in _SUFFIX_WORDS


def _is_unit_id(token: str) -> bool:
    return bool(_UNIT_ID.match(token.strip(",.")))


def _leading_house(token: str) -> int | None:
    match = _HOUSE.match(token)
    if not match:
        return None
    return int(token.split("-", 1)[0])


def _street_name_token(token: str) -> bool:
    """A street-name word, including an ordinal such as 60TH. A bare number is not one."""
    return bool(_ALPHA_NAME.fullmatch(token) or _ORDINAL_NAME.fullmatch(token))


def _bare_address_tokens(text: str) -> bool:
    """True when every token is a house number, street, unit, or city fragment.

    A suffix word is enough ("749 N HILLTOP ROAD", "906 EAST 60TH STREET BUILDING").
    Without a suffix, only a clear street stays an address: a direction plus one or
    two name words ("365 W ROW", "475 NORTH THIRD WEST"), exactly two name words
    ("5011 ROCK HOLLOW"), or a letter-digit unit ("8000 PRENTICE C6"). Small
    numbers and ditch, spring, well, and business words stay names.
    """
    tokens = [part for part in text.replace(",", " , ").split() if part]
    if not tokens:
        return False
    house = _leading_house(tokens[0])
    if house is None:
        return False
    i = 1
    saw_dir = False
    # A leading compass word is the pre-direction when a street name follows.
    if i < len(tokens) and _is_direction(tokens[i]) and i + 1 < len(tokens) and not _is_suffix(tokens[i + 1]):
        saw_dir = True
        i += 1
    names: list[str] = []
    while i < len(tokens) and tokens[i] != ",":
        if _is_suffix(tokens[i]):
            break
        if names and (
            _is_direction(tokens[i])
            or _token_key(tokens[i]) in _UNIT_ALONE
            or _token_key(tokens[i]) in _UNIT_NEEDS_ID
            or _is_unit_id(tokens[i])
        ):
            break
        if not _STREET_WORD.match(tokens[i]):
            return False
        names.append(tokens[i])
        i += 1
        if len(names) > 4:
            return False
    saw_suffix = False
    if i < len(tokens) and _is_suffix(tokens[i]):
        saw_suffix = True
        i += 1
    saw_post = False
    if i < len(tokens) and tokens[i] != "," and _is_direction(tokens[i]):
        saw_dir = True
        saw_post = True
        i += 1
    saw_strong_unit = False
    saw_weak_unit = False
    while i < len(tokens) and tokens[i] != ",":
        key = _token_key(tokens[i])
        if key in _UNIT_ALONE:
            saw_strong_unit = True
            i += 1
            continue
        if key in _UNIT_NEEDS_ID or tokens[i] == "#":
            nxt = tokens[i + 1].strip(",") if i + 1 < len(tokens) else ""
            if not nxt or not _is_unit_id(nxt):
                return False
            saw_strong_unit = True
            i += 2
            continue
        if _is_unit_id(tokens[i]):
            if _STRONG_UNIT.fullmatch(tokens[i].strip(",.")):
                saw_strong_unit = True
            else:
                saw_weak_unit = True
            i += 1
            continue
        return False
    if i < len(tokens) and tokens[i] == ",":
        i += 1
        if i >= len(tokens):
            return False
        while i < len(tokens):
            if tokens[i] == ",":
                i += 1
                continue
            if not re.fullmatch(r"[A-Z]+\.?", tokens[i], re.I):
                return False
            i += 1
    if i != len(tokens) or not names:
        return False
    if saw_suffix:
        return True
    # "208 W 200 N" is a grid address: a number, a direction, another number, a direction.
    if (
        saw_post
        and house >= 100
        and names
        and all(re.fullmatch(r"\d{1,6}", part) for part in names)
    ):
        return True
    if house < 100 or any(_token_key(part) in _NOT_A_STREET for part in names):
        return False
    if saw_strong_unit:
        return all(_street_name_token(part) for part in names)
    if saw_weak_unit:
        return False
    # A direction plus one street word ("365 W ROW"). Two words after the
    # direction are an entity fragment ("2340 S BROADWAY KKC"), not a street.
    if saw_dir and len(names) == 1 and all(_street_name_token(part) for part in names):
        return True
    return (
        not saw_dir
        and len(names) == 2
        and all(_ALPHA_NAME.fullmatch(part) for part in names)
    )


# "FOR" and "AT" mark a development name ("MORNING STAR AT CASTLE PINES"), not a person.
_PLACE_NAME = {"FOR", "AT", "OF", "THE"}
# Diplomatic and military post offices are mailing addresses, not names.
_POST_OFFICE = {"DPO", "APO", "FPO"}
# "DORFSTRASSE 32", "BAHNHOFSTR. 210", "42 RUE DE L'ATHENEE", "LA GOLETA 465".
# STR requires the abbreviating period so "BFPSTR 2" stays a structure name.
# The article form is one street word, so "LA JUNTA WELL NO 1" stays.
_FOREIGN_STREET = re.compile(
    r"^(?:"
    r"[A-Z]{3,}(?:STRASSE|GASSE|WEG|PLATZ|ALLEE|CHAUSSEE)\s+\d{1,6}"
    r"|[A-Z]{3,}STR\.\s+\d{1,6}"
    r"|"
    r"\d{1,6}\s+(?:RUE|VIA|CALLE|AVENIDA|CAMINO|STRASSE|GASSE)\b"
    r"(?:\s+[A-Z0-9][A-Z0-9'.-]*){1,6}"
    r"|"
    r"(?:LA|EL|LOS|LAS|LE|LES)\s+[A-Z][A-Z'.-]{2,}\s+\d{1,6}"
    r")$",
    re.I,
)
# "SOUTH HIGHWAY 21": a whole street word with the number at the end.
# The leading boundary keeps "DISTRICT 13" and "POST 85" from matching.
_NUMBER_LAST_STREET = re.compile(
    rf"(?:^|\s+)(?:{_DIR}\b\.?\s+)?(?:{_SUFFIX})\b\.?\s+(?P<num>\d{{1,6}})\s*$",
    re.I,
)
# "QMAX PROPERTIES LLC SUITE # 200-134", "TRUST SUITE C18432", or "LLC MS 0555".
# A letter may lead the suite id. "MS" is a mail stop. "SUITE 300 LLC" is the
# entity's own name, so a suite that is not at the end stays.
_ENTITY_MAIL_TAIL = re.compile(
    r"(?:^|\s+)(?:"
    r"(?:STE|SUITE|APT|APARTMENT)\b\.?\s+#?\s*[A-Z]?\d[A-Z0-9-]*"
    r"|(?:MAIL\s*STOP|MAILSTOP|MSC|MS)\b\.?\s+#?\s*\d[A-Z0-9-]*"
    r")\s*$",
    re.I,
)
# "WOODHAMS SCOTT A / #20591": the segment is only a hash number.
_HASH_LOCATOR = re.compile(r"^#\s*[A-Z]?\d[\dA-Z-]*$", re.I)
# "ATTN PM DEPT #17504" or "ATTN: #2.44 (14)" is a mail code.
# "ATTN: GARY VOLK" and "ATTN REAL PROPERTY SERVICES" are a contact and a department.
_ATTN_TAIL = re.compile(r"(?:^|\s+)ATTN\b\s*:?\s*(?P<payload>.*)$", re.I)
_ATTN_HASH = re.compile(r"#\s*\d")
# "LB 78" is a lockbox. Hyphenated "LB-293" stays with the name.
_LOCKBOX_TAIL = re.compile(r"(?:^|\s+)LB\s+#?\d+\s*$", re.I)
# "DTD 5/14/181725 GLENCOE ST": the year runs into the house number.
_TRUST_DATED_TAIL = re.compile(
    r"^(?P<head>.*\bDTD\s+)(?P<md>\d{1,2}/\d{1,2}/)(?P<tail>\d{2,}.*)$",
    re.I,
)
# A company suffix, not a water association. "WATER ASSOC UNIT #3" is a system name.
_COMPANY_MAIL = re.compile(
    r"\b(?:LLC(?:[A-Z]+)?|L\s+L\s+C|L\.L\.C\.?|INC|INCORPORATED|LTD|LIMITED|"
    r"CORP|CORPORATION|LP|LLP|LLLP)\b",
    re.I,
)
_ENTITY_UNIT_TAIL = re.compile(r"(?:^|\s+)UNIT\s+#?\s*\d[A-Z0-9-]*\s*$", re.I)


def is_bare_street_address(text: str) -> bool:
    """A value that is only a street address, not a company or person named for one.

    A unit, suite, "#", building, trailing compass direction, or city fragment
    still counts, as does a number plus a street name with no suffix word
    ("365 W ROW", "5011 ROCK HOLLOW"). "1703 S. MANZANITA DR. LLC" is a name.
    """
    text = text.strip()
    if not text or _ENTITY_WORD.search(text) or _CARE_OF.match(text):
        return False
    return bool(
        _bare_address_tokens(text)
        or _LEGACY_BARE.match(text)
        or _BARE_STREET.match(text)
        or _CAMINO_TAIL.fullmatch(text)
        or _FOREIGN_STREET.fullmatch(text)
    )


def _name_beside_address(prefix: str, house_number: int) -> bool:
    """True when the text before a street is a person or short name, not a structure or a bare suffix."""
    collapsed = " ".join(prefix.split())
    if not collapsed or _ONLY_SUFFIX.match(collapsed):
        return False
    if _PERSON_COMMA.match(collapsed):
        return True
    if house_number < 10:
        return False
    tokens = [part.strip(",.") for part in collapsed.replace(",", " ").split() if part.strip(",.")]
    if not tokens or any(_token_key(part) in _STRUCTURE_WORDS for part in tokens):
        return False
    if not all(_NAME_TOKEN.match(part) for part in tokens):
        return False
    letters = [re.sub(r"[^A-Z]", "", part, flags=re.I) for part in tokens if part.upper() not in {"&", "AND"}]
    return any(len(item) >= 2 for item in letters)


def _strip_pmb(text: str) -> str:
    """Drop a private-mailbox number, including "PMB766" and a PMB-only segment."""
    match = _PMB_TAIL.search(text)
    if not match:
        return text
    return text[: match.start()].strip(" \t,;")


def _strip_bare_box(text: str) -> str:
    """Drop a bare BOX number after a person's name. A PO box or PSC box segment goes away."""
    match = _BARE_BOX_TAIL.search(text)
    if not match:
        return text
    prefix = text[: match.start()].strip(" \t,;/")
    if not prefix or _MAILBOX_PREFIX.fullmatch(prefix):
        return ""
    digits = re.search(r"\d+", match.group(1))
    house = int(digits.group()) if digits else 100
    if _name_beside_address(prefix, house):
        return prefix
    return text


def _and_only_addresses(text: str) -> bool:
    """True when every piece joined by AND is itself a street address."""
    parts = re.split(r"\s+AND\s+", text.strip(), flags=re.I)
    if len(parts) < 2:
        return False
    return all(is_bare_street_address(part.strip()) for part in parts)


def _strip_camino(text: str) -> str:
    match = _CAMINO_TAIL.search(text)
    if not match or match.start() == 0:
        return text
    prefix = text[: match.start()].strip(" \t,;/")
    if prefix and _name_beside_address(prefix, int(match.group("num"))):
        return prefix
    return text


def _strip_unit_tail(text: str) -> str:
    """Drop a building or unit number after a person's name. Leave "11 UNIT BUILDING"."""
    match = _UNIT_TAIL.search(text)
    if not match:
        return text
    prefix = text[: match.start()].strip(" \t,;/")
    if not prefix:
        return ""
    keys = [_token_key(part) for part in prefix.split()]
    # "DPO UNIT 9800" is a mailing address. Drop the whole segment.
    if keys and all(key in _POST_OFFICE for key in keys):
        return ""
    # "MORNING STAR AT CASTLE PINES BUILDING 12" is the owner name.
    if any(key in _PLACE_NAME or key in _BUSINESS_NAME for key in keys):
        return text
    digits = re.search(r"\d+", match.group(0))
    house = int(digits.group()) if digits else 100
    if _name_beside_address(prefix, house):
        return prefix
    return text


def _strip_suite_tail(text: str) -> str:
    """Drop a suite and city that follow a person's name."""
    match = _SUITE_TAIL.search(text)
    if not match or match.start() == 0:
        return text
    prefix = text[: match.start()].strip(" \t,;/")
    if prefix and _name_beside_address(prefix, int(match.group("num"))):
        return prefix
    return text


def _strip_appended_address(text: str) -> str:
    """Drop a street address that follows a person's name. Leave structure names unchanged."""
    match = _ADDRESS_TAIL.search(text)
    if not match or match.start("addr") == 0:
        return text
    prefix = text[: match.start("addr")].strip(" \t,;/")
    if prefix and _name_beside_address(prefix, int(match.group("num"))):
        return prefix
    return text


def _strip_trust_date_street(text: str) -> str:
    """Drop a street glued to or following a trust date. Keep the date.

    "DTD 5/14/181725 GLENCOE ST" is 5/14/18 and then 1725 GLENCOE ST.
    A four-digit year from 1900 through 2099 stays whole, so
    "TR DTD 7/1/2021" is unchanged. A street before DTD stays.
    """
    match = _TRUST_DATED_TAIL.match(text)
    if not match:
        return text
    year_match = re.match(r"\d+", match.group("tail"))
    if not year_match:
        return text
    raw = year_match.group(0)
    rest = match.group("tail")[year_match.end():]
    if len(raw) >= 4 and raw[:2] in {"19", "20"}:
        year, glued = raw[:4], raw[4:]
    else:
        year, glued = raw[:2], raw[2:]
    remainder = f"{glued}{rest}".strip()
    if not remainder or not is_bare_street_address(remainder):
        return text
    return f"{match.group('head')}{match.group('md')}{year}"


def _attn_payload_is_locator(payload: str) -> bool:
    """True when the text after ATTN is a mailing code, not a person or department.

    "PM DEPT #17504" and "#2.44 (14)" are locators. "GARY VOLK",
    "REAL PROPERTY SERVICES", and "PROPERTY TAX" are published contacts.
    """
    payload = " ".join(payload.strip(" \t,;/").split())
    if not payload:
        return False
    if _ATTN_HASH.search(payload):
        return True
    if _HASH_LOCATOR.fullmatch(payload) or _BARE_BOX.fullmatch(payload):
        return True
    if _LOCKBOX_TAIL.fullmatch(payload) or _ENTITY_MAIL_TAIL.fullmatch(payload):
        return True
    if _POBOX.search(payload):
        return True
    return is_bare_street_address(payload)


def _strip_attn(text: str) -> str:
    """Drop an ATTN tail only when it is a mailing code. Keep a contact or department."""
    match = _ATTN_TAIL.search(text)
    if not match or not _attn_payload_is_locator(match.group("payload")):
        return text
    return text[: match.start()].strip(" \t,;/")


def _strip_lockbox(text: str) -> str:
    """Drop a spaced lockbox number. Leave hyphenated "LB-293" on the name."""
    match = _LOCKBOX_TAIL.search(text)
    if not match:
        return text
    return text[: match.start()].strip(" \t,;/")


def _strip_entity_mail_tail(text: str) -> str:
    """Drop a suite, mail stop, or company unit number. Leave "WATER ASSOC UNIT #3"."""
    match = _ENTITY_MAIL_TAIL.search(text)
    if not match and _COMPANY_MAIL.search(text):
        match = _ENTITY_UNIT_TAIL.search(text)
    if not match:
        return text
    return text[: match.start()].strip(" \t,;/")


def _strip_care_of(text: str) -> str:
    """Keep a care-of name. Drop a suite, mail stop, lockbox, or state/ZIP."""
    if _zip_hit(text):
        return ""
    text = _strip_pmb(text)
    text = _strip_entity_mail_tail(text)
    return _strip_lockbox(text)


def _strip_number_last_street(text: str) -> str:
    """Drop "SOUTH HIGHWAY 21" after a comma-form person's name."""
    match = _NUMBER_LAST_STREET.search(text)
    if not match:
        return text
    prefix = text[: match.start()].strip(" \t,;/")
    if prefix and _PERSON_COMMA.match(prefix):
        return prefix
    return text


def _scrub_segment(segment: str) -> str:
    segment = segment.strip()
    if not segment:
        return ""
    # "#20591" alone is a mail locator, not an owner name.
    if _HASH_LOCATOR.fullmatch(segment):
        return ""
    # Care-of lines such as "C/O 7 ELEVEN INC" are names, including when they contain a number.
    # A suite, mail stop, or lockbox after that name is still a mailing locator.
    if _CARE_OF.match(segment):
        return _strip_care_of(segment)
    # A city/state/ZIP is a mailing address, even when a trust word shares the segment.
    if _zip_hit(segment):
        return ""
    # Street, suite, and city with only a cut-off "LL" is not an owner name.
    if _CUTOFF_LL_ADDRESS.match(segment):
        return ""
    # PMB is a mailbox even when the rest of the segment is an organization name.
    segment = _strip_pmb(segment)
    if not segment:
        return ""
    # "ATTN PM DEPT #17504" is a mail code. "ATTN: GARY VOLK" is a contact and stays.
    segment = _strip_attn(segment)
    if not segment:
        return ""
    # A street glued onto a trust date is a mailing address. The date stays.
    segment = _strip_trust_date_street(segment)
    if not segment:
        return ""
    # A segment with an organization word is a name, even when a street is part of that name.
    # A suite, mail stop, or unit after that name is still a mailing address.
    if _ENTITY_WORD.search(segment):
        return _strip_lockbox(_strip_entity_mail_tail(segment))
    segment = _strip_bare_box(segment)
    if not segment:
        return ""
    if _and_only_addresses(segment):
        return ""
    if is_bare_street_address(segment):
        return ""
    grid = _LEADING_GRID.match(segment)
    if grid and int(grid.group("num")) >= 100:
        rest = (grid.group("rest") or "").strip(" \t,;/")
        if not rest:
            return ""
        if _name_beside_address(rest, int(grid.group("num"))):
            return rest
    trimmed = _strip_appended_address(segment)
    if trimmed != segment:
        return trimmed
    trimmed = _strip_number_last_street(segment)
    if trimmed != segment:
        return trimmed
    trimmed = _strip_camino(segment)
    if trimmed != segment:
        return trimmed
    trimmed = _strip_suite_tail(segment)
    if trimmed != segment:
        return trimmed
    return _strip_unit_tail(segment)


def _owner_pieces(text: str) -> list[str]:
    pieces = []
    for semi in text.split(";"):
        for part in _SLASH_LIST.split(semi):
            piece = " ".join(part.split())
            if piece:
                pieces.append(piece)
    return pieces


def _scrub_addresses(text: str) -> str:
    groups = []
    for semi in text.split(";"):
        parts = _SLASH_LIST.split(semi)
        kept = []
        modified = False
        removed_address = False
        for part in parts:
            raw = part.strip()
            if not raw:
                continue
            cleaned = _scrub_segment(raw)
            if cleaned != raw:
                modified = True
            if cleaned:
                kept.append(cleaned)
            else:
                removed_address = True
        if removed_address:
            # "6657 COLORADO BOULEVARD / INC" must not publish the leftover suffix.
            kept = [part for part in kept if not _ONLY_SUFFIX.match(part)]
            # "1725 EAST PROSPECT BUILDING / PARTNERSHIP RLLP" is one entity name
            # split on the slash. A first segment with no street suffix, followed
            # by a real organization word, stays whole.
            first = parts[0].strip() if parts else ""
            later_entity = any(
                _ENTITY_WORD.search(part) and not _ONLY_SUFFIX.match(part.strip())
                for part in parts[1:]
            )
            if (
                first
                and not _scrub_segment(first)
                and not _is_suffix(first.split()[-1])
                and later_entity
                and not _zip_hit(first)
                and not _CUTOFF_LL_ADDRESS.match(first)
            ):
                piece = semi.strip()
                if piece:
                    groups.append(piece)
                continue
        if not modified:
            # Keep the published spelling, including spaces around '/'.
            piece = semi.strip()
            if piece:
                groups.append(piece)
        elif kept:
            groups.append(" / ".join(kept))
    return "; ".join(groups)


def owner_contains_street_address(text: str) -> bool:
    """True when text still contains a street address that scrub_owner_text would remove."""
    if not text or not str(text).strip():
        return False
    return _owner_pieces(text) != _owner_pieces(_scrub_addresses(text))


def street_address_status(text: str) -> str:
    """'address' when a street must be removed, 'name' when it is part of a kept name, else ''."""
    if not text or not str(text).strip():
        return ""
    if owner_contains_street_address(text):
        return "address"
    if _STREET_TEXT.search(text):
        return "name"
    return ""


def is_contact_fragment(text: str) -> bool:
    """True when owner text contains a phone, email, PO box, city/state/ZIP, or a street address that is not a name.
    Business names that contain a street (an LLC named for its address) are names and stay."""
    if not text or not str(text).strip():
        return False
    if contact_hits(text):
        return True
    return street_address_status(text) == "address"


def scrub_owner_text(text: str) -> str:
    """Owner text safe to publish.

    A formatted phone, email, or PO box drops the whole value. A bare BOX
    number or PMB is removed and the name stays, including when the name is
    an organization. A suite, mail stop, or unit number after an organization
    is removed, including a lettered suite id and an "MS" mail stop. A
    city/state/ZIP drops that segment, so a DBA name after the address stays.
    A bare 10-digit phone beside a name is removed and the name stays. A
    10-digit schedule number that is part of a name is not a phone. A suite,
    building, or unit number after a person's name is removed. A street,
    including one that uses CAMINO or one glued to a trust date, is removed
    and the trust date stays. A list separated by ';' or ' / ' is handled one
    segment at a time. A leftover that is only a suffix such as INC is dropped.
    A hash-number segment and a spaced lockbox are mailing locators and are
    removed. An ATTN tail is removed only when that tail is itself a mailing
    code. A contact name or department after ATTN stays. Entity names,
    including ones that contain a street, and care-of names stay as published.
    A hyphenated lockbox and a bare number after a name stay. An ambiguous
    segment is kept.
    """
    if not text:
        return ""
    text = _strip_bare_phones(text)
    text = _scrub_addresses(text)
    # A bare "BOX 830" is removed above and the name stays. A real PO box still drops.
    if set(contact_hits(text)) & {"phone", "email"} or _POBOX.search(text or ""):
        return ""
    return text


# A street line that keeps a state and a short ZIP or route after the suffix:
# "100 SAMPLE ROAD WY 192". A company named for its street still has an entity word.
_STREET_WITH_TAIL = re.compile(
    r"^\d{1,6}\s+(?:[NSEW]{1,2}\.?\s+)?[A-Z0-9 .'#-]+?\s"
    r"(?:ST|STREET|RD|ROAD|DR|DRIVE|LN|LANE|AVE|AVENUE|BLVD|WAY|CT|COURT|HWY|HIGHWAY|TRL|TRAIL|CIR|CIRCLE|PL|PLACE)\.?"
    r"(?:\s+[A-Z]{2})?(?:\s+#?\d{1,5}(?:-\d{4})?)?$",
    re.I,
)
# "480 SAMPLE": a house number and a place name, with no organization word.
_NUMBERED_PLACE = re.compile(r"^\d{2,6}\s+[A-Z]{3,}(?:\s+[A-Z]{2,}){0,2}$", re.I)
_PHONE_ONLY = re.compile(
    r"^(?:\(\d{3}\)[\s.-]?|\d{3}[\s.-])\d{3}[\s.-]?\d{4}$|^\d{10}$|^[1-9]\d{2}-\d{4}$"
)
_LOCAL_PHONE = re.compile(r"(?<!\d)[1-9]\d{2}-\d{4}(?!\d)")
_WY_TEN_DIGIT = re.compile(r"(?<!\d)307\d{7}(?!\d)")
# Wyoming care-of lines. The shared owner scrub keeps the earlier _CARE_OF.
_WY_CARE_OF = re.compile(r"^(?:C/O|CARE OF|%)[:\s]+(.+)$", re.I)
_CARE_TAIL = re.compile(
    r"\s+(?:C/O|CARE OF)\s+((?:[A-Z]{2,6}|LOCATION)\s*#\s*\d+)\s*$",
    re.I,
)
_MAILBOX = re.compile(r"^(?:[A-Z]{2,6}|LOCATION)\s*#\s*\d+$", re.I)
_ATTN = re.compile(r"^ATTN\b", re.I)
_COMMA_ROAD = re.compile(
    r"\b(?:ROAD|STREET|AVENUE|DRIVE|HIGHWAY|TRAIL|BOULEVARD|CIRCLE|PLACE|BLVD)\b",
    re.I,
)
_PO_TAIL = re.compile(r"\bP\.?\s?O\.?\s*Box\b.*$", re.I)
_WY_MAILBOX = re.compile(
    r"\b(?:P\.?\s?O\.?\s*Box|POB|STAR\s+ROUTE\s+BOX)\s*#?\s*\d+\b",
    re.I,
)
_WY_UNIT = re.compile(r"\b(?:STE|SUITE|UNIT|APT|APARTMENT)\b\.?\s*#?\s*[A-Z0-9][A-Z0-9-]*", re.I)
# Trust and business endings that are not in _ENTITY_WORD. TRUST is already there.
# "904 SAMPLE TR" and "333 FINANCIAL GROUP" are names. "480 SAMPLE" is not.
_WY_NAME_END = re.compile(
    r"\b(?:FAM\s+TR|TRUSTS|TRUST|IRREVOCABLE|GROUP|TR)\.?$",
    re.I,
)


def _wy_trust_or_business(text: str) -> bool:
    """A published trust or business name, including one that starts with a number."""
    return bool(_ENTITY_WORD.search(text) or _WY_NAME_END.search(text))


def _wy_street(text: str) -> bool:
    if _wy_trust_or_business(text):
        return False
    return bool(
        is_bare_street_address(text)
        or _STREET_WITH_TAIL.match(text)
        or _NUMBERED_PLACE.match(text)
    )


def _wy_comma_street(text: str) -> bool:
    """A comma-separated street line ("ELMWOOD, SAMPLE ROAD, ASH VALE").

    The first comma piece is left alone, so a surname such as Lane stays a name.
    """
    if "," not in text or _wy_trust_or_business(text):
        return False
    parts = [part.strip() for part in text.split(",") if part.strip()]
    return any(_COMMA_ROAD.search(part) or _wy_street(part) for part in parts[1:])


def _wy_care_of_address(text: str) -> bool:
    """True when a care-of segment is an address, not a person or company.

    "C/O ABC #12345" is a mailbox. "C/O DOE, JANE" and "C/O 1022 SAMPLE AVE MHP LLC" are names.
    """
    match = _WY_CARE_OF.match(text)
    if not match:
        return False
    rest = clean(match.group(1))
    if not rest or _wy_trust_or_business(rest):
        return False
    return bool(
        _MAILBOX.match(rest)
        or _PHONE_ONLY.match(rest)
        or _EMAIL.fullmatch(rest)
        or _POBOX.search(rest)
        or _CITY_STATE_ZIP.search(rest)
        or _wy_street(rest)
        or _wy_comma_street(rest)
    )


def _address_only(text: str) -> bool:
    if _PHONE_ONLY.match(text) or _EMAIL.fullmatch(text) or _CITY_STATE_ZIP.search(text):
        return True
    if (_POBOX.search(text) or _WY_MAILBOX.search(text) or _BARE_BOX.search(text)) and not _wy_trust_or_business(text):
        head = clean(_WY_MAILBOX.sub(" ", _PO_TAIL.sub(" ", text)))
        head = clean(_BARE_BOX.sub(" ", head))
        if not head or _wy_street(head):
            return True
        # "STAR ROUTE BOX 29" is a mailbox line, not a name.
        if re.fullmatch(r"(?:STAR\s+ROUTE\s+)?BOX\s*#?\s*\d+", text, flags=re.I):
            return True
    if _wy_trust_or_business(text):
        return False
    return bool(_wy_street(text) or _wy_comma_street(text) or _wy_care_of_address(text))


def _strip_wy_contact_tokens(text: str) -> str:
    text = _CARE_TAIL.sub(" ", text)
    text = _PHONE.sub(" ", text)
    text = _EMAIL.sub(" ", text)
    text = _WY_TEN_DIGIT.sub(" ", text)
    text = _LOCAL_PHONE.sub(" ", text)
    text = _PO_TAIL.sub(" ", text)
    text = _WY_MAILBOX.sub(" ", text)
    text = _WY_UNIT.sub(" ", text)
    return clean(text).strip(" ,;/-")


def wy_parcel_owner(*parts) -> str:
    """Owner text from Wyoming ownername1 and ownername2.

    Published names stay, including ATTN contacts, a care-of person or company,
    and a trust or business name ending in TR, TRUST, TRUSTS, IRREVOCABLE, FAM TR,
    or GROUP. A ';' segment is omitted when it is a street address, a house number
    plus a place name, a comma-separated street line, a PO box, a city/state/ZIP,
    a phone, or an email. A care-of segment is omitted only when the text after
    C/O is one of those, or a mailbox code such as "ABC #12345". Repeated segments
    stay: the same name can be published again beside different trustee wording.
    """
    kept = []
    for part in parts:
        for raw in clean(part).split(";"):
            segment = clean(raw)
            if not segment:
                continue
            if _ATTN.match(segment):
                segment = _strip_wy_contact_tokens(segment)
                attn_tail = clean(re.sub(r"^ATTN\b[:\s]*", "", segment, flags=re.I))
                if not attn_tail or _address_only(attn_tail) or _wy_street(attn_tail):
                    continue
            elif _address_only(segment):
                continue
            else:
                segment = _strip_wy_contact_tokens(segment)
                if not segment or _address_only(segment):
                    continue
            if segment:
                kept.append(segment)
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
    if not county:
        county = clean(props.get("CountyName") or props.get("COUNTYNAME") or props.get("County") or props.get("COUNTY"))
    if county:
        out["cty"] = county
    size = acres(props.get("TotalAcres") or props.get("GISAcres") or props.get("Acres"))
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


def date_from_epoch(value) -> str:
    """Priority values published as Unix milliseconds, including dates before 1970."""
    text = date_from_priority(value)
    if text:
        return text
    num = number(value)
    if num is None:
        return ""
    seconds = num / 1000.0 if abs(num) >= 10_000_000_000 else num
    from datetime import datetime, timezone
    try:
        when = datetime.fromtimestamp(seconds, timezone.utc)
    except (OverflowError, OSError, ValueError):
        return ""
    if when.year < 1800 or when.year > 2100:
        return ""
    return when.strftime("%Y-%m-%d")


def _stamp(out: dict, value) -> None:
    when = date_from_epoch(value)
    if not when:
        return
    out["pd"] = when
    out["y"] = int(when[:4])


def _join_name(*parts) -> str:
    kept = []
    for part in parts:
        text = scrub_owner_text(clean(part))
        if text and text not in kept:
            kept.append(text)
    return "; ".join(kept)


# Published on the NDWR places-of-use service description.
NV_STATUS = {
    "ABN": "Abandoned",
    "ABR": "Abrogated",
    "APP": "Application",
    "CAN": "Cancelled",
    "CER": "Certificate",
    "CUR": "Curtailed",
    "DEC": "Decreed",
    "DEN": "Denied",
    "EXP": "Expired",
    "FOR": "Forfeited",
    "PER": "Permit",
    "REJ": "Rejected",
    "REL": "Relinquished",
    "RES": "Reserved",
    "RFA": "Ready for action",
    "RFP": "Ready for action, protested",
    "RLP": "Relinquish a portion",
    "RSC": "Rescinded",
    "RVK": "Revoked",
    "RVP": "Revocable permit",
    "SUP": "Superseded",
    "SUS": "Suspended",
    "VST": "Vested right",
    "WDR": "Withdrawn",
}
NV_USE = {
    "COM": "Commercial",
    "CON": "Construction",
    "DEC": "As decreed",
    "DOM": "Domestic",
    "DWR": "Dewatering",
    "ENV": "Environmental",
    "EVP": "Evaporation",
    "IND": "Industrial",
    "IRC": "Irrigation, Carey Act",
    "IRD": "Irrigation, DLE",
    "IRR": "Irrigation",
    "MM": "Mining and milling",
    "MMD": "Mining, milling, and dewatering",
    "MUN": "Municipal",
    "OTH": "Other",
    "PWR": "Power",
    "QM": "Quasi-municipal",
    "REC": "Recreational",
    "STK": "Stockwater",
    "STO": "Storage",
    "UKN": "Unknown",
    "WLD": "Wildlife",
}
NV_SOURCE = {
    "EFF": "Effluent",
    "GEO": "Geothermal",
    "LAK": "Lake",
    "OGW": "Other groundwater",
    "OSW": "Other surface water",
    "RES": "Reservoir",
    "SPR": "Spring",
    "STO": "Storage",
    "STR": "Stream",
    "UG": "Underground",
}


def or_owner(props: dict) -> str:
    company = clean(props.get("name_company"))
    person = " ".join(part for part in (clean(props.get("name_first")), clean(props.get("name_last"))) if part)
    return _join_name(company, person)


def or_right(props: dict) -> str:
    cert = clean(props.get("cert_nbr"))
    if cert and cert != "0":
        return f"Cert {cert}"
    permit = clean(props.get("permit_nbr"))
    if permit and permit != "0":
        return f"Permit {clean(props.get('permit_char'))} {permit}".replace("  ", " ").strip()
    app = clean(props.get("app_nbr"))
    if app and app != "0":
        return f"App {clean(props.get('app_char'))} {app}".replace("  ", " ").strip()
    snp = clean(props.get("snp_id"))
    return f"WRIS {snp}" if snp else ""


def or_pod(props: dict) -> dict:
    out = {}
    who = or_owner(props)
    if who:
        out["o"] = who
    wr = or_right(props)
    if wr:
        out["wr"] = wr
    _stamp(out, props.get("priority_date"))
    rate = positive(props.get("max_rate_cfs")) or positive(props.get("rate_cfs"))
    if rate is not None:
        out["cfs"] = rate
    volume = positive(props.get("max_rate_acre_feet")) or positive(props.get("acre_feet"))
    if volume is not None:
        out["af"] = volume
    source = clean(props.get("source") or props.get("stream_name"))
    if source:
        out["src"] = source
    use = clean(props.get("use_code_description"))
    if use:
        out["u"] = use
    kind = clean(props.get("wr_type"))
    if kind:
        out["dv"] = kind
    doc = http_url(props.get("wris_link"))
    if doc:
        out["doc"] = doc
    return out


def or_pou(props: dict) -> dict:
    out = or_pod(props)
    size = acres(props.get("wris_acres"))
    if size is not None:
        out["ac"] = size
        out["a"] = size
    return out


def or_well(props: dict) -> dict:
    out = {}
    who = scrub_owner_text(clean(props.get("owner_name")))
    if who:
        out["o"] = who
    log_id = positive(props.get("wl_id"))
    if log_id is not None:
        out["id"] = str(int(log_id))
    kind = clean(props.get("type_of_log"))
    if kind:
        out["dv"] = kind
    depth = positive(props.get("completed_depth"))
    if depth is not None:
        out["dep"] = depth
    level = number(props.get("post_static_water_level"))
    if level is not None:
        out["swl"] = level
    rate = positive(props.get("yield_gpm"))
    if rate is not None:
        out["gpm"] = rate
    use = clean(props.get("primary_use"))
    if use:
        out["u"] = use
    county = clean(props.get("location_county"))
    if county:
        out["cty"] = county
    doc = http_url(props.get("well_log_url"))
    if doc:
        out["doc"] = doc
    return out


def nv_basin_code(value):
    """Hydrographic basin number. Sub-area ids such as 030A share basin 30."""
    text = clean(value)
    digits = []
    for char in text:
        if char.isdigit():
            digits.append(char)
        else:
            break
    if digits:
        return int("".join(digits))
    return text or None


def nv_pod(props: dict, owners: str = "") -> dict:
    out = {}
    who = scrub_owner_text(clean(owners or props.get("owner_name")))
    if who:
        out["o"] = who
    wr = clean(props.get("app"))
    if wr:
        out["wr"] = wr
    code = clean(props.get("app_status")).upper()
    if code:
        out["st"] = NV_STATUS.get(code, code)
    use = clean(props.get("mou")).upper()
    if use:
        out["u"] = NV_USE.get(use, use)
    described = clean(props.get("source_desc"))
    source = clean(props.get("source")).upper()
    out["src"] = described or NV_SOURCE.get(source, source)
    if not out["src"]:
        out.pop("src", None)
    _stamp(out, props.get("priority_date"))
    rate = positive(props.get("diversion_rate"))
    if rate is not None:
        out["cfs"] = rate
    size = acres(props.get("pou_acre_total"))
    if size is not None:
        out["ac"] = size
        out["a"] = size
    basin = nv_basin_code(props.get("basin") or props.get("BasinID"))
    if basin not in (None, ""):
        out["b"] = basin
    county = clean(props.get("county"))
    if county:
        out["cty"] = county
    doc = http_url(props.get("permit_record") or props.get("WellLogReport"))
    if doc:
        out["doc"] = doc
    return out


def nv_pou(props: dict, owners: str = "") -> dict:
    return nv_pod(props, owners)


def nv_well(props: dict) -> dict:
    out = {}
    who = scrub_owner_text(clean(props.get("OwnerCurrent")))
    if who:
        out["o"] = who
    log_id = clean(props.get("WellLog"))
    if log_id:
        out["id"] = log_id
    kind = clean(props.get("SiteType") or props.get("WorkType"))
    if kind:
        out["dv"] = kind
    depth = positive(props.get("DepthDrilled"))
    if depth is not None:
        out["dep"] = depth
    level = number(props.get("StaticWaterLevel"))
    if level is not None:
        out["swl"] = level
    rate = positive(props.get("yield"))
    if rate is not None:
        out["gpm"] = rate
    use = clean(props.get("ProposedUse"))
    if use:
        out["u"] = use
    basin = nv_basin_code(props.get("BasinID"))
    if basin not in (None, ""):
        out["b"] = basin
    doc = http_url(props.get("WellLogReport"))
    if doc:
        out["doc"] = doc
    return out


def wy_people(props: dict) -> str:
    return _join_name(props.get("company"), " ".join(
        part for part in (clean(props.get("firstname")), clean(props.get("lastname"))) if part
    ))


def wy_permit(props: dict) -> dict:
    out = {}
    who = wy_people(props)
    if who:
        out["o"] = who
    wr = clean(props.get("wr_number")) or clean(props.get("permitnumber"))
    if wr:
        out["wr"] = wr
    status = clean(props.get("summarywrstatus"))
    if status:
        out["st"] = status
    _stamp(out, props.get("prioritydate"))
    use = clean(props.get("uses"))
    if use:
        out["u"] = use
    kind = clean(props.get("facilitytype"))
    if kind:
        out["dv"] = kind
    source = clean(props.get("streamsource") or props.get("supplytype"))
    if source:
        out["src"] = source
    depth = positive(props.get("totaldepth_ft"))
    if depth is not None:
        out["dep"] = depth
    level = number(props.get("staticwaterlevel_ft"))
    if level is not None:
        out["swl"] = level
    rate = positive(props.get("appropriation_gpm"))
    if rate is not None:
        out["gpm"] = rate
    cfs = positive(props.get("diversioncapacityheadgate_cfs"))
    if cfs is not None:
        out["cfs"] = cfs
    volume = positive(props.get("total_capacity_afyr"))
    if volume is not None:
        out["af"] = volume
    return out


def az_priority(value) -> str:
    """ADWR priority dates are often M/D/YYYY. Epoch milliseconds also appear."""
    text = clean(value)
    match = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})$", text)
    if match:
        month, day, year = int(match.group(1)), int(match.group(2)), int(match.group(3))
        if 1800 <= year <= 2100 and 1 <= month <= 12 and 1 <= day <= 31:
            return f"{year:04d}-{month:02d}-{day:02d}"
    return date_from_epoch(value)


def az_stamp(out: dict, value) -> None:
    when = az_priority(value)
    if not when:
        return
    out["pd"] = when
    out["y"] = int(when[:4])


def az_amount(out: dict, amount, units) -> None:
    size = positive(amount)
    if size is None:
        return
    unit = clean(units).upper()
    if "ACRE" in unit:
        out["af"] = size
    elif "CFS" in unit or "CUBIC FEET" in unit:
        out["cfs"] = size
    elif "GALLON" in unit and "MIN" in unit:
        out["gpm"] = size


def az_right_id(props: dict) -> str:
    file_no = clean(props.get("FILENO") or props.get("FILE_NO"))
    if file_no:
        if props.get("FILE_NO") and not file_no.upper().startswith("39"):
            return f"39-{file_no}"
        return file_no
    program = clean(props.get("PROGRAM"))
    app = clean(props.get("APPNO") or props.get("CERTNO") or props.get("PERMITNO"))
    if program and app:
        return f"{program}-{app}"
    return app or program


def az_pod(props: dict) -> dict:
    out = {}
    who = scrub_owner_text(clean(props.get("APPNAME")))
    if who:
        out["o"] = who
    wr = az_right_id(props)
    if wr:
        out["wr"] = wr
    status = clean(props.get("STATUS"))
    if status:
        out["st"] = status
    source = clean(props.get("WATERSOURCE") or props.get("WATERSHED"))
    if source:
        out["src"] = source
    use = clean(props.get("USE_FOR_1") or props.get("USESTAT"))
    if use:
        out["u"] = use
    kind = clean(props.get("PROGRAM") or props.get("SEQ") or props.get("POU_POD"))
    if kind:
        out["dv"] = kind
    az_stamp(out, props.get("PRIOR_DT"))
    az_amount(out, props.get("H20_AMT_1"), props.get("H20_UNITS_1"))
    watershed = clean(props.get("WS_DESCR") or props.get("WATERSHED"))
    if watershed:
        out["b"] = watershed
    return out


def az_pou(props: dict) -> dict:
    return az_pod(props)


def az_well_id(value) -> str:
    text = clean(value)
    digits = "".join(ch for ch in text if ch.isdigit())
    if not digits:
        return text
    return f"55-{digits.zfill(6)}"


def az_well(props: dict, basins: dict | None = None) -> dict:
    out = {}
    who = scrub_owner_text(clean(props.get("OWNER_NAME")))
    if who:
        out["o"] = who
    well_id = az_well_id(props.get("REGISTRY_ID"))
    if well_id:
        out["id"] = well_id
        digits = "".join(ch for ch in clean(props.get("REGISTRY_ID")) if ch.isdigit())
        if digits:
            out["doc"] = f"https://app.azwater.gov/WellRegistry/Detail.aspx?RegID={digits.lstrip('0') or '0'}"
    kind = clean(props.get("WELLTYPE") or props.get("WELL_TYPE_GROUP"))
    if kind:
        out["dv"] = kind
    depth = positive(props.get("WELL_DEPTH"))
    if depth is not None:
        out["dep"] = depth
    level = number(props.get("WATER_LEVEL"))
    if level is not None and level != 0:
        out["swl"] = level
    rate = positive(props.get("PUMPRATE") or props.get("TESTEDRATE"))
    if rate is not None:
        out["gpm"] = rate
    use = clean(props.get("WATER_USE") or props.get("SITE_USE"))
    if use:
        out["u"] = use
    county = clean(props.get("COUNTY"))
    if county:
        out["cty"] = county
    cancelled = clean(props.get("WELL_CANCELLED")).upper()
    if cancelled == "Y":
        out["st"] = "Cancelled"
    basin_name = clean(props.get("BASIN_NAME") or props.get("AMA"))
    if basins and basin_name:
        code = basins.get(basin_name.upper())
        if code:
            out["b"] = code
    elif basin_name:
        out["b"] = basin_name
    az_stamp(out, props.get("INSTALLED") or props.get("APPROVED") or props.get("APPLICATION_DATE"))
    return out


# New Mexico OSE WATERS points of diversion. County codes are the two-letter
# values on the public FeatureServer. Use and status codes follow the WATERS
# POD data dictionary.
NM_COUNTIES = {
    "BE": "Bernalillo",
    "CA": "Catron",
    "CH": "Chaves",
    "CI": "Cibola",
    "CO": "Colfax",
    "CU": "Curry",
    "DA": "Doña Ana",
    "DB": "De Baca",
    "ED": "Eddy",
    "GR": "Grant",
    "GU": "Guadalupe",
    "HA": "Harding",
    "HI": "Hidalgo",
    "LA": "Los Alamos",
    "LE": "Lea",
    "LI": "Lincoln",
    "LU": "Luna",
    "MK": "McKinley",
    "MO": "Mora",
    "OT": "Otero",
    "QU": "Quay",
    "RA": "Rio Arriba",
    "RO": "Roosevelt",
    "SA": "Sandoval",
    "SF": "Santa Fe",
    "SI": "Sierra",
    "SJ": "San Juan",
    "SM": "San Miguel",
    "SO": "Socorro",
    "TA": "Taos",
    "TO": "Torrance",
    "UN": "Union",
    "VA": "Valencia",
}

NM_USE = {
    "AGR": "Agriculture",
    "COM": "Commercial",
    "DOM": "Domestic",
    "IND": "Industrial",
    "IRR": "Irrigation",
    "MIN": "Mining",
    "MUN": "Municipal",
    "SAN": "Sanitary",
    "STK": "Stock",
    "STO": "Storage",
}

NM_STATUS = {
    "ACT": "Active",
    "ADJ": "Adjudicated",
    "APP": "Application",
    "CAN": "Cancelled",
    "CLS": "Closed",
    "DED": "Declared",
    "EXP": "Expired",
    "LIC": "Licensed",
    "PMT": "Permit",
    "WTD": "Withdrawn",
}

NM_POD_STATUS = {
    "ACT": "Active",
    "CAP": "Capped",
    "CLW": "Closed well",
    "INC": "Incomplete",
    "PEN": "Pending",
    "PLG": "Plugged",
}


def nm_owner(props: dict) -> str:
    first = clean(props.get("own_fname"))
    last = clean(props.get("own_lname"))
    if first and last:
        return scrub_owner_text(f"{first} {last}")
    return scrub_owner_text(last or first)


def nm_right(props: dict) -> str:
    filed = clean(props.get("pod_file") or props.get("db_file"))
    if filed:
        return filed
    basin = clean(props.get("basin") or props.get("pod_basin"))
    number = clean(props.get("pod_nbr") or props.get("nbr"))
    suffix = clean(props.get("pod_suffix") or props.get("suffix"))
    if not basin or not number:
        return ""
    return f"{basin}-{number}-{suffix}" if suffix else f"{basin}-{number}"


def nm_pod(props: dict) -> dict:
    out = {}
    who = nm_owner(props)
    if who:
        out["o"] = who
    wr = nm_right(props)
    if wr:
        out["wr"] = wr
    status = clean(props.get("status") or props.get("pod_status")).upper()
    if status:
        out["st"] = NM_STATUS.get(status) or NM_POD_STATUS.get(status) or status
    use = clean(props.get("use_")).upper()
    if use:
        out["u"] = NM_USE.get(use, use)
    source = clean(props.get("ditch_name"))
    if source:
        out["src"] = source
    elif clean(props.get("grnd_wtr_s")):
        out["src"] = "Groundwater"
        out["dv"] = "Groundwater"
    elif positive(props.get("depth_well")):
        out["dv"] = "Groundwater"
    else:
        out["dv"] = "Surface"
    volume = positive(props.get("total_div"))
    if volume is not None:
        out["af"] = volume
    basin = clean(props.get("basin") or props.get("pod_basin"))
    if basin:
        out["b"] = basin
    county = NM_COUNTIES.get(clean(props.get("county")).upper(), clean(props.get("county")))
    if county:
        out["cty"] = county
    depth = positive(props.get("depth_well"))
    if depth is not None:
        out["dep"] = depth
    level = number(props.get("depth_wate") or props.get("static_lev"))
    if level is not None and level > 0:
        out["swl"] = level
    return out


def nm_well(props: dict) -> dict:
    out = nm_pod(props)
    well_id = clean(props.get("well_tag")) or nm_right(props)
    if well_id:
        out["id"] = well_id
    out["dv"] = "Well"
    return out


def wy_parcel(props: dict) -> dict:
    out = {}
    who = wy_parcel_owner(props.get("ownername1"), props.get("ownername2"))
    if who:
        out["o"] = who
    pid = clean(props.get("parcelnb"))
    if pid:
        out["pid"] = pid
    county = clean(props.get("jurisdicti"))
    if county:
        out["cty"] = county
    size = acres(props.get("landgrossa"))
    if size is not None:
        out["ac"] = size
    gid = clean(props.get("OBJECTID") or props.get("objectid") or pid)
    if gid:
        out["gid"] = gid
    return out


# DWR hydrologic region numbers. Names match i03_Hydrologic_Regions.
CA_REGIONS = {
    "North Coast": 1,
    "San Francisco Bay": 2,
    "Central Coast": 3,
    "South Coast": 4,
    "Sacramento River": 5,
    "San Joaquin River": 6,
    "Tulare Lake": 7,
    "North Lahontan": 8,
    "South Lahontan": 9,
    "Colorado River": 10,
}

CA_DOC = "https://ciwqs.waterboards.ca.gov/ciwqs/ewrims/EWServlet?Purpose=getEWAppSearchPage&Redirect_Page=EWWaterRightPublicSearch.jsp"


def ca_region_code(name) -> int | None:
    text = clean(name)
    return CA_REGIONS.get(text)


def ca_owner(props: dict) -> str:
    person = " ".join(part for part in (clean(props.get("FIRST_NAME")), clean(props.get("LAST_NAME"))) if part)
    claim = clean(props.get("WR_APP_CLAIM_NAME") or props.get("claim_name"))
    appl = clean(props.get("APPL_ID") or props.get("GR_APPLICATION_NUMBER"))
    # CalWATRS often stores the application number in the claim-name field.
    if claim and (claim == appl or re.match(r"^[A-Z]\d", claim)):
        claim = ""
    return _join_name(person, claim)


def _ca_amount(out: dict, amount, unit) -> None:
    value = positive(amount)
    if value is None:
        return
    label = clean(unit).lower()
    if "gallon" in label and "min" in label:
        out["gpm"] = value
    elif "cubic" in label or label in {"cfs", "cubic feet per second"}:
        out["cfs"] = value
    elif "acre" in label or not label:
        out["af"] = value


def ca_pod(props: dict) -> dict:
    """Map an eWRIMS / CalWATRS diversion onto the shared land-records fields.

    Street addresses, parcel numbers, staff ids, and driller fields are not copied.
    """
    out = {}
    who = ca_owner(props)
    if who:
        out["o"] = who
    wr = clean(props.get("APPL_ID") or props.get("GR_APPLICATION_NUMBER"))
    if wr:
        out["wr"] = wr
    status = clean(props.get("WR_STATUS") or props.get("WR_APP_CLAIM_STATUS") or props.get("POD_STATUS"))
    if status:
        out["st"] = status
    kind = clean(props.get("WR_APP_CLAIM_TYPE") or props.get("WR_TYPE"))
    subtype = clean(props.get("WR_APP_SUBTYPE"))
    diversion = clean(props.get("DIVERSION_TYPE") or props.get("DIVERSION_CODE_TYPE"))
    label = ", ".join(part for part in (kind, subtype, diversion) if part)
    if label:
        out["dv"] = label
    source = clean(props.get("SOURCE_NAME") or props.get("GR_WATERCOURSE_NAME") or props.get("WATERSHED"))
    if source:
        out["src"] = source
    use = clean(props.get("GR_APP_CLAIM_BENEFICIALPURPOSESOFUSE") or props.get("WR_APP_CLAIM_BENEFICIALPURPOSESOFUSE") or props.get("GR_PURPOSE_OF_USE"))
    if use:
        out["u"] = use
    when = date_from_priority(props.get("WR_APP_CLAIM_PRIORITYDATE") or props.get("priority_date"))
    if when:
        out["pd"] = when
        out["y"] = int(when[:4])
    unit = props.get("WR_APP_FACEVALUE_UNIT") or props.get("POD_UNIT")
    face = props.get("WR_APP_FACEVALUE")
    if positive(face) is None:
        face = props.get("FACE_VALUE_AMOUNT")
    _ca_amount(out, face, unit)
    if "cfs" not in out:
        _ca_amount(out, props.get("DIRECT_DIV_AMOUNT"), props.get("POD_UNIT"))
    if "af" not in out:
        volume = positive(props.get("DIVERSION_AC_FT")) or positive(props.get("DIVERSION_STORAGE_AMOUNT"))
        if volume is not None:
            out["af"] = volume
    county = clean(props.get("COUNTY") or props.get("POLY_COUNTY"))
    if county:
        out["cty"] = county
    region = ca_region_code(props.get("region") or props.get("HR_NAME"))
    if region is not None:
        out["b"] = region
    doc = http_url(props.get("doc")) or CA_DOC
    out["doc"] = doc
    return out


def ca_well(props: dict) -> dict:
    """Map a DWR well completion report. Driller, street, city, and APN stay off."""
    out = {}
    log_id = clean(props.get("WCRNumber") or props.get("LegacyLogNumber"))
    if log_id:
        out["id"] = log_id
    kind = clean(props.get("RecordType"))
    if kind:
        out["dv"] = kind
    depth = positive(props.get("TotalCompletedDepth")) or positive(props.get("TotalDrillDepth"))
    if depth is not None:
        out["dep"] = depth
    level = number(props.get("StaticWaterLevel"))
    if level is not None:
        out["swl"] = level
    unit = clean(props.get("WellYieldUnitofMeasure")).upper()
    rate = positive(props.get("WellYield"))
    if rate is not None and (not unit or unit == "GPM"):
        out["gpm"] = rate
    use = clean(props.get("PlannedUseFormerUse") or props.get("B118WellUse"))
    if use:
        out["u"] = use
    county = clean(props.get("CountyName"))
    if county:
        out["cty"] = county
    region = ca_region_code(props.get("region") or props.get("HR_NAME"))
    if region is not None:
        out["b"] = region
    doc = http_url(props.get("WCRLinks"))
    if doc:
        out["doc"] = doc
    return out


def record_id(props: dict, *keys: str) -> str:
    parts = [clean(props.get(key)) for key in keys]
    parts = [part for part in parts if part]
    return "|".join(parts)


def flatten_props(props: dict) -> dict:
    """Copy qualified ArcGIS names onto their last segment so Owner and DBO.T_PARCEL.OWNER both match."""
    out = dict(props)
    for key, value in props.items():
        text = str(key)
        if "." in text:
            short = text.rsplit(".", 1)[-1]
            if short not in out or out.get(short) in (None, ""):
                out[short] = value
    return out


def _lookup(props: dict, *keys: str):
    wanted = {key.lower() for key in keys}
    for key, value in props.items():
        short = str(key).rsplit(".", 1)[-1]
        if short.lower() in wanted:
            text = clean(value)
            if text:
                return text
    return ""


def owner_names(props: dict) -> str:
    """All published owner fields, joined, after the same contact-fragment scrub as owner()."""
    seen = set()
    parts = []
    for key in _OWNER_KEYS:
        text = clean(props.get(key))
        if not text:
            # Qualified or differently cased field names after flatten_props.
            text = _lookup(props, key)
        text = scrub_owner_text(text) if text else ""
        if text and text not in seen:
            seen.add(text)
            parts.append(text)
    return " / ".join(parts)


def _parcel_gid(fips, objectid, county: str, pid: str) -> str:
    """Numeric feature id unique across the Idaho county services."""
    try:
        fi = int(str(fips).strip())
        if 0 < fi < 1000:
            fi = 16000 + fi
        oid = int(float(str(objectid).strip()))
        if fi >= 16000 and oid >= 0:
            return str(fi * 100_000_000 + oid)
    except (TypeError, ValueError):
        pass
    import hashlib
    raw = f"{county}|{pid}|{objectid}|{fips}".encode("utf-8")
    return str(int(hashlib.sha1(raw).hexdigest()[:13], 16))


def id_parcel(props: dict, *, county: str = "", fips: str = "", source: str = "") -> dict:
    """Idaho county or ITS Public parcel. Mailing addresses, values, phones, and emails are not copied."""
    raw = flatten_props(props)
    out = {}
    who = owner_names(raw)
    if who:
        out["o"] = who
    # Parcel id, not a mailing address. Bingham right-of-way parcels are labeled
    # with the road ("365 W ROW", "193 N ROW", "HWY 39 ROW"); that label stays.
    pid = _lookup(
        raw,
        "PARCEL_ID", "parcel_id", "PIN", "pin", "RP_Num", "parcel_num",
        "parcelnumb", "APN", "apn", "SERIAL_NUM", "Name",
    )
    if pid:
        out["pid"] = pid
    cty = county or _lookup(raw, "County", "county", "COUNTY", "countyName")
    if cty:
        if cty.lower().endswith(" county"):
            cty = cty[: -len(" county")].strip()
        out["cty"] = cty
    size = (
        acres(raw.get("ASR_ACRES"))
        or acres(raw.get("TotalAcres"))
        or acres(raw.get("total_acre"))
        or acres(raw.get("Calc_Ac"))
        or acres(raw.get("ACRES"))
        or acres(raw.get("acres"))
        or acres(raw.get("Assd_Ac"))
        or acres(raw.get("landAcres"))
        or acres(_lookup(raw, "ASR_ACRES", "TotalAcres", "total_acre", "Calc_Ac", "ACRES", "acres", "Assd_Ac"))
    )
    if size is not None:
        out["ac"] = size
    doc = http_url(raw.get("URL") or raw.get("url") or raw.get("WEBSITE") or raw.get("Website"))
    # County assessor homepages are not a parcel record; only keep a clearly per-parcel http(s) link.
    if doc and "parcel" in doc.lower():
        out["doc"] = doc
    elif doc and any(token in doc.lower() for token in ("property", "account=", "pin=", "apn=")):
        out["doc"] = doc
    if source:
        out["src"] = source
    code = fips or _lookup(raw, "FIPS", "fips", "countyFips")
    oid = raw.get("OBJECTID")
    if oid in (None, ""):
        oid = raw.get("objectid")
    gid = _parcel_gid(code, oid, out.get("cty") or "", pid)
    if gid:
        out["gid"] = gid
    return out


def co_parcel(props: dict) -> dict:
    """Colorado Public Parcels. Owner names only; mailing and situs addresses and values are not copied."""
    raw = flatten_props(props)
    out = {}
    # Each owner field is scrubbed, then the joined line is scrubbed again.
    # A phone or mail code in owner2 is not a contact fragment on its own,
    # and it would otherwise be glued back onto the name.
    who = scrub_owner_text(owner_names(raw))
    if who:
        out["o"] = who
    pid = _lookup(raw, "parcel_id", "PARCEL_ID", "account")
    if pid:
        out["pid"] = pid
    county = _lookup(raw, "countyName", "County", "county")
    if county:
        if county.lower().endswith(" county"):
            county = county[: -len(" county")].strip()
        out["cty"] = county
    size = acres(raw.get("landAcres"))
    if size is None:
        sq = number(raw.get("landSqft"))
        if sq is not None:
            size = acres(sq / 43560.0)
    if size is not None:
        out["ac"] = size
    doc = http_url(raw.get("URL") or raw.get("url"))
    if doc:
        out["doc"] = doc
    out["src"] = "Colorado OIT"
    gid = clean(raw.get("OBJECTID") or raw.get("objectid"))
    if not gid:
        gid = _parcel_gid(_lookup(raw, "countyFips"), None, county, pid)
    if gid:
        out["gid"] = gid
    return out


# Washington State Department of Revenue / WaTech county FIPS on the public parcel layer.
WA_COUNTIES = {
    "1": "Adams", "3": "Asotin", "5": "Benton", "7": "Chelan", "9": "Clallam",
    "11": "Clark", "13": "Columbia", "15": "Cowlitz", "17": "Douglas", "19": "Ferry",
    "21": "Franklin", "23": "Garfield", "25": "Grant", "27": "Grays Harbor",
    "29": "Island", "31": "Jefferson", "33": "King", "35": "Kitsap", "37": "Kittitas",
    "39": "Klickitat", "41": "Lewis", "43": "Lincoln", "45": "Mason", "47": "Okanogan",
    "49": "Pacific", "51": "Pend Oreille", "53": "Pierce", "55": "San Juan",
    "57": "Skagit", "59": "Skamania", "61": "Snohomish", "63": "Spokane",
    "65": "Stevens", "67": "Thurston", "69": "Wahkiakum", "71": "Walla Walla",
    "73": "Whatcom", "75": "Whitman", "77": "Yakima",
    "001": "Adams", "003": "Asotin", "005": "Benton", "007": "Chelan", "009": "Clallam",
    "011": "Clark", "013": "Columbia", "015": "Cowlitz", "017": "Douglas", "019": "Ferry",
    "021": "Franklin", "023": "Garfield", "025": "Grant", "027": "Grays Harbor",
    "029": "Island", "031": "Jefferson", "033": "King", "035": "Kitsap", "037": "Kittitas",
    "039": "Klickitat", "041": "Lewis", "043": "Lincoln", "045": "Mason", "047": "Okanogan",
    "049": "Pacific", "051": "Pend Oreille", "053": "Pierce", "055": "San Juan",
    "057": "Skagit", "059": "Skamania", "061": "Snohomish", "063": "Spokane",
    "065": "Stevens", "067": "Thurston", "069": "Wahkiakum", "071": "Walla Walla",
    "073": "Whatcom", "075": "Whitman", "077": "Yakima",
    "GraysHarbor": "Grays Harbor",
    "PendOreille": "Pend Oreille",
    "SanJuan": "San Juan",
    "Walla Walla": "Walla Walla",
}

WA_DOC_TYPES = {
    "CE": "Certificate",
    "CL": "Claim",
    "PE": "Permit",
    "AP": "Application",
    "CP": "Change",
    "CC": "Certificate of change",
}

WRTS_SEARCH = "https://appswr.ecology.wa.gov/waterrighttrackingsystem/WaterRights/WaterRightSearch.aspx"
WELL_HOME = "https://appswr.ecology.wa.gov/wellconstruction/WellConstructionHome"


def wa_county(value) -> str:
    text = clean(value)
    if not text:
        return ""
    return WA_COUNTIES.get(text, text)


def wa_owner(props: dict) -> str:
    business = scrub_owner_text(clean(props.get("business_n") or props.get("PersonLastOrOrganizationNM")))
    if business:
        return business
    return _join_name(
        " ".join(part for part in (clean(props.get("first_nm")), clean(props.get("mi_nm")), clean(props.get("last_nm"))) if part)
    )


def wa_right_doc(props: dict) -> str:
    published = http_url(props.get("FeatureDetailURL"))
    if published:
        return published
    return WRTS_SEARCH


def wa_pod(props: dict) -> dict:
    """Ecology WaterDiversionsNHD. Mailing lines, city, ZIP, and edit-user fields are not copied."""
    out = {}
    who = wa_owner(props)
    if who:
        out["o"] = who
    wr = clean(props.get("WR_Doc_NR") or props.get("WR_Doc_N_1"))
    if wr:
        out["wr"] = wr
    status = clean(props.get("WR_REPORT_STATUS"))
    if status:
        out["st"] = status
    _stamp(out, props.get("priority_date") or props.get("PriorityDate"))
    rate = positive(props.get("doc_cfs_qt"))
    if rate is not None:
        out["cfs"] = rate
    gpm = positive(props.get("doc_gpm_qt"))
    if gpm is not None:
        out["gpm"] = gpm
    volume = positive(props.get("doc_acre_f"))
    if volume is not None:
        out["af"] = volume
    size = acres(props.get("acres_irr_"))
    if size is not None:
        out["ac"] = size
        out["a"] = size
    use = clean(props.get("purpose_li"))
    if use:
        out["u"] = use
    kind = clean(props.get("doc_type_c")) or WA_DOC_TYPES.get(clean(props.get("WR_Doc_Typ")).upper(), clean(props.get("WR_Doc_Typ")))
    if kind:
        out["dv"] = kind
    out["src"] = "Surface"
    doc = wa_right_doc(props)
    if doc:
        out["doc"] = doc
    return out


def wa_pou(props: dict) -> dict:
    """Ecology active places of use. Party role and edit-user fields are not copied."""
    out = {}
    who = wa_owner(props)
    if who:
        out["o"] = who
    wr = clean(props.get("WR_Doc_NR") or props.get("WaRecPrimaryNumber"))
    if wr:
        out["wr"] = wr
    status = clean(props.get("WaRecProcessStatusTypeCode"))
    if status:
        out["st"] = status
    _stamp(out, props.get("PriorityDate"))
    quantity = positive(props.get("InstantaneousQuantity"))
    unit = clean(props.get("InstantaneousUnitCode")).upper()
    if quantity is not None:
        if unit in ("GPM", "GAL/MIN", "GALLONS PER MINUTE"):
            out["gpm"] = quantity
        else:
            out["cfs"] = quantity
    volume = positive(props.get("AnnualVolumeQuantity"))
    if volume is not None:
        out["af"] = volume
    size = acres(props.get("IrrigatedAreaQuantity"))
    if size is not None:
        out["ac"] = size
        out["a"] = size
    use = clean(props.get("PurposeOfUseTypeCodes"))
    if use:
        out["u"] = " ".join(use.split())
    kind = WA_DOC_TYPES.get(clean(props.get("WR_Doc_Type_CD")).upper(), clean(props.get("WR_Doc_Type_CD")))
    if kind:
        out["dv"] = kind
    source = clean(props.get("WaterBodyName") or props.get("OtherSourceName"))
    if source:
        out["src"] = source
    elif clean(props.get("WR_Doc_NR")).upper().startswith("G"):
        out["src"] = "Groundwater"
    elif clean(props.get("WR_Doc_NR")).upper().startswith("S"):
        out["src"] = "Surface"
    doc = wa_right_doc(props)
    if doc:
        out["doc"] = doc
    return out


def wa_well(props: dict) -> dict:
    """Ecology well reports. Street address, parcel number, and driller license are not copied."""
    out = {}
    who = scrub_owner_text(clean(props.get("OwnerName")))
    if who:
        out["o"] = who
    tag = clean(props.get("WellTagNr"))
    report = clean(props.get("ID") or props.get("OBJECTID"))
    if tag:
        out["id"] = tag
    elif report:
        out["id"] = report
    kind = clean(props.get("WellProjectType") or props.get("WellSubType"))
    if kind:
        out["dv"] = kind
    depth = positive(props.get("CompletedDepth"))
    if depth is not None:
        out["dep"] = depth
    level = number(props.get("StaticWaterLvl"))
    if level is not None:
        out["swl"] = level
    rate = positive(props.get("FlowRateGPM"))
    if rate is not None:
        out["gpm"] = rate
    county = wa_county(props.get("CountyName"))
    if county:
        out["cty"] = county
    wria = clean(props.get("WRIA"))
    if wria:
        digits = "".join(char for char in wria if char.isdigit())
        if digits:
            out["b"] = int(digits)
    out["doc"] = WELL_HOME
    return out


def wa_parcel(props: dict) -> dict:
    """WaTech public parcels. Situs, values, and land-use codes are not copied. Owner names are absent on the public layer."""
    out = {}
    who = scrub_owner_text(owner_names(props) or clean(props.get("OWNER_NAME") or props.get("OwnerName")))
    if who:
        out["o"] = who
    pid = clean(props.get("PARCEL_ID_NR") or props.get("ORIG_PARCEL_ID"))
    if pid:
        out["pid"] = pid
    county = wa_county(props.get("COUNTY_NM") or props.get("FIPS_NR"))
    if county:
        out["cty"] = county
    doc = http_url(props.get("DATA_LINK"))
    if doc:
        out["doc"] = doc
    gid = clean(props.get("OBJECTID") or props.get("GlobalID") or pid)
    if gid:
        out["gid"] = gid
    return out


def _tx_acres(raw: dict):
    """Legal acres when the unit is acres; otherwise GIS acres. Square feet convert."""
    for area_key, unit_key in (
        ("LEGAL_AREA", "LGL_AREA_UNIT"),
        ("legal_area", "lgl_area_unit"),
        ("GIS_AREA", "GIS_AREA_UNIT"),
        ("gis_area", "gis_area_unit"),
    ):
        size = number(raw.get(area_key))
        if size is None or size <= 0:
            continue
        unit = clean(raw.get(unit_key)).lower()
        if unit in ("", "acre", "acres", "ac"):
            return acres(size)
        if unit in ("sq ft", "sqft", "square feet", "ft2", "sq. ft."):
            return acres(size / 43560.0)
        if unit in ("sq m", "sqm", "square meters", "m2"):
            return acres(size / 4046.8564224)
    return None


def tx_parcel_gid(fips, objectid, county: str, pid: str) -> str:
    """Numeric feature id unique across Texas counties."""
    try:
        fi = int(str(fips).strip())
        oid = int(float(str(objectid).strip()))
        if 48000 <= fi <= 48999 and oid >= 0:
            return str(fi * 100_000_000 + oid)
    except (TypeError, ValueError):
        pass
    import hashlib
    raw = f"{county}|{pid}|{objectid}|{fips}".encode("utf-8")
    return str(int(hashlib.sha1(raw).hexdigest()[:13], 16))


def tx_parcel(props: dict) -> dict:
    """TxGIO StratMap Land Parcels. Owner name, parcel id, county, acres, source, gid.

    Mailing addresses, situs lines, phones, emails, care-of names, and assessed
    values are not copied.
    """
    raw = flatten_props(props)
    out = {}
    who = scrub_owner_text(clean(raw.get("OWNER_NAME") or raw.get("owner_name")))
    if not who:
        who = scrub_owner_text(owner_names(raw))
    # A leftover PMB token is a mailbox locator, not a publishable owner line.
    if who and contact_hits(who):
        who = ""
    if who:
        out["o"] = who
    pid = _lookup(raw, "PROP_ID", "Prop_ID", "prop_id", "GEO_ID", "geo_id")
    if pid:
        out["pid"] = pid
    county = _lookup(raw, "COUNTY", "County", "county")
    if county:
        if county.lower().endswith(" county"):
            county = county[: -len(" county")].strip()
        out["cty"] = county
    size = _tx_acres(raw)
    if size is not None:
        out["ac"] = size
    out["src"] = "TxGIO StratMap"
    fips = _lookup(raw, "FIPS", "fips")
    oid = raw.get("OBJECTID")
    if oid in (None, ""):
        oid = raw.get("objectid")
    gid = tx_parcel_gid(fips, oid, out.get("cty") or "", out.get("pid") or "")
    if gid:
        out["gid"] = gid
    return out


