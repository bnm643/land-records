"""Owner-name keys for search indexes. Keep in lockstep with src/ownerName.ts."""

from __future__ import annotations

import re

_NON_ALNUM = re.compile(r"[^a-z0-9]+")


def owner_key(text: str) -> str:
    return _NON_ALNUM.sub("", (text or "").lower())


def owner_tokens(text: str) -> list[str]:
    return [token for token in _NON_ALNUM.split((text or "").lower()) if len(token) >= 2]


def owner_matches(name: str, query: str) -> bool:
    haystack = owner_key(name)
    needle = owner_key(query)
    if not haystack or not needle:
        return False
    if needle in haystack:
        return True
    tokens = owner_tokens(query)
    return bool(tokens) and all(token in haystack for token in tokens)


def shard_ids_for_name(name: str) -> list[str]:
    ids: list[str] = []
    seen: set[str] = set()
    for token in owner_tokens(name):
        key = token[:2]
        if key in seen:
            continue
        seen.add(key)
        ids.append(key)
    collapsed = owner_key(name)
    if len(collapsed) >= 2 and collapsed[:2] not in seen:
        ids.append(collapsed[:2])
    return ids
