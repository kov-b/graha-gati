"""Build the natal chart and transit views from the ported calculations.

``compute_natal_chart`` is the engine's main entry point. It resolves the birth instant, computes every fact
once and assembles the immutable :class:`~astrology_core.models.Chart`. Time is always a parameter: the
running dasha is computed only when ``at`` is given.
"""

from __future__ import annotations

import datetime as dt
import math
from collections.abc import Sequence

from astrology_core._jsmath import datetime_to_jd, jd_to_datetime, ms_to_datetime, sep180
from astrology_core.ashtakavarga import ashtakavarga, kala_sarpa
from astrology_core.aspects import Point, aspects_on_sign, relations
from astrology_core.astronomy import H0_DISC_CENTRE, H0_UPPER_LIMB, ascendant, local_noon_jd, sun_event
from astrology_core.ayanamsa import AYANAMSA_NAMES, ayanamsa_value
from astrology_core.constants import (
    GRAHAS,
    NAK,
    NAKSHATRAS,
    SIGN_LORD,
    SIGNS_EN,
    SIGNS_SA,
    VARAS_SA,
    VARGA_DIVISIONS,
    VARGA_NAMES,
    VARGA_USE,
    WEEKDAY_LORD,
    WEEKDAYS_EN,
)
from astrology_core.dasha import Period, dasha_at, extended, sub_periods, vimshottari
from astrology_core.dignity import (
    DIGNITY_ENGLISH,
    DIGNITY_LABEL,
    DIGNITY_PLAIN,
    combustion,
    dignity,
    gandanta,
    is_vargottama,
    navamsa_sign,
    star_lord,
    sub_lord,
)
from astrology_core.ephemeris import check_range
from astrology_core.formatting import fmt_dms
from astrology_core.houses import HouseCusps, bhava_of, house_cusps, whole_sign_house
from astrology_core.models import (
    SCHEMA_VERSION,
    AshtakavargaRow,
    AshtakavargaTable,
    Aspect,
    BirthProfile,
    CalculationSettings,
    Chart,
    Combustion,
    Conjunction,
    CurrentDasha,
    DashaPeriod,
    Dignity,
    DivisionalChart,
    Gandanta,
    HouseCuspSet,
    HousePlacement,
    LocalTimeAlternative,
    NakshatraPosition,
    NodeType,
    Panchanga,
    PanchangaLimb,
    PlanetPosition,
    ResolvedInstant,
    SunriseRule,
    VargaPlacement,
    VimshottariDasha,
    ZodiacPosition,
)
from astrology_core.panchanga import LimbSpan, karana_info, lunar_month, nakshatra_info, tithi_info, yoga_info
from astrology_core.positions import Description, describe, longitude_speed, motion
from astrology_core.texts import HOUSE_MEANING
from astrology_core.timezones import TimeStatus, birth_instant
from astrology_core.vargas import varga_longitude, varga_sign
from astrology_core.version import CALC_VERSION

_DIGNITY_KEY = {
    "uccha": "exalted",
    "moola": "moolatrikona",
    "own": "own",
    "friend": "friend",
    "neutral": "neutral",
    "enemy": "enemy",
    "neecha": "debilitated",
}

WARNING_TIME_UNKNOWN = (
    "Birth time unknown: the chart is drawn for 12:00 local time. The ascendant, houses, house lords and "
    "divisional ascendants are not reliable; read from the Moon and the planets' signs instead."
)


def zodiac_position(lon: float, d: Description | None = None) -> ZodiacPosition:
    d = d or describe(lon)
    return ZodiacPosition(lon, d.sign, SIGNS_EN[d.sign], SIGNS_SA[d.sign], d.deg, SIGN_LORD[d.sign], fmt_dms(d.deg))


def nakshatra_position(lon: float, d: Description | None = None) -> NakshatraPosition:
    d = d or describe(lon)
    return NakshatraPosition(
        d.nak,
        NAKSHATRAS[d.nak],
        d.pada,
        d.pada_index,
        star_lord(lon),
        sub_lord(lon),
        min(1.0, max(0.0, (lon - d.nak * NAK) / NAK)),
    )


def _dignity(graha: str, lon: float) -> Dignity | None:
    f = dignity(graha, lon)
    if f is None:
        return None
    return Dignity(
        _DIGNITY_KEY[f.key], DIGNITY_ENGLISH[f.key], DIGNITY_LABEL[f.key], DIGNITY_PLAIN[f.key], f.to_exact, f.sign_lord
    )


def _dt(jd: float | None) -> dt.datetime | None:
    return None if jd is None else jd_to_datetime(jd)


def _period(p: Period) -> DashaPeriod:
    return DashaPeriod(p.lord, p.level, jd_to_datetime(p.start), jd_to_datetime(p.end), p.start, p.end)


def _limb(span: LimbSpan) -> PanchangaLimb:
    return PanchangaLimb(span.index, span.name, _dt(span.start), _dt(span.end), span.fraction)


def resolve(birth: BirthProfile, *, strict_time: bool = True) -> ResolvedInstant:
    """Birth record → UTC instant, raising on an ambiguous local time unless ``strict_time`` is False."""
    t = birth.time
    bi = birth_instant(
        year=birth.date.year,
        month=birth.date.month,
        day=birth.date.day,
        hour=None if t is None else t.hour,
        minute=None if t is None else t.minute,
        second=0 if t is None else t.second,
        tz=birth.timezone,
        longitude=birth.longitude,
        clock=birth.clock,
        utc_offset_seconds=birth.utc_offset_seconds,
        strict=strict_time,
    )
    alts = tuple(LocalTimeAlternative(ms_to_datetime(ms), off) for ms, off in bi.alternatives)
    return ResolvedInstant(
        ms_to_datetime(bi.ms), bi.jd, bi.utc_offset_seconds, bi.clock, bi.time_known, bi.status, alts
    )


def _vara(
    jd: float, lat: float, lon: float, offset_seconds: float, h0: float, settings: CalculationSettings
) -> tuple[int, float | None, float | None]:
    """Weekday counted from sunrise at the place (a birth before sunrise belongs to the previous vara)."""
    noon = local_noon_jd(jd, lon)
    rise = sun_event(noon, lat, lon, "rise", h0, settings.ayanamsa)
    sset = sun_event(noon, lat, lon, "set", h0, settings.ayanamsa)
    if rise is not None and jd < rise:
        rise = sun_event(noon - 1, lat, lon, "rise", h0, settings.ayanamsa)
        sset = sun_event(noon - 1, lat, lon, "set", h0, settings.ayanamsa)
    anchor = rise if rise is not None else (noon - 0.25 if jd >= noon - 0.25 else noon - 1.25)
    day_number = math.floor(anchor + offset_seconds / 86400 + 0.5)
    return (day_number + 1) % 7, rise, sset


def compute_natal_chart(
    birth: BirthProfile,
    settings: CalculationSettings | None = None,
    *,
    at: dt.datetime | None = None,
    strict_time: bool = True,
) -> Chart:
    """Every fact for a birth. ``at`` (aware) selects the running dasha; without it ``current`` is ``None``."""
    settings = settings or CalculationSettings()
    if not -90 <= birth.latitude <= 90:
        from astrology_core.errors import InvalidBirthData

        raise InvalidBirthData("latitude must be within -90..90")
    instant = resolve(birth, strict_time=strict_time)
    jd = instant.julian_day
    check_range(jd)
    tn = settings.node is NodeType.TRUE
    ay = settings.ayanamsa
    lat, lon = birth.latitude, birth.longitude

    # positions
    raw: dict[str, tuple[float, float, Description]] = {}
    for g in GRAHAS:
        glon, spd = longitude_speed(g, jd, true_node=tn, ayanamsa=ay)
        raw[g.id] = (glon, spd, describe(glon))
    asc_lon = ascendant(jd, lat, lon, ay)
    asc_d = describe(asc_lon)
    cusps = house_cusps(jd, lat, lon, settings.house_system, ay)
    sun_lon = raw["Sun"][0]

    planets = []
    for g in GRAHAS:
        glon, spd, d = raw[g.id]
        mo = motion(g, spd, tn)
        cb = combustion(g.id, glon, sun_lon, spd < 0)
        gd = gandanta(glon)
        planets.append(
            PlanetPosition(
                g.id,
                g.sanskrit,
                zodiac_position(glon, d),
                nakshatra_position(glon, d),
                spd,
                mo,
                spd < 0,
                whole_sign_house(d.sign, asc_d.sign),
                bhava_of(glon, cusps),
                navamsa_sign(glon),
                is_vargottama(glon),
                _dignity(g.id, glon),
                Combustion(cb.distance, cb.limit, cb.combust) if cb else None,
                Gandanta(gd.junction, gd.offset) if gd else None,
            )
        )
    asc_gd = gandanta(asc_lon)
    lagna = PlanetPosition(
        "Lagna",
        "Lagna",
        zodiac_position(asc_lon, asc_d),
        nakshatra_position(asc_lon, asc_d),
        0.0,
        None,
        False,
        1,
        bhava_of(asc_lon, cusps),
        navamsa_sign(asc_lon),
        is_vargottama(asc_lon),
        None,
        None,
        Gandanta(asc_gd.junction, asc_gd.offset) if asc_gd else None,
    )

    points = [Point(g.id, raw[g.id][0], raw[g.id][2].sign) for g in GRAHAS]
    houses = _houses(points, asc_d.sign, cusps, settings, planets)
    aspects, conjunctions = _relations(points, settings)
    vargas = _vargas(lagna, planets)
    vim = _vimshottari(raw["Moon"][0], jd, settings, at)
    panchanga = _panchanga(jd, lat, lon, instant.utc_offset_seconds, settings)
    signs = {g.id: raw[g.id][2].sign for g in GRAHAS} | {"Lagna": asc_d.sign}
    av = ashtakavarga(signs, settings.ashtakavarga)

    warnings = []
    if not instant.time_known:
        warnings.append(WARNING_TIME_UNKNOWN)
    if cusps.system is not cusps.requested:
        warnings.append(f"Placidus cusps are undefined beyond 66° latitude; Sripati cusps were used at {lat:.2f}°.")
    if instant.status is not TimeStatus.OK and not any(
        a.utc_offset_seconds == birth.utc_offset_seconds for a in instant.alternatives
    ):
        warnings.append(
            f"The local time fell in a daylight-saving {instant.status.value}; the reading with UTC "
            f"offset {instant.utc_offset_seconds:+.0f} s was assumed."
        )

    return Chart(
        schema_version=SCHEMA_VERSION,
        calc_version=CALC_VERSION,
        birth=birth,
        settings=settings,
        conventions=settings.conventions_line(),
        instant=instant,
        ayanamsa_name=AYANAMSA_NAMES[ay],
        ayanamsa_value=ayanamsa_value(jd, ay),
        ascendant=lagna,
        planets=tuple(planets),
        houses=houses,
        house_cusps=HouseCuspSet(cusps.system, cusps.requested, cusps.cusps, cusps.sandhi, cusps.midheaven),
        aspects=aspects,
        conjunctions=conjunctions,
        divisional_charts=vargas,
        vimshottari=vim,
        panchanga=panchanga,
        ashtakavarga=AshtakavargaTable(av.lists, tuple(AshtakavargaRow(p, av.bav[p]) for p in av.bav), av.sav),
        kala_sarpa=kala_sarpa({g.id: raw[g.id][0] for g in GRAHAS}),
        warnings=tuple(warnings),
    )


def _houses(
    points: Sequence[Point],
    asc_sign: int,
    cusps: HouseCusps,
    settings: CalculationSettings,
    planets: Sequence[PlanetPosition],
) -> tuple[HousePlacement, ...]:
    by_sign: dict[int, list[str]] = {}
    for p in points:
        by_sign.setdefault(p.sign, []).append(p.id)
    sign_of = {p.id: p.sign for p in points}
    out = []
    for h in range(1, 13):
        sg = (asc_sign + h - 1) % 12
        lord = SIGN_LORD[sg]
        out.append(
            HousePlacement(
                h,
                sg,
                SIGNS_EN[sg],
                SIGNS_SA[sg],
                lord,
                whole_sign_house(sign_of[lord], asc_sign),
                tuple(by_sign.get(sg, [])),
                tuple(aspects_on_sign(points, sg, settings.node_aspects)),
                cusps.cusps[h - 1],
                cusps.sandhi[h - 1],
                cusps.sandhi[h % 12],
                tuple(p.graha for p in planets if p.bhava == h),
                HOUSE_MEANING[h - 1],
            )
        )
    return tuple(out)


def _relations(
    points: Sequence[Point], settings: CalculationSettings
) -> tuple[tuple[Aspect, ...], tuple[Conjunction, ...]]:
    rel = relations(points, settings.node_aspects)
    sign_of = {p.id: p.sign for p in points}
    aspects = tuple(Aspect(a, b, ((sign_of[b] - sign_of[a] + 12) % 12) + 1) for a in rel for b in rel[a].aspects)
    lon_of = {p.id: p.lon for p in points}
    conj = []
    ids = [p.id for p in points]
    for i, a in enumerate(ids):
        for b in ids[i + 1 :]:
            if b in rel[a].yuti:
                sep = sep180(lon_of[a], lon_of[b])
                conj.append(Conjunction(a, b, sep, sep < 3.0, b in rel[a].yuddha))
    return aspects, tuple(conj)


def _vargas(lagna: PlanetPosition, planets: Sequence[PlanetPosition]) -> tuple[DivisionalChart, ...]:
    out = []
    for d in VARGA_DIVISIONS:
        asc_sign = varga_sign(lagna.zodiac.longitude, d)
        placements = []
        for p in (lagna, *planets):
            sg = varga_sign(p.zodiac.longitude, d)
            vl = varga_longitude(p.zodiac.longitude, d) if d != 1 else p.zodiac.longitude
            placements.append(
                VargaPlacement(p.graha, sg, ((sg - asc_sign + 12) % 12) + 1, None if vl is None else math.fmod(vl, 30))
            )
        out.append(DivisionalChart(d, VARGA_NAMES[d], VARGA_USE[d], asc_sign, tuple(placements)))
    return tuple(out)


def _vimshottari(moon_lon: float, jd: float, settings: CalculationSettings, at: dt.datetime | None) -> VimshottariDasha:
    v = vimshottari(moon_lon, jd, settings.dasha_year.days)
    mds = extended(v)
    current = None
    antars: tuple[DashaPeriod, ...] = ()
    if at is not None:
        jd_at = datetime_to_jd(at)
        run = dasha_at(mds, jd_at)
        if run is not None:
            current = CurrentDasha(
                at.astimezone(dt.UTC), _period(run.mahadasha), _period(run.antardasha), _period(run.pratyantardasha)
            )
            antars = tuple(_period(p) for p in sub_periods(run.mahadasha))
    return VimshottariDasha(v.year_days, v.first_lord, v.balance_years, tuple(_period(p) for p in mds), antars, current)


def vimshottari_at(chart: Chart, at: dt.datetime) -> VimshottariDasha:
    """The chart's Vimshottari periods with the dasha running at ``at`` (aware): the same values
    ``compute_natal_chart(..., at=at)`` gives, without recomputing the chart."""
    return _vimshottari(chart.planet("Moon").zodiac.longitude, chart.instant.julian_day, chart.settings, at)


def _panchanga(jd: float, lat: float, lon: float, offset_seconds: float, settings: CalculationSettings) -> Panchanga:
    ay = settings.ayanamsa
    t = tithi_info(jd, ay)
    n = nakshatra_info(jd, ay)
    h0 = H0_DISC_CENTRE if settings.sunrise is SunriseRule.DISC_CENTRE else H0_UPPER_LIMB
    wd, rise, sset = _vara(jd, lat, lon, offset_seconds, h0, settings)
    lm = lunar_month(jd, ay)
    return Panchanga(
        tithi=_limb(t),
        paksha=t.paksha or "",
        tithi_number=t.number or 0,
        yoga=_limb(yoga_info(jd, ay)),
        karana=_limb(karana_info(jd, ay)),
        nakshatra=_limb(n),
        nakshatra_pada=n.pada or 0,
        vara=wd,
        vara_name=WEEKDAYS_EN[wd] + f" ({VARAS_SA[wd]})",
        vara_lord=WEEKDAY_LORD[wd],
        lunar_month=lm.name if lm else None,
        adhika_masa=bool(lm and lm.adhika),
        sunrise=_dt(rise),
        sunset=_dt(sset),
    )


__all__ = ["compute_natal_chart", "nakshatra_position", "resolve", "vimshottari_at", "zodiac_position"]
