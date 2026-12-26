"""compute_sky and compute_transits assemble the same facts the parity suites check, at fixed moments."""

from __future__ import annotations

import datetime as dt

from golden_util import ANGLE_TOL, SEARCH_TOL, angle_diff, golden, profile

from astrology_core import compute_natal_chart, compute_sky, compute_transits
from astrology_core._jsmath import jd_to_datetime
from astrology_core.texts import GOCHARA_PHALA


def test_sky_now_with_next_changes_matches_the_search_vectors():
    start = golden("searches.json")["starts"][0]  # 28 Sep 2026 12:00 UT
    sky = compute_sky(jd_to_datetime(start["jd"]))
    assert sky.julian_day == start["jd"]
    for p in sky.positions:
        e = start["changes"][p.graha]
        assert p.next_sign_change is not None
        assert abs(p.next_sign_change.julian_day - e["sign"]["next"]["jd"]) <= SEARCH_TOL
        assert p.next_sign_change.to_index == e["sign"]["next"]["to"]
        assert abs(p.next_nakshatra_change.julian_day - e["nak"]["next"]["jd"]) <= SEARCH_TOL
        assert abs(p.next_pada_change.julian_day - e["pada"]["next"]["jd"]) <= SEARCH_TOL
        st = start["stations"][p.graha]["next"]
        assert (p.next_station is None) == (st is None)
        if st:
            assert abs(p.next_station.julian_day - st["jd"]) <= SEARCH_TOL
            assert p.next_station.turns == ("retrograde" if st["kind"] == "R" else "direct")


def test_transit_report_matches_the_transit_vectors():
    charts = {c["input"]["id"]: c for c in golden("charts.json")["cases"]}
    for row in golden("transits.json")["rows"]:
        chart = compute_natal_chart(profile(charts[row["chart"]]["input"]), strict_time=False)
        rep = compute_transits(chart, jd_to_datetime(row["jd"]))
        for t in rep.transits:
            assert angle_diff(t.zodiac.longitude, row["pos"][t.graha]["lon"]) <= ANGLE_TOL
            assert t.house_from_moon == row["housesMoon"][t.graha]
            assert t.house_from_ascendant == row["housesLagna"][t.graha]
            g = row["gochara"][t.graha]
            assert (t.gochara.favourable, t.gochara.vedha_house) == (g["good"], g.get("vedhaHouse"))
            assert t.gochara.vedha_by == (g["vedha"]["by"] if g.get("vedha") else None)
            assert t.gochara.reading == GOCHARA_PHALA[t.graha][t.house_from_moon - 1]
        assert rep.tarabala.count == row["tarabala"]["count"]
        assert rep.chandrabala.house == row["chandrabala"]["house"]
        assert (rep.saturn_phase.key if rep.saturn_phase else None) == (
            row["saturnPhase"]["key"] if row["saturnPhase"] else None
        )


def test_upcoming_events_are_ordered_and_inside_the_window():
    case = golden("charts.json")["cases"][2]
    chart = compute_natal_chart(profile(case["input"]))
    at = dt.datetime(2026, 10, 12, tzinfo=dt.UTC)
    rep = compute_transits(chart, at, horizon_days=365)
    times = [e.at for e in rep.upcoming]
    assert times == sorted(times)
    assert all(at <= t <= at + dt.timedelta(days=365) for t in times)
    assert any(e.graha == "Jupiter" and e.kind == "ingress" for e in rep.upcoming)
    # Jupiter enters Simha on 31 Oct 2026 06:32 UT
    jup = next(e for e in rep.upcoming if e.graha == "Jupiter" and e.kind == "ingress")
    assert jup.sign == 4 and abs((jup.at - dt.datetime(2026, 10, 31, 6, 32, 43, tzinfo=dt.UTC)).total_seconds()) < 900
