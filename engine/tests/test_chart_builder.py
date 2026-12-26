"""The domain model built by compute_natal_chart, checked against the golden vectors and for its own
invariants: determinism, immutability, thread safety, settings, warnings and typed errors."""

from __future__ import annotations

import dataclasses
import datetime as dt
import json
from concurrent.futures import ThreadPoolExecutor

import pytest
from golden_util import ANGLE_TOL, angle_diff, golden, profile

from astrology_core import (
    AmbiguousLocalTime,
    Ayanamsa,
    BirthProfile,
    CalculationSettings,
    HouseSystem,
    InvalidBirthData,
    NodeType,
    OutOfEphemerisRange,
    compute_natal_chart,
    vimshottari_at,
)
from astrology_core.ayanamsa import delta
from astrology_core.chart import WARNING_TIME_UNKNOWN
from astrology_core.positions import describe

CASES = golden("charts.json")["cases"]
AT = dt.datetime(2026, 10, 12, 12, tzinfo=dt.UTC)


@pytest.mark.parametrize("case", CASES, ids=[c["input"]["id"] for c in CASES])
def test_model_equals_golden(case):
    c = compute_natal_chart(profile(case["input"]), at=AT, strict_time=False)
    exp = case["by_node"]["mean"]
    assert c.instant.julian_day == case["jd"]
    assert angle_diff(c.ascendant.zodiac.longitude, case["ascendant"]) <= ANGLE_TOL
    assert angle_diff(c.house_cusps.midheaven, case["mc"]) <= ANGLE_TOL
    lagna_sign = exp["lagnaSign"]
    bhava = case["houses"]["sripati"]["bhava"]
    for p in c.planets:
        e = exp["pts"][p.graha]
        assert angle_diff(p.zodiac.longitude, e["lon"]) <= ANGLE_TOL
        assert (p.zodiac.sign, p.nakshatra.index, p.nakshatra.pada) == (e["d"]["sign"], e["d"]["nak"], e["d"]["pada"])
        assert p.house == ((p.zodiac.sign - lagna_sign + 12) % 12) + 1
        assert p.bhava == bhava[p.graha]
        assert [
            pl.sign
            for pl in (d.placements[1 + [x.graha for x in c.planets].index(p.graha)] for d in c.divisional_charts)
        ] == [case["points"][p.graha]["varga"][str(d.division)] for d in c.divisional_charts]
    assert c.ascendant.bhava == bhava["Lagna"]
    rel = exp["relations"]["579"]
    for gid, r in rel.items():
        assert [a.target for a in c.aspects if a.source == gid] == r["aspects"], gid
    pairs = {frozenset((x.first, x.second)) for x in c.conjunctions}
    assert pairs == {frozenset((a, b)) for a in rel for b in rel[a]["yuti"]}
    assert c.vimshottari.balance_lord == case["dasha"]["solar"]["lord0"]
    assert abs(c.vimshottari.balance_years - case["dasha"]["solar"]["balanceYears"]) <= 1e-9
    assert [p.lord for p in c.vimshottari.mahadashas[:9]] == [m["lord"] for m in case["dasha"]["solar"]["md"]]
    pa = case["panchanga"]
    assert (c.panchanga.tithi.index, c.panchanga.yoga.index, c.panchanga.karana.index, c.panchanga.nakshatra.index) == (
        pa["tithi"]["idx"],
        pa["yoga"]["idx"],
        pa["karana"]["idx"],
        pa["nakshatra"]["idx"],
    )
    assert {r.planet: list(r.points) for r in c.ashtakavarga.bhinnashtakavarga} == exp["av"]["bav"]
    assert c.kala_sarpa == exp["kalaSarpa"]
    assert (WARNING_TIME_UNKNOWN in c.warnings) == bool(case["input"].get("tu"))


def test_chart_is_deterministic_immutable_and_serialisable():
    b = profile(CASES[2]["input"])
    a1, a2 = compute_natal_chart(b, at=AT), compute_natal_chart(b, at=AT)
    assert a1 == a2
    with pytest.raises(dataclasses.FrozenInstanceError):
        a1.planets[0].speed = 0  # type: ignore[misc]
    text = json.dumps(a1.to_dict(), default=str)
    assert '"calc_version"' in text and json.loads(text)["schema_version"] == 1


def test_settings_change_results_without_shared_state():
    b = profile(CASES[2]["input"])
    lahiri = compute_natal_chart(b)
    kp = compute_natal_chart(b, CalculationSettings(ayanamsa=Ayanamsa.KP))
    shift = delta(lahiri.instant.julian_day, Ayanamsa.KP)
    for p, q in zip(lahiri.planets, kp.planets, strict=True):
        assert angle_diff(q.zodiac.longitude, p.zodiac.longitude + shift) <= 1e-9
    true_node = compute_natal_chart(b, CalculationSettings(node=NodeType.TRUE))
    assert true_node.planet("Rahu").zodiac.longitude != lahiri.planet("Rahu").zodiac.longitude
    assert true_node.planet("Sun") == lahiri.planet("Sun")
    # different settings computed concurrently give exactly the sequential results (no module state)
    settings = [CalculationSettings(ayanamsa=a) for a in Ayanamsa] * 3
    sequential = [compute_natal_chart(b, s) for s in settings]
    with ThreadPoolExecutor(max_workers=8) as pool:
        concurrent = list(pool.map(lambda s: compute_natal_chart(b, s), settings))
    assert concurrent == sequential


def test_placidus_falls_back_above_66_degrees_and_says_so():
    tromso = next(c for c in CASES if c["input"]["id"] == "tromso-1995")
    c = compute_natal_chart(profile(tromso["input"]), CalculationSettings(house_system=HouseSystem.PLACIDUS))
    assert c.house_cusps.system is HouseSystem.SRIPATI and c.house_cusps.requested is HouseSystem.PLACIDUS
    assert any("66°" in w for w in c.warnings)


def test_current_dasha_needs_an_explicit_moment():
    b = profile(CASES[2]["input"])
    assert compute_natal_chart(b).vimshottari.current is None
    run = compute_natal_chart(b, at=AT).vimshottari.current
    assert run is not None
    assert run.mahadasha.start <= AT < run.mahadasha.end
    assert run.antardasha.start <= AT < run.antardasha.end


@pytest.mark.parametrize("case", CASES[:12], ids=[c["input"]["id"] for c in CASES[:12]])
def test_running_dasha_of_an_existing_chart_equals_a_fresh_computation(case):
    chart = compute_natal_chart(profile(case["input"]), strict_time=False)
    for at in (AT, dt.datetime(1999, 1, 1, tzinfo=dt.UTC), dt.datetime(2050, 6, 30, 18, 45, tzinfo=dt.UTC)):
        fresh = compute_natal_chart(profile(case["input"]), strict_time=False, at=at).vimshottari
        assert vimshottari_at(chart, at) == fresh


def test_typed_errors():
    with pytest.raises(OutOfEphemerisRange):
        compute_natal_chart(BirthProfile(dt.date(1850, 1, 1), dt.time(12), "UTC", 0, 0))
    with pytest.raises(AmbiguousLocalTime):
        compute_natal_chart(BirthProfile(dt.date(2021, 3, 14), dt.time(2, 30), "America/New_York", 40.7, -74.0))
    with pytest.raises(InvalidBirthData):
        compute_natal_chart(BirthProfile(dt.date(2000, 1, 1), dt.time(12), "UTC", 95, 0))


@pytest.mark.parametrize(
    ("lon", "nak", "pada", "sign"),
    [
        (40 / 3, 1, 1, 0),  # exactly 13°20′ is Bharani pada 1, never Ashwini 4
        (40.0, 3, 1, 1),  # exactly 40° is Rohini pada 1
        (120.0, 9, 1, 4),  # exactly 120° is Magha pada 1 and Simha
        (359.9999999, 26, 4, 11),
        (0.0, 0, 1, 0),
    ],
)
def test_boundaries_follow_the_single_quantity_rule(lon, nak, pada, sign):
    d = describe(lon)
    assert (d.nak, d.pada, d.sign) == (nak, pada, sign)
