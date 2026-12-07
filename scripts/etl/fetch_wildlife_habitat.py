#!/usr/bin/env python3
"""Sage-grouse habitat and big-game winter range for Idaho, Colorado, Montana, and Utah.

Downloads free public polygons, clips sage-grouse habitat to the state line,
and writes PMTiles. The archives are gitignored. scripts/etl/wildlife_reasons.json
records the source, the license, the feature count, and any layer left out.

This script inserts only its own rows into public/data/layers.json. It does not
call write_layer_registry.py.

    python3 scripts/etl/fetch_wildlife_habitat.py
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from land_common import http_json, load_state  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
TILES = ROOT / "public" / "data" / "tiles"
WORK = ROOT / "data" / "etl-work" / "wildlife"
LAYERS_PATH = ROOT / "public" / "data" / "layers.json"
REASONS_PATH = ROOT / "scripts" / "etl" / "wildlife_reasons.json"
ARTIFACTS = Path("/opt/cursor/artifacts/wildlife-pmtiles")

GRSG_QUERY = (
    "https://services1.arcgis.com/KbxwQRRfWyEYLgp4/arcgis/rest/services/"
    "BLM_Natl_WesternUS_GRSG_ROD_HabitatMgmtAreas_Feb_2026/FeatureServer/0/query"
)
GRSG_LAYER = (
    "https://services1.arcgis.com/KbxwQRRfWyEYLgp4/arcgis/rest/services/"
    "BLM_Natl_WesternUS_GRSG_ROD_HabitatMgmtAreas_Feb_2026/FeatureServer/0"
)
GRSG_ITEM = "https://www.arcgis.com/home/item.html?id=e017fcce947f4451ae049aa07383932d"

KEEP_CLASSES = {"PHMA", "GHMA", "IHMA"}
CLASS_LABEL = {
    "PHMA": "Priority habitat",
    "GHMA": "General habitat",
    "IHMA": "Important habitat",
}
CLASS_COLOR = {"phma": "#6d28d9", "ghma": "#3f6212", "ihma": "#0f766e"}
WINTER_COLOR = {
    "Mule deer": "#b45309",
    "Elk": "#1d4ed8",
    "Pronghorn": "#a16207",
    "Moose": "#475569",
}
OMITTED_CLASS = {
    "LCHMA": "Colorado linkage connectivity habitat. Not priority, general, or important habitat.",
    "CHMA": "Montana and Dakotas connectivity habitat. Not priority, general, or important habitat.",
    "LMHMA": "Little Missouri habitat on the Montana and North Dakota line. Not priority, general, or important habitat.",
    "SCHMA": "South Carter habitat in Montana. Not priority, general, or important habitat.",
    "OHMA": "Nevada and northeastern California other habitat. Outside these four states.",
    "SHMA": "Wyoming stewardship habitat. Outside these four states.",
    "Anthro Mtn": "Anthro Mountain in Utah is managed as neither priority nor general habitat.",
}

BLM_LICENSE = (
    "U.S. government work compiled by the Bureau of Land Management. "
    "Free to use with attribution. This project does not sell these records. "
    "These polygons are not a survey or a legal boundary."
)
CO_LICENSE = (
    "Copyright Colorado Parks and Wildlife. The agency publishes this feature service "
    "and a shapefile for public distribution. The license does not forbid redistribution. "
    "Free to view with attribution. This project does not sell these records."
)
MT_LICENSE = (
    "Copyright Montana Fish, Wildlife & Parks. The public map service has no access "
    "constraint in the layer metadata and does not forbid redistribution. "
    "Free to view with attribution. This project does not sell these records."
)
UT_LICENSE = (
    "Utah Division of Wildlife Resources publishes this feature service with no license "
    "restriction and no warranty. Free to view with attribution. "
    "This project does not sell these records."
)
ID_WINTER_REASON = (
    "Not downloaded. The Idaho Fish and Game seasonal-range map service that includes "
    "winter range requires a token, so an anonymous download is not available. "
    "The public Mule Deer, Elk, and Pronghorn feature services are migration corridors "
    "and stopovers, not winter range. No public moose winter-range service was found."
)

HOVER = [
    "any",
    ["boolean", ["feature-state", "hover"], False],
    ["boolean", ["feature-state", "selected"], False],
]


def today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def state_for_eis(value: str) -> str:
    text = value or ""
    if text.startswith("Idaho_"):
        return "ID"
    if text.startswith("NWCO_") or text.startswith("CO_"):
        return "CO"
    if text.startswith("MTDK_") or text.startswith("SWMT_") or text.startswith("MT_"):
        return "MT"
    if text.startswith("Utah_"):
        return "UT"
    return ""


def class_label(code: str) -> str:
    return CLASS_LABEL.get((code or "").strip().upper(), "")


def keep_utah_season(season: str) -> bool:
    return (season or "").strip().lower() in {"winter", "winter/spring"}


def esri_polygon(geometry: dict | None) -> dict | None:
    rings = (geometry or {}).get("rings") or []
    cleaned = []
    for ring in rings:
        line = [[float(pair[0]), float(pair[1])] for pair in ring if len(pair) >= 2]
        if len(line) < 4:
            continue
        if line[0] != line[-1]:
            line.append(line[0])
        cleaned.append(line)
    if not cleaned:
        return None

    def area(ring: list) -> float:
        total = 0.0
        for i in range(len(ring) - 1):
            x1, y1 = ring[i]
            x2, y2 = ring[i + 1]
            total += x1 * y2 - x2 * y1
        return total / 2

    outers = [ring for ring in cleaned if area(ring) < 0]
    holes = [ring for ring in cleaned if area(ring) >= 0]
    shells = outers or cleaned
    extras = holes if outers else []
    polygons = [[shell] for shell in shells]
    for hole in extras:
        sx = sum(pair[0] for pair in hole[:-1]) / max(1, len(hole) - 1)
        sy = sum(pair[1] for pair in hole[:-1]) / max(1, len(hole) - 1)
        host = next((index for index, poly in enumerate(polygons) if _ring_contains(sx, sy, poly[0])), None)
        if host is None:
            polygons.append([hole])
        else:
            polygons[host].append(hole)
    if len(polygons) == 1:
        return {"type": "Polygon", "coordinates": polygons[0]}
    return {"type": "MultiPolygon", "coordinates": polygons}


def _ring_contains(lon: float, lat: float, ring: list) -> bool:
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        yi, yj = ring[i][1], ring[j][1]
        xi, xj = ring[i][0], ring[j][0]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def as_features(payload: dict) -> list[dict]:
    if payload.get("type") == "FeatureCollection":
        return list(payload.get("features") or [])
    features = []
    for feature in payload.get("features") or []:
        geom = esri_polygon(feature.get("geometry"))
        if not geom:
            continue
        features.append({
            "type": "Feature",
            "properties": feature.get("attributes") or {},
            "geometry": geom,
        })
    return features


def fetch_query(query_url: str, params: dict) -> dict:
    payload = http_json(query_url, params)
    if isinstance(payload, dict) and payload.get("error"):
        raise RuntimeError(str(payload["error"])[:300])
    return payload


def fetch_layer(query_url: str, where: str, fields: str) -> list[dict]:
    """Page a public feature or map service. GeoJSON first, Esri JSON if needed."""
    common = {
        "where": where,
        "outFields": fields,
        "returnGeometry": "true",
        "outSR": "4326",
        "geometryPrecision": "5",
        "maxAllowableOffset": "0.0006",
    }
    features: list[dict] = []
    offset = 0
    page = 200
    seen: set = set()
    form = "geojson"
    while offset < 20000:
        params = {
            **common,
            "f": form,
            "resultOffset": str(offset),
            "resultRecordCount": str(page),
        }
        try:
            payload = fetch_query(query_url, params)
        except RuntimeError as exc:
            if form == "geojson":
                form = "json"
                features = []
                offset = 0
                seen = set()
                print(f"  geojson failed ({exc}); retrying Esri JSON")
                continue
            if common.get("maxAllowableOffset") and ("offset" in str(exc).lower() or "allowable" in str(exc).lower()):
                common.pop("maxAllowableOffset", None)
                features = []
                offset = 0
                seen = set()
                print("  server rejected generalization; downloading published geometry")
                continue
            raise
        batch = as_features(payload)
        if not batch:
            break
        marker = batch[0].get("id")
        props = batch[0].get("properties") or {}
        if marker is None:
            marker = props.get("OBJECTID", props.get("FID", props.get("objectid")))
        if marker is not None and marker in seen:
            break
        if marker is not None:
            seen.add(marker)
        features.extend(batch)
        print(f"  {len(features)} features")
        if len(batch) < page:
            break
        offset += len(batch)
    return features


def clip_features(features: list[dict], state_geom, prop_fn) -> list[dict]:
    from shapely.geometry import mapping, shape
    from shapely.validation import make_valid

    rows = []
    gid = 1
    for feature in features:
        try:
            geom = make_valid(shape(feature.get("geometry")))
        except Exception:
            continue
        if geom.is_empty:
            continue
        cut = geom.intersection(state_geom)
        if cut.is_empty:
            continue
        cut = cut.simplify(0.00025, preserve_topology=True)
        parts = []
        if cut.geom_type == "GeometryCollection":
            parts = [part for part in cut.geoms if part.geom_type in {"Polygon", "MultiPolygon"} and not part.is_empty]
        elif cut.geom_type in {"Polygon", "MultiPolygon"} and not cut.is_empty:
            parts = [cut]
        for part in parts:
            if part.is_empty or part.area < 1e-8:
                continue
            props = prop_fn(feature.get("properties") or {})
            if not props:
                continue
            props["gid"] = gid
            rows.append({
                "type": "Feature",
                "id": gid,
                "properties": props,
                "geometry": mapping(part),
            })
            gid += 1
    return rows


def write_geojsonl(path: Path, features: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as out:
        for feature in features:
            out.write(json.dumps(feature, separators=(",", ":")))
            out.write("\n")


def build_pmtiles(geojsonl: Path, pmtiles: Path, source_layer: str, name: str, attribution: str) -> None:
    pmtiles.parent.mkdir(parents=True, exist_ok=True)
    subprocess.check_call([
        "tippecanoe",
        "-o", str(pmtiles),
        "-l", source_layer,
        "--force",
        "--read-parallel",
        "-Z4", "-z12",
        "--drop-densest-as-needed",
        "--extend-zooms-if-still-dropping",
        "--simplify-only-low-zooms",
        "--maximum-tile-bytes=1500000",
        "--use-attribute-for-id=gid",
        "-n", name,
        "--attribution", attribution,
        str(geojsonl),
    ])


def polygon_style(color) -> list:
    return [
        {
            "type": "fill",
            "minzoom": 4,
            "paint": {
                "fill-color": color,
                "fill-opacity": ["case", HOVER, 0.08, 0.08],
            },
        },
        {
            "type": "line",
            "minzoom": 4,
            "paint": {
                "line-color": color,
                "line-width": 1.25,
                "line-opacity": ["case", HOVER, 0.9, 0.9],
            },
        },
    ]


def sage_color() -> list:
    expr: list = ["match", ["get", "cls"]]
    for code, color in CLASS_COLOR.items():
        expr.extend([code, color])
    expr.append(CLASS_COLOR["ghma"])
    return expr


def winter_services() -> list[dict]:
    co = "https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWSpeciesData/FeatureServer"
    mt = "https://fwp-gis.mt.gov/arcgis/rest/services/wild/bigGameDistribution/MapServer"
    ut = "https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services"
    return [
        _winter("CO", "Mule deer", f"{co}/105", CO_LICENSE, "Colorado Parks and Wildlife", "https://geodata-cpw.hub.arcgis.com/", "1=1", "ACTIVITYCO", ""),
        _winter("CO", "Elk", f"{co}/43", CO_LICENSE, "Colorado Parks and Wildlife", "https://geodata-cpw.hub.arcgis.com/", "1=1", "ACTIVITYCO", ""),
        _winter("CO", "Pronghorn", f"{co}/122", CO_LICENSE, "Colorado Parks and Wildlife", "https://geodata-cpw.hub.arcgis.com/", "1=1", "ACTIVITYCO", "Winter range only. Severe winter range and winter concentration are separate published layers and are not drawn."),
        _winter("CO", "Moose", f"{co}/84", CO_LICENSE, "Colorado Parks and Wildlife", "https://geodata-cpw.hub.arcgis.com/", "1=1", "ACTIVITYCO", ""),
        _winter("MT", "Mule deer", f"{mt}/21", MT_LICENSE, "Montana Fish, Wildlife & Parks", "https://gis-mtfwp.hub.arcgis.com/", "1=1", "OBJECTID", "Areas where this species tends to concentrate from December through April."),
        _winter("MT", "Elk", f"{mt}/11", MT_LICENSE, "Montana Fish, Wildlife & Parks", "https://gis-mtfwp.hub.arcgis.com/", "1=1", "OBJECTID", ""),
        _winter("MT", "Pronghorn", f"{mt}/1", MT_LICENSE, "Montana Fish, Wildlife & Parks", "https://gis-mtfwp.hub.arcgis.com/", "1=1", "OBJECTID", "Montana publishes this layer as antelope winter range."),
        _winter("MT", "Moose", f"{mt}/14", MT_LICENSE, "Montana Fish, Wildlife & Parks", "https://gis-mtfwp.hub.arcgis.com/", "1=1", "OBJECTID", ""),
        _winter("UT", "Mule deer", f"{ut}/Utah_Mule_Deer_Habitat/FeatureServer/0", UT_LICENSE, "Utah Division of Wildlife Resources", "https://dwr-data-utahdnr.hub.arcgis.com/", "SEASON IN ('winter','winter/spring')", "SEASON,VALUE", "Winter and winter/spring habitat. Year-long, summer, and transition habitat are not drawn."),
        _winter("UT", "Elk", f"{ut}/Utah_Elk_Habitat/FeatureServer/0", UT_LICENSE, "Utah Division of Wildlife Resources", "https://dwr-data-utahdnr.hub.arcgis.com/", "SEASON IN ('winter','winter/spring')", "SEASON,VALUE", "Winter and winter/spring habitat. Year-long, summer, and transition habitat are not drawn."),
        _winter("UT", "Pronghorn", f"{ut}/Utah_Pronghorn_Habitat/FeatureServer/0", UT_LICENSE, "Utah Division of Wildlife Resources", "https://dwr-data-utahdnr.hub.arcgis.com/", "SEASON IN ('winter','winter/spring')", "SEASON,VALUE", "Winter habitat. Year-long and summer habitat are not drawn."),
        _winter("UT", "Moose", f"{ut}/Utah_Moose_Habitat/FeatureServer/0", UT_LICENSE, "Utah Division of Wildlife Resources", "https://dwr-data-utahdnr.hub.arcgis.com/", "SEASON IN ('winter','winter/spring')", "SEASON,VALUE", "Winter habitat. Year-long and summer habitat are not drawn."),
    ]


def _winter(state, species, layer_url, license_text, agency, page, where, fields, note) -> dict:
    slug = species.lower().replace(" ", "-")
    return {
        "id": f"{state.lower()}-winter-{slug}",
        "state": state,
        "species": species,
        "title": f"{species} winter range",
        "query": f"{layer_url}/query",
        "sourceUrl": layer_url,
        "page": page,
        "license": license_text,
        "agency": agency,
        "where": where,
        "fields": fields,
        "note": note,
        "color": WINTER_COLOR[species],
    }


def sage_note(state: str) -> str:
    notes = {
        "ID": "Idaho priority, general, and important habitat from the February 2026 plans.",
        "CO": "Northwest Colorado priority and general habitat. Linkage connectivity habitat is published and is not drawn.",
        "MT": "Montana priority and general habitat, clipped to the state line. Connectivity, Little Missouri, and South Carter habitat are published and are not drawn.",
        "UT": "Utah priority and general habitat.",
    }
    return notes.get(state, "")


def layer_entry(row: dict, count: int, nbytes: int, fetched: str) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "state": row["state"],
        "kind": "vector",
        "group": row["group"],
        "sourceUrl": row["sourceUrl"],
        "officialRecord": row["page"],
        "license": row["license"],
        "attribution": row["agency"],
        "disclaimer": row["disclaimer"],
        "names": "hide",
        "namesNote": row["namesNote"],
        "fetched": fetched,
        "downloaded": fetched,
        "version": row["version"],
        "tilePath": f"/data/tiles/{row['id']}.pmtiles",
        "dataPath": None,
        "sourceLayer": row["sourceLayer"],
        "count": count,
        "bytes": nbytes,
        "defaultOn": False,
        "ready": True,
        "legend": row["legend"],
        "styles": row["styles"],
    }


def _match_object(text: str, id_value: str) -> tuple[int, int] | None:
    needle = f'"id": "{id_value}"'
    at = text.find(needle)
    if at < 0:
        return None
    start = text.rfind("{", 0, at)
    if start < 0:
        return None
    depth = 0
    for index in range(start, len(text)):
        char = text[index]
        if char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                end = index + 1
                if end < len(text) and text[end] == ",":
                    end += 1
                return start, end
    return None


def _remove_id(text: str, id_value: str) -> str:
    while True:
        span = _match_object(text, id_value)
        if not span:
            return text
        text = text[:span[0]] + text[span[1]:]


def patch_layers(entries: list[dict]) -> None:
    text = LAYERS_PATH.read_text(encoding="utf-8")
    for entry in entries:
        text = _remove_id(text, entry["id"])
    for group_id in ("sage-grouse", "winter-range"):
        text = _remove_id(text, group_id)
    block = ",\n".join(_embed(entry) for entry in entries)
    marker = '\n  "groups"'
    at = text.find(marker)
    if at < 0:
        raise SystemExit("layers.json has no groups array.")
    close = text.rfind("]", 0, at)
    if close < 0:
        raise SystemExit("layers.json layers array did not close.")
    prefix = text[:close].rstrip()
    if not prefix.endswith(","):
        prefix += ","
    text = prefix + "\n" + block + "\n  " + text[close:]
    imagery = _match_object(text, "imagery")
    if not imagery:
        raise SystemExit("layers.json has no imagery group.")
    groups = ",\n".join(_embed(group) for group in (
        {"id": "sage-grouse", "title": "Sage-grouse habitat", "open": False},
        {"id": "winter-range", "title": "Winter range", "open": False},
    ))
    text = text[:imagery[0]] + groups + ",\n" + text[imagery[0]:]
    text = text.replace(",,", ",")
    LAYERS_PATH.write_text(text, encoding="utf-8")
    json.loads(LAYERS_PATH.read_text(encoding="utf-8"))


def _embed(obj: dict) -> str:
    raw = json.dumps(obj, indent=2, ensure_ascii=False)
    return "\n".join("    " + line for line in raw.splitlines())


def copy_artifact(pmtiles: Path) -> None:
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    shutil.copy2(pmtiles, ARTIFACTS / pmtiles.name)


def main() -> None:
    fetched = today()
    WORK.mkdir(parents=True, exist_ok=True)
    reasons: dict = {
        "fetched": fetched,
        "sageGrouseSource": {
            "name": "BLM National Western US greater sage-grouse habitat management areas, February 2026",
            "sourceUrl": GRSG_LAYER,
            "page": GRSG_ITEM,
            "license": BLM_LICENSE,
            "publisher": "Bureau of Land Management",
        },
        "omittedHabitatClasses": [
            {"code": code, "reason": reason}
            for code, reason in OMITTED_CLASS.items()
        ],
        "states": {},
    }
    geoms = {}
    for code in ("ID", "CO", "MT", "UT"):
        geom, name = load_state(code)
        geoms[code] = geom
        reasons["states"][code] = {"name": name, "sageGrouse": {}, "winterRange": {}}

    print("Downloading BLM sage-grouse habitat")
    raw = fetch_layer(GRSG_QUERY, "1=1", "EIS_HAB,Habitat_Type,Source")
    by_state: dict[str, list] = {code: [] for code in geoms}
    seen_omitted = []
    for feature in raw:
        props = feature.get("properties") or {}
        code = str(props.get("Habitat_Type") or "").strip()
        state = state_for_eis(str(props.get("EIS_HAB") or ""))
        if code.upper() not in KEEP_CLASSES:
            seen_omitted.append({"code": code, "eis": props.get("EIS_HAB"), "state": state})
            continue
        if state not in by_state:
            continue
        by_state[state].append(feature)

    entries = []
    samples = []
    for state, features in by_state.items():
        def sage_props(props, state=state):
            label = class_label(str(props.get("Habitat_Type") or ""))
            if not label:
                return None
            return {
                "cls": str(props.get("Habitat_Type") or "").strip().lower(),
                "label": label,
                "agency": "Bureau of Land Management",
            }

        clipped = clip_features(features, geoms[state], sage_props)
        classes = {}
        for feature in clipped:
            key = feature["properties"]["cls"]
            classes[key] = classes.get(key, 0) + 1
        layer_id = f"{state.lower()}-sage-grouse"
        record = {
            "status": "included" if clipped else "gap",
            "sourceUrl": GRSG_LAYER,
            "page": GRSG_ITEM,
            "license": BLM_LICENSE,
            "featureCount": len(clipped),
            "classes": classes,
            "note": sage_note(state),
        }
        if not clipped:
            record["status"] = "gap"
            record["reason"] = "The February 2026 habitat file has no priority, general, or important habitat inside this state."
            reasons["states"][state]["sageGrouse"] = record
            continue
        geojsonl = WORK / f"{layer_id}.geojsonl"
        write_geojsonl(geojsonl, clipped)
        pmtiles = TILES / f"{layer_id}.pmtiles"
        build_pmtiles(geojsonl, pmtiles, "sagegrouse", "Sage-grouse habitat", "Bureau of Land Management")
        nbytes = pmtiles.stat().st_size
        copy_artifact(pmtiles)
        record["bytes"] = nbytes
        reasons["states"][state]["sageGrouse"] = record
        legend = [
            {"label": CLASS_LABEL[code], "color": CLASS_COLOR[code.lower()], "shape": "outline"}
            for code in ("PHMA", "GHMA", "IHMA")
            if code.lower() in classes
        ]
        entries.append(layer_entry({
            "id": layer_id,
            "title": "Sage-grouse habitat",
            "state": state,
            "group": "sage-grouse",
            "sourceUrl": GRSG_LAYER,
            "page": GRSG_ITEM,
            "license": BLM_LICENSE,
            "agency": "Bureau of Land Management",
            "disclaimer": (
                f"{sage_note(state)} "
                "The outline is the plan boundary. A line on this map is not a legal boundary. "
                f"Source: {GRSG_LAYER}"
            ),
            "namesNote": "Labels are priority, general, and important habitat. Owner names are not copied.",
            "version": "BLM greater sage-grouse habitat management areas, February 2026",
            "sourceLayer": "sagegrouse",
            "legend": legend,
            "styles": polygon_style(sage_color()),
        }, len(clipped), nbytes, fetched))
        sample = _sample(clipped[0])
        if sample:
            samples.append({"id": layer_id, "lat": sample[1], "lng": sample[0], "label": clipped[0]["properties"]["label"]})
        print(f"{layer_id}: {len(clipped)} features, {nbytes} bytes")

    reasons["omittedFeatures"] = seen_omitted

    for state in ("ID",):
        winter = {}
        for species in ("Mule deer", "Elk", "Pronghorn", "Moose"):
            winter[species] = {
                "status": "gap",
                "agency": "Idaho Fish and Game",
                "sourceUrl": "https://gisportal-idfg.idaho.gov/hosting/rest/services/Wildlife",
                "license": "",
                "reason": ID_WINTER_REASON,
                "featureCount": 0,
            }
        reasons["states"][state]["winterRange"] = winter

    for spec in winter_services():
        print(f"Downloading {spec['id']}")
        state = spec["state"]
        try:
            raw_features = fetch_layer(spec["query"], spec["where"], spec["fields"])
        except Exception as exc:  # noqa: BLE001 — record the gap and keep going
            reasons["states"][state]["winterRange"][spec["species"]] = {
                "status": "gap",
                "agency": spec["agency"],
                "sourceUrl": spec["sourceUrl"],
                "license": spec["license"],
                "reason": f"The public service did not return features ({str(exc)[:180]}).",
                "featureCount": 0,
            }
            print(f"  gap: {exc}")
            continue

        def winter_props(props, spec=spec):
            value = str(props.get("VALUE") or "").strip().lower()
            shown = {"crucial": "Crucial", "substantial": "Substantial"}.get(value, "")
            row = {
                "species": spec["species"],
                "agency": spec["agency"],
            }
            if shown:
                row["value"] = shown
            return row

        clipped = clip_features(raw_features, geoms[state], winter_props)
        record = {
            "status": "included" if clipped else "gap",
            "agency": spec["agency"],
            "sourceUrl": spec["sourceUrl"],
            "page": spec["page"],
            "license": spec["license"],
            "featureCount": len(clipped),
            "note": spec["note"],
        }
        if not clipped:
            record["reason"] = "The service returned no winter-range polygons inside this state."
            reasons["states"][state]["winterRange"][spec["species"]] = record
            continue
        geojsonl = WORK / f"{spec['id']}.geojsonl"
        write_geojsonl(geojsonl, clipped)
        pmtiles = TILES / f"{spec['id']}.pmtiles"
        build_pmtiles(geojsonl, pmtiles, "winter", spec["title"], spec["agency"])
        nbytes = pmtiles.stat().st_size
        copy_artifact(pmtiles)
        record["bytes"] = nbytes
        reasons["states"][state]["winterRange"][spec["species"]] = record
        entries.append(layer_entry({
            "id": spec["id"],
            "title": spec["title"],
            "state": state,
            "group": "winter-range",
            "sourceUrl": spec["sourceUrl"],
            "page": spec["page"],
            "license": spec["license"],
            "agency": spec["agency"],
            "disclaimer": (
                f"{spec['note']} " if spec["note"] else ""
            ) + (
                "The outline is the published winter range. A line on this map is not a hunting regulation. "
                f"Source: {spec['sourceUrl']}"
            ),
            "namesNote": "The label is the species. Owner names are not copied.",
            "version": f"{spec['agency']} winter range",
            "sourceLayer": "winter",
            "legend": [{"label": "Winter range", "color": spec["color"], "shape": "outline"}],
            "styles": polygon_style(spec["color"]),
        }, len(clipped), nbytes, fetched))
        sample = _sample(clipped[0])
        if sample:
            samples.append({"id": spec["id"], "lat": sample[1], "lng": sample[0]})
        print(f"{spec['id']}: {len(clipped)} features, {nbytes} bytes")

    reasons["samples"] = samples
    REASONS_PATH.write_text(json.dumps(reasons, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    patch_layers(entries)
    lines = []
    for entry in entries:
        lines.append(f"{entry['id']}\t{entry['count']}\t{entry['bytes']}")
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    (ARTIFACTS / "SIZES.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote {REASONS_PATH}")
    print(f"Patched {LAYERS_PATH} with {len(entries)} layers")


def _sample(feature: dict) -> tuple[float, float] | None:
    from shapely.geometry import shape

    try:
        point = shape(feature["geometry"]).representative_point()
    except Exception:
        return None
    return (round(point.x, 5), round(point.y, 5))


if __name__ == "__main__":
    main()
