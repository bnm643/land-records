#!/usr/bin/env python3
"""Download, clip, simplify, and tile one state's slice of a national land layer.

The state is a postal code (`ID`, `MT`, …). Census cartographic boundaries supply
the clip polygon. Tippecanoe flags match scripts/etl/build_tiles.sh.
"""

from __future__ import annotations

import json
import math
import os
import subprocess
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "data" / "etl-work" / "land"
CACHE = WORK / "cache"
TILES = ROOT / "public" / "data" / "tiles"
META_PATH = ROOT / "public" / "data" / "land-meta.json"
CENSUS_ZIP = "https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_500k.zip"

# About 9 m. High zooms stay recognizable; tippecanoe simplifies the low zooms.
SIMPLIFY_TOLERANCE = 0.00008

NCED_PURPOSE = {
    "ENV": "Environmental System",
    "FARM": "Open Space - Farm",
    "FOR": "Open Space - Forest",
    "HIST": "Historic Preservation",
    "OTH": "Other",
    "RAN": "Open Space - Ranch",
    "REC": "Recreation or Education",
    "SCE": "Open Space - Scenic",
    "UNK": "",
    "Environmental System": "Environmental System",
    "Open Space - Farm": "Open Space - Farm",
    "Open Space - Forest": "Open Space - Forest",
    "Historic Preservation": "Historic Preservation",
    "Other": "Other",
    "Other - Describe in Comments field": "Other",
    "Open Space - Ranch": "Open Space - Ranch",
    "Recreation or Education": "Recreation or Education",
    "Open Space - Scenic": "Open Space - Scenic",
    "Unknown": "",
}

PADUS_NAME = {
    "TVA": "Tennessee Valley Authority",
    "BLM": "Bureau of Land Management",
    "BOEM": "Bureau of Ocean Energy Management",
    "USBR": "Bureau of Reclamation",
    "FWS": "U.S. Fish and Wildlife Service",
    "USFS": "Forest Service",
    "DOD": "Department of Defense",
    "USACE": "Army Corps of Engineers",
    "DOE": "Department of Energy",
    "NPS": "National Park Service",
    "NRCS": "Natural Resources Conservation Service",
    "ARS": "Agricultural Research Service",
    "BIA": "Bureau of Indian Affairs",
    "NOAA": "National Oceanic and Atmospheric Administration",
    "BPA": "Bonneville Power Administration",
    "OTHF": "Other or Unknown Federal Land",
    "TRIB": "American Indian Lands",
    "SPR": "State Park and Recreation",
    "SDC": "State Department of Conservation",
    "SLB": "State Land Board",
    "SFW": "State Fish and Wildlife",
    "SDNR": "State Department of Natural Resources",
    "SDOL": "State Department of Land",
    "OTHS": "Other or Unknown State Land",
    "REG": "Regional Agency Land",
    "RWD": "Regional Water Districts",
    "CITY": "City Land",
    "CNTY": "County Land",
    "UNKL": "Other or Unknown Local Government",
    "NGO": "Non-Governmental Organization",
    "PVT": "Private",
    "JNT": "Joint",
    "OTHR": "Other",
    "UNK": "Unknown",
    "DESG": "Designation",
}

PADUS_TYPE = {
    "FED": "Federal",
    "TRIB": "American Indian Lands",
    "STAT": "State",
    "DIST": "Regional Agency Special District",
    "LOC": "Local Government",
    "NGO": "Non-Governmental Organization",
    "PVT": "Private",
    "JNT": "Joint",
    "UNK": "Unknown",
    "TERR": "Territorial",
    "DESG": "Designation",
}

# Color class stored on each feature. Federal agencies the map legend names stay
# distinct; everything else follows the PAD-US manager type.
AGENCY_CLASS = {
    "BLM": "BLM",
    "USFS": "USFS",
    "FWS": "FWS",
    "NPS": "NPS",
    "USBR": "BOR",
    "DOD": "DOD",
    "USACE": "DOD",
    "BIA": "TRIBAL",
    "TRIB": "TRIBAL",
}

TYPE_CLASS = {
    "STAT": "STATE",
    "TRIB": "TRIBAL",
    "LOC": "LOCAL",
    "DIST": "LOCAL",
    "FED": "FED",
}

GENERIC_MANAGER = {
    "CITY", "CNTY", "UNKL", "REG", "RWD", "SFW", "SPR", "SDC", "SLB", "SDNR",
    "SDOL", "OTHS", "NGO", "PVT", "JNT", "UNK", "OTHR", "OTHF", "DESG",
}

EMPTY_TOKENS = {"", "unk", "unknown", "none", "null", "n/a", "na"}


def state_code(value: str) -> str:
    code = (value or "").strip().upper()
    if len(code) != 2 or not code.isalpha():
        raise SystemExit(f"State must be a two-letter postal code, not {value!r}.")
    return code


def clean_text(value) -> str:
    if value is None:
        return ""
    text = str(value).strip()
    if text.lower() in EMPTY_TOKENS:
        return ""
    return re_space(text)


def re_space(text: str) -> str:
    return " ".join(text.split())


def acres_value(value) -> float | None:
    if value is None or value == "":
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number) or number <= 0:
        return None
    return round(number, 2)


def year_value(value) -> int | None:
    if value is None or value == "":
        return None
    try:
        number = int(float(value))
    except (TypeError, ValueError):
        return None
    if number < 1600 or number > 2100:
        return None
    return number


def purpose_label(value) -> str:
    text = clean_text(value)
    if not text:
        return ""
    if text in NCED_PURPOSE:
        return NCED_PURPOSE[text]
    upper = text.upper()
    if upper in NCED_PURPOSE:
        return NCED_PURPOSE[upper]
    return text


def _first(props: dict, *keys: str):
    for key in keys:
        if key in props and props[key] not in (None, ""):
            return props[key]
    return None


def parse_nced(props: dict) -> dict | None:
    """Public NCED attributes. Withheld and no-download rows are dropped."""
    security = clean_text(_first(props, "security", "Security")).lower()
    if security in {"w", "nd", "withheld from public", "no download"}:
        return None
    if security and security not in {"nr", "no restrictions"}:
        return None
    holder = clean_text(_first(props, "esmthldr", "Easement Holder"))
    purpose = purpose_label(_first(props, "purpose", "Conservation Purpose"))
    acres = acres_value(_first(props, "gis_acres", "GIS Acres", "rep_acres", "Reported Acres"))
    year = year_value(_first(props, "year_est", "Year Established"))
    name = clean_text(_first(props, "sitename", "Site Name"))
    out: dict = {}
    if name:
        out["name"] = name
    if holder:
        out["holder"] = holder
    if purpose:
        out["purpose"] = purpose
    if acres is not None:
        out["ac"] = acres
    if year is not None:
        out["y"] = year
    return out


def manager_class(mang_name, mang_type) -> str:
    name = clean_text(mang_name).upper()
    if name in AGENCY_CLASS:
        return AGENCY_CLASS[name]
    kind = clean_text(mang_type).upper()
    return TYPE_CLASS.get(kind, "OTHER")


def manager_label(mang_name, loc_mang="") -> str:
    code = clean_text(mang_name).upper()
    local = clean_text(loc_mang)
    if local and (not code or code in GENERIC_MANAGER):
        return local
    if code in PADUS_NAME:
        return PADUS_NAME[code]
    return clean_text(mang_name) or local


def manager_type_label(mang_type) -> str:
    code = clean_text(mang_type).upper()
    if not code:
        return ""
    return PADUS_TYPE.get(code, clean_text(mang_type))


def parse_padus(props: dict) -> dict | None:
    """Fee ownership / manager fields from PAD-US."""
    name_code = _first(props, "Mang_Name", "mang_name")
    type_code = _first(props, "Mang_Type", "mang_type")
    if not clean_text(name_code) and not clean_text(type_code):
        return None
    owner_code = _first(props, "Own_Name", "own_name")
    owner = manager_label(owner_code, _first(props, "Loc_Own", "loc_own") or "")
    manager = manager_label(name_code, _first(props, "Loc_Mang", "loc_mang") or "")
    kind = manager_type_label(type_code)
    unit = clean_text(_first(props, "Unit_Nm", "unit_nm"))
    acres = acres_value(_first(props, "GIS_Acres", "gis_acres"))
    out: dict = {"mgr": manager_class(name_code, type_code)}
    if manager:
        out["mname"] = manager
    if kind and kind.lower() not in EMPTY_TOKENS:
        out["mtype"] = kind
    if owner and owner != manager and clean_text(owner_code).upper() not in {"DESG", "UNK"}:
        out["oname"] = owner
    if unit:
        out["unit"] = unit
    if acres is not None:
        out["ac"] = acres
    return out


def parse_grazing(props: dict) -> dict | None:
    name = clean_text(_first(props, "ALLOT_NAME", "name"))
    number = clean_text(_first(props, "ST_ALLOT", "ALLOT_NO", "num"))
    if number.upper() in {"XX00000", "UNK", "UNKNOWN"}:
        number = clean_text(_first(props, "ALLOT_NO"))
    if number.upper() in {"XX00000", "UNK", "UNKNOWN"}:
        number = ""
    acres = acres_value(_first(props, "GIS_ACRES", "ac"))
    out: dict = {}
    if name:
        out["name"] = name
    if number:
        out["num"] = number
    if acres is not None:
        out["ac"] = acres
    if not out:
        return None
    return out


def _perp_dist(p, a, b) -> float:
    ax, ay = a
    bx, by = b
    px, py = p
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def douglas_peucker(coords, tol: float):
    if len(coords) < 3:
        return coords
    stack = [(0, len(coords) - 1)]
    keep = {0, len(coords) - 1}
    while stack:
        i, j = stack.pop()
        a, b = coords[i], coords[j]
        max_d, max_i = 0.0, None
        for k in range(i + 1, j):
            dist = _perp_dist(coords[k], a, b)
            if dist > max_d:
                max_d, max_i = dist, k
        if max_i is not None and max_d > tol:
            keep.add(max_i)
            stack.append((i, max_i))
            stack.append((max_i, j))
    return [coords[i] for i in sorted(keep)]


def _round_point(point):
    return [round(float(point[0]), 5), round(float(point[1]), 5)]


def simplify_ring(ring, tol: float):
    if not ring or len(ring) < 4:
        return [_round_point(p) for p in ring] if ring else ring
    closed = ring[0][:2] == ring[-1][:2]
    body = ring[:-1] if closed else list(ring)
    simplified = douglas_peucker(body, tol)
    if len(simplified) < 3:
        simplified = body
    points = [_round_point(p) for p in simplified]
    if closed and points[0] != points[-1]:
        points.append(points[0])
    return points


def simplify_geometry(geom: dict | None, tol: float = SIMPLIFY_TOLERANCE) -> dict | None:
    if not geom or "type" not in geom:
        return None
    kind = geom["type"]
    coords = geom.get("coordinates")
    if kind == "Polygon":
        return {"type": "Polygon", "coordinates": [simplify_ring(ring, tol) for ring in (coords or [])]}
    if kind == "MultiPolygon":
        return {
            "type": "MultiPolygon",
            "coordinates": [[simplify_ring(ring, tol) for ring in poly] for poly in (coords or [])],
        }
    return None


def _signed_area(ring) -> float:
    area = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        area += x1 * y2 - x2 * y1
    return area / 2


def esri_polygon_to_geojson(geom: dict) -> dict | None:
    """Esri rings (clockwise outer, counterclockwise hole) to a GeoJSON polygon."""
    rings = geom.get("rings") if geom else None
    if not rings:
        return None
    outers = []
    holes = []
    for ring in rings:
        if len(ring) < 4:
            continue
        # Esri outers are clockwise, which is a negative shoelace area in lon/lat.
        if _signed_area(ring) <= 0:
            outers.append(ring)
        else:
            holes.append(ring)
    if not outers and holes:
        outers, holes = holes, []
    if not outers:
        return None
    polygons = [[outer] for outer in outers]
    if len(outers) == 1:
        polygons[0].extend(holes)
    else:
        from shapely.geometry import Point, Polygon

        prepared = [(Polygon(outer), poly) for outer, poly in zip(outers, polygons)]
        for hole in holes:
            probe = Point(hole[0])
            for shape, poly in prepared:
                if shape.contains(probe):
                    poly.append(hole)
                    break
    if len(polygons) == 1:
        return {"type": "Polygon", "coordinates": polygons[0]}
    return {"type": "MultiPolygon", "coordinates": polygons}


def _repair(geom):
    from shapely import make_valid

    if geom.is_empty:
        return geom
    if not geom.is_valid:
        geom = make_valid(geom)
    return geom


def clip_geometry(geom: dict | None, state_geom, min_area: float = 1e-10) -> dict | None:
    if not geom:
        return None
    from shapely.geometry import mapping, shape

    try:
        feature = _repair(shape(geom))
        state = _repair(state_geom)
    except Exception:
        return None
    if feature.is_empty:
        return None
    try:
        cut = feature.intersection(state)
    except Exception:
        try:
            cut = feature.buffer(0).intersection(state)
        except Exception:
            return None
    pieces = []
    geoms = getattr(cut, "geoms", None)
    if geoms is None:
        geoms = [cut]
    for part in geoms:
        if part.is_empty or part.geom_type not in {"Polygon", "MultiPolygon"}:
            continue
        inner = part.geoms if part.geom_type == "MultiPolygon" else [part]
        for poly in inner:
            if poly.is_empty or poly.area < min_area:
                continue
            pieces.append(poly)
    if not pieces:
        return None
    if len(pieces) == 1:
        return mapping(pieces[0])
    from shapely.geometry import MultiPolygon

    return mapping(MultiPolygon(pieces))


def http_json(url: str, params: dict | None = None, timeout: int = 180, attempts: int = 4):
    query = f"{url}?{urllib.parse.urlencode(params)}" if params else url
    last_error = None
    for attempt in range(attempts):
        try:
            req = urllib.request.Request(query, headers={"User-Agent": "land-records-etl"})
            with urllib.request.urlopen(req, timeout=timeout) as res:
                return json.load(res)
        except Exception as exc:  # noqa: BLE001 — retry transient download errors
            last_error = exc
            if attempt + 1 == attempts:
                break
    raise RuntimeError(f"GET failed for {url}: {last_error}")


def download_file(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "land-records-etl"})
    with urllib.request.urlopen(req, timeout=180) as res, tmp.open("wb") as out:
        while True:
            chunk = res.read(1024 * 1024)
            if not chunk:
                break
            out.write(chunk)
    tmp.replace(dest)


def arcgis_geojson(query_url: str, where: str, fields: str, page_size: int = 400) -> list[dict]:
    """Page a public ArcGIS query that returns GeoJSON."""
    features: list[dict] = []
    offset = 0
    seen: set = set()
    while True:
        payload = http_json(query_url, {
            "where": where,
            "outFields": fields,
            "returnGeometry": "true",
            "outSR": "4326",
            "f": "geojson",
            "orderByFields": "OBJECTID",
            "resultOffset": str(offset),
            "resultRecordCount": str(page_size),
            "geometryPrecision": "5",
            "maxAllowableOffset": "0.00008",
        })
        if payload.get("error"):
            raise RuntimeError(payload["error"])
        batch = payload.get("features") or []
        if not batch:
            break
        marker = batch[0].get("id")
        if marker is None:
            marker = (batch[0].get("properties") or {}).get("OBJECTID")
        if marker is not None and marker in seen:
            break
        if marker is not None:
            seen.add(marker)
        features.extend(batch)
        print(f"  {len(features)} features downloaded")
        if len(batch) < page_size or offset > 500000:
            break
        offset += len(batch)
    return features


def load_state(code: str):
    """Return (shapely geometry, display name) for a postal code."""
    from shapely.geometry import shape
    from shapely.ops import unary_union

    code = state_code(code)
    geojson_path = CACHE / "cb_2024_us_state_500k.geojson"
    if not geojson_path.exists():
        zip_path = CACHE / "cb_2024_us_state_500k.zip"
        if not zip_path.exists():
            print(f"Downloading Census state boundaries → {zip_path}")
            download_file(CENSUS_ZIP, zip_path)
        extract = CACHE / "census-state"
        extract.mkdir(parents=True, exist_ok=True)
        subprocess.check_call(["unzip", "-qo", str(zip_path), "-d", str(extract)])
        shp = next(extract.glob("*.shp"))
        subprocess.check_call([
            "ogr2ogr", "-f", "GeoJSON", str(geojson_path), str(shp),
            "-t_srs", "EPSG:4326",
        ])
    data = json.loads(geojson_path.read_text(encoding="utf-8"))
    matches = []
    name = code
    for feature in data.get("features") or []:
        props = feature.get("properties") or {}
        if str(props.get("STUSPS") or "").upper() != code:
            continue
        name = props.get("NAME") or code
        matches.append(shape(feature["geometry"]))
    if not matches:
        raise SystemExit(f"No Census polygon for state {code}.")
    geom = unary_union(matches) if len(matches) > 1 else matches[0]
    return geom, name


def write_features(path: Path, features: list[dict], state_geom, tolerance: float = SIMPLIFY_TOLERANCE) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with path.open("w", encoding="utf-8") as out:
        for feature in features:
            cut = clip_geometry(feature.get("geometry"), state_geom)
            simplified = simplify_geometry(cut, tolerance)
            if not simplified:
                continue
            count += 1
            props = dict(feature.get("properties") or {})
            props["gid"] = count
            row = {"type": "Feature", "id": count, "properties": props, "geometry": simplified}
            out.write(json.dumps(row, separators=(",", ":")))
            out.write("\n")
    return count


def today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def merge_meta(entry: dict) -> None:
    META_PATH.parent.mkdir(parents=True, exist_ok=True)
    lock_path = META_PATH.with_suffix(".lock")
    import fcntl

    with lock_path.open("w", encoding="utf-8") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        document = {"layers": []}
        if META_PATH.exists():
            document = json.loads(META_PATH.read_text(encoding="utf-8"))
        layers = [row for row in document.get("layers") or [] if row.get("id") != entry["id"]]
        layers.append(entry)
        layers.sort(key=lambda row: row.get("id") or "")
        META_PATH.write_text(json.dumps({"layers": layers}, indent=2) + "\n", encoding="utf-8")
        refresh_registry()


def refresh_registry() -> None:
    # write_layer_registry.py rebuilds layers.json and drops hunting rows.
    # Collects set ETL_SKIP_REGISTRY and the caller stamps the rows it built.
    if os.environ.get("ETL_SKIP_REGISTRY"):
        print("Skipping write_layer_registry.py (ETL_SKIP_REGISTRY)")
        return
    subprocess.check_call(["python3", str(ROOT / "scripts" / "etl" / "write_layer_registry.py")])


def build_pmtiles(geojsonl: Path, pmtiles: Path, source_layer: str, name: str, attribution: str) -> None:
    pmtiles.parent.mkdir(parents=True, exist_ok=True)
    if not geojsonl.exists() or geojsonl.stat().st_size == 0:
        raise SystemExit(f"No features to tile in {geojsonl}.")
    cmd = [
        "tippecanoe",
        "-o", str(pmtiles),
        "-l", source_layer,
        "--force",
        "--read-parallel",
        "-Z4", "-z14",
        "--drop-densest-as-needed",
        "--coalesce-densest-as-needed",
        "--extend-zooms-if-still-dropping",
        "--simplify-only-low-zooms",
        "--maximum-tile-bytes=1500000",
        "--use-attribute-for-id=gid",
        "-n", name,
        "--attribution", attribution,
        str(geojsonl),
    ]
    subprocess.check_call(cmd)


def finish_layer(features: list[dict], entry: dict, source_layer: str, tolerance: float = SIMPLIFY_TOLERANCE) -> int:
    """Clip, simplify, write GeoJSONL, build PMTiles, and record metadata."""
    state_geom, state_name = load_state(entry["state"])
    entry.setdefault("stateName", state_name)
    slug = entry["state"].lower()
    geojsonl = WORK / f"{slug}-{entry['tileName']}.geojsonl"
    count = write_features(geojsonl, features, state_geom, tolerance)
    entry["featureCount"] = count
    print(f"{entry['id']}: {count} features inside {entry['state']}")
    pmtiles = TILES / f"{slug}-{entry['tileName']}.pmtiles"
    build_pmtiles(geojsonl, pmtiles, source_layer, entry["title"], entry["attribution"])
    entry["bytes"] = pmtiles.stat().st_size
    entry["downloaded"] = entry.get("downloaded") or today()
    merge_meta(entry)
    print(f"Wrote {pmtiles} ({entry['bytes']} bytes)")
    return count
