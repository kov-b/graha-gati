"""Time zones and birth instants (port of the time-zone section of ``gg-engine.js`` and the UI's ``profileMs``).

Before 1973 browsers lack tzdb's *backzone* and round historical offsets to the minute (Madras Time is
UTC+5:21:10, Amsterdam before 1937 UTC+0:19:32). The original app therefore shipped the full tzdb 2026a
history (``tzhist.json``) and used it for every instant before 1973-01-01; after that it used the
browser's IANA database. This module does the same with ``tzhist.json`` and the pinned ``tzdata`` package.
"""

from __future__ import annotations

import datetime as _dt
import functools
from bisect import bisect_right
from dataclasses import dataclass
from enum import StrEnum
from importlib import resources
from typing import Final
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from astrology_core._data import load_json
from astrology_core._jsmath import utc_ms
from astrology_core.errors import AmbiguousLocalTime, InvalidBirthData, UnknownTimeZone

TZH_CUT_MS: Final = 94_694_400_000  # 1973-01-01T00:00:00Z: the shipped table is used before this instant
MAX_OFFSET_SECONDS: Final = 14 * 3600  # the original parseOffset limit


@functools.cache
def _tz_history() -> tuple[int, dict[str, str]]:
    h = load_json("tzhist.json")
    return int(h["t0"]), dict(h["z"])


@functools.cache
def _zone_history(tz: str) -> tuple[tuple[int, ...], tuple[int, ...]] | None:
    """(transition instants in ms, offsets in seconds) for ``tz``, decoded from base-36 deltas."""
    t0, zones = _tz_history()
    entry = zones.get(tz)
    if entry is not None and entry.startswith("="):
        entry = zones.get(entry[1:])
    if entry is None:
        return None
    parts = entry.split(";")
    offs = [int(parts[0], 36)]
    times: list[int] = []
    t = t0
    for part in parts[1:]:
        dt, o = part.split(",")
        t += int(dt, 36)
        times.append(t * 1000)
        offs.append(int(o, 36))
    return tuple(times), tuple(offs)


@functools.cache
def _zoneinfo(tz: str) -> ZoneInfo:
    """A ZoneInfo read from the pinned ``tzdata`` package, never from the host's /usr/share/zoneinfo."""
    try:
        ref = resources.files("tzdata.zoneinfo").joinpath(*tz.split("/"))
        with ref.open("rb") as f:
            return ZoneInfo.from_file(f, key=tz)
    except (FileNotFoundError, IsADirectoryError, ValueError, ZoneInfoNotFoundError) as exc:
        raise UnknownTimeZone(tz) from exc


def is_known_zone(tz: str) -> bool:
    """True when ``tz`` is an IANA zone the engine can resolve at any instant 1900-2100."""
    if not isinstance(tz, str) or not tz or ".." in tz or tz.startswith("/"):
        return False
    try:
        _zoneinfo(tz)
    except UnknownTimeZone:
        return False
    return True


@functools.cache
def known_zones() -> tuple[str, ...]:
    """Every zone name in the shipped history that the pinned tzdata can also resolve, sorted."""
    _, zones = _tz_history()
    return tuple(sorted(z for z in zones if is_known_zone(z)))


def tz_offset_seconds(ms: float, tz: str) -> int:
    """UTC offset (local minus UTC, seconds) in force at Unix milliseconds ``ms`` in zone ``tz``."""
    if ms < TZH_CUT_MS:
        hist = _zone_history(tz)
        if hist is not None:
            times, offs = hist
            return offs[bisect_right(times, ms)]
    zi = _zoneinfo(tz)
    t = (int(ms // 1000)) * 1000  # the original truncates to the whole second before asking the zone
    # Convert the instant into the zone first: tzinfo.utcoffset(dt) reads dt's wall-clock fields as local time.
    when = (_dt.datetime(1970, 1, 1, tzinfo=_dt.UTC) + _dt.timedelta(milliseconds=t)).astimezone(zi)
    off = when.utcoffset()
    assert off is not None
    return int(off.total_seconds())


@dataclass(frozen=True, slots=True)
class LocalParts:
    """Wall-clock fields of an instant in a zone, as ``GG.tzParts``."""

    year: int
    month: int
    day: int
    hour: int
    minute: int
    second: int
    weekday: int  # 0 = Sunday


def tz_parts(ms: float, tz: str) -> LocalParts:
    """The local calendar date and clock time of ``ms`` in ``tz``."""
    off = tz_offset_seconds(ms, tz)
    local = _dt.datetime(1970, 1, 1) + _dt.timedelta(milliseconds=ms + off * 1000)
    return LocalParts(
        local.year, local.month, local.day, local.hour, local.minute, local.second, (local.weekday() + 1) % 7
    )


class TimeStatus(StrEnum):
    OK = "ok"
    GAP = "gap"  # the clock skipped this time (DST began)
    OVERLAP = "overlap"  # the clock showed this time twice (DST ended)


@dataclass(frozen=True, slots=True)
class LocalResolution:
    """Every UTC instant a wall-clock reading can stand for in a zone (``GG.resolveLocal``).

    ``ms``/``offset`` follow the common convention: in a gap, the offset in force before the change; in an
    overlap, the earlier instant. ``alternatives`` lists the candidates, earliest first.
    """

    status: TimeStatus
    ms: int
    offset: int
    alternatives: tuple[tuple[int, int], ...]  # (UTC ms, offset seconds)
    offset_before: int
    offset_after: int


def resolve_local(year: int, month: int, day: int, hour: int, minute: int, second: int, tz: str) -> LocalResolution:
    """Resolve a wall-clock reading in ``tz`` to UTC, reporting DST gaps and overlaps."""
    wall = utc_ms(year, month, day, hour, minute, second)
    before = tz_offset_seconds(wall - 86_400_000, tz)
    after = tz_offset_seconds(wall + 86_400_000, tz)
    mid = tz_offset_seconds(wall, tz)
    seen: set[int] = set()
    ok: list[tuple[int, int]] = []
    for o in (before, mid, after):
        if o in seen:
            continue
        seen.add(o)
        t = wall - o * 1000
        if tz_offset_seconds(t, tz) == o:
            ok.append((t, o))
    ok.sort(key=lambda a: a[0])
    if len(ok) == 1:
        return LocalResolution(TimeStatus.OK, ok[0][0], ok[0][1], tuple(ok), before, after)
    if len(ok) > 1:
        return LocalResolution(TimeStatus.OVERLAP, ok[0][0], ok[0][1], tuple(ok), before, after)
    alts = sorted([(wall - before * 1000, before), (wall - after * 1000, after)], key=lambda a: a[0])
    return LocalResolution(TimeStatus.GAP, wall - before * 1000, before, tuple(alts), before, after)


class ClockMode(StrEnum):
    """How the recorded birth time was kept."""

    ZONE = "zone"  # the zone's rules (daylight saving included)
    LMT = "lmt"  # local mean time from the longitude
    OFFSET = "offset"  # a fixed UTC offset (e.g. Bombay Time +04:51)


@dataclass(frozen=True, slots=True)
class BirthInstant:
    """The UTC instant of a birth record, and how it was obtained."""

    ms: float  # Unix milliseconds (fractional for local mean time)
    jd: float  # Julian day (UT)
    utc_offset_seconds: float  # the offset the recorded clock stood for
    clock: ClockMode
    time_known: bool
    status: TimeStatus  # how the wall clock resolved in the zone (always OK for LMT/offset)
    alternatives: tuple[tuple[int, int], ...]


def birth_instant(
    *,
    year: int,
    month: int,
    day: int,
    hour: int | None,
    minute: int | None,
    second: int = 0,
    tz: str,
    longitude: float,
    clock: ClockMode = ClockMode.ZONE,
    utc_offset_seconds: int | None = None,
    strict: bool = True,
) -> BirthInstant:
    """The original ``profileMs``: a birth record to a UTC instant.

    - Unknown time (``hour is None``): drawn for 12:00 local, as the original app does, and flagged.
    - ``LMT``: wall clock minus longitude × 4 minutes.
    - ``OFFSET``: wall clock minus the fixed offset.
    - ``ZONE``: the zone's rules. In a DST gap or overlap, ``utc_offset_seconds`` picks the reading; without
      it, ``strict=True`` raises :class:`AmbiguousLocalTime` (the original form refused to save until the
      user chose) and ``strict=False`` takes the original default (the offset before the change, or the
      earlier instant).
    """
    if not is_known_zone(tz):
        raise UnknownTimeZone(tz)
    if not -180 <= longitude <= 180:
        raise InvalidBirthData("longitude must be within -180..180")
    time_known = hour is not None
    h = hour if hour is not None else 12
    mi = (minute or 0) if time_known else 0
    s = second if time_known else 0
    wall = utc_ms(year, month, day, h, mi, s)
    if clock is ClockMode.LMT:
        off = longitude * 240.0
        ms = wall - longitude * 240000
        return BirthInstant(ms, ms / 86_400_000 + 2440587.5, off, clock, time_known, TimeStatus.OK, ())
    if clock is ClockMode.OFFSET:
        if utc_offset_seconds is None or abs(utc_offset_seconds) > MAX_OFFSET_SECONDS:
            raise InvalidBirthData("a fixed-offset clock needs utc_offset_seconds within ±14 h")
        ms = wall - utc_offset_seconds * 1000
        return BirthInstant(
            ms, ms / 86_400_000 + 2440587.5, float(utc_offset_seconds), clock, time_known, TimeStatus.OK, ()
        )
    r = resolve_local(year, month, day, h, mi, s, tz)
    ms_i = r.ms
    off_i = r.offset
    if r.status is not TimeStatus.OK:
        chosen = next((a for a in r.alternatives if a[1] == utc_offset_seconds), None)
        if chosen is not None:
            ms_i, off_i = chosen
        elif strict and time_known:
            raise AmbiguousLocalTime(r.status.value, r.alternatives)
    return BirthInstant(
        float(ms_i), ms_i / 86_400_000 + 2440587.5, float(off_i), clock, time_known, r.status, r.alternatives
    )
