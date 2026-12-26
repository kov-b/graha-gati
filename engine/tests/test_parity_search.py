"""Next/previous sign, nakshatra and pada changes and stations for every graha from 12 instants, and a
week of every change, against the original engine."""

from __future__ import annotations

import pytest
from golden_util import ANGLE_TOL, SEARCH_TOL, angle_diff, golden

from astrology_core.constants import GRAHAS
from astrology_core.search import changes_between, next_change, next_station, prev_change, prev_station

DATA = golden("searches.json")


def _same_change(got, want):
    if want is None:
        return got is None
    return (
        got is not None
        and abs(got.jd - want["jd"]) <= SEARCH_TOL
        and got.from_index == want["from"]
        and got.to_index == want["to"]
        and got.kind == want["kind"]
        and got.forward == want["fwd"]
    )


def _same_station(got, want):
    if want is None:
        return got is None
    return (
        got is not None
        and abs(got.jd - want["jd"]) <= SEARCH_TOL
        and got.kind == want["kind"]
        and angle_diff(got.lon, want["lon"]) <= 1e-6
    )


@pytest.mark.parametrize("start", DATA["starts"], ids=[f"jd{s['jd']:.1f}" for s in DATA["starts"]])
def test_changes_and_stations(start):
    jd = start["jd"]
    for g in GRAHAS:
        for kind in ("pada", "nak", "sign"):
            e = start["changes"][g.id][kind]
            assert _same_change(next_change(g, jd, kind), e["next"]), (g.id, kind, "next")
            assert _same_change(prev_change(g, jd, kind), e["prev"]), (g.id, kind, "prev")
            assert _same_change(next_change(g, jd, kind, true_node=True), e["nextTrue"]), (g.id, kind, "nextTrue")
        s = start["stations"][g.id]
        assert _same_station(next_station(g, jd), s["next"]), (g.id, "station next")
        assert _same_station(prev_station(g, jd), s["prev"]), (g.id, "station prev")
        assert _same_station(next_station(g, jd, true_node=True), s["nextTrue"]), (g.id, "station nextTrue")


def test_a_week_of_changes():
    cb = DATA["changesBetween"]
    got = changes_between(cb["a"], cb["b"])
    want = cb["events"]
    assert len(got) == len(want)
    for g, w in zip(got, want, strict=True):
        assert (g.type, g.graha) == (w["type"], w["g"])
        assert abs(g.jd - w["jd"]) <= SEARCH_TOL
        if g.type == "station":
            assert g.station_kind == w["kind"] and angle_diff(g.lon or 0, w["lon"]) <= ANGLE_TOL
        else:
            assert (g.from_index, g.to_index, g.forward, g.sign_change, g.nakshatra_change) == (
                w["from"],
                w["to"],
                w["fwd"],
                w["signCh"],
                w["nakCh"],
            )
