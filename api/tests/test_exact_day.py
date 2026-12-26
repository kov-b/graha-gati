"""A day is the whole UTC day, and nothing beside it (ADR 0139).

Every change of sign, every station and every eclipse of 2026 to 2028, asked about on the day before, on the day and on the day
after, for a yes and for a no, as a question and as a sentence of Claude's. What is right is not taken from the code under test: a
graha's sign and motion are looked up at each midnight, and where two midnights in a row differ, it changes on the day between.

The example chart: Leo rising, the Moon in Taurus. Today is 30 October 2026."""

from __future__ import annotations

import datetime as dt
import itertools
import json
from pathlib import Path

import pytest

from astroforge_api.ai import claims, days, positions, premise
from astrology_core._jsmath import datetime_to_jd
from astrology_core.constants import BY_ID, SIGNS_EN
from astrology_core.positions import longitude, longitude_speed

FIXTURES = Path(__file__).parent / "fixtures"
CHART = positions.parse((FIXTURES / "ask_context_positions.txt").read_text())
ELSEWHERE = json.loads((FIXTURES / "pyephem_2026_2028.json").read_text())["events"]
FIRST, LAST = dt.date(2026, 1, 1), dt.date(2028, 12, 31)
A_DAY = dt.timedelta(days=1)
GRAHAS = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu")
MOVING = ("Mars", "Mercury", "Jupiter", "Venus", "Saturn")
CHANGES = [(g, "sign") for g in GRAHAS] + [(g, "motion") for g in MOVING]


def at_midnight(graha: str, kind: str, day: dt.date) -> int:
    jd = datetime_to_jd(dt.datetime.combine(day, dt.time(0), dt.UTC))
    if kind == "motion":
        return int(longitude_speed(BY_ID[graha], jd)[1] < 0)
    return int(longitude(BY_ID[graha], jd) // 30) % 12


def by_midnight(graha: str, kind: str) -> dict[dt.date, tuple[int, int]]:
    """Every day from the end of 2025 to the start of 2029, with what it begins and what it ends with."""
    span = [FIRST + A_DAY * n for n in range(-2, (LAST - FIRST).days + 4)]
    values = [at_midnight(graha, kind, day) for day in span]
    return dict(zip(span, itertools.pairwise(values), strict=False))


def the(graha: str) -> str:
    return f"the {graha}" if graha in ("Sun", "Moon") else graha


def in_words(kind: str, value: int) -> str:
    return ("direct", "retrograde")[value] if kind == "motion" else f"in {SIGNS_EN[value]}"


def cap(text: str) -> str:
    return text[0].upper() + text[1:]


def wrong(text: str) -> list[str]:
    return [str(w) for w in claims.examine(text, CHART, CHART.ayanamsa_name, CHART.today).wrong]


def confirmed(text: str) -> bool:
    assert claims.examine(text, CHART, CHART.ayanamsa_name, CHART.today).checked, text
    return not wrong(text)


@pytest.mark.parametrize(("graha", "kind"), CHANGES)
def test_the_engine_has_a_change_on_exactly_the_days_whose_midnights_differ(graha, kind):
    start, end = days.midnight(FIRST), days.midnight(LAST + A_DAY)
    listed = {t.at.date(): (t.before, t.after) for t in days.turns(graha, kind, start, end)}
    assert listed == {day: v for day, v in by_midnight(graha, kind).items() if v[0] != v[1] and FIRST <= day <= LAST}


def test_another_calculator_has_the_same_changes_on_the_same_days():
    """263 moments by PyEphem, which shares nothing with this engine: a sample of the Moon's, all of the others and the eclipses. They
    are at most 2 minutes apart, and 11 for Saturn and Jupiter, which stand almost still where they turn."""
    start, end = days.midnight(FIRST - A_DAY), days.midnight(LAST + 2 * A_DAY)
    apart = []
    for event in ELSEWHERE:
        at, (who, does, *_, what) = dt.datetime.fromisoformat(event["at"]), event["what"].split()
        if who == "eclipse":
            ours = [t for t, e in days.eclipses_between(FIRST, LAST + A_DAY) if e.kind == what[0].replace("M", "L")]
        else:
            kind = "motion" if does == "turns" else "sign"
            ours = [t.at for t in days.turns(who, kind, start, end) if days.name(kind, t.after) == what]
        nearest = min(ours, key=lambda t: abs(t - at))
        assert nearest.date() == at.date(), event
        apart.append((abs(nearest - at).total_seconds() / 60, event["what"]))
    assert len(apart) == 263
    slow = ("Saturn", "Jupiter")
    assert max(minutes for minutes, what in apart if not what.startswith(slow)) < 2
    assert max(minutes for minutes, what in apart if what.startswith(slow)) < 11


@pytest.mark.parametrize(("graha", "kind"), CHANGES)
def test_every_change_asked_on_the_day_before_the_day_and_the_day_after(graha, kind):
    """Before this, "Is Mercury retrograde on 8 February 2027?" was confirmed, and so was "Is it direct?": it turns on the 9th."""
    span = by_midnight(graha, kind)
    who = the(graha)
    for day in [d for d, v in span.items() if v[0] != v[1] and FIRST <= d <= LAST]:
        before, after = span[day]
        clock = days.clock(days.turns(graha, kind, days.midnight(day), days.midnight(day + A_DAY))[0].at)
        for asked in (day - A_DAY, day, day + A_DAY):
            begins, ends = span[asked]
            for value in (before, after):
                said = f"{who} {in_words(kind, value)} on {days.said(asked)}"
                p = premise.decide(f"Is {said}?", CHART)
                if begins != ends and value in (begins, ends):  # neither yes nor no, and code says what is so
                    assert p.yes is None and p.first.startswith("Neither yes nor no"), said
                    assert all(x in p.first for x in (in_words(kind, begins), in_words(kind, ends), " UTC")), p.first
                    assert (
                        premise.decide(f"Is {who} {in_words(kind, value)} all day on {days.said(asked)}?", CHART).yes
                        is False
                    )
                else:
                    assert (p.yes, p.first) == (value == begins, ""), (
                        said
                    )  # on another day of change: no, it is in neither
                    assert f"on {days.said(day)} at {clock}" in p.also, p.also
                assert wrong(p.first or p.also) == []
                # and the same as a sentence of Claude's: confirmed only when it is so all day
                assert confirmed(f"{cap(who)} is {said[len(who) + 1 :]}.") is (begins == ends == value), said
            does = f"turn {in_words(kind, after)}" if kind == "motion" else f"enter {SIGNS_EN[after]}"
            p = premise.decide(f"Does {who} {does} on {days.said(asked)}?", CHART)
            assert p.yes is (asked == day), (graha, asked)
            assert f"on {days.said(day)} at {clock}" in p.also
            assert confirmed(f"{cap(who)} {does.replace(' ', 's ', 1)} on {days.said(asked)}.") is (asked == day)


def test_every_eclipse_asked_on_the_day_before_the_day_and_the_day_after():
    eclipses = days.eclipses_between(FIRST, LAST + A_DAY)
    assert len(eclipses) == 14
    for at, e in eclipses:
        kind, body = ("solar", "Sun") if e.kind == "S" else ("lunar", "Moon")
        for asked in (at.date() - A_DAY, at.date(), at.date() + A_DAY):
            there, on = asked == at.date(), days.said(asked)
            for question in (
                f"Is there a {kind} eclipse on {on}?",
                f"Is the {kind} eclipse on {on}?",
                f"Will there be an eclipse on {on}?",
            ):
                p = premise.decide(question, CHART)
                assert p.yes is there, question
                assert all(x in p.reply for x in (f"eclipse of the {body}", days.said(at.date()), days.clock(at))), (
                    p.reply
                )
                assert wrong(p.reply) == []
            other = "lunar" if kind == "solar" else "solar"
            assert premise.decide(f"Is there a {other} eclipse on {on}?", CHART).yes is False
            claimed = claims.examine(f"The {kind} eclipse of {on} is one to watch.", CHART, "Lahiri", CHART.today)
            assert (not claimed.wrong) is there, on


@pytest.mark.parametrize(("question", "yes", "first"), [
    # the four of the review that the live site got wrong
    ("Is Mercury retrograde on 8 February 2027?", False, ""),
    ("Is there a solar eclipse on 1 August 2027?", False, ""),
    ("Does Mars stay in Leo the whole time it moves backward in 2027?", False,
     "No, not for all of that time. Mars is in Leo, your 1st house, until 9 March 2027 at 18:43 UTC, then in Cancer, your 12th house."),
    ("Is the Moon in Leo on 20 February 2027?", None,
     "Neither yes nor no: it changes on that very day. On 20 February 2027 the Moon is in Cancer, your 12th house, until 10:38 UTC, "
     "then in Leo, your 1st house."),
    # "in 2027" says that it happens at some time in it
    ("Is Mars retrograde in 2027?", True,
     "Yes, for part of that time. Mars is retrograde from 10 January 2027 at 12:54 UTC to 1 April 2027 at 14:12 UTC."),
    ("Is Saturn in Pisces in 2027?", True,
     "Yes, for part of that time. Saturn is in Pisces, your 8th house, until 2 June 2027 at 23:58 UTC, and from 20 October 2027 at "
     "01:42 UTC on."),
    ("Is Saturn in Taurus in 2027?", False, ""),
    ("Is Saturn in Pisces in January 2027?", True, ""),
    # and never that it is so throughout
    ("Is Saturn in Pisces all year in 2027?", False,
     "No, not for all of that time. Saturn is in Pisces, your 8th house, until 2 June 2027 at 23:58 UTC, then in Aries, your 9th house, "
     "until 20 October 2027 at 01:42 UTC, then in Pisces, your 8th house."),
    ("Does Saturn stay in Pisces throughout January 2027?", True, ""),
    ("Is Rahu in Capricorn for the whole of 2027?", True, ""),
    ("Is Mars only in Leo in March 2027?", False,
     "No, not for all of that time. Mars is in Leo, your 1st house, until 9 March 2027 at 18:43 UTC, then in Cancer, your 12th house."),
    ("Is Mars only in Leo and Cancer in March 2027?", True, ""),
    ("Is Jupiter only in Cancer and Leo in 2027?", False,
     "No, not for all of that time. Jupiter is in Leo, your 1st house, until 24 January 2027 at 20:01 UTC, then in Cancer, your 12th "
     "house, until 25 June 2027 at 23:49 UTC, then in Leo, your 1st house, until 26 November 2027 at 13:15 UTC, then in Virgo, your 2nd "
     "house."),
    ("Is Saturn never retrograde in 2027?", False,
     "No, for part of that time it is. Saturn is retrograde from 9 August 2027 at 17:24 UTC to 24 December 2027 at 03:34 UTC."),
    ("Is Saturn never in Taurus in 2027?", True, ""),
    ("Is Mercury retrograde during the whole of February 2027?", False,
     "No, not for all of that time. Mercury is direct until 9 February 2027 at 17:36 UTC, then retrograde."),
    ("Is it true that Saturn stays in Pisces until 20 October 2027?", False,
     "No, not for all of that time. Saturn is in Pisces, your 8th house, until 2 June 2027 at 23:58 UTC, then in Aries, your 9th house."),
    ("My friend says Mars is retrograde throughout 2027. Is she wrong?", True,
     "Yes, that is wrong: it is not so for all of that time. Mars is direct until 10 January 2027 at 12:54 UTC, then retrograde until "
     "1 April 2027 at 14:12 UTC, then direct."),
    # Sade Sati and two in one sign, by the same rule
    ("Am I in Sade Sati on 1 June 2027?", False, ""),
    ("Am I in Sade Sati on 2 June 2027?", None,
     "Neither yes nor no: it changes on that very day. Saturn is in Pisces, your 8th house, until 23:58 UTC, then in Aries, your 9th "
     "house. Sade Sati runs while it is in Aries, Taurus or Gemini."),
    ("Am I in Sade Sati on 3 June 2027?", True, ""),
    ("Will I be in Sade Sati in 2030?", True, ""),
    ("Are Jupiter and Ketu in the same sign on 24 January 2027?", None,
     "Neither yes nor no: it changes on that very day. Jupiter is in Leo, your 1st house, until 20:01 UTC, then in Cancer, your 12th "
     "house. Ketu is in Cancer, your 12th house."),
    ("Are Jupiter and Ketu in the same sign on 25 January 2027?", True, ""),
    ("Will Mars and Saturn be together in 2028?", True,
     "Yes, for part of that time. Mars and Saturn are together in Aries from 20 April 2028 at 07:56 UTC to 30 May 2028 at 18:54 UTC."),
])  # fmt: skip
def test_a_day_a_time_and_the_whole_of_it(question, yes, first):
    p = premise.decide(question, CHART)
    assert (p.yes, p.first) == (yes, first)
    assert ("do not begin with yes or no" in p.told) is bool(first)


@pytest.mark.parametrize("question", [
    "Will I be in Sade Sati next year?",  # today decided it before
    "Will Mars and Saturn be together next year?", "Is Saturn retrograde next month?", "Will Jupiter be in Leo soon?",
    "Is Mars in Leo on 3 February 2027 and on 3 April 2027?",  # on the one, and not on the other
])  # fmt: skip
def test_a_time_that_is_not_named_is_not_decided(question):
    p = premise.decide(question, CHART)
    assert (p.yes, p.first, p.also) == (None, "", "")


def test_tomorrow_is_the_day_after_the_charts_today():
    assert premise.decide("Will Jupiter enter Leo tomorrow?", CHART).yes is True  # 31 October 2026
    assert premise.decide("Will Jupiter enter Leo today?", CHART).yes is False


def test_a_question_that_names_a_place_or_a_time_is_not_told_that_there_is_no_eclipse():
    """In India it is already 21 February when the Moon is darkest, 23:13 UTC on the 20th."""
    p = premise.decide("Is there a lunar eclipse on 21 February 2027 in India?", CHART)
    assert (p.yes, p.wrong) == (None, ())


def test_code_has_the_first_word_and_the_note_below():
    changes = premise.decide("Is the Moon in Leo on 20 February 2027?", CHART)
    whole = premise.complete("Yes. The Moon enters Leo that day.", changes)
    assert whole == f"{changes.first}\n\nThe Moon enters Leo that day."
    assert premise.opening("Yes. The Moon enters Leo that day.", changes) is None
    near = premise.decide("Is Mercury retrograde on 8 February 2027?", CHART)
    assert premise.complete("No. It is direct.", near) == (
        "No. It is direct.\n\nMercury turns retrograde on 9 February 2027 at 17:36 UTC. Days here are UTC days, from 00:00 to 24:00; on "
        "your clock that moment can fall on another date."
    )
    assert premise.complete(changes.reply, changes) == changes.reply  # the engine's own reply is that sentence already
    assert premise.complete("Mars is strong.", premise.NOTHING) == "Mars is strong."


@pytest.mark.parametrize(("said", "right"), [
    ("On 20 February 2027 the Moon enters Leo.", True),
    ("On 20 February 2027 the Moon is in Cancer until 10:38 UTC, then in Leo.", True),
    ("On 20 February 2027 the Moon is in Leo.", False),
    ("On 21 February 2027 the Moon is in Leo.", True),
    ("On 8 February 2027 Mercury is retrograde.", False),
    ("In February 2027 Mercury turns retrograde.", True),
    ("There is no solar eclipse on 1 August 2027.", True),
    ("There is no solar eclipse on 2 August 2027.", False),
    # a time or a time zone: nobody can say which UTC day that is, so it is no alarm, and it is not confirmed either
    ("On the evening of 19 February 2027 the Moon is in Leo.", None),
    ("In India the Moon is in Leo on 20 February 2027 from the afternoon on.", None),
])  # fmt: skip
def test_a_sentence_of_claudes_is_held_against_its_own_day(said, right):
    report = claims.examine(said, CHART, CHART.ayanamsa_name, CHART.today)
    assert (None if not report.checked and not report.wrong else not report.wrong) is right
