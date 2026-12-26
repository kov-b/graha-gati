"""The sky at a moment and transits against a natal chart, assembled into domain objects.

``compute_sky`` is the Sky tab's ledger (every graha with its next sign, nakshatra and pada change and its
next station). ``compute_transits`` is "My transits": houses from the natal Moon and ascendant, the classical
verdict with vedha and the cited reading, tarabala, chandrabala, Saturn's phase, and the slow-planet
ingresses and stations ahead.
"""

from __future__ import annotations

import datetime as dt
import math
from typing import Final

from astrology_core._jsmath import datetime_to_jd, jd_to_datetime
from astrology_core.astronomy import ascendant
from astrology_core.ayanamsa import ayanamsa_value
from astrology_core.chart import nakshatra_position, zodiac_position
from astrology_core.constants import BY_ID, GRAHAS, NAKSHATRAS, SIGNS_EN, Graha
from astrology_core.ephemeris import check_range, load_ephemeris
from astrology_core.models import (
    CalculationSettings,
    ChandrabalaInfo,
    Chart,
    GocharaResult,
    Ingress,
    NodeType,
    SaturnPhaseInfo,
    SkyPosition,
    SkySnapshot,
    StationEvent,
    TaraInfo,
    Transit,
    TransitEvent,
    TransitReport,
)
from astrology_core.positions import describe, longitude_speed, motion
from astrology_core.search import Change, Station, find_change, find_station, next_change, next_station
from astrology_core.texts import GOCHARA_PHALA, GOCHARA_PHALA_SOURCE
from astrology_core.transits import chandrabala, gochara, saturn_phase, tarabala

#: slow planets whose sign ingresses are listed ahead, and planets whose stations are (the original keyEvents sets)
INGRESS_PLANETS: Final = ("Jupiter", "Saturn", "Rahu", "Ketu", "Mars")
STATION_PLANETS: Final = ("Mercury", "Venus", "Mars", "Jupiter", "Saturn")
_ORDINAL = {1: "1st", 2: "2nd", 3: "3rd"}


def _ord(n: int) -> str:
    return _ORDINAL.get(n, f"{n}th")


def _ingress(c: Change | None) -> Ingress | None:
    if c is None:
        return None
    kind = {"sign": "sign", "nak": "nakshatra", "pada": "pada"}[c.kind]
    if c.kind == "sign":
        name = SIGNS_EN[c.to_index]
    elif c.kind == "nak":
        name = NAKSHATRAS[c.to_index]
    else:
        name = f"{NAKSHATRAS[c.to_index // 4]} {c.to_index % 4 + 1}"
    return Ingress(kind, jd_to_datetime(c.jd), c.jd, c.to_index, name, c.forward)


def _station(s: Station | None) -> StationEvent | None:
    if s is None:
        return None
    return StationEvent(jd_to_datetime(s.jd), s.jd, "retrograde" if s.kind == "R" else "direct", s.lon)


def _jd(at: dt.datetime) -> float:
    jd = datetime_to_jd(at)
    check_range(jd)
    return jd


def compute_sky(
    at: dt.datetime,
    settings: CalculationSettings | None = None,
    *,
    latitude: float | None = None,
    longitude: float | None = None,
    with_next_changes: bool = True,
) -> SkySnapshot:
    """Every graha at ``at`` (aware datetime) with its next changes; the ascendant too when a place is given."""
    settings = settings or CalculationSettings()
    jd = _jd(at)
    tn = settings.node is NodeType.TRUE
    ay = settings.ayanamsa
    out = []
    for g in GRAHAS:
        lon, spd = longitude_speed(g, jd, true_node=tn, ayanamsa=ay)
        d = describe(lon)
        out.append(
            SkyPosition(
                g.id,
                zodiac_position(lon, d),
                nakshatra_position(lon, d),
                spd,
                motion(g, spd, tn),
                spd < 0,
                _ingress(next_change(g, jd, "sign", true_node=tn, ayanamsa=ay)) if with_next_changes else None,
                _ingress(next_change(g, jd, "nak", true_node=tn, ayanamsa=ay)) if with_next_changes else None,
                _ingress(next_change(g, jd, "pada", true_node=tn, ayanamsa=ay)) if with_next_changes else None,
                _station(next_station(g, jd, true_node=tn, ayanamsa=ay)) if with_next_changes else None,
            )
        )
    asc = None
    if latitude is not None and longitude is not None:
        asc = zodiac_position(ascendant(jd, latitude, longitude, ay))
    return SkySnapshot(at.astimezone(dt.UTC), jd, settings, ayanamsa_value(jd, ay), tuple(out), asc)


def _upcoming(chart: Chart, jd0: float, days: float, tn: bool) -> tuple[TransitEvent, ...]:
    ay = chart.settings.ayanamsa
    moon_sign = chart.planet("Moon").zodiac.sign
    lagna_sign = chart.ascendant.zodiac.sign
    jd1 = min(jd0 + days, load_ephemeris().jd_max)
    events: list[TransitEvent] = []
    for gid in INGRESS_PLANETS:
        g = BY_ID[gid]
        t = jd0
        for _ in range(40):
            e = find_change(g, t, +1, "sign", jd1, true_node=tn, ayanamsa=ay)
            if e is None or e.jd > jd1:
                break
            hm = ((e.to_index - moon_sign + 12) % 12) + 1
            hl = ((e.to_index - lagna_sign + 12) % 12) + 1
            events.append(
                TransitEvent(
                    jd_to_datetime(e.jd),
                    e.jd,
                    gid,
                    "ingress",
                    f"{gid} enters {SIGNS_EN[e.to_index]}: {_ord(hm)} from the Moon, {_ord(hl)} from the ascendant",
                    e.to_index,
                    hm,
                    hl,
                )
            )
            t = e.jd + 1e-4
    for gid in STATION_PLANETS:
        g = BY_ID[gid]
        t = jd0
        for _ in range(20):
            s = find_station(g, t, +1, jd1, true_node=tn, ayanamsa=ay)
            if s is None or s.jd > jd1:
                break
            sg = math.floor(s.lon / 30)
            hm = ((sg - moon_sign + 12) % 12) + 1
            hl = ((sg - lagna_sign + 12) % 12) + 1
            events.append(
                TransitEvent(
                    jd_to_datetime(s.jd),
                    s.jd,
                    gid,
                    "station",
                    f"{gid} turns {'retrograde' if s.kind == 'R' else 'direct'} in {SIGNS_EN[sg]}",
                    sg,
                    hm,
                    hl,
                )
            )
            t = s.jd + 1e-3
    events.sort(key=lambda ev: ev.julian_day)
    return tuple(events)


def compute_transits(chart: Chart, at: dt.datetime, *, horizon_days: float = 180) -> TransitReport:
    """Transits at ``at`` against ``chart``, computed under the chart's own settings."""
    jd = _jd(at)
    tn = chart.settings.node is NodeType.TRUE
    ay = chart.settings.ayanamsa
    moon = chart.planet("Moon")
    moon_sign, moon_nak = moon.zodiac.sign, moon.nakshatra.index
    lagna_sign = chart.ascendant.zodiac.sign
    natal_by_sign: dict[int, list[str]] = {}
    for p in (chart.ascendant, *chart.planets):
        natal_by_sign.setdefault(p.zodiac.sign, []).append(p.graha)

    now: dict[str, tuple[Graha, float, float]] = {}
    for g in GRAHAS:
        lon, spd = longitude_speed(g, jd, true_node=tn, ayanamsa=ay)
        now[g.id] = (g, lon, spd)
    houses_moon = {gid: ((describe(lon).sign - moon_sign + 12) % 12) + 1 for gid, (_, lon, _) in now.items()}

    transits = []
    for gid, (g, lon, spd) in now.items():
        d = describe(lon)
        v = gochara(gid, houses_moon)
        reading = GOCHARA_PHALA[gid][v.house - 1]
        transits.append(
            Transit(
                gid,
                zodiac_position(lon, d),
                nakshatra_position(lon, d),
                spd,
                motion(g, spd, tn),
                spd < 0,
                houses_moon[gid],
                ((d.sign - lagna_sign + 12) % 12) + 1,
                GocharaResult(v.house, v.favourable, v.vedha_house, v.vedha_by, reading),
                tuple(natal_by_sign.get(d.sign, [])),
                _ingress(next_change(g, jd, "sign", true_node=tn, ayanamsa=ay)),
                _station(next_station(g, jd, true_node=tn, ayanamsa=ay)),
            )
        )
    tb = tarabala(moon_nak, describe(now["Moon"][1]).nak)
    cb = chandrabala(moon_sign, describe(now["Moon"][1]).sign)
    ph = saturn_phase(houses_moon["Saturn"])
    return TransitReport(
        at.astimezone(dt.UTC),
        jd,
        moon_sign,
        lagna_sign,
        tuple(transits),
        TaraInfo(tb.count, tb.name, tb.favourable, tb.cycle),
        ChandrabalaInfo(cb.house, cb.favourable, cb.unfavourable),
        SaturnPhaseInfo(ph.key, ph.label, ph.short) if ph else None,
        _upcoming(chart, jd, horizon_days, tn),
        GOCHARA_PHALA_SOURCE,
    )
