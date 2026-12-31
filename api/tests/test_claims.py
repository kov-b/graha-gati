"""What an answer states of the sky and the chart, read out and checked against the engine (ADR 0130).

The example chart: Leo rising, the Moon in Taurus; Saturn in Sagittarius (house 5, retrograde), Mars in Aries (9), Venus in
Cancer (12), ruling houses 3 and 10. Saturn enters Aries on 2 June 2027 at 23:58 UTC."""

from __future__ import annotations

import copy
import dataclasses
import datetime as dt
from pathlib import Path

import pytest

from astroforge_api.ai import claims, positions
from evals import checker

HERE = Path(__file__).parent
CHART = positions.parse((HERE / "fixtures" / "ask_context_positions.txt").read_text())


@pytest.mark.parametrize(("text", "checked"), [
    ("Saturn enters Aries on 2 June 2027, your ninth house, and stays there until 20 October 2027.", 3),
    ("Saturn moves from Pisces into Aries on 2 June 2027.", 1),
    ("Your tenth lord Venus sits in the twelfth house, in Cancer.", 3),
    ("Venus, lord of your third and tenth houses, is in Cancer.", 3),
    ("The Sun, Jupiter, Venus and Ketu are all in Cancer, your twelfth house.", 9),
    ("Saturn, the lord of your sixth and seventh houses, is retrograde in the fifth.", 4),
    ("Counted from the Moon, Saturn is in the eighth house.", 1),
    ("In 2028 Saturn is in Aries.", 1),
    ("Saturn is not retrograde on 1 March 2028.", 1),
    ("No: on 1 March 2028 Saturn is in Aries, not Gemini.", 1),
    ("Look at 1 March 2028. Saturn is in Aries then.", 1),
])  # fmt: skip
def test_true_statements_are_checked_and_pass(text, checked):
    report = claims.examine(text, CHART, today=CHART.today)
    assert report.wrong == [] and report.checked == checked


@pytest.mark.parametrize(("text", "code"), [
    ("On 1 March 2028 Saturn is in Taurus.", "Saturn-sign-dated"),
    ("On 1 March 2028 Saturn is in Aries, your tenth house.", "Saturn-house-dated"),
    ("On 2028-03-01, Shani travels through Simha.", "Saturn-sign-dated"),
    ("In 2028 Saturn is in Leo.", "Saturn-sign-dated"),
    ("Look at 1 March 2028. Saturn is in Leo then.", "Saturn-sign-dated"),
    ("On 1 March 2028, Saturn is retrograde.", "Saturn-motion-dated"),
    ("In August 2927 Saturn is in Aries.", "Saturn-sign-dated"),  # beyond the engine: never let through
    ("- **Saturn**: Leo", "Saturn-sign"),
    ("Your Saturn in the eighth house slows things.", "Saturn-house"),
    ("Your Saturn is direct.", "Saturn-motion"),
    ("Mars is in the tenth house from the Moon.", "Mars-house"),
    ("Your Mars is exalted in Capricorn.", "Mars-sign"),
    ("Your tenth lord Mars gives drive.", "Mars-lord"),
    ("Mercury rules the tenth house.", "Mercury-lord"),
])  # fmt: skip
def test_wrong_statements_are_found(text, code):
    assert code in [w.code for w in claims.examine(text, CHART, today=CHART.today).wrong]


@pytest.mark.parametrize("text", [
    "If Saturn were in Leo, things would differ.",
    "The claim that Saturn will be in Gemini on 1 March 2028 is wrong.",
    "Saturn will not be in Gemini on 1 March 2028.",
    "Saturn is exalted in Libra.",  # the tradition, not this chart
    "Saturn is currently in Pisces, your eighth house.",  # no date to check it by
    "On 3 June, Saturn is in your ninth house.",  # of which year?
    "During your Jupiter period, the tenth house matters.",
    "The first step is patience. Saturn rewards it.",
    "Saturn in the 5th house aspects your 7th, 11th and 2nd houses.",
    "In May, Saturn is quiet, and Mars may march on.",
])  # fmt: skip
def test_what_it_cannot_place_is_left_alone(text):
    assert claims.examine(text, CHART, today=CHART.today).wrong == []


def test_a_wrong_statement_says_what_the_engine_has_and_its_code_never_quotes():
    [w] = claims.examine("On 1 March 2028 Saturn is in Taurus.", CHART).wrong
    assert str(w) == "For 1 March 2028 you gave Saturn the sign Taurus; the engine has Aries."
    assert "Taurus" not in w.code
    house, change = claims.examine("Saturn enters Aries on 2 June 2027, your tenth house.", CHART).wrong
    assert str(house) == "For the birth chart you gave the 10th house the sign Aries; the engine has Taurus."
    assert change.engine == "8th until 23:58 UTC, then 9th"  # the day of a change: both, in their order


def test_no_house_from_the_ascendant_when_the_birth_time_is_unknown():
    lines = CHART.text.split("\n")
    unknown = "\n".join([lines[0], positions.TIME_UNKNOWN, *lines[1:]])
    report = claims.examine("On 1 March 2028 Saturn is in Aries, your tenth house.", positions.parse(unknown))
    assert report.wrong == [] and report.checked == 1


@pytest.mark.parametrize("split", ["dev", "test"])
def test_the_measured_level_holds(split):
    """evals/checker.py: the level the page quotes. "Saturn is in your eighth house" is let through: with no
    date and no "natal" it may be about today, and today it is true (ADR 0132)."""
    result = checker.measure(split, 20)
    assert result["caught_share"] >= 0.98 and result["blocked_share"] <= 0.01, result["examples_missed"]


# ---------- what a statement is about when it does not say (ADR 0132): today is 30 October 2026, Saturn in Pisces (8) ----------
@pytest.mark.parametrize("text", [
    "Saturn is in Pisces, in your 8th house and the 11th from the Moon, and it is retrograde.",  # today
    "At present Jupiter is in Cancer, your 12th house. Saturn, in Pisces, is in the 8th house.",
    "Saturn enters Aries on 2 June 2027. In Aries, Saturn is in your 9th house.",  # the day just named
    "On 1 March 2028 Saturn is in Aries. Counted from the Moon, Saturn is in the 12th house.",
    "Your natal Saturn in Sagittarius, your fifth house, matters more after 3 June 2027.",  # the birth, in a dated sentence
])  # fmt: skip
def test_a_statement_with_no_date_may_be_about_today_or_the_day_just_named(text):
    report = claims.examine(text, CHART, today=CHART.today)
    assert report.wrong == [] and report.checked


@pytest.mark.parametrize("text", [
    "Phaladeepika says that Saturn in the 3rd, 6th or 11th from the Moon gives gains.",
    "The texts read Saturn in the 10th house as slow, steady work.",
    "Brihat Jataka describes Venus in the 7th house as fond of company.",
    "Traditionally Saturn in Aries is weak.",
    "Jupiter in the 2nd, 5th or 9th house is welcome.",
])  # fmt: skip
def test_a_rule_the_texts_give_for_everybody_is_not_about_this_chart(text):
    assert claims.examine(text, CHART, today=CHART.today).wrong == []


@pytest.mark.parametrize(("text", "code"), [
    ("Saturn is in Leo.", "Saturn-sign"),  # neither at birth nor today
    ("On 1 March 2028 Saturn is in Aries. Saturn is in your 10th house.", "Saturn-house"),  # nor on the day just named
    ("Your Saturn is in Pisces.", "Saturn-sign"),  # today's sign, said of the birth
    ("In your chart Saturn sits in the 8th house.", "Saturn-house"),
    ("Saturn is currently in Leo.", "Saturn-sign-dated"),
    ("Your Saturn in the 10th house is what the texts call a worker's place.", "Saturn-house"),
    ("Venus is in the 9th house, which the texts link to fortune.", "Venus-house"),
])  # fmt: skip
def test_what_fits_no_moment_it_could_mean_is_still_wrong(text, code):
    assert code in [w.code for w in claims.examine(text, CHART, today=CHART.today).wrong]


def test_the_correction_gives_every_moment_the_statement_could_mean():
    (wrong,) = claims.examine("Saturn is in Leo.", CHART, today=CHART.today).wrong
    assert str(wrong) == (
        "With no date you gave Saturn the sign Leo; the engine has Sagittarius at birth and Pisces today."
    )
    assert claims.examine("Saturn is in Leo.", CHART).wrong[0].engine == "Sagittarius"  # no day known: the birth alone


@pytest.mark.parametrize(("text", "checked", "wrong"), [
    ("On 1 March 2028 Saturn is in the 9th house from the ascendant and the 12th from the Moon.", 2, []),
    ("On 1 March 2028 Saturn is in the 12th from the Moon and the 9th from the ascendant.", 2, []),
    ("On 1 March 2028 Saturn is in your 9th house (from the ascendant), and the 12th house from the Moon.", 2, []),
    ("On 1 March 2028 Saturn is in the 12th house from the ascendant and the 9th from the Moon.", 2, ["9th", "12th"]),
    ("On 1 March 2028 Saturn is in the 9th house and the 11th from the Moon.", 2, ["12th"]),
    ("Counted from the Moon, Saturn is in the 12th house on 1 March 2028.", 1, []),
])  # fmt: skip
def test_a_house_is_counted_from_what_is_said_next_to_it(text, checked, wrong):
    report = claims.examine(text, CHART, today=CHART.today)
    assert (report.checked, sorted(w.engine for w in report.wrong)) == (checked, sorted(wrong))


# ---------- the ways Claude really writes (its first two runs, ADR 0132) ----------
@pytest.mark.parametrize("text", [
    "On 1 March 2028 Saturn is in Aries, your 9th house counted from the ascendant (Leo) and the 12th from your Moon in Taurus.",
    "The Aries ingress is 23 February 2028, so Saturn has just re-entered Aries after its retrograde move back out of Pisces.",
    "The tenth house is only reached when Saturn is in Taurus.",
    "Saturn's passage through the tenth house brings work but also loss, per Varaha Mihira [c:efcf2c9ed06385b28552d39c].",
    "The stanza is more favorable for Venus in Leo, which this chart does not have.",
    "Counted from the Moon (Taurus), the 7th from the Moon is Scorpio, ruled by Mars, which sits in house 9.",
    "The glossary counts Saturn's transit through the 12th, 1st and 2nd from the Moon as one stretch, here from 2 June 2027.",
    "Saturn stands in the 5th and enters your 9th house on 2 June 2027.",
    "Your work rests on the 10th house, Taurus, and on its lord Venus, who sits in the 12th.",
    # its third run
    "The 8th house is Pisces, ruled by Jupiter, and Venus, your 3rd and 10th lord, sits in Cancer in the 12th.",
    "Your 1st house is Leo, ruled by the Sun, with Mars in the 9th.",
    "The Sun and Venus share the twelfth house with Ketu, and Mars in Aries in the ninth aspects all of them.",
    "Your tenth house is Taurus and its lord Venus sits in house 12, with no planets in the seventh.",
    "Venus sits in your 12th house, so career is carried through retreat rather than through the 10th house itself.",
    "The Moon, your 4th house significator, is in Taurus.",
    "On 6 February 2027 the eclipse falls in your 6th house, whose lord Saturn sits in Sagittarius, your 5th house.",
    "The Moon is your 12th-house lord, placed in the 10th, and counted from the Moon, Saturn sits in the 8th.",
    "On 1 March 2028 Saturn's rashi drishti from there reaches the 3rd and 10th signs.",
    # its fourth run
    "That is the first change after today, and it moves Saturn into your 9th house.",
    "No, that is not right for 1 March 2028. On the engine's figures Saturn is in Aries on that date, in house 9.",
    "Because Saturn is retrograde, it may step back into Pisces before it settles into Aries.",
    "On 3 June 2027 it is in house 9 from the ascendant and Saturn is in the 12th from your Moon Taurus.",
    "Your Moon, in Taurus, is steady, and Mercury is in Gemini on 1 July 2027.",
    "Rahu sits in your 6th house, aspecting the Sun in Cancer, so the matters of your 12th house are touched.",
    "Mars's passes through Cancer and Leo are the dated events.",
])  # fmt: skip
def test_what_claude_wrote_and_was_right_about_passes(text):
    assert claims.examine(text, CHART, today=CHART.today).wrong == []


@pytest.mark.parametrize(("text", "code"), [
    ("Counted from the Moon, the Sun, Jupiter, Venus and Ketu fall in the twelfth at birth.", "Sun-house"),
    ("Jupiter is the 5th and 9th lord here.", "Jupiter-lord"),
    ("Your 7th house is Aquarius, which is empty, and its lord Moon sits in the 10th.", "Moon-lord"),
    ("Saturn sits in the 7th, so work comes slowly.", "Saturn-house"),
    ("Your 4th house is Cancer.", "the 4th house-sign"),
    ("Mars enters Libra, your 4th house, on 24 August 2027.", "the 4th house-sign"),
    ("The 7th from the Moon is Leo.", "the 7th house from the Moon-sign"),
    ("Your ascendant is Virgo.", "the 1st house-sign"),
    ("Counted from the Moon, the 10th house is Gemini.", "the 10th house from the Moon-sign"),
    ("Mars, your 4th and 12th lord, sits in Aries.", "Mars-lord"),
    ("Saturn sits in the 5th in Sagittarius today.", "Saturn-sign-dated"),
    ("On 1 March 2028 Saturn is in Aries. On that date Saturn is in your 10th house.", "Saturn-house-dated"),
    ("Saturn is in Sagittarius (house 5) and retrograde today.", "Saturn-sign-dated"),
    ("The Sun, Jupiter, and Venus are in Aries.", "Jupiter-sign"),  # a list is still a list
])  # fmt: skip
def test_what_claude_wrote_and_was_wrong_about_is_found(text, code):
    assert code in [w.code for w in claims.examine(text, CHART, today=CHART.today).wrong]


@pytest.mark.parametrize(("says", "wrong"), [
    ("You are in the Jupiter major period, with Mercury as the sub-period now.", []),
    ("The running Jupiter major period with Mercury and Rahu sub-periods gives the year its frame.", []),
    ("Your current major period is Jupiter.", []),
    ("You are now in a Saturn major period.", ["You wrote that Saturn rules the major period running now; it is Jupiter."]),
    ("The Venus sub-period running this year favours art.", ["You wrote that Venus rules the sub period running now; it is Mercury."]),
    ("Your current main period is Moon.", ["You wrote that Moon rules the major period running now; it is Jupiter."]),
    ("The Saturn major period follows after the one running now.", []),  # what comes later is left alone
    # "then" and what follows do not change what is running (ADR 0142)
    ("The Jupiter sub-period running now, with Rahu and then Moon inside it, puts the theme in play.", ["You wrote that Jupiter rules the sub period running now; it is Mercury."]),
    ("The Mercury sub-period running now ends in autumn, and then Ketu follows.", []),
    ("After your current Mercury sub-period the Ketu sub-period begins.", []),
    ("A Moon major period is said to bring travel.", []),  # and so is what is said of a period in general
])  # fmt: skip
def test_the_period_running_now_is_checked_too(says, wrong):
    """ADR 0134: the year ahead is asked to name it, so the engine has to check it."""
    summary = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()
    assert [str(w) for w in claims.periods(says, summary).wrong] == wrong
    assert claims.periods(says, "a summary without periods").checked == 0


def test_a_period_that_is_currently_running_does_not_put_a_planet_there_today():
    """Claude really wrote this, and it was withheld: Saturn is in the ninth on the date asked about, not today."""
    text = (
        "Saturn on 1 March 2028 is in Aries, which is your 9th house. Timing: Saturn's passage through your ninth house falls "
        "within the Vimshottari window the chart is currently running."
    )
    assert claims.examine(text, CHART, "Lahiri", CHART.today).wrong == []


@pytest.mark.parametrize("says", [
    "Today Jupiter is in Cancer, house 12 (3 from the Moon), and Saturn is in Pisces, house 8 (11 from the Moon).",
    "At your birth Venus was in Cancer, house 12, three from the Moon.",
    "Today the Moon is in Gemini, house 11 and 2 from the Moon, and Mars is in Cancer, house 12 and 3 from the Moon.",
    "Jupiter is the lord of your fifth house (Sagittarius) and your eighth house (Pisces), and he sits in your twelfth house at Cancer.",
    "Mercury at birth is in the fourth from the Moon, and the second house from the Moon falls in Gemini.",
    "Jupiter is exalted there, three signs from the Moon at birth, and it is the lord of your fifth and eighth houses, so it sits well.",
    "Your period is currently Jupiter major, and Mercury is the lord of your second and eleventh houses, in house 1.",
    "Under the running Jupiter major and Rahu sub-sub, the 4th house activity is coloured by Mars.",
    "Mars, which aspects your Sun and Jupiter in the 12th house, sits in your 9th house.",
    "Jupiter, exalted in Cancer and placed in the same twelfth house as Venus, is the lord of your fifth and eighth houses.",
    "Saturn now sits in the 8th house, Pisces, so its move into Aries will bring it back into the 9th house.",
    "On 6 February 2027 Mars and the annular eclipse in Capricorn touch the 6th house.",
    "Jupiter is exalted at Cancer, but it stands in Pushya under Saturn, and it is in your twelfth house, 3rd from the Moon.",
    "Rahu is in the sixth house in Shravana, ruled by the Moon, at birth.",
    "Since the Ascendant is Leo, the twelfth from the Ascendant is Cancer.",
    "Counted from the Moon, which is Taurus, the fourth house falls in Leo.",
    "Counted from the Moon in Taurus, the 7th house is Scorpio, with its lord Mars.",
    "Today Mars is in Cancer, and the theme is tied to Mars in its birth placement in the ninth house.",
    "Saturn is currently in Pisces, your 8th house, so the move into Aries is a single step.",
    "The rule that Saturn in the 8th from the Moon brings wealth is a reading that applies to the October 2027 return [c:646801f5c1adb90b82f78673].",
    "That is a change from today, when Mars is direct in Cancer in the 12th house.",
    "Saturn is in Pisces, the 8th house, and Jupiter sits in Cancer, the same sign as the natal Venus.",
    "Classical texts treat Saturn in the 8th as a house of testing, but it is a minor shift in the chart's emphasis.",
    "Mars is the lord of the 9th house and sits in its own sign Aries in the 9th, and today it is in the 12th house.",
    "At birth Venus in Cancer, house 12 and third from the Moon, is the tenth lord placed in losses.",
])  # fmt: skip
def test_sentences_claude_wrote_that_were_true_and_were_held_back(says):
    """The sixth run on Claude (ADR 0135)."""
    assert [str(w) for w in claims.examine(says, CHART, "Lahiri", CHART.today).wrong] == []


@pytest.mark.parametrize(("says", "wrong"), [
    ("Today Jupiter is in Cancer, house 12 (6 from the Moon).", 1),
    ("At your birth Venus was in Cancer, house 12, five from the Moon.", 1),
    ("Jupiter is the lord of your fifth house (Leo) and your eighth house (Pisces).", 1),
    ("At birth the second house from the Moon falls in Leo.", 1),
    ("Jupiter stands in Pushya under Saturn, and it is in your eleventh house.", 1),
    ("Saturn is in Aries, the 9th house, and Jupiter sits in Cancer, the same sign as the natal Venus.", 1),
    ("Counted from the Moon, which is Taurus, the fourth house falls in Virgo.", 1),
    ("Counted from the Moon in Taurus, the 7th house is Scorpio, with its lord Venus.", 1),
    ("Mars sits in Aries in the 9th, and today Mars is in the 11th house.", 1),
    ("Jupiter sits in Cancer, the same sign as the natal Mars in Leo.", 1),
])  # fmt: skip
def test_and_the_same_sentences_with_a_mistake_in_them(says, wrong):
    assert len(claims.examine(says, CHART, "Lahiri", CHART.today).wrong) >= wrong


# ---------- the blind spot: whole sentences the check read nothing in, and its number left out (ADR 0136) ----------
@pytest.mark.parametrize(("says", "code"), [
    # Claude's own mistakes, let through by the live check until then
    ("Jupiter rules your 5th, 8th and 12th.", "Jupiter-lord"),
    ("Jupiter is also in the 12th from the Moon at birth, so the transit is reflected through the Moon as well.", "Jupiter-house"),
    ("The 7th house in this chart is Sagittarius, a neutral sign, and it is empty.", "the 7th house-sign"),
    ("Jupiter is in Cancer today, which is the 3rd from your Moon in Gemini.", "the Moon-sign"),
    ("Saturn does not change sign between these two dates. On 1 January 2027 it is in Pisces, house 8 from the ascendant and "
     "house 8 from your Moon.", "Saturn-house-dated"),
    ("Rahu is in Aquarius today. It stays there until 5 December 2026, when it moves into Sagittarius.", "Rahu-sign-dated"),
    ("Saturn's transit through the 9th from your natal Moon is the frame that matters.", "Saturn-house"),
    # and a mistake planted in others
    ("Saturn, your 6th and 7th lord, sits in Virgo in your 5th house at birth.", "Saturn-sign"),
    ("Your 10th house of career is Leo, ruled by Venus.", "the 10th house-sign"),
    ("Your 4th house of home is Scorpio, ruled by Jupiter.", "Jupiter-lord"),
    ("Your 12th house holds Jupiter, the Sun and Saturn.", "Saturn-house"),
    ("Your Moon is exalted in Leo, which many readers take as steadying during a Saturn transit.", "Moon-dignity"),
    ("Mars turns retrograde in Leo on 10 January 2027, then enters Libra on 9 March.", "Mars-sign-dated"),
    ("Saturn enters Gemini on 3 June 2027, so progress may come in stages.", "Saturn-sign-dated"),
    ("The annular eclipse of 6 February 2027 falls in your 9th house.", "Sun-house-dated"),
    ("Venus, the natural significator of partnership, sits in your 7th house at birth.", "Venus-house"),
    ("Saturn, which aspects your Sun and Mercury, sits in your 10th house at birth.", "Saturn-house"),
    ("Mercury turns direct after 20 February. Your Mercury is in Virgo.", "Mercury-sign"),
])  # fmt: skip
def test_whole_kinds_of_sentences_are_read_now(says, code):
    assert code in [w.code for w in claims.examine(says, CHART, "Lahiri", CHART.today).wrong]


@pytest.mark.parametrize("says", [
    "Saturn, your 6th and 7th lord, sits in Sagittarius in your 5th house at birth.",
    "Your 10th house of career is Taurus, ruled by Venus, and it holds the Moon.",
    "The 11th house of Leo, which is Gemini and is ruled by Mercury in your chart, is the house of income.",
    "Your 12th house of Cancer holds Jupiter, the Sun, Venus and Ketu, with Mars aspecting them from your 9th.",
    "Mars turns retrograde in Leo on 10 January 2027, then enters Cancer on 9 March, turns direct on 1 April, and returns to Leo on 26 April.",
    "On 14 February 2027 Venus will be in Sagittarius, retrograde no longer: it is direct that day.",
    "Saturn moves into your 9th house counted from the ascendant (Aries is your 9th sign) and into your 12th from the Moon.",
    "Read from the Moon, the chart is Taurus rising.",
    "Mercury, as the lord of your first house's occupant, is the planet that will colour the coming months.",
    "Jupiter is your 5th and 8th lord and at birth it sat in Cancer in your 12th house, so its move into Leo, your first house, matters.",
    "Your tenth lord, Venus, sits in the twelfth in Cancer, in an enemy's sign and retrograde today.",
    "The annular eclipse of 6 February 2027 falls in your 6th house.",
    "Venus rules your 3rd and 10th houses, so a stay of Venus through Libra touches both only indirectly.",
    "The useful window is August 2029 onward, with the current Mars and Jupiter transits in Cancer also touching your twelfth.",
    "Venus, which sits in the 12th with the Sun, Jupiter and Ketu, will be in your 5th house on 14 February 2027.",
    "By the Moon-count Ketu is in the 3rd house at birth.",
    "Jupiter is the lord of your fifth and eighth houses, which in this chart are Sagittarius and Pisces.",
    "Mars rules your 4th and 9th houses and sits in Aries in the 9th at birth, so this retrograde pass moves it through Leo.",
    "I can check the exact date of Saturn's next entry into Gemini.",
    "Saturn enters Aries on 2 June 2027, your 9th house, so work is lit in the first half and partnership in the second.",
])  # fmt: skip
def test_and_the_true_ones_among_them_pass(says):
    assert [str(w) for w in claims.examine(says, CHART, "Lahiri", CHART.today).wrong] == []


def test_a_day_without_a_year_is_the_next_one_or_of_the_year_just_named():
    today = CHART.today  # 30 October 2026
    assert claims.examine("Saturn enters Aries on 2 June.", CHART, today=today).wrong == []
    assert claims.examine("Saturn enters Aries on 3 June.", CHART, today=today).wrong
    assert (
        claims.examine("On 1 March 2028 Saturn is in Aries. On 5 March it is still in Aries.", CHART, today=today).wrong
        == []
    )
    assert claims.examine("Saturn enters Leo on 3 June.", CHART, today=today).wrong
    assert claims.examine("Saturn enters Leo on 3 June.", CHART).wrong == []  # today is not known: nobody can say


def test_a_change_without_a_date_is_compared_with_the_coming_years():
    says = "Saturn will move through your {} house."
    assert claims.examine(says.format("9th"), CHART, today=CHART.today).wrong == []
    assert claims.examine(says.format("2nd"), CHART, today=CHART.today).wrong
    # Mars is in every house within that time: there is nothing to say, and it does not count as checked
    assert claims.examine("Mars will move through your 2nd house.", CHART, today=CHART.today) == claims.Report()


# ---------- what changes on a date, and what lasts (ADR 0139) ----------
CHRISTMAS = dt.date(2026, 12, 24)


@pytest.mark.parametrize("says", [
    "Saturn stays in Pisces, your 8th house, until 2 June 2027.",
    "Saturn enters Aries on 2 June 2027 and stays there until 20 October 2027, when it returns to Pisces.",
    "Mars stays in Leo until 9 March 2027.",
    "Mars turns retrograde on 10 January 2027 and stays retrograde until 1 April 2027.",
    "Jupiter enters Cancer on 24 January 2027, turns direct there on 13 April 2027 and enters Leo on 25 June 2027.",
    "Rahu remains in Capricorn all through 2027.",
    "Saturn is not in Taurus until 8 August 2029.",
    "Saturn does not enter Taurus until 8 August 2029.",
    "Jupiter stays in Cancer, Leo and Virgo through the year.",
    "Jupiter is in Cancer from 25 January 2027 to 25 June 2027.",
    "Mercury turns retrograde on 9 February 2027, and turns direct on 3 March 2027.",
    "Saturn enters Aries, your 9th house, on 2 June 2027 and goes back to Pisces, your 8th house, on 20 October 2027.",
    "Jupiter enters Cancer (12th house) on 24 January 2027, Leo (1st house) on 25 June 2027 and Virgo (2nd house) on 26 November 2027.",
    "Saturn's rashi drishti from Pisces reaches the 3rd and 10th signs.",
    "Saturn enters Aries on 2 June 2027, and Mercury turns retrograde in Gemini, your 11th house, on 10 June 2027.",
    "This year Saturn enters Pisces, your 8th house, on 20 October 2027, and Saturn turns retrograde in Aries, your 9th, on 9 August 2027.",
])  # fmt: skip
def test_what_changes_and_what_lasts_as_the_engine_has_it_passes(says):
    assert [str(w) for w in claims.examine(says, CHART, today=CHRISTMAS).wrong] == []


@pytest.mark.parametrize(("says", "engine"), [
    # the four of the review
    ("Retrograde motion is a change of apparent direction, so Mars stays in Leo while it turns backward.",
     "Leo until 9 March 2027 at 18:43 UTC, then Cancer"),
    ("Jupiter stays in Cancer and Leo through the year.",
     "Leo until 24 January 2027 at 20:01 UTC, then Cancer until 25 June 2027 at 23:49 UTC, then Leo until 26 November 2027 at 13:15 UTC, "
     "then Virgo"),
    ("Saturn is in Pisces, and it stays there until 2028.",
     "Pisces until 2 June 2027 at 23:58 UTC, then Aries until 20 October 2027 at 01:42 UTC, then Pisces"),
    ("Mars turns direct on 1 January 2027.", "it on 1 April 2027 at 14:12 UTC"),
    ("Saturn enters Aries on 3 June 2027.", "it on 2 June 2027 at 23:58 UTC"),
    ("Mercury goes direct on 2 March 2027.", "it on 3 March 2027 at 12:33 UTC"),
    ("Jupiter turns retrograde in 2027.", "it on 12 January 2028 at 08:17 UTC"),  # and on 13 December 2026: never in 2027
    ("Saturn remains in Pisces throughout 2027.",
     "Pisces until 2 June 2027 at 23:58 UTC, then Aries until 20 October 2027 at 01:42 UTC, then Pisces"),
    ("Mars turns retrograde on 10 January 2027 and stays retrograde until 3 April 2027.",
     "retrograde until 1 April 2027 at 14:12 UTC, then direct"),
    ("Saturn is never retrograde in 2027.",
     "direct until 9 August 2027 at 17:24 UTC, then retrograde until 24 December 2027 at 03:34 UTC, then direct"),
])  # fmt: skip
def test_what_changes_or_ends_otherwise_is_found(says, engine):
    assert engine in [w.engine for w in claims.examine(says, CHART, today=CHRISTMAS).wrong]


def test_through_the_year_is_the_year_a_reading_is_about():
    says = "Saturn stays in Pisces through the year."
    until_june = (dt.date(2026, 6, 1), dt.date(2027, 6, 1))
    assert claims.examine(says, CHART, today=CHART.today, year=until_june).wrong == []
    assert claims.examine(says, CHART, today=CHRISTMAS, year=(CHRISTMAS, dt.date(2027, 12, 24))).wrong


@pytest.mark.parametrize(("says", "wrong"), [
    ("The Moon is in Rohini at birth.", False), ("The Moon is in Krittika at birth.", True),
    ("At birth Saturn is in Purva Ashadha nakshatra.", False), ("At birth Saturn is in Mula nakshatra.", True),
    ("On 3 February 2027 Mars is in Leo, in Magha.", False), ("On 3 February 2027 Mars is in Leo, in Purva Phalguni.", True),
    ("Your birth star is Rohini.", False), ("Your birth star is Krittika.", True),
    ("Venus sits in the star of Saturn, Pushya.", False),  # whose star it is, and not where Saturn is
])  # fmt: skip
def test_the_stars_are_checked_as_well(says, wrong):
    """None was: a wrong birth star went through 80 times out of 80."""
    assert bool(claims.examine(says, CHART, today=CHART.today).wrong) is wrong


@pytest.mark.parametrize(("says", "wrong"), [
    ("Three planets are retrograde on 20 February 2027: Mars, Mercury and Jupiter.", False),
    ("Mars is in Leo on 20 February 2027. Three planets are retrograde on that day.", False),
    ("Mars is in Leo on 20 February 2027. Four planets are retrograde on that day.", True),
    ("Five planets are retrograde on 20 February 2027.", False),  # with Rahu and Ketu, which always are
    ("Two planets are retrograde on 9 February 2027.", False), ("Three planets are retrograde on 9 February 2027.", False),  # Mercury turns
    ("You have four planets in Cancer.", False), ("You have three planets in Cancer.", False),  # with Ketu or without
    ("Six planets sit in your 12th house at birth.", True),
    ("The texts name two planets in the 7th house as a mark of partnership.", False),  # nobody's chart
])  # fmt: skip
def test_a_count_of_planets_is_counted_again(says, wrong):
    assert bool(claims.examine(says, CHART, today=CHART.today).wrong) is wrong


# ---------- the seal: how much of what is shown was checked (ADR 0139) ----------
@pytest.mark.parametrize(("says", "counted"), [
    ("On 20 February 2027 Mars is in Leo, your 1st house, retrograde.", (3, 3)),
    ("Your birth star is Rohini, your ascendant is Leo and your 10th house is Taurus.", (4, 4)),
    ("Jupiter is exalted in Cancer and is lord of your 5th and 8th houses.", (3, 3)),
    ("Mars likes the 3rd house. The 10th house stands for work.", (0, 1)),  # nobody vouches for what Mars likes
    ("Saturn is in the 8th house today, in Pisces, in Uttara Bhadrapada.", (3, 3)),
    ("Varaha Mihira says that Saturn in the 8th from the Moon brings grief [c:0123456789abcdef01234567].", (0, 0)),  # about nobody
    ("The texts speak of work and patience.", (0, 0)),
    ("Three planets are retrograde on 20 February 2027.", (1, 1)),
])  # fmt: skip
def test_the_seal_counts_what_a_wrong_word_in_its_place_would_have_shown(says, counted):
    assert claims.coverage(says, CHART, today=CHART.today) == counted


def test_the_count_is_of_the_words_and_not_of_what_was_read_somehow():
    """Before, the page said "12 statements checked" of a text with ten, because one word was read as two statements."""
    says = "On 2 June 2027 Saturn enters Aries, your 9th house. It stays there until 20 October 2027."
    assert claims.coverage(says, CHART, today=CHART.today) == (2, 2)
    assert claims.coverage(f"{says} {says}", CHART, today=CHART.today) == (4, 4)


@pytest.mark.parametrize(("says", "wrong"), [
    ("Your Taurus Moon is steady.", False), ("Your Scorpio Moon is steady.", True),
    ("Saturn enters Aries on 2 June 2027. That is your 9th house.", False),
    ("Saturn enters Aries on 2 June 2027. From your ascendant that is the 8th house.", True),
    ("On 1 June 2030 Saturn is in Taurus, the same sign as your natal Moon, in Krittika, direct.", False),
    ("On 1 June 2030 Saturn is in Taurus, the same sign as your natal Moon, in Hasta, direct.", True),
    ("On 20 February 2027 Mars is in Leo, in your 1st house, direct.", True),
    ("On 20 February 2027 Mars is no longer retrograde.", True), ("On 20 February 2027 Mars is moving backward.", False),
    ("Jupiter is exalted in Cancer in your 12th house and is lord of your 5th and 4th houses.", True),
    ("Saturn enters Aries on 2 June 2027, then Pisces on 20 October 2027 and Aries again on 23 February 2028.", False),
    ("Saturn enters Aries on 2 June 2027, then Pisces on 8 September 2027 and Aries again on 23 February 2028.", True),
])  # fmt: skip
def test_more_forms_in_which_a_position_is_told(says, wrong):
    assert bool(claims.examine(says, CHART, today=CHART.today).wrong) is wrong


def test_an_eclipse_needs_a_date():
    assert claims.examine("An annular eclipse in your 6th house stirs routine.", CHART, today=CHART.today).wrong == []


# ---------- 23 December 2026: 24 new questions about 12 new births (ADR 0137) ----------
@pytest.mark.parametrize("says", [
    "No, the seventh house is not ruled by the Moon.",
    "For a Leo ascendant, Jupiter rules your 5th and 8th houses, and the 10th house of career and status (Taurus) is ruled by Venus.",
    "Jupiter rules your 5th house, and the 10th house is ruled by Venus.",
    "The Moon rules Cancer, your 12th house, and sits in your 10th house in Taurus, which is why it is the 12th lord.",
    "The Moon rules only Cancer, which is your 12th house, so it cannot rule the 7th.",
    "The Moon is in your 10th house in Taurus, Rohini nakshatra, and it rules your 12th house, Cancer.",
    "The Moon is the lord of the twelfth house, Cancer, not the seventh, since the house lords list gives 12=Moon.",
    "Mars rules your 4th and 9th houses, Scorpio and Aries, and sits in Aries.",
    "Venus, not Jupiter, rules your 10th house.",
    "The rising sign is Leo, so the question turns on the Sun, its lord, and on the planets in the first house.",
    "Mercury is next in Aquarius on 27 January 2027 (your 7th house, the sign opposite your natal Sun and Moon), and then 23 February 2027, back into Capricorn.",
    "On 5 May 2030 its path from your 5th-house Saturn position at birth through Pisces to Taurus is a wide one.",
    "Saturn's natal place in Sagittarius (5th house, 8th from the Moon) means Saturn has already passed through the Libra region.",
    "Please check the dates of Saturn's next entries into Aquarius and then Capricorn against an ephemeris.",
    "Saturn, the natal lord of your 6th and 7th, aspects your 2nd house and sits in your 5th.",
    "Venus sits in the same house as the exalted Jupiter, in Cancer.",
    "Your Moon sits in the 10th house, in her moolatrikona, and your Mars in the 9th, in its own sign.",
    "The 12th house holds the Sun, Jupiter (exalted), Venus and Ketu.",
    "When Saturn reaches Taurus on 8 August 2029, it is in the same house as your vargottama Moon.",
])  # fmt: skip
def test_right_answers_to_new_questions_that_were_sent_back(says):
    assert [str(w) for w in claims.examine(says, CHART, "Lahiri", CHART.today).wrong] == []


@pytest.mark.parametrize(("says", "wrong"), [
    ("No, the twelfth house is not ruled by the Moon.", "You wrote that Moon does not rule the 12th house; it does."),
    ("Jupiter does not rule your 5th house.", "You wrote that Jupiter does not rule the 5th house; it does."),
    ("Jupiter is not the lord of your 8th house.", "You wrote that Jupiter does not rule the 8th house; it does."),
    ("The Moon rules Leo, your 1st house.", "You wrote that Moon rules Leo; its ruler is Sun."),
    ("The Moon is in Taurus, and it rules your 12th house, Leo.",
     "For the birth chart you gave the 12th house the sign Leo; the engine has Cancer."),
    ("Mars rules your 4th and 9th houses, Aries and Scorpio.",
     "For the birth chart you gave the 4th house the sign Aries; the engine has Scorpio."),
    ("Venus (with the Sun and Jupiter) sits in Leo at birth.",
     "For the birth chart you gave Venus the sign Leo; the engine has Cancer."),
    ("Saturn, the natal lord of your 6th and 7th, aspects your Sun and sits in your 6th.",
     "For the birth chart you gave Saturn the house 6th; the engine has 5th."),
    ("Venus sits in your 12th house at birth, in its own sign.",
     "For the birth chart you called Venus in its own sign; the engine has it in Cancer, which is none of these."),
    ("Your exalted Saturn sits in the 5th house.",
     "For the birth chart you called Saturn exalted; the engine has it in Sagittarius, which is none of these."),
])  # fmt: skip
def test_and_what_is_wrong_in_the_same_forms_is_found(says, wrong):
    assert wrong in [str(w) for w in claims.examine(says, CHART, "Lahiri", CHART.today).wrong]


# ---------- the last exam of 23 December: 59 alarms, 48 of them the check's own mistakes (ADR 0137) ----------
@pytest.mark.parametrize("says", [
    "Today it is Venus that is in Libra, the 3rd house from the ascendant, and its shift into Virgo moves it into the 2nd house.",
    "Jupiter is the lord of your 5th, 8th and 12th houses? No: in this chart Jupiter rules your 5th and 8th houses.",
    "That lookup was for 20 February 2027, so I have not checked when Mercury turns direct.",
    "The Moon is the lord of the 12th house here, which is Cancer, and it sits exalted in Taurus in the 10th house.",
    "Its second Virgo stay runs from 24 July 2028 to 26 December 2028, since Venus is the lord of the 3rd and 10th houses and sits in your 12th house.",
    "Jupiter in this chart sits in the 12th house in Cancer, exalted, so its placement in Virgo on 1 August 2028 is a different sign.",
    "As seen from the ascendant of Leo, Jupiter is in the 12th house at birth.",
    "Jupiter is in Virgo on some dates in that window.",
    "Libra is the sign where Saturn is exalted, so the placement here is not the exalted one.",
    "Exaltation for Jupiter is Cancer, and the chart places Mars in its own sign.",
    "The third and fourth lords Venus and Mars are both strong.",
    "The eclipse falls in the ninth sign from your ascendant, Aries, and in the twelfth from your Moon.",
    "The home-life reading here comes from the Taurus Moon and the 4th house (Scorpio, home and mother).",
    "At birth Rahu sat in Capricorn with the Sun, retrograde and exalted.",
    "At birth Mercury was also direct, so nothing in the natal chart makes it retrograde.",
    "Mercury is direct, so the retrograde question does not arise.",
    "Venus sits at birth in Cancer, in Pushya, a star ruled by Saturn.",
    "The passage does not name Jupiter as tenth lord for any ascendant.",
    "Jupiter's sight from Cancer falls on the 5th and 9th signs, Scorpio and Pisces.",
    "Its aspects then fall on the 5th house (Sagittarius, where Saturn sits) and the 9th (Aries, where Mars sits).",
    "Mars sat in your 9th house, Aries, 12th from the Moon, as lord of your 4th and 9th houses.",
    "Saturn is the lord of both the sixth (Capricorn) and the seventh (Aquarius) houses.",
    "Counted from Leo, the 9th house governs fortune and father.",
    "Counted from your Moon in Taurus, which is in your 10th house at birth, Cancer is the 3rd sign.",
    "Your natal Moon in Taurus sits in the 10th house, and the Sade Sati signs are the 12th, 1st and 2nd from it.",
    "You are not in Sade Sati today.",
    "Gemini is the 7th sign from Sagittarius.",
])  # fmt: skip
def test_right_sentences_of_the_last_exam_that_were_misread(says):
    assert [str(w) for w in claims.examine(says, CHART, "Lahiri", CHART.today).wrong] == []


@pytest.mark.parametrize(("says", "wrong"), [
    ("Saturn enters Aries on 3 June 2027, which is the 8th house from the ascendant and the 12th from the Moon.",
     "For the birth chart you gave the 8th house the sign Aries; the engine has Pisces."),
    ("Counted from your natal Moon in Taurus, Aries is the 9th sign.",
     "For the birth chart you gave the 9th house from the Moon the sign Aries; the engine has Capricorn."),
    ("Gemini is the 3rd sign from Sagittarius.",
     "For the birth chart you gave the 3rd sign from Sagittarius the sign Gemini; the engine has Gemini as the 7th."),
    ("The Sade Sati window you are in now is the first passage.",
     "You wrote that Sade Sati runs; for today Saturn is in the 11th from the Moon."),
    ("On 1 June 2030 you are not in Sade Sati.",
     "You wrote that Sade Sati does not run; for 1 June 2030 Saturn is in the 1st from the Moon."),
    ("Exaltation for Jupiter is Leo.", "You wrote that Jupiter is exalted in Leo; it is so in Cancer."),
    ("Aries is your 8th sign.", "For the birth chart you gave the 8th house the sign Aries; the engine has Pisces."),
])  # fmt: skip
def test_and_the_wrong_ones_in_those_forms(says, wrong):
    assert wrong in [str(w) for w in claims.examine(says, CHART, "Lahiri", CHART.today).wrong]


@pytest.mark.parametrize(("said", "rules"), [
    # on the live page, under "12 of 14 checked": Venus rules it
    ("Your Moon, the vargottama lord of this 10th house, is itself in Taurus.", False),
    ("Your Moon, the lord of this 10th house, is strong.", False),
    ("The Moon is your vargottama 10th lord.", False),
    ("Your 10th house is Taurus, and the Moon sits in it as the sign's own ruler of comfort and steadiness.", False),
    ("Your 9th house is Aries, and Mars sits in it as the sign's own ruler.", True),
    ("Your Moon, the vargottama lord of the 12th house, is in Taurus.", True),
    ("Jupiter, the exalted lord of your 5th and 8th houses, sits in the 12th.", True),
    ("Saturn, your retrograde 6th and 7th lord, sits in the 5th.", True),
])  # fmt: skip
def test_a_lord_with_adjectives_is_still_read(said: str, rules: bool):
    from astroforge_api.ai import positions, public
    from evals import CHART

    _, report = public.check(said, positions.parse(CHART.read_text()))
    assert {w.kind for w in report.wrong} == (set() if rules else {"lord"})


HOLDS = (
    "The {h} house, {s}, holds {p}.", "Your {h} house, {s}, has {p} in it.", "In your {h} house, {s}, you have {p}.",
    "Your {h} house is {s}, and {p} sits there.", "Your {h} house ({s}) contains {p}.", "Your {h} house is {s} and holds {p}.",
    "Your {h} house is {s}, where {p} sits.", "Your {h} house has {p}.",
)  # fmt: skip


@pytest.mark.parametrize("form", HOLDS)
def test_whose_position_it_is_counts_too(form):
    """ "Your 10th house, Taurus, holds Saturn" stood under a full seal: the house and its sign fit each other, and any of the nine could be named
    (ADR 0149). All of them, in all twelve houses."""
    signs = claims.SIGNS_EN
    asc = signs.index(CHART.ascendant.zodiac.sign_name)
    today = {g: (p.value) for g in claims.relations.NINE for p in claims.days.through(
        g, "sign", (CHART.today, CHART.today + claims.days.ONE_DAY), claims.ayanamsa_named("Lahiri"))}  # fmt: skip
    for planet in CHART.planets:
        born = signs.index(planet.zodiac.sign_name)
        for n in range(12):
            sign = (asc + n) % 12
            says = form.format(h=claims.nth(n + 1), s=signs[sign], p=planet.graha)
            wrong = bool(claims.examine(says, CHART, today=CHART.today).wrong)
            if sign == born:
                assert not wrong, says
                checked, stated = claims.coverage(says, CHART, today=CHART.today)
                assert checked == stated > 0, says
            elif sign != today[planet.graha]:  # without a date it may be meant of today
                assert wrong, says


@pytest.mark.parametrize(("says", "wrong"), [
    ("Rahu and Ketu sit in the 4th and 10th houses.", True), ("Rahu and Ketu sit in the 6th and 12th houses.", False),
    ("You were born with Mars in Scorpio, which gives courage.", True), ("You were born with Mars in Aries.", False),
    ("Mars was in Scorpio when you were born.", True), ("You were born when Mars was in Aries.", False),
    ("In your chart the Sun is with Mercury in Leo.", True), ("In your chart the Sun is with Venus in Cancer.", False),
    ("Your 10th house, Taurus, has Mars as its ruler.", True), ("Your 10th house, Taurus, has Venus as its ruler.", False),
    # what is no such statement, and was taken for one while this was written
    ("The 10th house, which is work, is lorded by Venus in the 12th and holds the Moon.", False),
    ("Your 12th house holds the Sun and Jupiter, and Saturn aspects your 7th.", False),
    ("The Moon is the 1st house from itself.", False),
    # how Claude answers the big button on the first page. All of it was right, and "0 of 3 checked" stood under it (ADR 0153)
    ("Your 10th house, the part of the chart about work, is Taurus, and the Moon sits in it, so your work is tied to comfort.", False),
    ("Your 10th house, the part of the chart about work, is Taurus, and Saturn sits in it, so your work is tied to comfort.", True),
    ("Your 10th house is Taurus, and the only planet in it at birth is the Moon.", False),
    ("Your 10th house is Taurus, and the only planet in it at birth is Saturn.", True),
    ("Your 10th house of career is Taurus, where the Moon sits, in her moolatrikona.", False),
    ("Your 10th house of career is Taurus, where Saturn sits, strong.", True),
    ("Saturn is at its strongest in Capricorn, its own sign.", False),  # "strongest" is not always "exalted"
    # two that a review got past the check
    ("Saturn, which governs steady discipline, sits in your 2nd house.", True),
    ("Saturn, which governs steady discipline, sits in your 5th house.", False),
    ("Rahu and Ketu sit across your 1st and 7th houses.", True), ("Rahu and Ketu sit across your 6th and 12th houses.", False),
    # "empty except for" says which planets are there, and is checked as that; it was read as "empty" and called wrong
    ("Your 10th house is empty except for the Moon.", False), ("Your 12th house is empty except for Venus.", True),
    ("Your 10th house has no planet except the Moon.", False), ("Your 11th house is empty except for Saturn.", True),
    ("Apart from the Moon, your 10th house is empty.", False), ("Apart from Venus, your 12th house is empty.", True),
    ("Your 12th house is empty except for the Sun, Jupiter, Venus and Ketu.", False),
    ("Your 12th house is empty except for Venus and the Sun.", True),
    ("Your 11th house is empty, but Jupiter aspects it.", False),  # "but" alone names no occupant
])  # fmt: skip
def test_more_ways_to_say_who_stands_where(says, wrong):
    assert bool(claims.examine(says, CHART, today=CHART.today).wrong) is wrong


@pytest.mark.parametrize(("says", "wrong"), [
    ("Your next major period is Venus.", "You wrote that Venus rules the major period that comes; it is Saturn."),
    ("Your next major period is Saturn.", ""),
])  # fmt: skip
def test_the_period_that_comes_next(says, wrong):
    found = claims.periods(says, CHART.text).wrong
    assert "".join(map(str, found)) == wrong


def test_a_position_that_nobody_is_named_for_is_not_counted_as_checked():
    """Here another graha would have passed as well."""
    says = "Your 10th house is Taurus, and Jupiter asks for patience."
    assert claims.coverage(says, CHART, today=CHART.today)[0] == 0


def test_the_simple_answer_behind_the_big_button_is_counted_as_checked():
    says = "Your 10th house, the part of the chart about work, is Taurus, and the Moon sits in it."
    assert claims.coverage(says, CHART, today=CHART.today) == (2, 2)


#: BPHS ch. 3: the Moon is exalted in the first 3 degrees of Taurus only, and the rest of the sign is her moolatrikona. The page knows the degree and
#: says so in the summary; the first answer on the live page called the Moon at 16 degrees of Taurus exalted, and "4 of 4 checked" stood under it (ADR 0157)
@pytest.mark.parametrize(("says", "wrong"), [
    ("Your 10th house is Taurus, and the Moon sits in it at birth. That placement is strong: the Moon is exalted there.", True),
    ("Your Moon sits in the 10th house, exalted.", True),
    ("The Moon is exalted in your chart.", True),
    ("The Moon is exalted in Taurus.", False),  # where she is exalted, said of no chart
    ("The Moon is in Taurus, in its moolatrikona.", False),
    ("Your Moon sits in the 10th house, in Taurus.", False),
    # with the sign it is a rule for everybody, but not when it is said of "your Moon"
    ("Your Moon is exalted in Taurus.", True),
    ("Your natal Moon is exalted in Taurus.", True),
    ("Your Moon sits in the 10th house, exalted in Taurus.", True),
    ("Your Jupiter is exalted in Cancer.", False),
    ("The Moon is exalted in the first 3 degrees of Taurus.", False),
    ("Mercury is exalted in the first 15 degrees of Virgo.", False),
    ("The Moon is exalted in the first 3 degrees of Leo.", True),
])  # fmt: skip
def test_the_moon_past_three_degrees_of_taurus_is_not_exalted(says, wrong):
    assert bool(claims.examine(says, CHART, today=CHART.today).wrong) is wrong


def test_the_summary_keeps_the_pages_word_for_each_planet():
    assert {p.graha: p.dignity for p in CHART.planets}["Moon"] == "Moolatrikona"


# ---------- "in its own sign" says where a planet stands now, and "shares the house with" where the other one does (ADR 0168) ----------
_OWN = {"Sun": ("Leo",), "Moon": ("Cancer",), "Mars": ("Aries", "Scorpio"), "Mercury": ("Gemini", "Virgo"), "Jupiter": ("Sagittarius", "Pisces"),
        "Venus": ("Taurus", "Libra"), "Saturn": ("Capricorn", "Aquarius")}  # fmt: skip
_STANDS = {p.graha: p.zodiac.sign_name for p in CHART.planets}


@pytest.mark.parametrize(("graha", "sign"), [(g, s) for g, signs in _OWN.items() for s in signs])
def test_a_planet_in_its_own_sign_is_held_against_where_it_stands(graha, sign):
    """Whether Scorpio belongs to Mars was all that was looked at, and the seal said "1 of 1 checked" of a Mars in Aries."""
    for says in (
        f"{graha} is in its own sign, {sign}.",
        f"{graha} sits in its own sign of {sign}, which gives courage.",
    ):
        # Venus stands in Cancer at birth, and in Libra on the day of this summary: that sentence may be meant of today
        so = _STANDS[graha] == sign or (graha, sign) == ("Venus", "Libra")
        assert bool(claims.examine(says, CHART, today=CHART.today).wrong) is not so, says
        checked, _ = claims.coverage(says, CHART, today=CHART.today)
        assert checked == 0 or (graha, sign) != ("Venus", "Libra")
    checked, _ = claims.coverage(f"{graha} is strong in its own sign, {sign}.", CHART, today=CHART.today)
    # it may be meant as a rule, and a rule vouches for a place only if the planet stands there
    assert checked == (_STANDS[graha] == sign)


@pytest.mark.parametrize(("says", "wrong"), [
    ("The Moon in Taurus shares the tenth house with Mars.", True),
    ("The Moon shares your 10th house with Mars.", True),
    ("Venus shares the 12th house with the Sun, Saturn and Ketu.", True),
    ("Venus shares the 12th house with the Sun, Jupiter and Ketu.", False),
    ("Venus in Cancer shares the twelfth house with the Sun and Jupiter.", False),
    ("The Moon, together with Mars, sits in your 10th house.", True),
    ("The Moon, joined by Mars, sits in your 10th house.", True),
    ("The Sun, together with Venus, sits in your 12th house.", False),
    # rules, and not where a planet of this chart stands
    ("When Mars is in its own sign, Scorpio, it gives courage.", False),
    ("Mars is strong in its own signs, Aries and Scorpio.", False),
    ("Traditionally, Venus is at home in its own sign, Libra.", False),
    ("Venus is strong when it is in its own sign, Libra.", False),
    ("Saturn is at its strongest in Capricorn, its own sign.", False),
    ("Mars is the lord of the 9th house and sits in its own sign Aries in the 9th.", False),
    ("The Sun is exalted in Aries.", False),
])  # fmt: skip
def test_who_shares_a_house_is_looked_up_for_each_of_them(says, wrong):
    assert bool(claims.examine(says, CHART, today=CHART.today).wrong) is wrong


# ---------- the chara karakas (ADR 0167) ----------
_KARAKAS = positions.parse((Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()).karakas
_SEVEN = (("Atmakaraka", "Sun"), ("Amatyakaraka", "Mars"), ("Bhratrikaraka", "Saturn"), ("Matri-Putrakaraka", "Mercury"),
          ("Pitrikaraka", "Moon"), ("Gnatikaraka", "Venus"), ("Darakaraka", "Jupiter"))  # fmt: skip


@pytest.mark.parametrize(("text", "checked", "wrong"), [
    ("Your Atmakaraka is the Sun, the planet of the soul.", 1, 0),
    ("Your Atmakaraka is Saturn.", 1, 1),
    ("The Sun is your Atmakaraka.", 1, 0),
    ("Saturn, your Atmakaraka, sits in the 5th house.", 1, 1),
    ("Venus as your Darakaraka points to a gentle partner.", 1, 1),
    ("Your Atma Karaka is Mars.", 1, 1),
    ("- Darakaraka: Jupiter", 1, 0),
    ("Your Amatyakaraka (Mars) shapes your career.", 1, 0),
    ("Rahu is your Pitrikaraka, counted from the end of its sign.", 1, 0),
    ("Your Gnatikaraka is Venus and your Darakaraka is Jupiter.", 2, 0),
    # as Claude writes it: in bold, with a word in between, with "both"
    ("Your **Atmakaraka** is the **Sun**.", 1, 0),
    ("Your **Atmakaraka** is **Saturn**.", 1, 1),
    ("**Atmakaraka:** Saturn", 1, 1),
    ("Your Atmakaraka, the planet of the soul, is Saturn.", 1, 1),
    ("Your Atmakaraka (soul significator) is Saturn.", 1, 1),
    ("Saturn is both your Atmakaraka and the lord of your 6th house.", 1, 1),
    ("Your Atmakaraka, unlike Mars, is the Sun.", 0, 0),
    # not about this chart, or not a claim
    ("Jupiter is the putrakaraka by nature, the significator of children.", 0, 0),
    ("Jupiter is the natural putrakaraka.", 0, 0),
    ("The Atmakaraka is the planet with the highest degree in its sign.", 0, 0),
    ("In the seven-karaka scheme, the Atmakaraka would be Mars.", 0, 0),
    ("If Saturn were your Atmakaraka, the story would differ.", 0, 0),
    ("Saturn is not your Atmakaraka.", 0, 0),
    ("Is Saturn your Atmakaraka?", 0, 0),
    # other ways to say it (ADR 0183)
    ("Your Atmakaraka Saturn sits in the 5th house.", 1, 1),
    ("The Atmakaraka in your chart is Saturn.", 1, 1),
    ("The Atmakaraka of your birth chart is the Sun.", 1, 0),
    ("Your chart's Atmakaraka is Saturn.", 1, 1),
    ("Your Atmakaraka turns out to be the Sun.", 1, 0),
    ("With Saturn as Atmakaraka, patience matters.", 1, 1),
    ("Saturn holds the role of Atmakaraka.", 1, 1),
    ("Jupiter as putrakaraka speaks of children.", 0, 0),  # by nature, in every chart
    ("The putrakaraka Jupiter sits in the 12th house.", 0, 0),
])  # fmt: skip
def test_what_an_answer_says_of_the_karakas_is_held_against_the_summary(text, checked, wrong):
    report = claims.karakas(text, _KARAKAS)
    assert (report.checked, len(report.wrong)) == (checked, wrong)


def test_with_seven_the_matrikaraka_is_the_putrakaraka_too_and_rahu_is_none():
    assert claims.karakas("Your Putrakaraka is Mercury.", _SEVEN).wrong == []
    assert [str(w) for w in claims.karakas("Rahu is your Atmakaraka.", _SEVEN).wrong] == [
        "You wrote that Rahu is the Atmakaraka; in this chart it is the Sun."
    ]


def test_a_summary_without_karakas_leaves_them_unchecked():
    assert claims.karakas("Your Atmakaraka is Saturn.", ()).checked == 0


# ---------- two sentences of 29 December 2026 that the check let through (ADR 0172) ----------
SINCE_BIRTH = [
    # Claude's own words: Jupiter was in Cancer at birth, in 1990, and is there again
    "Jupiter is in Cancer today, in the 12th house, the 3rd from the Moon. At birth it was also in Cancer, in the 12th house, the 3rd from the "
    "Moon, so it has not changed sign since you were born.",
    "Rahu is retrograde and has been in this sign since birth.",
    "Jupiter hasn't changed signs since your birth.",
    "Jupiter has never left Cancer since you were born.",
    "Your Jupiter has stayed in the same sign since you were born.",
]


@pytest.mark.parametrize("text", SINCE_BIRTH)
def test_no_planet_has_stayed_in_its_sign_since_birth(text):
    wrong = claims.examine(text, CHART, today=CHART.today).wrong
    assert [w.kind for w in wrong] == ["relation"] and "since" in str(wrong[0])


@pytest.mark.parametrize("text", [
    "Jupiter has changed sign many times since you were born.",
    "Jupiter is back in the sign it was in when you were born.",
    "That does not mean that Jupiter has not changed sign since you were born.",
    "Saturn has been in Pisces since 29 March 2025.",
    "Your ascendant has not changed since you were born.",
    "Jupiter has not been in Leo since 2016.",
])  # fmt: skip
def test_what_is_said_of_the_time_since_birth_and_true_passes(text):
    assert not [w for w in claims.examine(text, CHART, today=CHART.today).wrong if w.kind == "relation"]


def test_a_newborns_planets_may_not_have_moved():
    """The chart doesn't say when somebody was born. Where nothing proves that a planet has left its sign, nothing is called wrong."""
    signs = {"Jupiter": "Cancer", "Saturn": "Pisces", "Rahu": "Aquarius", "Ketu": "Leo"}
    text = (HERE / "fixtures" / "ask_context_positions.txt").read_text()
    baby = copy.deepcopy(CHART)
    now = dataclasses.replace(baby, planets=tuple(
        dataclasses.replace(p, zodiac=dataclasses.replace(p.zodiac, sign_name=signs[p.graha])) if p.graha in signs else p for p in baby.planets
    ))  # fmt: skip
    assert "Jupiter: Cancer" in text
    said = "Jupiter has not changed sign since you were born."
    assert not claims.examine(said, now, today=CHART.today).wrong
    assert claims.examine(said, CHART, today=CHART.today).wrong


@pytest.mark.parametrize(("text", "has"), [
    ("The Sun, Jupiter, Venus and Ketu all occupy your 12th house, which is also the house of your 7th-from-Moon partnership picture.", "4th"),
    ("That is your 10th house, which is also the 7th from the Moon.", "4th"),
    ("The 7th house from the Moon is your 12th house.", "4th"),
    ("Your 12th house from the ascendant, which is the 4th house from your Moon, is busy.", "1st"),
])  # fmt: skip
def test_a_house_counted_both_ways_is_held_against_the_chart(text, has):
    wrong = claims.examine(text, CHART, today=CHART.today).wrong
    assert [w.engine for w in wrong] == [has], [str(w) for w in wrong]


@pytest.mark.parametrize("text", [
    "Your 12th house, which is also the 3rd from the Moon, is busy.",
    "The 7th from the Moon is your 4th house.",
    "Your 4th house, which is also the house of your 7th-from-Moon partnership picture, is empty.",
    "Your 12th house is not the 7th from the Moon.",
])  # fmt: skip
def test_a_house_counted_both_ways_rightly_passes(text):
    assert claims.examine(text, CHART, today=CHART.today).wrong == []


@pytest.mark.parametrize(("says", "wrong"), [
    # Claude's own words of 29 December 2026: Mercury's was running (ADR 0174)
    ("Jupiter is your running major period now, so the spouse theme is active. The Mercury sub-period follows, then Ketu and Venus.", True),
    ("Mercury, the first house's occupant, is the next sub-period to watch.", True),
    ("The Mercury sub-period is the next one on the list.", True), ("Upcoming sub-periods are Mercury, Ketu and Venus.", True),
    ("Your next sub-period is Venus.", True),
    ("Your next sub-period is Ketu, and Venus follows.", False), ("The Ketu sub-period follows, then Venus.", False),
    ("After Ketu, the Venus sub-period follows.", False), ("The Mercury sub-period is running now, and Ketu's follows.", False),
    ("The next sub-periods are Ketu and then Venus.", False), ("Saturn is the next major period.", False),
])  # fmt: skip
def test_the_sub_period_that_runs_is_not_the_one_that_comes(says, wrong):
    text = (HERE / "fixtures" / "ask_context_positions.txt").read_text()
    found = claims.periods(says, text).wrong
    assert bool(found) is wrong, [str(w) for w in found]
    assert all(str(w).endswith("it is Ketu.") for w in found)


# ---------- the sub-period that comes, said in other ways (ADR 0183) ----------
@pytest.mark.parametrize(("text", "wrong"), [
    ("Next comes the Mercury sub-period.", True),
    ("Then comes the Mercury sub-period, a time for study.", True),
    ("After this comes the Mercury sub-period.", True),
    ("Mercury's sub-period starts next.", True),
    ("Mercury, the next sub-period, is the lord of houses 2 and 11.", True),  # Claude's, and Mercury's was running
    ("The next sub-period, Mercury, brings study.", True),
    ("Next comes the Ketu sub-period, then Venus and the Sun.", False),
    ("Ketu, the next sub-period, is in house 12 with Venus and Jupiter.", False),
    ("The next sub-period, Ketu, turns inward.", False),
    ("The Mercury sub-period is running now, and Ketu's comes after it.", False),
])  # fmt: skip
def test_the_running_sub_period_is_not_the_one_that_comes_however_it_is_said(text, wrong):
    summary = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()  # Jupiter / Mercury
    assert bool(claims.periods(text, summary).wrong) is wrong


# ---------- any other planet than the one whose sub-period comes (ADR 0187) ----------
@pytest.mark.parametrize(("text", "wrong"), [
    ("After this comes the Mars sub-period.", True),
    ("Then comes the Venus sub-period, a time for love.", True),
    ("The Saturn sub-period follows.", True),
    ("Mars, the next sub-period, is busy.", True),
    ("The Venus sub-period that follows is the window for marriage.", True),  # Claude's, of 29 December 2026
    ("Your Mercury sub-period runs now. Venus, the lord of your 10th house, is due next.", True),  # Claude's too
    ("Ketu sits in your 12th house.\n\nThen comes the Venus sub-period.", True),
    ("Then comes the Venus antardasha.", True),
    ("You're in the Jupiter major period, and the Venus sub-period comes next.", True),
    ("Ketu follows. After that comes the Venus sub-period.", False),
    ("The Ketu sub-period runs until spring. After that comes the Venus sub-period.", False),
    ("The Venus sub-period follows the Ketu sub-period.", False),
    ("The Venus sub-period that follows (Mercury, Ketu, Venus and the Sun are the upcoming ones) is warm.", False),
    ("Then comes the Ketu sub-period.", False),
    # of the sky, and not of a period
    ("Jupiter is due next in Leo.", False),
    ("Saturn leaves Pisces in 2027, and Mars is coming up next to your Moon.", False),
    # a later major period begins with its own lord's sub-period
    ("In the Saturn major period, first comes a quiet stretch. Then comes the Saturn sub-period.", False),
    ("Your Saturn major period starts later, and its Saturn sub-period comes next after the change.", False),
])  # fmt: skip
def test_no_other_planet_is_called_the_sub_period_that_comes(text, wrong):
    summary = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()  # Mercury runs, Ketu comes
    assert bool(claims.periods(text, summary).wrong) is wrong


# ---------- lords, karakas and periods in still other words, by all three readers at once. Not noticed, and known: "Venus joins Mars" ----------
def _wrong_by_any(text: str) -> list[str]:
    summary = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()
    chart = positions.parse(summary)
    named = summary.split("Rahu counted from the end of its sign): ")[1].split(".")[0].split(", ")
    given = [(k.split()[0], k.split()[1]) for k in named]
    reports = (
        claims.examine(text, chart, today=chart.today),
        claims.karakas(text, given),
        claims.periods(text, summary),
    )
    return [str(w) for r in reports for w in r.wrong]


@pytest.mark.parametrize(
    "text",
    [
        "The 7th lord is in the 7th house.",
        "Your 9th lord sits in the 10th.",
        "The ruler of the 12th house stands in the 2nd house.",
        "Your 1st lord lies in your 1st house.",
        "The lord of your 5th is now in the 3rd house.",
        "Your Darakaraka Venus speaks of the partner.",
        "With the Moon as Amatyakaraka, feelings guide the work.",
        "Mars holds the place of Atmakaraka.",
        "The next sub-period, Mercury, brings talk.",
        "Saturn is conjunct the Moon.",
        "Mercury, your 2nd lord, stands together with Saturn.",
        "Rahu and Ketu are conjunct.",
    ],
)
def test_a_false_lord_karaka_or_period_is_noticed(text):
    assert _wrong_by_any(text)


@pytest.mark.parametrize(
    "text",
    [
        "The 7th lord is in the 5th house.",
        "Your 9th lord sits in the 9th, its own house.",
        "The ruler of the 12th house stands in the 10th house.",
        "The lord of the 10th from the Moon is in the 3rd from itself.",
        "If the 7th lord were in the 7th house, marriage would come early.",
        "A 10th lord in the 10th house is praised in the texts.",
        "In the navamsa your 10th lord sits in the 4th house.",
        "Your Darakaraka Jupiter speaks of the partner.",
        "With Mars as Amatyakaraka, the work is active.",
        "Jupiter as putrakaraka speaks of children.",
        "The Sun holds the role of Atmakaraka.",
        "The next sub-period, Ketu, turns inward.",
        "After this comes the Ketu sub-period.",
        "Ketu's sub-period starts next, then Venus.",
        "Venus is joined by Jupiter, the Sun and Ketu.",
        "The Moon stands alone in your 10th house.",
        "Mercury and the 2nd lord are one and the same.",
        "Is your 10th lord in the 10th house? No, it is in the 12th.",
        "Your 10th lord is not in the 10th house.",
        "Mars and Saturn work together in your chart.",
        "The Moon and Venus together make a gentle pair.",
        "Jupiter joined Venus in your birth chart.",
    ],
)
def test_a_true_one_or_one_of_something_else_is_left_alone(text):
    assert _wrong_by_any(text) == []


# ---------- short forms (ADR 0186) ----------
@pytest.mark.parametrize(
    "text",
    [
        # as an outside check wrote them: the long form was noticed, the short one wasn't
        "Your ascendant's Virgo.",
        "Your Sun's exalted.",
        "Mercury's combust.",
        "Your 10th lord's in the 9th house.",
        "You're in your Venus major period.",
        "You\u2019re in your Venus major period.",
        # and these in neither form
        "You are a Virgo rising.",
        "You're a Virgo rising.",
        "Your nakshatra is Ashwini.",
        "Your nakshatra's Ashwini.",
        "Your Venus mahadasha is running now.",
        "Your Venus mahadasha's running now.",
        # our own
        "Your ascendant\u2019s Virgo, so details matter to you.",
        "Your rising sign's Pisces.",
        "Your Saturn's exalted, and it shows.",
        "In your chart Venus's debilitated.",
        "Your Moon's in Gemini at birth.",
        "Your 7th lord's in your 7th house.",
        "As a Libra rising, you weigh both sides.",
        "You are now in the Saturn mahadasha.",
        "You're currently in your Ketu antardasha.",
        "The Moon bhukti is running now.",
        "Your Atmakaraka's Saturn.",
        "You were born under the nakshatra Ashwini.",
        "Your chart runs under a Saturn major period with a Rahu sub-period.",
        "Your chart is running a Venus mahadasha this year.",
        # a second set, written after the rules and before it was tried: all noticed at the first try
        "Your ascendant's Scorpio, and that colours everything.",
        "In your birth chart the Moon's debilitated.",
        "Your Mercury's exalted.",
        "You're a Gemini rising with a busy mind.",
        "Your 2nd lord's in the 10th house.",
        "You're in your Rahu mahadasha.",
        "Your antardasha is Saturn right now.",
        "Your nakshatra is Bharani, ruled by Venus.",
        "You were born under Chitra.",
        "The current mahadasha's Venus.",
        "Your lagna's Capricorn.",
        "Your Jupiter's combust.",
        "Your Darakaraka's Venus.",
        "You're running a Moon bhukti now.",
        "The Moon's exalted, and it's at home in Taurus.",  # past the degrees of its exaltation: Moolatrikona
    ],
)
def test_a_false_statement_in_a_short_form_is_noticed(text):
    assert _wrong_by_any(text), text


@pytest.mark.parametrize(
    "text",
    [
        # 's is mostly a possessive
        "Saturn's retrograde station asks for patience.",
        "The Sun's exalted position is Aries.",
        "Mars's own sign is Aries.",
        "Venus's debilitated state belongs to Virgo.",
        "Mercury's combust days are few each year.",
        "Your ascendant's Virgo decanate is a matter of another school.",
        "Your ascendant's lord is the Sun.",
        "Your 10th lord's 9th house stay in the navamsa is another matter.",
        "During Mercury's retrograde, read contracts twice.",
        "Mercury's retrograde in November slows letters.",
        "The Sun's exalted, almost royal degree is the 10th of Aries.",
        "Few places are as strong as the Sun's in Aries.",
        # true ones
        "Your ascendant's Leo.",
        "Your Jupiter's exalted.",
        "Your 10th lord's in the 12th house.",
        "Saturn's retrograde, so its lessons turn inward.",
        "You're in your Jupiter major period.",
        "You are a Leo rising.",
        "As a Leo rising, you like to be seen.",
        "Your nakshatra is Rohini.",
        "Your Jupiter mahadasha is running now.",
        "You're in your Mercury antardasha.",
        "Your Atmakaraka's the Sun.",
        # said of somebody else, in general, or not said
        "If you are a Virgo rising, Mercury rules your chart.",
        "You asked whether you are a Virgo rising: you are not.",
        "You are not a Virgo rising.",
        "A Virgo rising is said to love order.",
        "Your ascendant is in Leo, and your nakshatra is Magha.",
        "A Venus mahadasha runs for 20 years.",
        "The Venus mahadasha is over.",
        "You're not in your Venus major period.",
        "You are never in a Venus mahadasha before the Ketu mahadasha ends.",
        "Your Saturn mahadasha comes next.",
        "Your lagna's Leo, so the Sun leads.",
        "Venus's exalted sign is Pisces.",
        "Jupiter's exalted place shows in how you teach.",
        "You were born under Rohini.",
        "You're in your Jupiter mahadasha, with Mercury as its sub-period.",
        "Your 10th lord's in your 12th house.",
        "Mars's retrograde months ask for patience.",
        "A Rahu mahadasha runs 18 years.",
        "You're not a Virgo rising.",
        "Your antardasha is Mercury right now.",
        "Your Darakaraka's Jupiter.",
        "Your nakshatra's lord is the Moon.",
        "The Sun's retrograde? No, the Sun never is.",
    ],
)
def test_a_possessive_a_true_short_form_and_a_general_word_are_left_alone(text):
    assert _wrong_by_any(text) == [], text


@pytest.mark.parametrize("nobody", ["nobody in the seventh itself", "no one in the 7th", "no graha in the seventh", "none in the 7th", "no other planet in the seventh", "nothing in the seventh"])  # fmt: skip
def test_a_house_said_to_be_empty_is_not_where_the_planet_is(nobody):
    """ "Its lord Saturn in your tenth house, with nobody in the fifth itself" was read as Saturn in the fifth, twice, and a right answer to "our last
    child leaves home" was withheld (the exam of 30 December 2026, after ADR 0190)."""
    chart, right = CHART, CHART.planet("Venus").house
    assert 7 not in {right, *(p.house for p in chart.planets)}
    said = f"Its lord Venus sits in your {claims.nth(right)} house at birth, with {nobody}."
    assert claims.examine(said, chart, chart.ayanamsa_name, chart.today).wrong == []
    # and a planet that is said to be where it isn't is noticed as before
    wrong = said.replace(claims.nth(right), claims.nth(right % 12 + 1))
    assert claims.examine(wrong, chart, chart.ayanamsa_name, chart.today).wrong


@pytest.mark.parametrize("said", [
    "Your ascendant is Leo, with {star} as the birth star.",
    "Your ascendant is Leo, with {star} as the birth star, not Sagittarius.",
    "The rising sign is Leo, with {star} as your birth star, and Mars in the 9th.",
    "{star} is your birth star.",
    "Your birth star {star} belongs to the Moon.",
    "The Moon stands in Taurus, in the birth star {star}.",
])  # fmt: skip
def test_the_birth_star_is_the_moons_and_not_the_ascendants(said):
    """ "With Mula as the birth star": it was the ascendant's, three times in the two exams of 30 December 2026."""
    moons = CHART.planet("Moon").nakshatra.name
    other = "Mula"
    assert moons != other
    assert claims.examine(said.format(star=moons), CHART, today=CHART.today).wrong == []
    [wrong] = claims.examine(said.format(star=other), CHART, today=CHART.today).wrong
    assert (wrong.graha, wrong.kind, wrong.said, wrong.engine) == ("Moon", "star", other, moons)


@pytest.mark.parametrize("said", [
    "Mula is not your birth star.", "Mula isn't your birth star.", "Were Mula your birth star, the first period would be Ketu's.", "Your brother has Mula as his birth star.",
    "Is Mula your birth star?", "Jupiter sits in the 12th house, with Pushya as its birth star.", "Leo was rising, with Mula as the birth star of the ascendant.",
])  # fmt: skip
def test_a_birth_star_that_is_denied_or_somebody_elses_is_left_alone(said):
    assert claims.examine(said, CHART, today=CHART.today).wrong == []


@pytest.mark.parametrize(("text", "flagged"), [
    # Claude's, on 31 December: Saturn enters Taurus on 8 August 2029, is back in Aries on 5 October, and stays there until April (ADR 0210)
    ("Saturn moved on to Pisces in October 2027 and enters Taurus on 8 August 2029, so on 1 November 2029 it is in Taurus, your 8th house.", True),
    ("Saturn last entered Aries on 23 February 2028 and moved on into Taurus on 8 August 2029, so by 1 November 2029 he is in Taurus, not Aries.", True),
    ("Saturn enters Taurus on 8 August 2029, so on 1 September 2029 it is in Taurus.", False),
    ("Saturn enters Taurus on 8 August 2029 and goes back on 5 October 2029, so on 1 November 2029 it is still in Aries.", False),
    ("Saturn enters Taurus on 8 August 2029, and on 5 October 2029 it is in Taurus until 11:23 UTC.", False),
])  # fmt: skip
def test_a_sign_named_for_one_day_is_held_against_that_day(text, flagged):
    wrong = [w for w in claims.examine(text, CHART, CHART.ayanamsa_name, CHART.today).wrong if w.kind == "sign"]
    assert bool(wrong) is flagged


@pytest.mark.parametrize(("text", "flagged"), [
    ("The Rahu major period was running when you were born, because Rahu rules your birth star, Ardra.", True),  # the birth star is Rohini here
    ("Rahu rules Ardra, Swati and Shatabhisha.", False),
    ("The Moon major period ran at birth, because the Moon rules your birth star, Rohini.", False),
    ("The period of Mars comes from the star: Mars rules Chitra.", False),
    ("Mars rules the star Rohini.", True),
    ("Saturn is the lord of the star Pushya, and Jupiter stood in Pushya when you were born.", False),
    ("Saturn stood in Pushya when you were born.", True),
])  # fmt: skip
def test_who_rules_a_star_does_not_stand_in_it(text, flagged):
    wrong = claims.examine(text, CHART, CHART.ayanamsa_name, CHART.today).wrong
    assert bool(wrong) is flagged, [str(w) for w in wrong]


@pytest.mark.parametrize(("text", "foreign"), [
    ("Mars's major period ran at birth, since Mars rules Chitra, your Moon's birth star. Mars itself sits in Pushya. Its sub-period isn't known here.", False),
    ("Aapki kundli mein Jupiter direct hai, retrograde nahi. Isliye woh Leo mein, 11th house mein, 3rd from the Moon, direct position mein hai.", True),
    ("Rumah ke-10 Anda (Taurus) dikuasai Venus. Saat ini Venus berada di Libra, rumah ke-3, dan pindah ke Scorpio pada 1 Januari.", True),
    ("Il Sole nel tuo tema sta nella 3a casa, nel Leone, con la sua stella Purva Phalguni: questa posizione riguarda la nascita.", True),
])  # fmt: skip
def test_a_short_answer_in_english_is_english(text, foreign):
    assert claims.unreadable(text) is foreign


@pytest.mark.parametrize(("text", "flagged"), [
    ("In 2034 you are in the Saturn major period. It runs from about April 2031.", False),  # right, and withheld: it was taken for now
    ("You are in the Saturn major period.", True),
    ("In 2026 you are in the Saturn major period.", True),  # the year that it is
    ("The Saturn major period is running now, until 2031.", True),
])  # fmt: skip
def test_a_period_in_another_year_is_not_the_one_that_runs(text, flagged):
    assert bool(claims.periods(text, CHART.text).wrong) is flagged
