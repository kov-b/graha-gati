"""Sunrise, sunset and transit for six places over 70 years; transit verdicts for 12 charts at 3 moments."""

from __future__ import annotations

from golden_util import ANGLE_TOL, SEARCH_TOL, angle_diff, golden

from astrology_core.astronomy import ascendant, sun_event
from astrology_core.constants import BY_ID, GRAHAS
from astrology_core.positions import describe, longitude_speed, motion_code
from astrology_core.transits import GOCHARA, chandrabala, gochara, murthi, saturn_phase, tarabala


def natal_moon_and_lagna(jd, lat, lon):
    moon = describe(longitude_speed(BY_ID["Moon"], jd)[0])
    return moon.sign, describe(ascendant(jd, lat, lon)).sign, moon.nak


def _close(a, b, tol=ANGLE_TOL):
    return (a is None and b is None) or (a is not None and b is not None and abs(a - b) <= tol)


def test_sun_events():
    for row in golden("sun.json")["rows"]:
        for key, h0 in (("-0.8333", -0.8333), ("0", 0.0)):
            for kind in ("rise", "set", "transit"):
                got = sun_event(row["jdNoon"], row["lat"], row["lon"], kind, h0)
                assert _close(got, row[key][kind]), (row["name"], row["jdNoon"], key, kind)


def test_transit_verdicts():
    charts = {c["input"]["id"]: c for c in golden("charts.json")["cases"]}
    for row in golden("transits.json")["rows"]:
        case = charts[row["chart"]]
        moon_sign, lagna_sign, moon_nak = natal_moon_and_lagna(case["jd"], case["input"]["lat"], case["input"]["lon"])
        jd = row["jd"]
        houses_moon = {}
        for g in GRAHAS:
            lon, speed = longitude_speed(g, jd)
            d = describe(lon)
            e = row["pos"][g.id]
            assert angle_diff(lon, e["lon"]) <= ANGLE_TOL and abs(speed - e["speed"]) <= ANGLE_TOL
            assert motion_code(g, speed) == e["motion"]
            houses_moon[g.id] = ((d.sign - moon_sign + 12) % 12) + 1
            assert houses_moon[g.id] == row["housesMoon"][g.id]
            assert ((d.sign - lagna_sign + 12) % 12) + 1 == row["housesLagna"][g.id]
        for gid, e in row["gochara"].items():
            v = gochara(gid, houses_moon)
            assert (v.house, v.favourable) == (e["house"], e["good"]), gid
            assert v.vedha_by == (e["vedha"]["by"] if e.get("vedha") else None), gid
            assert v.vedha_house == e.get("vedhaHouse"), gid
        tb = tarabala(moon_nak, describe(longitude_speed(BY_ID["Moon"], jd)[0]).nak)
        assert (tb.count, tb.name, tb.favourable, tb.cycle) == (
            row["tarabala"]["count"],
            row["tarabala"]["name"],
            row["tarabala"]["good"],
            row["tarabala"]["cycle"],
        )
        cbl = chandrabala(moon_sign, row["pos"]["Moon"]["d"]["sign"])
        assert (cbl.house, cbl.favourable, cbl.unfavourable) == (
            row["chandrabala"]["house"],
            row["chandrabala"]["good"],
            row["chandrabala"]["bad"],
        )
        ph = saturn_phase(houses_moon["Saturn"])
        assert (None if ph is None else ph.key) == (row["saturnPhase"]["key"] if row["saturnPhase"] else None)
        m = murthi(BY_ID["Jupiter"], jd, moon_sign)
        e = row["murthiJupiter"]
        assert m is not None and abs(m.entry_jd - e["entryJd"]) <= SEARCH_TOL
        assert (m.moon_sign, m.house, m.name, m.metal) == (e["moonSign"], e["house"], e["name"], e["en"])


def test_the_good_houses_are_those_of_the_book():
    """Phaladeepika 26, 2 and 8: "Rahu and Ketu are similar to the Sun", and the 11th of Venus is obstructed from the 3rd, her 12th from the 6th."""
    assert GOCHARA["Rahu"][0] == GOCHARA["Ketu"][0] == GOCHARA["Sun"][0] == (3, 6, 10, 11)
    pairs = dict(zip(*GOCHARA["Venus"], strict=True))
    assert (pairs[11], pairs[12]) == (3, 6)
