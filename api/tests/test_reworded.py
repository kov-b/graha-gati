"""Everyday wordings, decided as the clear one is, and nothing decided that is not understood (ADR 0139).

"Will Saturn go retrograde on 11 August 2027?" got a Yes: it is retrograde on that day, but it turned three weeks earlier. What is right
here comes from looking the sky up at each midnight, not from the code under test.

The example chart: Leo rising, the Moon in Taurus. Today is 30 October 2026."""

from __future__ import annotations

import datetime as dt
import itertools
from pathlib import Path

import pytest

from astroforge_api.ai import days, positions, premise, reworded
from astrology_core._jsmath import datetime_to_jd
from astrology_core.constants import BY_ID, SIGNS_EN
from astrology_core.positions import longitude, longitude_speed

CHART = positions.parse((Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text())
FIRST, LAST = dt.date(2026, 1, 1), dt.date(2028, 12, 31)
A_DAY = dt.timedelta(days=1)
MOVING = ("Mars", "Mercury", "Jupiter", "Venus", "Saturn")


def at_midnight(graha: str, kind: str, day: dt.date) -> int:
    jd = datetime_to_jd(dt.datetime.combine(day, dt.time(0), dt.UTC))
    if kind == "motion":
        return int(longitude_speed(BY_ID[graha], jd)[1] < 0)
    return int(longitude(BY_ID[graha], jd) // 30) % 12


def changes(graha: str, kind: str) -> list[tuple[dt.date, int, int]]:
    span = [FIRST + A_DAY * n for n in range((LAST - FIRST).days + 1)]
    values = [(day, at_midnight(graha, kind, day)) for day in span]
    return [(a, before, after) for (a, before), (_, after) in itertools.pairwise(values) if before != after]


def yes(question: str) -> bool | None:
    p = premise.decide(question, CHART)
    assert not p.first or p.yes is not None, (question, p.first)
    return p.yes


@pytest.mark.parametrize("graha", MOVING)
def test_going_retrograde_is_a_moment_and_no_state(graha):
    """On the day before, on the day and on ten later days: only the day itself gets a Yes."""
    for day, _, after in changes(graha, "motion"):
        ways = (
            ("Will {g} go retrograde on {d}?", "Is {g} going retrograde on {d}?", "Does {g} station retrograde on {d}?", "Does {g}'s retrograde start on {d}?", "Is {d} the day {g} turns retrograde?")
            if after
            else ("Will {g} go direct on {d}?", "Does {g} come out of retrograde on {d}?", "Does {g}'s retrograde end on {d}?", "Does {g} stop moving backwards on {d}?", "Will {g} start moving forward on {d}?")
        )  # fmt: skip
        for off in (-1, 0, 1, 10):
            for way in ways:
                question = way.format(g=graha, d=days.said(day + A_DAY * off))
                assert yes(question) is (off == 0), question


@pytest.mark.parametrize("graha", ["Sun", *MOVING])
def test_leaving_a_sign_is_a_moment_too(graha):
    who = "the Sun" if graha == "Sun" else graha
    for day, before, after in changes(graha, "sign"):
        for off in (-1, 0, 1):
            on = days.said(day + A_DAY * off)
            assert yes(f"Does {who} leave {SIGNS_EN[before]} on {on}?") is (off == 0), on
            assert yes(f"Is {who} moving out of {SIGNS_EN[after]} on {on}?") is False, on


@pytest.mark.parametrize(("question", "reads"), [
    ("On 14 February 2027, is the Sun in Aquarius?", "is the Sun in Aquarius on 14 February 2027?"),
    ("My exam is on 8 February 2027, will mercury be retrograde?", "My exam is on 8 February 2027. will Mercury be retrograde on 8 February 2027?"),
    ("My wedding is on 8 February 2027. Is Mercury retrograde then?", "My wedding is on 8 February 2027. is Mercury retrograde on 8 February 2027?"),
    ("Is Mercury retrograde between 10 and 20 February 2027?", "is Mercury retrograde from 10 February 2027 to 20 February 2027?"),
    ("Is Mercury retrograde from 8 February to 3 March 2027?", "is Mercury retrograde from 8 February 2027 to 3 March 2027?"),
    ("Is Mercury retrograde from 20 December to 5 January 2027?", "is Mercury retrograde from 20 December 2026 to 5 January 2027?"),
    ("Is Mercury retrograde February 10-20, 2027?", "is Mercury retrograde from 10 February 2027 to 20 February 2027?"),
    ("Is Mars in Leo from 2027-03-01 to 8 March 2027?", "is Mars in Leo from 2027-03-01 to 8 March 2027?"),
    ("Is Venus direct on 8 and 20 February 2027?", "is Venus direct on 8 February 2027 and 20 February 2027?"),
    ("Is Mercury retrograde on Christmas 2026?", "is Mercury retrograde on 25 December 2026?"),
    ("Is Mercury retrograde on New Year's Eve 2026?", "is Mercury retrograde on 31 December 2026?"),
    ("Is Saturn in Aries at the end of 2027?", "is Saturn in Aries in December 2027?"),
    ("Hey, do you know if Venus is still direct on 7 November 2027?", "is Venus direct on 7 November 2027?"),
    ("Is it true that Venus is in Leo on 7 November 2027?", "is Venus in Leo on 7 November 2027?"),
    ("Mercury in Aquarius on 17 February 2027: yes or no?", "is Mercury in Aquarius on 17 February 2027?"),
    ("Is Saturn, on 11 July 2027, direct?", "is Saturn direct on 11 July 2027?"),
    ("Is Mars passing through Leo on 1 March 2027?", "is Mars in Leo on 1 March 2027?"),
])  # fmt: skip
def test_an_everyday_wording_becomes_the_clear_one(question, reads):
    assert premise.spelled(question, CHART.today).lower() == reads.lower()


@pytest.mark.parametrize("question", [
    "What does the tenth house stand for?", "I was born with the Moon in Taurus.", "When does Mercury turn direct?", "saturn now?",
    "Tell me about my Moon.", "Is version 1.2 better?", "My Venus is in Cancer. What does that say about love?",
])  # fmt: skip
def test_any_other_text_stays_as_it_is(question):
    assert premise.spelled(question, CHART.today).lower().split() == question.lower().split()


@pytest.mark.parametrize(("written", "day", "note"), [
    ("8/2/2027", "8 February 2027", "8/2/2027 was read as 8 February 2027."),
    ("08.02.27", "8 February 2027", "08.02.27 was read as 8 February 2027."),
    ("2/28/2027", "28 February 2027", ""), ("28-02-2027", "28 February 2027", ""), ("2027/02/08", "8 February 2027", ""), ("5/5/2027", "5 May 2027", ""),
    ("31/31/2027", "31/31/2027", ""),
])  # fmt: skip
def test_a_date_in_figures_is_read_as_in_india_and_europe_and_the_reader_is_told(written, day, note):
    asked = reworded.reworded(f"Is Mercury retrograde on {written}?")
    assert asked.text == f"Is Mercury retrograde on {day}?" and asked.read_as == note
    if note:
        p = premise.decide(f"Is Mercury retrograde on {written}?", CHART)
        assert p.yes is False and p.also.startswith(note)  # it turns on the 9th


@pytest.mark.parametrize("when", ["summer 2027", "Diwali 2026", "early 2027", "mid-2027", "the first half of 2027"])
def test_a_time_that_names_no_days_decides_nothing(when):
    """ "Diwali 2026" was read as the whole year, and the answer was "Yes, for part of that time"."""
    p = premise.decide(f"Is Mercury retrograde on {when}?", CHART)
    assert p.yes is None and p.first == "" and p.reply == "" and "names no exact days" in p.told


@pytest.mark.parametrize("question", [
    "Is Jupiter within reach of being retrograde on 30 May 2031?",
    "Is the eclipse of 2 August 2027 visible from Delhi?",
    "Is Mercury almost retrograde on 9 February 2027?",
    "Is the opposite of Leo where Mars is on 20 February 2027?",
    "Is Mars opposite Saturn in Pisces on 20 February 2027?",
    "Is 9 February 2027 a week before Mercury turns retrograde?",
])  # fmt: skip
def test_with_a_word_it_does_not_know_the_engine_decides_nothing(question):
    """Then Claude answers from what is looked up for that day. "Is Jupiter out of retrograde?" once got the Yes for "retrograde"."""
    p = premise.decide(question, CHART)
    assert p.yes is None and p.first == "" and "right answer" not in p.told


def test_a_change_on_the_first_or_the_last_day_of_a_time_is_told():
    p = premise.decide("Is Mercury retrograde from 9 to 20 February 2027?", CHART)
    assert p.yes is True and p.also.startswith("Mercury turns retrograde on 9 February 2027 at 17:36 UTC.")
    assert premise.decide("Is Mercury retrograde from 7 to 20 February 2027?", CHART).yes is False
    assert premise.decide("Is Mercury retrograde from 12 to 20 February 2027?", CHART).also == ""
