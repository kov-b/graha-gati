"""Claude says in a form what is asked, code holds the form to the question, and the engine decides (ADR 0139).

The example chart: Leo rising, the Moon in Taurus. Today is 30 October 2026. Mars leaves Leo on 9 March 2027 at 18:43 UTC."""

from __future__ import annotations

import datetime as dt
import json
from pathlib import Path

import pytest
from test_ask_tools import _ask, _claude, _reply, _text

from astroforge_api.ai import positions, premise, reading

CHART_TEXT = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()
CHART = positions.parse(CHART_TEXT)
TODAY = dt.date(2026, 10, 30)
ODD = "Has Leo still got Mars in it on 8 March 2027?"


def form(**given) -> str:
    empty = {
        "planet": "",
        "what": "nothing",
        "sign": "",
        "house": 0,
        "at_birth": False,
        "first_day": "",
        "last_day": "",
        "turned_round": False,
    }
    return json.dumps(empty | given)


def one_day(day: str) -> dict[str, str]:
    return {"first_day": day, "last_day": day}


LEO = form(planet="Mars", what="is in the sign", sign="Leo", **one_day("2027-03-08"))


@pytest.mark.parametrize(("question", "written", "says"), [
    (ODD, LEO, "Is Mars in Leo on 8 March 2027?"),
    ("Would I be wrong to put Mars in Leo on 8 March 2027?", LEO.replace('"turned_round": false', '"turned_round": true'), "Mars is in Leo on 8 March 2027. Is that wrong?"),
    ("does the stay of the moon in Virgo end on 24 February 2027", form(planet="Moon", what="leaves the sign", sign="Virgo", **one_day("2027-02-24")),
     "Does the Moon leave Virgo on 24 February 2027?"),
    ("Can I count on Mercury being retrograde all the way from 10 to 20 February 2027?",
     form(planet="Mercury", what="is retrograde", first_day="2027-02-10", last_day="2027-02-20"), "Is Mercury retrograde from 10 February 2027 to 20 February 2027?"),
    ("Has my ninth house got Saturn in it in March 2028?", form(planet="Saturn", what="is in the house", house=9, first_day="2028-03-01", last_day="2028-03-31"),
     "Is Saturn in my 9th house in March 2028?"),
    ("Would today be the day Mercury goes direct?", form(planet="Mercury", what="turns direct", **one_day("2026-10-30")), "Does Mercury turn direct on 30 October 2026?"),
    ("क्या मंगल 20 फरवरी 2027 को वक्री है?", form(planet="Mars", what="is retrograde", **one_day("2027-02-20")), "Is Mars retrograde on 20 February 2027?"),
    ("శని 1 మార్చి 2028 న మేష రాశిలో ఉంటుందా?", form(planet="Saturn", what="is in the sign", sign="Aries", **one_day("2028-03-01")), "Is Saturn in Aries on 1 March 2028?"),
    ("Shani 2 June 2027 ko Mesha rashi mein pravesh karega kya?", form(planet="Saturn", what="enters the sign", sign="Aries", **one_day("2027-06-02")),
     "Does Saturn enter Aries on 2 June 2027?"),
])  # fmt: skip
def test_a_form_that_keeps_to_the_question_becomes_the_plain_one(question, written, says):
    words = premise.spelled(question, TODAY)
    assert reading.worth_it(words, TODAY)
    assert reading.plain(written, words, TODAY) == says
    p = premise.decide(says, CHART)
    assert p.yes is not None or p.first  # and that one the engine decides


@pytest.mark.parametrize("written", [
    LEO.replace("Mars", "Saturn"),  # another planet
    LEO.replace("Leo", "Virgo"),  # another sign
    LEO.replace("2027-03-08", "2027-03-09"),  # another day
    LEO.replace('"last_day": "2027-03-08"', '"last_day": "2027-03-20"'),
    form(planet="Mars", what="is in the house", house=1, **one_day("2027-03-08")),  # no house was named
    form(planet="Mars", what="is in the sign", sign="Leo"),  # no day
    form(), "", "Yes", '{"planet": "Mars"}', LEO.replace("is in the sign", "is happy"), LEO.replace("2027-03-08", "8 March"),
])  # fmt: skip
def test_a_form_with_anything_that_is_not_in_the_question_counts_for_nothing(written):
    assert reading.plain(written, ODD, TODAY) == ""


@pytest.mark.parametrize("question", [
    "Which house is Saturn in on 1 March 2028?", "When does Mars leave Leo in 2027?", "What does Saturn in Aries mean in 2027?",
    "1 मार्च 2027 को बृहस्पति किस राशि में होगा?", "Shani 2 June 2027 ko kis rashi mein hoga?",
    "Is Mars strong?", "Will 2027 be good for my work?", "Are Mars and Saturn in Leo on 8 March 2027?", "Tell me about my Moon.",
])  # fmt: skip
def test_nothing_is_asked_where_no_yes_and_no_no_can_come_of_it(question):
    assert not reading.worth_it(question, TODAY)


def test_the_engine_decides_what_claude_has_read_and_the_reading_is_paid_for():
    seen: list[dict] = []
    ask = _ask(
        _claude([_reply(_text(LEO)), _reply(_text("Yes. On 8 March 2027 Mars is in Leo, your 1st house."))], seen)
    )
    a = ask.ask("visitor", CHART_TEXT, ODD, [])
    assert a.outcome == "answered" and a.text.startswith("Yes.")
    assert "The right answer to it is Yes" in str(seen[1]["messages"])
    assert a.receipt is not None and a.receipt.requests == 2 and not a.receipt.corrected
    assert (
        "Mars moves into Cancer" in a.text or "Mars enters Cancer" in a.text
    )  # less than a day later, and the reader is told


def test_a_wrong_first_word_is_put_right_there_too():
    seen: list[dict] = []
    ask = _ask(
        _claude([_reply(_text(LEO)), _reply(_text("No. On 8 March 2027 Mars is in Leo, your 1st house."))], seen)
    )
    assert ask.ask("visitor", CHART_TEXT, ODD, []).text.startswith("Yes.")


@pytest.mark.parametrize("written", [form(), LEO.replace("Leo", "Virgo")])
def test_without_a_form_that_holds_it_goes_on_as_before(written):
    seen: list[dict] = []
    ask = _ask(
        _claude([_reply(_text(written)), _reply(_text("On 8 March 2027 Mars is in Leo, your 1st house."))], seen)
    )
    a = ask.ask("visitor", CHART_TEXT, ODD, [])
    assert a.outcome == "answered" and "right answer" not in str(seen[1]["messages"])


def test_a_plain_question_is_not_read_by_claude():
    seen: list[dict] = []
    ask = _ask(_claude([_reply(_text("Yes. On 8 March 2027 Mars is in Leo, your 1st house."))], seen))
    assert (
        ask.ask("visitor", CHART_TEXT, "Is Mars in Leo on 8 March 2027?", []).receipt.requests == 1 and len(seen) == 1
    )


def test_what_the_rules_find_wrong_gets_its_no():
    """ "tell me one thing, Mars is direct on 8 March 2027 or not": the rules saw that it is not so, and not that a no is asked for."""
    question = "I have bet my flatmate that Mars is direct on 8 March 2027. Do I win?"
    p = premise.decide(question, CHART)
    assert p.yes is None and p.wrong and p.undecided
    seen: list[dict] = []
    written = form(planet="Mars", what="is direct", **one_day("2027-03-08"))
    ask = _ask(
        _claude(
            [_reply(_text(written)), _reply(_text("No. On 8 March 2027 Mars is retrograde in Leo, your 1st house."))],
            seen,
        )
    )
    assert ask.ask("visitor", CHART_TEXT, question, []).text.startswith("No.")
    assert "The right answer to it is No" in str(seen[1]["messages"])


def test_a_time_that_names_no_days_is_not_read():
    seen: list[dict] = []
    ask = _ask(_claude([_reply(_text("Which days do you mean?"))], seen))
    ask.ask("visitor", CHART_TEXT, "Has Leo still got Mars in it in early 2027?", [])
    assert len(seen) == 1


@pytest.mark.parametrize(("question", "what", "turned", "says"), [
    # what the model called turned round in the exam of 24 December, and is not
    ("Correct me if I'm wrong, but Jupiter is in Aries on 30 April 2024, yes?", "is in the sign", True, "Is Jupiter in Aries on 30 April 2024?"),
    ("so the first day of Mercury retrograde is 26 July 2034, isn't it", "turns retrograde", True, "Does Mercury turn retrograde on 26 July 2034?"),
    ("Venus stations direct on 6 May 2036, am I right?", "turns direct", True, "Does Venus turn direct on 6 May 2036?"),
    ("I was told that Mars is not retrograde on 10 September 2020. Is that correct?", "is direct", True, "Is Mars direct on 10 September 2020?"),
    # and what is
    ("I was told that Mars is not retrograde on 10 September 2020. Is that correct?", "is retrograde", True, "Mars is retrograde on 10 September 2020. Is that wrong?"),
    ("Is it a mistake to say that Jupiter is in Aries on 30 April 2024?", "is in the sign", True, "Jupiter is in Aries on 30 April 2024. Is that wrong?"),
    ("Jupiter isn't in Aries on 30 April 2024, right?", "is in the sign", True, "Jupiter is in Aries on 30 April 2024. Is that wrong?"),
    # nothing in the question says so
    ("I may have this completely backwards, but Mercury is direct on 16 May 2035", "is direct", True, ""),
])  # fmt: skip
def test_a_yes_is_a_no_only_when_the_question_says_so(question, what, turned, says):
    planet = next(p for p in ("Mars", "Jupiter", "Mercury", "Venus") if p in question)
    day = {"2024": "2024-04-30", "2034": "2034-07-26", "2036": "2036-05-06", "2020": "2020-09-10", "2035": "2035-05-16"}
    written = form(planet=planet, what=what, sign="Aries" if "Aries" in question else "", turned_round=turned,
                   **one_day(next(d for y, d in day.items() if y in question)))  # fmt: skip
    assert reading.plain(written, premise.spelled(question, TODAY), TODAY) == says


def test_one_day_of_a_time_is_not_all_of_it():
    """It turns direct on 23 July 2026: the first whole day of it is the 24th, and that is the one the engine is asked about."""
    question = "Is there even one day from 8 July 2026 to 2 August 2026 when Mercury is not retrograde?"
    written = form(planet="Mercury", what="is direct", first_day="2026-07-08", last_day="2026-08-02")
    assert reading.plain(written, premise.spelled(question, TODAY), TODAY) == "Is Mercury direct on 24 July 2026?"
    # turned round, "is it wrong that it is so on any day of it": for that the engine has no plain question
    question = "Is it wrong that Mercury is direct on any day from 8 July 2026 to 2 August 2026?"
    written = written.replace('"turned_round": false', '"turned_round": true')
    assert reading.plain(written, premise.spelled(question, TODAY), TODAY) == ""


# ---------- the little word before a date (ADR 0141) ----------
@pytest.mark.parametrize(("question", "written", "says", "yes"), [
    # in the last exam: read as "does it enter Leo on that day", and answered No three times
    ("Jupiter will have reached Leo by 1 November 2027, right?", form(planet="Jupiter", what="enters the sign", sign="Leo", **one_day("2027-11-01")),
     "Is Jupiter in Leo on 1 November 2027?", True),
    ("Will Jupiter have reached Virgo by 1 November 2027?", form(planet="Jupiter", what="enters the sign", sign="Virgo", **one_day("2027-11-01")),
     "Is Jupiter in Virgo on 1 November 2027?", False),
    ("Will Saturn have left Pisces by 1 August 2027?", form(planet="Saturn", what="leaves the sign", sign="Pisces", **one_day("2027-08-01")),
     "Saturn is in Pisces on 1 August 2027. Is that wrong?", True),
    ("Does Mars get into Leo before 1 March 2027?", form(planet="Mars", what="enters the sign", sign="Leo", **one_day("2027-03-01")),
     "Is Mars in Leo on 28 February 2027?", True),
    ("Has Jupiter entered Cancer yet?", form(planet="Jupiter", what="enters the sign", sign="Cancer", **one_day("2026-10-30")),
     "Is Jupiter in Cancer on 30 October 2026?", True),
    ("Will Mercury be direct again by the end of March 2027?", form(planet="Mercury", what="is direct", first_day="2027-03-01", last_day="2027-03-31"),
     "Is Mercury direct on 31 March 2027?", True),
    ("On the first of November 2027, will Jupiter be in Leo?", form(planet="Jupiter", what="is in the sign", sign="Leo", **one_day("2027-11-01")),
     "Is Jupiter in Leo on 1 November 2027?", True),
])  # fmt: skip
def test_by_a_day_is_not_on_that_day(question, written, says, yes):
    words = premise.spelled(question, TODAY)
    assert reading.worth_it(words, TODAY)
    assert reading.plain(written, words, TODAY) == says
    assert premise.decide(says, CHART).yes is yes


@pytest.mark.parametrize(("question", "written"), [
    # there in June, and back again in October: a yes and a no are both half of it
    ("Will Saturn have gone into Aries by 1 January 2028?", form(planet="Saturn", what="enters the sign", sign="Aries", **one_day("2028-01-01"))),
    ("Is Saturn in Pisces until 3 June 2027?", form(planet="Saturn", what="is in the sign", sign="Pisces", **one_day("2027-06-03"))),
    ("Is Mercury retrograde after 10 February 2027?", form(planet="Mercury", what="is retrograde", **one_day("2027-02-10"))),
    ("Has Saturn been in Pisces since 1 June 2026?", form(planet="Saturn", what="is in the sign", sign="Pisces", **one_day("2026-06-01"))),
    ("Is Mars retrograde before 1 March 2027?", form(planet="Mars", what="is retrograde", **one_day("2027-03-01"))),
    ("Is Mars retrograde in early March 2027?", form(planet="Mars", what="is retrograde", first_day="2027-03-01", last_day="2027-03-31")),
    ("Does Mercury turn direct after March 2027?", form(planet="Mercury", what="turns direct", first_day="2027-03-01", last_day="2027-03-31")),
])  # fmt: skip
def test_a_little_word_that_makes_another_question_of_it_decides_nothing(question, written):
    assert reading.plain(written, premise.spelled(question, TODAY), TODAY) == ""


@pytest.mark.parametrize(("question", "says"), [
    ("For my blog I've written that Mars makes its ingress into Cancer on 9 March 2027. Have I got that right?", "Does Mars enter Cancer on 9 March 2027?"),
    ("I have moved the party to 9 March 2027, does Mars get into Cancer then?", "Does Mars enter Cancer on 9 March 2027?"),
    ("Will Mars have moved into Cancer on 9 March 2027?", "Is Mars in Cancer on 9 March 2027?"),
])  # fmt: skip
def test_only_when_the_planet_has_it_is_asked_how_things_are_then(question, says):
    """ "Have I got that right?" is not "has it got there". Seen when 280 kept forms were read again."""
    written = form(planet="Mars", what="enters the sign", sign="Cancer", **one_day("2027-03-09"))
    assert reading.plain(written, premise.spelled(question, TODAY), TODAY) == says


@pytest.mark.parametrize(("question", "written", "says", "yes"), [
    ("Mercury goes retrograde somewhere between 1 June and 30 June 2027, doesn't it?",
     form(planet="Mercury", what="turns retrograde", first_day="2027-06-01", last_day="2027-06-30"), "Does Mercury turn retrograde in June 2027?", True),
    ("Does Saturn change into Aries between 1 May 2027 and 15 June 2027?",
     form(planet="Saturn", what="enters the sign", sign="Aries", first_day="2027-05-01", last_day="2027-06-15"), "Does Saturn enter Aries on 2 June 2027?", True),
    ("Does Saturn change into Aries between 5 January 2027 and 31 March 2027?",
     form(planet="Saturn", what="enters the sign", sign="Aries", first_day="2027-01-05", last_day="2027-03-31"), "Does Saturn enter Aries on 5 January 2027?", False),
    ("After 30 June 2027 and up to 31 December 2027, is Saturn ever back in Pisces?",
     form(planet="Saturn", what="is in the sign", sign="Pisces", first_day="2027-07-01", last_day="2027-12-31"), "Is Saturn in Pisces on 21 October 2027?", True),
    ("Is Mars retrograde on every single day from 10 February 2027 to 20 March 2027?",
     form(planet="Mars", what="is retrograde", first_day="2027-02-10", last_day="2027-03-20"), "Is Mars retrograde from 10 February 2027 to 20 March 2027?", True),
    ("Is Mercury retrograde for the whole of February 2027?",
     form(planet="Mercury", what="is retrograde", first_day="2027-02-01", last_day="2027-02-28"), "Is Mercury retrograde in all of February 2027?", False),
])  # fmt: skip
def test_some_of_a_time_and_all_of_it_are_two_questions(question, written, says, yes):
    assert reading.plain(written, premise.spelled(question, TODAY), TODAY) == says
    assert premise.decide(says, CHART).yes is yes


def test_through_a_house_at_all_is_asked_of_the_day_on_which_it_is_there():
    """The one question of the unread half that was decided wrongly: "No, not for all of that time". The Moon is in Leo from 27 December 2026
    at 05:47 UTC until 29 December at 16:08 UTC."""
    question = "Over the week from 26 December 2026 to 1 January 2027, does the Moon pass through my 1st house at all?"
    written = form(planet="Moon", what="is in the house", house=1, first_day="2026-12-26", last_day="2027-01-01")
    words = premise.spelled(question, TODAY)
    says = reading.plain(written, words, TODAY, asc=4)
    assert says == "Is the Moon in my 1st house on 28 December 2026?" and premise.decide(says, CHART).yes is True
    assert reading.plain(written, words, TODAY) == ""  # without the time of birth nobody knows which sign that is


# ---------- the birth chart ----------
@pytest.mark.parametrize(("question", "written", "says", "yes"), [
    ("am I wrong that there is no planet in my 5th?", form(what="the house is empty", house=5, at_birth=True, turned_round=True), "My 5th house is empty. Is that wrong?", True),
    ("mera lagna Simha hai na?", form(what="is the rising sign", sign="Leo", at_birth=True), "Is my ascendant Leo?", True),
    ("Mars is neecha in my kundali, right?", form(planet="Mars", what="is debilitated", at_birth=True), "Was Mars debilitated at birth?", False),
    ("pretty sure Venus lords over my 4th house.. am i right", form(planet="Venus", what="rules the house", house=4, at_birth=True), "Does Venus rule my 4th house?", False),
    ("i was born with a direct Mars, correct?", form(planet="Mars", what="is direct", at_birth=True), "Was Mars direct at birth?", True),
    ("One astrologer said Ketu is placed in my 6th house. Is it so?", form(planet="Ketu", what="is in the house", house=6, at_birth=True),
     "Was Ketu in my 6th house at birth?", False),
])  # fmt: skip
def test_what_the_birth_chart_shows_is_decided_as_well(question, written, says, yes):
    words = premise.spelled(question, TODAY)
    assert reading.worth_it(words, TODAY)
    assert reading.plain(written, words, TODAY) == says
    assert premise.decide(says, CHART).yes is yes


@pytest.mark.parametrize(("question", "written"), [
    ("Is Mars in my 5th house on 1 March 2027?", form(planet="Mars", what="is in the house", house=5, at_birth=True)),  # a day is named
    ("Is my Mars strong?", form(planet="Mars", what="is exalted", at_birth=True)),  # nobody spoke of exalted
    ("Is my 5th house empty?", form(what="the house is empty", house=6, at_birth=True)),
    ("Is the fifth house empty?", form(what="the house is empty", house=5, at_birth=True)),  # whose?
])  # fmt: skip
def test_a_form_about_the_birth_is_held_to_the_question_too(question, written):
    assert reading.plain(written, premise.spelled(question, TODAY), TODAY) == ""
