"""A list of sign changes is complete, or code completes it (ADR 0139)."""

from __future__ import annotations

import datetime as dt
from pathlib import Path

import pytest

from astroforge_api.ai import ahead, claims, positions

TEXT = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()
#: the example chart (Leo rising, the Moon in Taurus) on the day of the review
CHART = positions.parse(TEXT.replace("TRANSITS TODAY (30 Oct 2026)", "TRANSITS TODAY (24 Dec 2026)"))
#: the button "Next two years" on the page
SEED = "When do Saturn and Jupiter change sign in the next two years, and which houses of this chart do they move into?"


def test_the_buttons_question_is_the_one_on_the_page():
    page = Path(__file__).parents[2] / "web" / "src" / "ui" / "split" / "kundali.js"
    assert SEED in page.read_text()


def test_all_eight_changes_belong_to_the_next_two_years():
    asked = ahead.asked_for(SEED, CHART)
    assert asked is not None and asked.grahas == ("Jupiter", "Saturn")
    assert [(t.graha, t.at.date().isoformat(), positions.SIGNS_EN[t.after]) for t in asked.turns] == [
        ("Jupiter", "2027-01-24", "Cancer"), ("Saturn", "2027-06-02", "Aries"), ("Jupiter", "2027-06-25", "Leo"),
        ("Saturn", "2027-10-20", "Pisces"), ("Jupiter", "2027-11-26", "Virgo"), ("Saturn", "2028-02-23", "Aries"),
        ("Jupiter", "2028-02-28", "Leo"), ("Jupiter", "2028-07-24", "Virgo"),
    ]  # fmt: skip


@pytest.mark.parametrize(("question", "grahas", "until"), [
    ("Which sign changes are ahead in the next 12 months?", ahead.SLOW, dt.date(2027, 12, 24)),
    ("What sign changes does 2027 bring?", ahead.SLOW, dt.date(2028, 1, 1)),
    ("When does Mercury change sign in the next year?", ("Mercury",), dt.date(2027, 12, 24)),
    ("Which planets change signs until 2029?", ahead.SLOW, dt.date(2029, 1, 1)),
])  # fmt: skip
def test_what_time_is_asked_about(question, grahas, until):
    asked = ahead.asked_for(question, CHART)
    assert asked is not None and (asked.grahas, asked.until) == (grahas, until)


@pytest.mark.parametrize("question", [
    "What does the next year hold for my work?", "When does Saturn change sign?", "Does Saturn change sign on 2 June 2027?",
    "When does the Moon change sign in the next year?",  # 160 times
    "Which sign changes come in the next 40 years?",
])  # fmt: skip
def test_other_questions_get_no_list(question):
    assert ahead.asked_for(question, CHART) is None


#: what Claude answered on the live site, 23 December 2026: four changes of eight, each of them right
FOUR = (
    "Jupiter enters Cancer on 24 January 2027, which is the 12th house from the ascendant, and then enters Leo on 25 June 2027, which is "
    "the 1st house from the ascendant. Saturn enters Aries on 2 June 2027, the 9th house from the ascendant, and then enters Pisces again "
    "on 20 October 2027, the 8th house from the ascendant."
)


def test_what_an_answer_leaves_out_of_the_time_is_added_below_it():
    text = ahead.complete(FOUR, CHART, ahead.asked_for(SEED, CHART))
    assert text == (
        f"{FOUR}\n\nAlso in that time, by the engine:\n"
        "- Jupiter enters Virgo, your 2nd house, on 26 November 2027 at 13:15 UTC\n"
        "- Saturn enters Aries, your 9th house, on 23 February 2028 at 13:54 UTC\n"
        "- Jupiter enters Leo, your 1st house, on 28 February 2028 at 13:47 UTC\n"
        "- Jupiter enters Virgo, your 2nd house, on 24 July 2028 at 10:07 UTC"
    )
    assert claims.examine(text, CHART, today=CHART.today).wrong == []
    assert ahead.complete(text, CHART, ahead.asked_for(SEED, CHART)) == text  # and nothing twice


def test_so_is_what_it_skips_between_two_changes():
    text = ahead.complete("Saturn enters Aries on 2 June 2027 and enters it again on 23 February 2028.", CHART, None)
    assert text.endswith("\n- Saturn enters Pisces, your 8th house, on 20 October 2027 at 01:42 UTC")


def test_a_dated_change_says_whose_day_it_is():
    assert ahead.complete("Saturn enters Aries on 2 June 2027.", CHART, None).endswith(f"\n\n{ahead.UTC}")
    for as_it_is in (
        "Saturn enters Aries on 2 June 2027 at 23:58 UTC.",
        "On 1 March 2028 Saturn is in Aries.",
        "Work is steady.",
    ):
        assert ahead.complete(as_it_is, CHART, None) == as_it_is


def test_the_engines_own_list_is_right_and_houses_are_from_the_moon_when_the_birth_time_is_unknown():
    asked = ahead.asked_for(SEED, CHART)
    assert asked is not None and claims.examine(ahead.reply(asked, CHART), CHART, today=CHART.today).wrong == []
    lines = TEXT.split("\n")
    unknown = positions.parse("\n".join([lines[0], "BIRTH TIME UNKNOWN: the ascendant is NOT reliable.", *lines[1:]]))
    assert (
        ahead.told(asked.turns[0], unknown)
        == "Jupiter enters Cancer, the 3rd from your Moon, on 24 January 2027 at 20:01 UTC"
    )
