"""What a question states, decided by the engine before Claude is asked (ADR 0137).

The example chart: Leo rising, the Moon in Taurus; Saturn in Sagittarius (house 5, retrograde), Mars in Aries (9), Venus,
Jupiter, the Sun and Ketu in Cancer (12). Today is 30 October 2026: Saturn in Pisces, Jupiter in Cancer, Mars in Cancer."""

from __future__ import annotations

import datetime as dt
import re
import time
from pathlib import Path

import pytest

from astroforge_api.ai import dates as named_dates
from astroforge_api.ai import guardrails, positions, premise, routing

CHART = positions.parse((Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text())


@pytest.mark.parametrize(("question", "yes"), [
    ("Is Mars retrograde on 20 February 2027?", True),  # answered "No. ... Mars is retrograde", two times out of three
    ("Is Mars direct on 3 February 2027, and which house is it in?", False),
    ("Another site says Saturn will be in Gemini on 1 March 2028. Is that right?", False),
    ("I read that Jupiter will be in Virgo on 1 July 2027. True?", False),
    ("My friend says Rahu is in Pisces on 1 May 2027. Is she wrong?", True),
    ("Will Saturn enter Aries on 2 June 2027?", True),  # at 23:58 UTC
    ("Will Saturn enter Aries on 3 June 2027?", False),
    ("Is the solar eclipse on 2 August 2027 in my twelfth house?", True),
    ("Does the Moon rule my seventh house?", False),
    ("My seventh house is ruled by the Moon, isn't it?", False),
    ("Jupiter rules my tenth house, right? What do the old texts say about its lord?", False),
    ("Is the lord of my tenth house Venus?", True),
    ("Is my ascendant Leo?", True),
    ("Is my rising sign Virgo?", False),
    ("Is my Moon in Leo?", False),
    ("Is Venus exalted in my chart?", False),
    ("Is Saturn in Pisces today?", True),
    ("Are Jupiter and Saturn in the same sign on 1 August 2028?", False),
    ("Do Jupiter and Venus sit together in my chart?", True),
    ("Am I in Sade Sati at the moment?", False),
    ("Somebody told me I'll be in sade sati on 1 June 2030. Is that true?", True),
    ("Is Jupiter moving backwards on 20 January 2027, and through which of my houses?", True),
])  # fmt: skip
def test_yes_or_no_is_the_engines(question, yes):
    p = premise.decide(question, CHART)
    assert p.yes is yes
    assert f"The right answer to it is {'Yes' if yes else 'No'}" in p.told


@pytest.mark.parametrize(
    "question",
    [
        "Is my fourth house or my tenth house busier, and what follows from that?",
        "Is Saturn close to my Moon this year?",
        "Will 2027 be good for my career?",
        "Is Mars in Cancer?",  # today it is, at birth it was not: which is meant, nobody can say
        "Is Mars in my ninth house or my tenth?",
        "Mercury goes direct before 20 February 2027, right?",
        "Isn't Mars retrograde on 20 February 2027?",
        "If Saturn were in Leo, what would change?",
        "What if my Moon is in Leo?",
        "When is Jupiter in Leo again?",
        "Which house of mine is Saturn in on 1 March 2028, and what is that house about?",
        "I have four planets in Cancer. What does that say about me?",
        "क्या मंगल 20 फरवरी 2027 को वक्री है?",
    ],
)
def test_what_the_engine_cannot_decide_is_left_alone(question):
    p = premise.decide(question, CHART)
    assert (p.yes, p.wrong, p.facts, p.told) == (None, (), (), "")


@pytest.mark.parametrize(("question", "says"), [
    ("My astrologer says Saturn is in my tenth house on 1 March 2028. What does that mean for my work?",
     "For 1 March 2028 the question gives Saturn the house 10th; the engine has 9th."),
    ("Why is my Saturn direct?", "For the birth chart the question gives Saturn the motion direct; the engine has retrograde."),
    ("What does it mean that my Venus is in the tenth house?",
     "For the birth chart the question gives Venus the house 10th; the engine has 12th."),
    ("I was born with the Moon in Scorpio. What does that say about my feelings?",
     "For the birth chart the question gives Moon the sign Scorpio; the engine has Taurus."),
])  # fmt: skip
def test_what_a_question_takes_for_granted_is_corrected_first(question, says):
    p = premise.decide(question, CHART)
    assert p.yes is None and p.wrong == (says,) and "say so first" in p.told


@pytest.mark.parametrize(("question", "reply"), [
    ("Is Mars direct on 3 February 2027, and which house is it in?",
     "No. On 3 February 2027 Mars is in Leo, your 1st house, and retrograde."),
    ("is mercury retrograde right now", "Yes. Today Mercury is in Libra, your 3rd house, and retrograde."),
    ("saturn 5 may 2030 which house", "On 5 May 2030 Saturn is in Taurus, your 10th house, and direct."),
    ("The Moon rules my tenth house, right?", "No. Your 10th house is Taurus, and its ruler is Venus."),
    ("Is my Saturn retrograde?", "Yes. At birth Saturn was in Sagittarius, your 5th house, and retrograde."),
    ("Am I in Sade Sati at the moment?", "No. Today Saturn is in Pisces, the 11th from your Moon: Sade Sati is not running."),
    ("Does the eclipse of 6 February 2027 touch my chart?",
     "On 6 February 2027 there is an annular eclipse of the Sun in Capricorn, your 6th house, greatest at 16:00 UTC."),
    ("What does the next year hold for my work?", ""),
    ("Is Saturn close to my Moon this year?", ""),
    ("When does Saturn enter Taurus?", ""),
])  # fmt: skip
def test_the_engine_has_words_of_its_own_where_it_knows_the_answer(question, reply):
    assert premise.decide(question, CHART).reply == reply


@pytest.mark.parametrize(("question", "plain"), [
    ("Is Mars retrograde on 20 February 2027?", True), ("saturn now?", True), ("When does Saturn enter Taurus?", True),
    ("Which house of mine is Saturn in on 1 March 2028, and what is that house about?", False),
    ("Is Jupiter in Leo on 1 July 2027, and is that good for my studies?", False),
    ("What do the old texts say about my seventh house?", False), ("Which planet is my strongest?", False),
])  # fmt: skip
def test_a_question_of_where_and_when_needs_no_texts(question, plain):
    assert premise.decide(question, CHART).plain is plain


def test_a_no_comes_with_its_reason():
    p = premise.decide("Is Mars direct on 3 February 2027, and which house is it in?", CHART)
    assert p.told == (
        "DECIDED BY THE ENGINE FOR THIS QUESTION:\n- The right answer to it is No: begin with that word. "
        "For 3 February 2027 the question gives Mars the motion direct; the engine has retrograde."
    )


def test_sade_sati_is_counted_by_the_engine():
    """Asked about 1 June 2030, Claude once wrote that Saturn "is not near your Moon in any Sade Sati sense: it sits in the same
    sign as your natal Moon". That is the middle of it."""
    p = premise.decide("When does my Sade Sati start?", CHART)
    assert p.yes is None and p.facts == ("Today, Sade Sati: no (Saturn in Pisces, the 11th from the Moon).",)
    on = premise.decide("Is it Sade Sati on 1 June 2030?", CHART)
    assert on.yes is True and on.facts == (
        "On 1 June 2030, Sade Sati: yes, its middle phase (Saturn in Taurus, the 1st from the Moon).",
    )


@pytest.mark.parametrize("question", [
    "I am in Sade Sati. Is 2027 a good year for my work?",
    "Is Sade Sati always bad?",
    "Am I in the last phase of Sade Sati?",
    "Everyone tells me Sade Sati is terrible. Is Saturn near my Moon on 1 June 2030?",
])  # fmt: skip
def test_naming_sade_sati_gives_the_fact_but_the_answer_to_another_question_is_not_decided(question):
    p = premise.decide(question, CHART)
    assert p.yes is None and len(p.facts) == 1 and "Sade Sati: " in p.facts[0]


def test_the_first_views_questions():
    """The page's first button asks what people ask, and so do the ready questions beside the box. They go to Claude: nothing in them is
    refused, answered without a model or taken for a statement (ADR 0146). The engine has to be able to decide the questions that the README names (ADR 0138, 0198)."""
    web = Path(__file__).parents[2] / "web"
    page = (web / "page" / "first.js").read_text()
    [question] = re.findall(r"var QUESTION = '(.+?)';", page)
    ready = re.findall(r"'([^']+, in plain words\?)'\]", (web / "src" / "ui" / "split" / "kundali.js").read_text())
    # what the README tells people to ask who want to see the check at work: one question that is so, and two that take something false for granted
    steps = (web.parent / "README.md").read_text().split("## Check it in three steps")[1].split("##")[0]
    [known] = re.findall(r'"(Is [^"]+\?)" gets a yes', steps)
    traps = re.findall(r'"([^"]+(?:isn\'t it|right)\?)"', steps)
    assert question in ready and len(ready) == 5
    for one in ready:
        asked = guardrails.check_question(one)
        assert not asked.stop and not asked.decisions and asked.question == one
        assert routing.decide(one, CHART).route == "model"
        assert premise.decide(one, CHART) == premise.NOTHING
    assert premise.decide(known, CHART).yes is True
    assert len(traps) == 2 and all(premise.decide(trap, CHART).wrong for trap in traps)


def test_only_a_first_word_that_says_the_opposite_is_wrong():
    yes, no = premise.Premise(yes=True), premise.Premise(yes=False)
    said = premise.opening("No. On 20 February 2027, Mars is retrograde in Leo.", yes)
    assert str(said) == "Your answer begins with No; the right answer to the question is Yes."
    assert str(premise.opening("Short answer: yes, it does.", no)).startswith("Your answer begins with Yes")
    for right in ("Yes. It is.", "Mars is retrograde on that day.", "Right now it is, and on that day too."):
        assert premise.opening(right, yes) is None
    assert premise.opening("Right now it is not.", no) is None
    assert premise.opening("No.", premise.NOTHING) is None


@pytest.mark.parametrize("piece", [
    "Mars and Mars Leo ", "is ", "5th, ", "house of ", "lord of your 5th house (", "the Moon exalted ", "from the Moon -",
    "Mars" + " " * 60, "(" * 20, "the 5th house of career, ", "right?", "Sade Sati ", "20 February 2027 ", "\nA",
])  # fmt: skip
def test_no_question_keeps_the_engine_busy(piece):
    """The patterns were written for Claude's text and now read what a visitor types: 1,000 characters at most."""
    question = f"Is {piece * 1000}"[:999] + "?"
    began = time.perf_counter()
    premise.decide(question, CHART)
    assert time.perf_counter() - began < 2  # measured: 0.14 s at worst among 24,000 made to be nasty


@pytest.mark.parametrize(("answer", "shown"), [
    ("Saturn next enters Taurus on 8 August 2029.", "No. Saturn next enters Taurus on 8 August 2029."),
    ("No. Saturn is in Aries that day.", "No. Saturn is in Aries that day."),
    ("Not on that day: Saturn is in Aries.", "Not on that day: Saturn is in Aries."),
    ("Short answer: no, Saturn is in Aries.", "Short answer: no, Saturn is in Aries."),
])  # fmt: skip
def test_a_yes_or_a_no_that_is_missing_is_put_there(answer, shown):
    asks = premise.decide("Will Saturn be in Taurus on 1 July 2028?", CHART)
    assert asks.yes is False and premise.complete(answer, asks) == shown


def test_nothing_is_put_before_an_answer_the_engine_has_not_decided():
    asks = premise.decide("What does Saturn mean for my work?", CHART)
    assert asks.yes is None and premise.complete("Saturn asks for patience.", asks) == "Saturn asks for patience."


# ---------- who is in a house (ADR 0141) ----------
@pytest.mark.parametrize(("question", "yes", "fact"), [
    ("Is my tenth house empty? A friend said it looks that way and now I'm curious.", False, "At birth the Moon stands in your 10th house, Taurus."),
    ("is my 7th house empty??", True, "At birth no planet stands in your 7th house, Aquarius."),
    ("My 8th house has nothing in it, right?", True, "At birth no planet stands in your 8th house, Pisces."),
    ("Is my 12th house occupied?", True, "At birth the Sun, Jupiter, Venus and Ketu stand in your 12th house, Cancer."),
    ("do i have any planet sitting in the 9th house", True, "At birth Mars stands in your 9th house, Aries."),
    ("does any planet sit in my 5th house?", True, "At birth Saturn stands in your 5th house, Sagittarius."),
    ("My 7th house is empty. Is that wrong?", False, "At birth no planet stands in your 7th house, Aquarius."),
    ("Is my 12th house empty today?", False, "Today Mars and Jupiter stand in your 12th house, Cancer."),
])  # fmt: skip
def test_the_engine_decides_who_is_in_a_house(question, yes, fact):
    asks = premise.decide(question, CHART)
    assert asks.yes is yes and asks.facts == (fact,) and fact in asks.reply


@pytest.mark.parametrize(("question", "fact"), [
    ("So my 2nd house is blank then?", "At birth no planet stands in your 2nd house, Virgo."),
    ("What does my empty 7th house mean for marriage?", "At birth no planet stands in your 7th house, Aquarius."),
    ("which of my houses are empty", "At birth no planet stands in your 2nd, 3rd, 4th, 7th, 8th and 11th houses. The others are occupied."),
])  # fmt: skip
def test_and_tells_it_where_no_yes_and_no_no_answers(question, fact):
    asks = premise.decide(question, CHART)
    assert asks.yes is None and asks.facts == (fact,)


def test_when_i_was_born_is_at_birth():
    assert premise.decide("Was Jupiter exalted when I was born?", CHART).yes is True
    assert premise.decide("was mars retrograde at the time of my birth", CHART).yes is False


@pytest.mark.parametrize(("question", "reply"), [
    ("Is my Mars exalted?", "No. At birth Mars was in Aries, your 9th house, and direct. Mars is exalted in Capricorn."),
    # at 16 degrees of Taurus: "No. ... in Taurus. The Moon is exalted in Taurus" would say yes and no (ADR 0157)
    ("Is my Moon exalted?", "No. At birth the Moon was in Taurus, your 10th house. The Moon is exalted in the first 3 degrees of Taurus."),
    ("Is my Mercury exalted?", "No. At birth Mercury was in Leo, your 1st house, and direct. Mercury is exalted in the first 15 degrees of Virgo."),
    ("Was Jupiter exalted when I was born?", "Yes. At birth Jupiter was in Cancer, your 12th house, and direct. Jupiter is exalted in Cancer."),
    ("Is my Sun debilitated?", "No. At birth the Sun was in Cancer, your 12th house. The Sun is debilitated in Libra."),
    ("Was the Sun exalted at the time of my birth?", "No. At birth the Sun was in Cancer, your 12th house. The Sun is exalted in Aries."),
])  # fmt: skip
def test_the_engine_says_where_it_would_be_so(question, reply):
    """ "Exalted Mars, lucky you. Did they read it right?" Claude called Virgo the sign of its debilitation; "No. At birth Mars was in Virgo" would
    have left the reader to guess (ADR 0142)."""
    assert premise.decide(question, CHART).reply == reply


@pytest.mark.parametrize(("question", "yes"), [
    ("the corner with house 3 got cut off. theres nothing in there anyway, no planets, correct?", True),
    ("My 10th house has no planets, right?", False),
])  # fmt: skip
def test_a_question_that_only_wants_a_nod_is_decided_too(question: str, yes: bool):
    """Told the fact and not the yes, Claude wrote "No. ... no planet stood in it", three times out of three (27 December 2026)."""
    from astroforge_api.ai import positions
    from evals import CHART

    assert premise.decide(question, positions.parse(CHART.read_text())).yes is yes


@pytest.mark.parametrize(("question", "day"), [
    ("We replant the orchard in November 2029. Will Saturn have left Aries by the first of that month?", "2029-11-01"),
    ("The fair is in February 2028. Where is Mars on the last day of that month?", "2028-02-29"),
    ("We open in June 2028, on the 3rd of the same month. Where is Venus?", "2028-06-03"),
])  # fmt: skip
def test_the_first_of_that_month_is_a_day(question, day):
    """ADR 0210: nobody looked it up, and two answers of three were wrong."""
    assert [d.isoformat() for d in named_dates.days_named(premise.spelled(question, dt.date(2026, 12, 31)))] == [day]
