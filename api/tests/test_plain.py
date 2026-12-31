"""The facts that Claude was missing in the exam of 31 December (ADR 0207), held against the engine and against times that others publish."""

import datetime as dt
import random
import re

import pytest

from astroforge_api.ai import days, plain, positions, public
from astroforge_api.ai.ask_tools import AskTools
from astroforge_api.ai.claims import running_periods
from astrology_core._jsmath import datetime_to_jd
from astrology_core.dasha import dasha_at, extended, sub_periods, vimshottari
from evals.exam import CHART

TODAY = dt.date(2026, 12, 31)


# 2027: griffithobservatory.lacity.gov, 2027 Phases of the Moon (from data of the U.S. Naval Observatory, Pacific time + 8 hours)
# 2029: truecalendar.com/moon-phases/2029, in UTC. Both read on 31 December 2026
@pytest.mark.parametrize(
    ("day", "key", "at"),
    [
        (dt.date(2027, 1, 7), "new_moon_after", dt.datetime(2027, 1, 7, 20, 24)),
        (dt.date(2027, 1, 7), "full_moon_after", dt.datetime(2027, 1, 22, 12, 17)),
        (dt.date(2029, 1, 26), "new_moon_before", dt.datetime(2029, 1, 14, 17, 24)),
        (dt.date(2029, 1, 26), "full_moon_after", dt.datetime(2029, 1, 30, 6, 3)),
        (dt.date(2029, 1, 26), "new_moon_after", dt.datetime(2029, 2, 13, 10, 31)),
        (dt.date(2029, 4, 6), "new_moon_after", dt.datetime(2029, 4, 13, 21, 40)),
    ],
)
def test_the_new_and_full_moons_are_those_that_others_publish(day, key, at):
    ours = dt.datetime.strptime(plain.moonlight(day)[key].split(" (")[0], "%d %B %Y, %H:%M UTC")
    assert abs(ours - at) <= dt.timedelta(minutes=1)


def test_waxing_and_waning_follow_from_the_moons_on_both_sides():
    """On 1,500 days in a row, by the times alone: after a new moon it waxes until the full one."""
    for n in range(1500):
        day = dt.date(2027, 1, 1) + dt.timedelta(days=n)
        it = plain.moonlight(day)
        when = {
            k: dt.datetime.strptime(v.split(" (")[0], "%d %B %Y, %H:%M UTC").date()
            for k, v in it.items()
            if "_moon_" in k
        }
        assert (
            when["new_moon_before"] <= day <= when["new_moon_after"]
            and when["full_moon_before"] <= day <= when["full_moon_after"]
        )
        assert 29 <= (when["new_moon_after"] - when["new_moon_before"]).days <= 30
        if "until then" not in it["moonlight"]:
            waxing = when["new_moon_before"] > when["full_moon_before"]
            assert it["moonlight"] == ("waxing" if waxing else "waning"), day


def test_at_the_edges_of_the_engines_years_it_says_nothing():
    assert plain.moonlight(days.FIRST) == {} == plain.moonlight(days.LAST)
    assert plain.moonlight_today(days.LAST) == ""


def month(text: str, today: dt.date) -> tuple[dt.date, dt.date]:
    """The first day of the first month named and the last of the second."""
    named = re.findall(
        r"(January|February|March|April|May|June|July|August|September|October|November|December)(?: (\d{4}))?", text
    )
    years = [int(y or named[-1][1]) for _, y in named]
    at = [dt.datetime.strptime(f"{m} {y}", "%B %Y").date() for (m, _), y in zip(named, years, strict=True)]
    return at[0], (at[-1] + dt.timedelta(days=32)).replace(day=1)


def test_every_period_ends_in_the_time_that_is_said_for_it():
    """For 2,000 made-up births the engine has the true day of each end. It must lie in the range that Claude is told."""
    rng, now = random.Random(7), datetime_to_jd(days.midnight(TODAY))
    held = 0
    for _ in range(2000):
        birth = now - rng.uniform(1, 95 * 365.25)
        majors = extended(vimshottari(rng.uniform(0, 360), birth))
        run = dasha_at(majors, now)
        assert run is not None
        names = (run.mahadasha.lord, run.antardasha.lord, run.pratyantardasha.lord)
        said = plain.in_time(
            "VIMSHOTTARI: running now {} major / {} sub / {} sub-sub (dates withheld).".format(*names), TODAY
        )
        subs, major = said.split("Sub-periods: ")[1].split(" Major periods: ")
        true_subs = [p for p in sub_periods(run.mahadasha) if p.end > now]
        true_majors = [p for p in majors if p.end > now][:4]
        for told, true in ((subs, true_subs), (major, true_majors)):
            parts = told.rstrip(".").split("; ")
            assert len(parts) == len(true)
            for part, period in zip(parts, true, strict=True):
                assert period.lord in part
                first, last = month(part.split(" (")[0], TODAY)
                end = TODAY + dt.timedelta(days=period.end - now)
                assert first - dt.timedelta(days=1) <= end <= last, (part, end)
                held += 1
    assert held > 10_000


def test_the_period_at_birth_is_the_one_of_the_birth_star():
    rng = random.Random(8)
    for _ in range(300):
        moon = rng.uniform(0, 360)
        star = plain.NAKSHATRAS[int(moon // (360 / 27))]
        assert f"the {vimshottari(moon, 2_450_000.5).first_lord} major period ran at birth" in plain.at_birth(
            star, True
        )
    assert "may be the one beside it" in plain.at_birth("Rohini", False)


def test_claude_is_told_all_of_it_and_nothing_new_of_the_birth():
    chart = positions.parse(CHART.read_text())
    sent = public.chart_message(chart).content
    for begins in (
        "WHO ASPECTS EACH GRAHA AT BIRTH: ",
        "TODAY'S SKY ON THE GRAHAS AT BIRTH; ",
        "PERIOD AT BIRTH: the Moon major",
        "PERIODS IN TIME, ",
        "MOONLIGHT TODAY: ",
    ):
        assert begins in sent
    # the range comes from the names of the three periods alone
    assert running_periods(chart.text) == ("Jupiter", "Mercury", "Rahu")
    assert plain.in_time("VIMSHOTTARI: running now Jupiter major / Mercury sub / Rahu sub-sub", chart.today) in sent
    assert plain.in_time("no periods here", chart.today) == ""


def test_who_aspects_whom_is_the_other_side_of_the_houses_each_one_aspects():
    lines = plain.looks({"Mars": 0, "Moon": 3, "Sun": 6}, {"Jupiter": 11})
    assert (
        "Moon aspected by Mars" in lines[0]
        and "Sun aspected by Mars" in lines[0]
        and "Mars aspected by Sun" in lines[0]
    )
    assert "Moon aspected by Jupiter" in lines[1] and "Mars aspected by nobody" in lines[1]


def test_the_look_up_of_a_day_says_whether_the_moon_grows():
    tools = AskTools(positions.parse(CHART.read_text()), lambda query: [])
    assert '"moonlight": "waning"' in tools.run("sky_on_date", {"date": "2029-04-06"})
    assert '"moonlight": "waxing"' in tools.run("sky_on_date", {"date": "2029-01-26"})


@pytest.mark.parametrize(
    ("said", "wrong"),
    [
        ("The Moon major period was running at your birth, because the Moon rules Rohini.", 0),
        ("The Moon's major period ran when you were born. Today you are in the Jupiter major period.", 0),
        ("At birth the Moon major period was running, and the Jupiter major period is running now.", 0),
        ("You were born under the Moon major period.", 0),
        # as in the exam: the period of today for the one at birth
        ("The Jupiter major period with the Mercury sub-period was running when you were born.", 1),
        ("You were born in the Jupiter major period.", 1),
        ("At birth the Moon major period was running, and the Saturn major period is running now.", 1),
        ("Your chart runs under the Saturn major period, whose lord was in Sagittarius at birth.", 1),
        # with the facts that are given now
        ("Your Mercury sub-period ends between June and October 2027. Ketu's sub-period comes next.", 0),
        ("On 3 October 2040 you will be in the Saturn major period, which follows Jupiter's in 2036.", 0),
        (
            "It is waning on 6 April 2029: it was full on 30 March 2029, and the Moon is in Sagittarius until 10:46 UTC, then in Capricorn.",
            0,
        ),
    ],
)
def test_the_check_lets_the_new_facts_pass_and_finds_the_old_mistake(said, wrong):
    _, report = public.check(said, positions.parse(CHART.read_text()))
    assert len(report.wrong) == wrong, [str(w) for w in report.wrong]
    assert all("ran at birth; it is Moon" in str(w) or "running now; it is Jupiter" in str(w) for w in report.wrong)


def test_every_sub_period_of_the_next_major_period_ends_in_the_time_that_is_said_for_it():
    """The same for the small periods inside the big one that comes next, for 1,000 made-up births (ADR 0210)."""
    rng, now = random.Random(11), datetime_to_jd(days.midnight(TODAY))
    held = 0
    for _ in range(1000):
        majors = extended(vimshottari(rng.uniform(0, 360), now - rng.uniform(1, 95 * 365.25)))
        run = dasha_at(majors, now)
        assert run is not None
        names = (run.mahadasha.lord, run.antardasha.lord, run.pratyantardasha.lord)
        said = plain.in_the_next(
            "VIMSHOTTARI: running now {} major / {} sub / {} sub-sub (dates withheld).".format(*names), TODAY
        )
        coming = next((p for p in majors if p.start >= run.mahadasha.end - 1e-6), None)
        if coming is None:
            continue
        assert f"Sub-periods of the {coming.lord} major period" in said
        for part, period in zip(said.split("order: ")[1].rstrip(".").split("; "), sub_periods(coming), strict=True):
            assert period.lord in part
            first, last = month(part, TODAY)
            end = TODAY + dt.timedelta(days=period.end - now)
            assert first - dt.timedelta(days=1) <= end <= last, (part, end)
            held += 1
    assert held > 7_000
