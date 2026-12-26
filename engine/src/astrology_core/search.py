"""Searching time for changes: sign/nakshatra/pada ingresses, stations, and any integer-valued function
(port of ``findChange``, ``findStation``, ``changesBetween`` from ``gg-engine.js`` and ``findIdxChange``
from ``astro-1.js``).

Each search scans forward or backward at a step chosen per graha (small enough not to skip a change), then
bisects. Pada/nakshatra/sign searches stop at 1e-6 day (~0.09 s); the generic finder at 3e-7 day.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass
from typing import Final, Literal

from astrology_core.ayanamsa import Ayanamsa
from astrology_core.constants import GRAHAS, NAK, PADA, Graha
from astrology_core.ephemeris import load_ephemeris
from astrology_core.positions import longitude, longitude_speed

ChangeKind = Literal["pada", "nak", "sign"]
_COUNT: Final = {"pada": 108, "nak": 27, "sign": 12}


def _index(kind: ChangeKind, lon: float) -> int:
    if kind == "pada":
        return math.floor(lon / PADA)
    if kind == "nak":
        return math.floor(lon / NAK)
    return math.floor(lon / 30)


@dataclass(frozen=True, slots=True)
class Change:
    jd: float
    from_index: int
    to_index: int
    kind: ChangeKind
    forward: bool  # True when the change is in the direction of increasing index (direct motion)


@dataclass(frozen=True, slots=True)
class Station:
    jd: float
    kind: Literal["R", "D"]  # the motion that begins at the station (forward search) / that began there (backward)
    lon: float


def find_change(
    g: Graha,
    jd0: float,
    direction: int,
    kind: ChangeKind,
    limit_jd: float,
    *,
    true_node: bool = False,
    ayanamsa: Ayanamsa = Ayanamsa.LAHIRI,
) -> Change | None:
    """First change of ``kind`` after (direction=+1) or before (-1) ``jd0``, up to ``limit_jd``."""
    eph = load_ephemeris()
    step = 0.25 if (g.node and true_node) else g.scan
    lim = min(limit_jd, eph.jd_max) if direction > 0 else max(limit_jd, eph.jd_min)
    t = min(max(jd0, eph.jd_min), eph.jd_max)

    def f(jd: float) -> int:
        return _index(kind, longitude(g, jd, true_node=true_node, ayanamsa=ayanamsa))

    i0 = f(t)
    while (t < lim) if direction > 0 else (t > lim):
        t2 = t + direction * step
        if (t2 > lim) if direction > 0 else (t2 < lim):
            t2 = lim
        if f(t2) != i0:
            a, b = t, t2
            it = 0
            while it < 60 and abs(b - a) > 1e-6:
                m = (a + b) / 2
                if f(m) == i0:
                    a = m
                else:
                    b = m
                it += 1
            other = f(b)
            frm = i0 if direction > 0 else other
            to = other if direction > 0 else i0
            n = _COUNT[kind]
            return Change((a + b) / 2, frm, to, kind, ((to - frm) % n + n) % n == 1)
        if t2 == lim:
            break
        t = t2
    return None


def find_station(
    g: Graha,
    jd0: float,
    direction: int,
    limit_jd: float,
    *,
    true_node: bool = False,
    ayanamsa: Ayanamsa = Ayanamsa.LAHIRI,
) -> Station | None:
    """First station (sign change of the speed) after/before ``jd0``. The Sun, Moon and mean nodes never station."""
    step = (0.25 if true_node else 0.0) if g.node else g.station_step
    if not step:
        return None
    eph = load_ephemeris()
    lim = min(limit_jd, eph.jd_max) if direction > 0 else max(limit_jd, eph.jd_min)
    t = min(max(jd0, eph.jd_min), eph.jd_max)

    def neg(jd: float) -> bool:
        return longitude_speed(g, jd, true_node=true_node, ayanamsa=ayanamsa)[1] < 0

    neg0 = neg(t)
    while (t < lim) if direction > 0 else (t > lim):
        t2 = t + direction * step
        if (t2 > lim) if direction > 0 else (t2 < lim):
            t2 = lim
        if neg(t2) != neg0:
            a, b = t, t2
            it = 0
            while it < 60 and abs(b - a) > 1e-6:
                m = (a + b) / 2
                if neg(m) == neg0:
                    a = m
                else:
                    b = m
                it += 1
            jd = (a + b) / 2
            kind_neg = (not neg0) if direction > 0 else neg0
            return Station(jd, "R" if kind_neg else "D", longitude(g, jd, true_node=true_node, ayanamsa=ayanamsa))
        if t2 == lim:
            break
        t = t2
    return None


def _horizon(g: Graha, kind: ChangeKind) -> float:
    if g.id == "Moon":
        return 4 if kind == "sign" else 2
    if kind == "pada":
        return 400 if g.node else 800
    return 1300


def next_change(
    g: Graha, jd: float, kind: ChangeKind, *, true_node: bool = False, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
) -> Change | None:
    return find_change(g, jd, +1, kind, jd + _horizon(g, kind), true_node=true_node, ayanamsa=ayanamsa)


def prev_change(
    g: Graha, jd: float, kind: ChangeKind, *, true_node: bool = False, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
) -> Change | None:
    return find_change(g, jd, -1, kind, jd - _horizon(g, kind), true_node=true_node, ayanamsa=ayanamsa)


def next_station(
    g: Graha, jd: float, *, true_node: bool = False, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
) -> Station | None:
    return find_station(g, jd, +1, jd + 1100, true_node=true_node, ayanamsa=ayanamsa)


def prev_station(
    g: Graha, jd: float, *, true_node: bool = False, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
) -> Station | None:
    return find_station(g, jd, -1, jd - 1100, true_node=true_node, ayanamsa=ayanamsa)


@dataclass(frozen=True, slots=True)
class SkyEvent:
    """One entry of :func:`changes_between`: a pada ingress (with sign/nakshatra flags) or a station."""

    type: Literal["ingress", "station"]
    graha: str
    jd: float
    from_index: int | None = None  # pada index
    to_index: int | None = None
    forward: bool | None = None
    sign_change: bool | None = None
    nakshatra_change: bool | None = None
    station_kind: Literal["R", "D"] | None = None
    lon: float | None = None


def changes_between(
    jd_a: float, jd_b: float, *, true_node: bool = False, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
) -> list[SkyEvent]:
    """Every pada-level change and station of the nine grahas between two instants, sorted by time."""
    out: list[SkyEvent] = []
    for g in GRAHAS:
        t = jd_a
        for _ in range(60):
            e = find_change(g, t, +1, "pada", jd_b, true_node=true_node, ayanamsa=ayanamsa)
            if e is None or e.jd > jd_b:
                break
            out.append(
                SkyEvent(
                    "ingress",
                    g.id,
                    e.jd,
                    e.from_index,
                    e.to_index,
                    e.forward,
                    e.from_index // 9 != e.to_index // 9,
                    e.from_index // 4 != e.to_index // 4,
                )
            )
            t = e.jd + 2e-6
        ts = jd_a
        for _ in range(10):
            s = find_station(g, ts, +1, jd_b, true_node=true_node, ayanamsa=ayanamsa)
            if s is None or s.jd > jd_b:
                break
            out.append(SkyEvent("station", g.id, s.jd, station_kind=s.kind, lon=s.lon))
            ts = s.jd + 2e-6
    out.sort(key=lambda ev: ev.jd)
    return out


def find_index_change(
    fn: Callable[[float], int], jd0: float, direction: int, step: float, limit_jd: float
) -> tuple[float, int, int] | None:
    """Generic scan-and-bisect for any integer-valued function of time (the original ``findIdxChange``).

    Returns (jd, from, to) or ``None``. Bisection stops at 3e-7 day (~0.03 s) or 55 iterations.
    """
    t = jd0
    i0 = fn(t)
    while (t < limit_jd) if direction > 0 else (t > limit_jd):
        t2 = t + direction * step
        if (t2 > limit_jd) if direction > 0 else (t2 < limit_jd):
            t2 = limit_jd
        if fn(t2) != i0:
            a, b = t, t2
            it = 0
            while it < 55 and abs(b - a) > 3e-7:
                m = (a + b) / 2
                if fn(m) == i0:
                    a = m
                else:
                    b = m
                it += 1
            other = fn(b)
            return ((a + b) / 2, i0 if direction > 0 else other, other if direction > 0 else i0)
        if t2 == limit_jd:
            break
        t = t2
    return None
