"""Geometry join: MT DNRC surface-tract polygons, BLM national PLSS sections, SITLA permit polygons (UT).

Public ArcGIS REST endpoints only. Queries are batched, cached on disk (PLSS is static: 30-day TTL),
and spaced out by common.MIN_DELAY.
"""
from __future__ import annotations

from . import common as C

BLM = "https://gis.blm.gov/arcgis/rest/services/Cadastral/BLM_Natl_PLSS_CadNSDI/MapServer"
MT_TRACTS = "https://services2.arcgis.com/DRQySz3VhPgOv7Bo/arcgis/rest/services/Trust_Lands_Surface_Tracts/FeatureServer/1"
# BLM principal meridian codes (PLSSID characters 3-4)
PM_CODE = {"MT": "20", "NE": "06", "AZ": "14"}
STATIC_TTL = 24 * 30


def plssid(state: str, township: str, rng: str) -> str | None:
    """Build a BLM PLSSID, e.g. MT200150S0100W0. Returns None for half-townships etc."""
    import re
    mt, mr = re.fullmatch(r"(\d+)([NS])", township), re.fullmatch(r"(\d+)([EW])", rng)
    if not (mt and mr and state in PM_CODE):
        return None
    return f"{state}{PM_CODE[state]}{int(mt.group(1)):03d}0{mt.group(2)}{int(mr.group(1)):03d}0{mr.group(2)}0"


def _query(url: str, data: dict, warnings) -> dict:
    data = dict(data, f="geojson", outSR="4326", geometryPrecision="5")
    return C.fetch_json(url + "/query", data=data, ttl_hours=STATIC_TTL, warnings=warnings)


def _union(geoms: list[dict]) -> dict | None:
    polys = []
    for g in geoms:
        if g["type"] == "Polygon":
            polys.append(g["coordinates"])
        elif g["type"] == "MultiPolygon":
            polys.extend(g["coordinates"])
    if not polys:
        return None
    return {"type": "Polygon", "coordinates": polys[0]} if len(polys) == 1 else {"type": "MultiPolygon", "coordinates": polys}


def mt_tracts(keys: set[str], warnings) -> dict[str, dict]:
    """keys like '15S 10W 16' -> MultiPolygon of DNRC-owned surface tracts in that section."""
    out: dict[str, list] = {}
    keys = sorted(keys)
    for i in range(0, len(keys), 60):
        chunk = keys[i:i + 60]
        where = "PLSS IN (" + ",".join("'" + k + "'" for k in chunk) + ")"
        off = 0
        while True:
            gj = _query(MT_TRACTS, {"where": where, "outFields": "TractID,PLSS", "maxAllowableOffset": "0.0001",
                                    "resultOffset": str(off), "resultRecordCount": "1000", "orderByFields": "OBJECTID"}, warnings)
            feats = gj.get("features", [])
            for f in feats:
                if f.get("geometry"):
                    out.setdefault(f["properties"]["PLSS"], []).append(f["geometry"])
            if len(feats) < 1000:
                break
            off += 1000
    return {k: _union(v) for k, v in out.items() if _union(v)}


def blm_sections(want: dict[str, set[int]], warnings) -> dict[tuple[str, int], dict]:
    """want: {PLSSID: {section numbers}} -> {(PLSSID, section): geometry}."""
    out: dict[tuple[str, int], list] = {}
    items = sorted(want.items())
    for i in range(0, len(items), 25):
        chunk = items[i:i + 25]
        clauses = []
        for pid, secs in chunk:
            clauses.append(f"(PLSSID='{pid}' AND FRSTDIVNO IN ({','.join(repr(str(s).zfill(2)) for s in sorted(secs))}))")
        gj = _query(BLM + "/2", {"where": " OR ".join(clauses), "outFields": "PLSSID,FRSTDIVNO",
                                 "maxAllowableOffset": "0.0001", "resultRecordCount": "2000"}, warnings)
        for f in gj.get("features", []):
            p = f["properties"]
            if f.get("geometry"):
                out.setdefault((p["PLSSID"], int(p["FRSTDIVNO"])), []).append(f["geometry"])
    return {k: _union(v) for k, v in out.items()}


def attach(rows: list[dict], warnings) -> dict:
    """Fill row['_geom'] / geometry_source / geometry_precision for PLSS-based states. Returns stats."""
    plss_rows = [r for r in rows if r["state"] in PM_CODE and r["township"] and r["section"]]
    mt_keys = {f"{r['township']} {r['range']} {int(r['section'])}" for r in plss_rows if r["state"] == "MT"}
    mt_geo = mt_tracts(mt_keys, warnings) if mt_keys else {}
    want: dict[str, set[int]] = {}
    for r in plss_rows:
        if r["state"] == "MT" and f"{r['township']} {r['range']} {int(r['section'])}" in mt_geo:
            continue
        pid = plssid(r["state"], r["township"], r["range"])
        if pid:
            want.setdefault(pid, set()).add(int(r["section"]))
    sec_geo = blm_sections(want, warnings) if want else {}
    for r in plss_rows:
        k = f"{r['township']} {r['range']} {int(r['section'])}"
        if r["state"] == "MT" and k in mt_geo:
            r["_geom"], r["_geom_source"], r["geometry_precision"] = mt_geo[k], "dnrc_trust_lands_surface_tracts", "state_trust_parcels_in_section"
            continue
        pid = plssid(r["state"], r["township"], r["range"])
        g = sec_geo.get((pid, int(r["section"]))) if pid else None
        if g:
            r["_geom"], r["_geom_source"], r["geometry_precision"] = g, "blm_plss_section", "whole_section"
    return {"mt_sections_requested": len(mt_keys), "mt_sections_from_dnrc": len(mt_geo),
            "blm_township_requests": len(want), "blm_sections_found": len(sec_geo)}
