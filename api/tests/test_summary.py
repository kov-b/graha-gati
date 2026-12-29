"""The exams' made-up people: their chart is written as the page writes it."""

from __future__ import annotations

import datetime as dt
from pathlib import Path

import pytest

from astrology_core import BirthProfile, compute_natal_chart
from evals import summary

FIXTURES = Path(__file__).parent / "fixtures"


def test_it_is_the_browsers_line_for_line():
    """The same made-up birth the browser's text was taken for (``window.__ggAskContext``, 30 October 2026)."""
    birth = BirthProfile(dt.date(1990, 8, 15), dt.time(6, 30), "Asia/Kolkata", 17.385, 78.4867)
    at = dt.datetime(2026, 10, 30, 6, 40, tzinfo=dt.UTC)
    ours = summary.summary(compute_natal_chart(birth, at=at), at)
    assert ours == (FIXTURES / "ask_context_positions.txt").read_text().strip()


def test_and_as_it_was_in_every_exam():
    """The text the exams were asked with (a snapshot from October 2026)."""
    birth = BirthProfile(dt.date(1990, 8, 15), dt.time(5, 40), "Asia/Kolkata", 17.385, 78.4867)
    text = summary.summary(compute_natal_chart(birth), dt.datetime(2026, 10, 14, 12, tzinfo=dt.UTC), karakas=False)
    assert text + "\n" == (FIXTURES / "summary_positions.txt").read_text()
    assert not [private for private in ("1990", "05:40", "17.385", "78.4867", "°", " pada ") if private in text]


def test_the_nodes_dignity_follows_the_pages_tables():
    assert [summary._node_dignity("Rahu", s) for s in (1, 7, 10, 9, 4, 8)] == [
        "Exalted", "Debilitated", "Own sign", "Friend's sign", "Enemy's sign", "Neutral sign"]  # fmt: skip
    assert summary._node_dignity("Ketu", 7) == "Exalted"  # exaltation before its own sign


def test_the_nodes_have_their_moolatrikonas():  # BPHS, the chapter on the effects of the dashas, v. 34 (ADR 0157)
    assert (summary._node_dignity("Rahu", 2), summary._node_dignity("Ketu", 8)) == ("Moolatrikona", "Moolatrikona")


@pytest.mark.parametrize(("graha", "lon", "label"), [
    ("Moon", 31.0, "Exalted"), ("Moon", 33.5, "Moolatrikona"), ("Moon", 46.5, "Moolatrikona"),
    ("Mercury", 160.0, "Exalted"), ("Mercury", 167.0, "Moolatrikona"), ("Mercury", 172.0, "Own sign"),
    ("Sun", 25.0, "Exalted"), ("Moon", 213.0, "Debilitated"),
])  # fmt: skip
def test_the_moon_and_mercury_are_exalted_in_part_of_the_sign_only(graha, lon, label):  # BPHS ch. 3 (ADR 0157)
    from types import SimpleNamespace as N

    from astrology_core.chart import _dignity as engine

    sign = int(lon // 30)
    p = N(graha=graha, zodiac=N(sign=sign, degree_in_sign=lon - 30 * sign), dignity=engine(graha, lon))
    assert summary._dignity(p) == label


def test_the_karakas_come_only_with_a_birth_time():
    """ADR 0167: the Moon's degree, and with it the order, depends on the time; the page leaves the line out without one."""
    timed = BirthProfile(dt.date(1990, 8, 15), dt.time(6, 30), "Asia/Kolkata", 17.385, 78.4867)
    untimed = BirthProfile(dt.date(1990, 8, 15), None, "Asia/Kolkata", 17.385, 78.4867)
    at = dt.datetime(2026, 10, 30, 6, 40, tzinfo=dt.UTC)
    assert "\nKARAKAS (eight chara karakas" in summary.summary(compute_natal_chart(timed, at=at), at)
    assert "KARAKAS" not in summary.summary(compute_natal_chart(untimed, at=at), at)
