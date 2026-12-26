"""Positions and speeds at 1,500 random instants (1900-2100), both node types; ayanamsas at 200 instants."""

from golden_util import ANGLE_TOL, angle_diff, golden

from astrology_core.ayanamsa import Ayanamsa, ayanamsa_value, delta
from astrology_core.constants import BY_ID, GRAHAS
from astrology_core.positions import longitude, longitude_speed, motion_code


def test_positions_speeds_and_motion_match_the_original_engine():
    rows = golden("positions.json")["rows"]
    worst_lon = worst_speed = 0.0
    compared = 0
    for r in rows:
        jd = r["jd"]
        assert abs(ayanamsa_value(jd) - r["ayanamsa"]) <= ANGLE_TOL
        for key, true_node in (("mean", False), ("true", True)):
            for g in GRAHAS:
                lon, speed = longitude_speed(g, jd, true_node=true_node)
                e_lon, e_speed, e_motion = r[key][g.id]
                worst_lon = max(worst_lon, angle_diff(lon, e_lon))
                worst_speed = max(worst_speed, abs(speed - e_speed))
                assert motion_code(g, speed, true_node) == e_motion, (jd, g.id, key)
                assert longitude(g, jd, true_node=true_node) == lon  # lon and lonSpeed agree exactly
                compared += 1
    assert compared == 27_000
    assert worst_lon <= ANGLE_TOL, worst_lon
    assert worst_speed <= ANGLE_TOL, worst_speed


def test_every_ayanamsa_matches_the_original_engine():
    for r in golden("ayanamsas.json")["rows"]:
        jd = r["jd"]
        for key, e in r["by"].items():
            ay = Ayanamsa(key)
            assert abs(ayanamsa_value(jd, ay) - e["ayanamsa"]) <= ANGLE_TOL, (key, jd)
            assert abs(delta(jd, ay) - e["delta"]) <= ANGLE_TOL, (key, jd)
            for gid in ("Sun", "Moon", "Ketu"):
                assert angle_diff(longitude(BY_ID[gid], jd, ayanamsa=ay), e[gid]) <= ANGLE_TOL, (key, gid, jd)
