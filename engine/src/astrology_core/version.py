"""Version stamps for computed results."""

from __future__ import annotations

import functools
import importlib

#: Stamped on every chart. Bump on any change that can alter a computed value.
CALC_VERSION = (
    "astroforge-core 1.1.0 (Graha Gati calc 2026.10a port; JPL DE440, own build 2026-12; tzdb 2026a before 1973)"
)


@functools.cache
def tz_database_version() -> str:
    """IANA release of the pinned ``tzdata`` package (for example ``2026e``), which supplies UTC offsets for
    instants from 1973 on. Stored next to ``CALC_VERSION`` because a tzdata upgrade can change an offset."""
    return str(getattr(importlib.import_module("tzdata"), "IANA_VERSION", "unknown"))
