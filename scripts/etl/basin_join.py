#!/usr/bin/env python3
"""Point-in-polygon basin codes for extracts that do not publish a basin field."""

from __future__ import annotations


def _rings(geometry):
    if not geometry:
        return
    kind = geometry.get("type")
    coords = geometry.get("coordinates") or []
    if kind == "Polygon":
        yield coords
    elif kind == "MultiPolygon":
        yield from coords


def _inside(lon: float, lat: float, ring) -> bool:
    inside = False
    if len(ring) < 3:
        return False
    j = len(ring) - 1
    for i, point in enumerate(ring):
        xi, yi = point[0], point[1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-15) + xi):
            inside = not inside
        j = i
    return inside


def _contains(lon: float, lat: float, geometry) -> bool:
    for polygon in _rings(geometry):
        if not polygon:
            continue
        if not _inside(lon, lat, polygon[0]):
            continue
        if any(_inside(lon, lat, hole) for hole in polygon[1:]):
            continue
        return True
    return False


def point_of(geometry):
    if not geometry:
        return None
    if geometry.get("type") == "Point":
        pair = geometry.get("coordinates") or []
        if len(pair) >= 2:
            return pair[0], pair[1]
    for polygon in _rings(geometry):
        ring = polygon[0] if polygon else []
        if ring:
            lon = sum(pair[0] for pair in ring) / len(ring)
            lat = sum(pair[1] for pair in ring) / len(ring)
            return lon, lat
    return None


def basin_of(geometry, areas: list) -> object | None:
    """`areas` is a list of `{code, geometry}` from the unsimplified download."""
    point = point_of(geometry)
    if not point:
        return None
    lon, lat = point
    for area in areas:
        if _contains(lon, lat, area.get("geometry")):
            return area.get("code")
    return None


class BasinIndex:
    """Shapely spatial index when it is installed. The pure-Python test still uses basin_of."""

    def __init__(self, areas: list):
        self._areas = areas
        self._tree = None
        self._codes: list = []
        try:
            from shapely.geometry import shape
            from shapely.strtree import STRtree
        except ImportError:
            return
        geoms = []
        for area in areas:
            raw = area.get("geometry")
            if not raw:
                continue
            geom = shape(raw)
            if geom.is_empty:
                continue
            if not geom.is_valid:
                geom = geom.buffer(0)
            geoms.append(geom)
            self._codes.append(area.get("code"))
        if geoms:
            self._tree = STRtree(geoms)

    def code_of(self, geometry):
        point = point_of(geometry)
        if not point:
            return None
        if self._tree is None:
            return basin_of(geometry, self._areas)
        from shapely.geometry import Point
        hit = self._tree.query(Point(point[0], point[1]), predicate="intersects")
        if len(hit) == 0:
            return None
        return self._codes[int(hit[0])]
