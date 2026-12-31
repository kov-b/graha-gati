"""What an answer says beside the positions: aspects, empty houses, combust, debilitated (ADR 0140).

The example chart: Leo rising, the Moon in Taurus (10). Saturn in Sagittarius (5), Rahu in Capricorn (6), Mars in Aries (9), the Sun, Jupiter,
Venus and Ketu in Cancer (12), Mercury in Leo (1). Today is 30 October 2026: Saturn in Pisces (8), Jupiter in Cancer (12).

Every sentence here is Claude's, from an exam, or one with a single word of it changed. What is right was counted by hand from the signs."""

from __future__ import annotations

from pathlib import Path

import pytest

from astroforge_api.ai import claims, positions, relations
from astrology_core.constants import SIGNS_EN

CHART = positions.parse((Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text())


#: the same, with Jupiter and Venus as close to the Sun as the sentences below say; in the example chart nobody is combust
CLOSE = positions.parse(
    CHART.text.replace("Exalted, direct\n Venus", "Exalted, direct, COMBUST\n Venus").replace(
        "Enemy's sign, direct\n Saturn", "Enemy's sign, direct, COMBUST\n Saturn"
    )
)


def wrong(text: str, chart: positions.PublicChart = CHART) -> list[str]:
    return [str(w) for w in claims.examine(text, chart, chart.ayanamsa_name, chart.today).wrong if w.kind == "relation"]


def test_who_looks_where_is_what_the_charts_own_list_says():
    """The list in the chart summary comes from the engine and from none of this."""
    listed = next(line for line in CHART.text.splitlines() if line.startswith("ASPECTS")).split("): ", 1)[1]
    signs = {p.graha: SIGNS_EN.index(p.zodiac.sign_name) for p in CHART.planets}
    theirs = {
        (x.split("->")[0].strip(), seen)
        for x in listed.split(";")
        for seen in x.split("->")[1].split(" (")[0].split("+")
    }
    ours = {(a, b) for a in signs for b in signs if a != b and signs[b] in relations.seen_by(a, signs[a])}
    assert ours == theirs


@pytest.mark.parametrize("text", [
    "Rahu sits in your 6th house, aspecting Saturn in Sagittarius.",  # a test had this as right
    "Saturn, the natal lord of your 6th and 7th, aspects your Sun and sits in your 5th.",  # and this
    "Your natal Saturn is in Sagittarius, your fifth house, where it is retrograde and aspects your sixth house.",
    "Since Jupiter also aspects the 6th and 7th, this passage touches your partnership.",
    "The 9th house is Aries, with Saturn in the 5th house aspecting it.",
    "Jupiter aspects its own 5th and 9th signs, and from Leo it sees Scorpio, so the 4th is activated.",
    "Jupiter is in Virgo on 1 June 2029. Its aspects from Virgo fall on the 10th and 12th signs from it.",
    "Saturn in Aries from 2027 aspects your 12th and 3rd houses.",
    "Rahu and Ketu's 7th-sign aspects land on the 1st, 6th and 12th houses.",
    "Saturn's aspect from Pisces reaches the 12th house.",
    "The Moon in the tenth house is aspected by Saturn.",
    "The Sun in the 12th house, shared with Venus, is combust.",
    "Its lord the Sun sits in the twelfth house in Cancer, combust and close to Venus.",
    "The Sun is exalted in Aries, and Capricorn is its debilitation sign.",
    "The fifth house is empty of planets in the sign of Sagittarius.",
    "Your 12th house holds no planet.",
    "No planet sits in your 9th house.",
    "Counted from the Moon, the eighth house is Sagittarius, which is also empty.",
    "For your chart the 7th house is Aquarius, and it is the house that Saturn rules and occupies in your birth chart.",
    "Your career rests on Taurus, which is empty of planets.",
    "The window has Saturn in the 8th house, with Jupiter in the 12th house aspecting the 10th house.",
    "Jupiter aspects your 5th and 10th from its own place, so from Leo it reaches Sagittarius.",
    # from the last exam: who aspects, and what, is to be read from the words right beside the verb
    "No, your seventh house is not empty in this chart.",
    "Your 1st house is Leo, ruled by the Sun, which sits in house 12 with Venus and is combust.",
    "The 3rd house itself has no occupants, so it rests on Venus and on Jupiter, who is exalted in Cancer in the 12th and aspects your 3rd house.",
    "Your running Jupiter major period makes Jupiter and Saturn active now, and Venus sits in your twelfth house, in Cancer, and aspects your twelfth house by Ketu.",
    "Your 7th house is Aquarius, and it holds nobody, with its lord Saturn placed in the 5th house of Sagittarius, aspected by Mars and Rahu.",
    "Venus is running now; Ketu aspects your seventh, ninth and eleventh houses from the sign it holds.",
    "Saturn, Rahu and Mars's aspects also reach into the tenth, so it is not only occupied but watched.",
])  # fmt: skip
def test_what_is_not_so_is_noticed(text):
    assert len(wrong(text)) >= 1, claims.plain(text)


@pytest.mark.parametrize("text", [
    "Mars, which rules your 4th and 9th houses, aspects the 12th house, and Rahu aspects the same group of planets.",
    "Saturn aspects the 3rd and 10th from itself.",
    "Saturn sits in house 5 from the ascendant and aspects the 3rd, 10th and its own 7th.",
    "Mars also aspects the 4th and 8th by its special aspects.",
    "From Cancer, Mars aspects Libra, Capricorn and Aquarius, which are your 3rd, 6th and 7th houses.",
    "Saturn, which sits in the 5th house and aspects the 6th and 7th lords' houses, shapes how responsibility is carried.",
    "Saturn is also aspecting your 3rd house from there.",
    "Read as a transit of the self, Jupiter here also aspects your 5th, 7th and 9th houses.",
    "Venus is aspected by Mars, which sees the 12th, and by Rahu across from Capricorn.",
    "The Moon is aspected by Rahu, and the 1st lord Mercury is in Leo.",
    "Rahu sits in your 6th house, aspecting the Moon.",
    "Rahu aspects your 10th, 12th and 2nd houses.",
    "Today Saturn, in Pisces, aspects your 10th, 2nd and 5th houses.",
    "The Moon is not aspected by Saturn.",
    "If Saturn aspects your 9th house, work slows.",
    "The glossary says a house is activated when Jupiter aspects it by rashi drishti.",
    "Jupiter, Venus and Ketu are close to the Sun, and Venus is combust.",
    "Venus is combust by the Sun.",
    "The Sun is debilitated in Libra; Libra is its debilitation sign.",
    "Aries is the Sun's exaltation sign.",
    "The 7th house, Aquarius, is empty at birth.",
    "Your 2nd house is empty, and its lord Mercury sits in the 1st.",
    "The 5th house is not empty: Saturn sits there.",
    "The 7th house is empty, and the 5th house holds Saturn.",
    "Your 5th house is Sagittarius, the house that Saturn occupies.",
    # from the year ahead, where half the first alarms were false: nobody had read them there
    "Your partnership rests on the 7th house, lorded by Saturn, which sits in your 5th house of romance and creative play, and the house itself is empty.",
    "Your career rests on the 10th house of Taurus, which is empty of its own lord but holds the Moon, and on Venus.",
    "Your 9th house is Aries, which is empty of the owner's own planets except Mars.",
    "Jupiter, your natural teacher, is in Cancer with Venus and the Sun, and is combust.",
    "Your third house is Libra, lorded by Venus, which sits in your twelfth house with the Sun, combust.",
    "The transit window today has Saturn in the 8th house Pisces, activating the 7th house, with Jupiter in the 12th house aspecting the 5th and 9th.",
    "Jupiter aspects your 5th and 9th from its own place, so from Leo it reaches Sagittarius and Aries.",
    "Saturn, which aspects your 10th house in the tradition's reading of the 3rd and 10th, is in Sagittarius at birth and in Pisces today.",
    "In this passage Saturn aspects your 10th and 2nd houses.",
    "Jupiter shares the 12th house with the Sun, Venus and Ketu, and Mars aspects that group from Aries, with Rahu aspecting it from Capricorn.",
    "Your 1st house is Leo, ruled by the Sun, which sits in the 12th with Venus, and Venus is combust.",
    "Your tenth house is not empty: the Moon stands there.",
    "The 2nd house has no occupants, so it rests on Mercury, and Saturn, who sits in the 5th house in Sagittarius, aspects it.",
    "Rahu and Mars's aspects both fall on the 12th house.",
])  # fmt: skip
def test_what_is_so_or_can_be_read_so_passes(text):
    assert wrong(text, CLOSE) == []


@pytest.mark.parametrize("text", [
    "Saturn is direct on 5 May 2030. It is in Taurus on that date, having turned direct long before.",
    "On 1 September 2027 Saturn is in Aries. Today it is in Pisces. It is retrograde on that date.",
])  # fmt: skip
def test_that_date_is_the_one_before_and_not_today(text):
    assert claims.examine(text, CHART, CHART.ayanamsa_name, CHART.today).wrong == []


def test_on_the_day_you_asked_about_is_not_held_against_today():
    """Mars is in Cancer today. On 1 September 2027 it is in Libra."""
    text = (
        "On 1 September 2027 Saturn is in Aries. Mars, lord of your 4th house, is in Cancer on the day you asked about."
    )
    assert "For 1 September 2027 you gave Mars the sign Cancer; the engine has Libra." in [
        str(w) for w in claims.examine(text, CHART, CHART.ayanamsa_name, CHART.today).wrong
    ]


@pytest.mark.parametrize(
    "piece",
    [
        "aspects the 5th, ",
        "Saturn aspects ",
        "the 3rd house ",
        "with Saturn aspecting ",
        "is empty ",
        "combust, the Sun ",
    ],
)
def test_no_answer_keeps_it_busy(piece):
    import time

    began = time.perf_counter()
    claims.examine((piece * 1000)[:4000], CHART, CHART.ayanamsa_name, CHART.today)
    assert time.perf_counter() - began < 2


# ---------- the forms that got through in the exam of 25 December (ADR 0142) ----------
@pytest.mark.parametrize(
    ("text", "said"),
    [
        ("No. Your Mars is in Aries, which is its sign of debilitation, not exaltation.", "Mars has its debilitation in Aries"),
        ("The stranger has it the wrong way round, and Aries is the sign where Mars is weakest.", "Mars is weakest in Aries"),
        ("Mars is in its own sign, and it is aspected by Mercury and Rahu from the 7th sign.", "Rahu aspects Mars"),
        ("The houses they aspect are, for Rahu, the 1st, 3rd and 5th, and for Ketu, the 4th, 6th and 8th.", "Rahu aspects the 1st house"),
        ("Ketu's aspect on the 12th and Rahu's aspect on the 12th both fall there.", "Ketu aspects the 12th"),
        ("The Sun is in your 12th house, which is also the house it rules as lord of the 1st.", "the Sun rules the 12th house"),
        ("Venus is combust by the Sun in the same sign at birth.", "Venus is combust"),
    ],
)  # fmt: skip
def test_what_got_through_is_seen(text, said):
    assert any(said in w for w in wrong(text)), wrong(text)


def test_each_of_several_has_to_be_combust_or_debilitated():
    assert wrong("Mercury, Venus and Jupiter are combust or debilitated in your chart.", CLOSE) == [
        "You wrote that Mercury is combust or debilitated; neither, in this chart."
    ]
    assert wrong("Venus and Jupiter are both combust.", CLOSE) == []


@pytest.mark.parametrize("text", [
    "Mars is in Aries, and Cancer is the sign where Mars is weakest.",
    "Mars is debilitated in Cancer, which is its sign of debilitation.",
    "The houses they aspect are, for Rahu, the 10th, 12th and 2nd, and for Ketu, the 4th, 6th and 8th.",
    "Mars is in your 9th house, which is also the house it rules.",
    "Venus sits in the 12th house at Cancer and is combust-free but unfavourably placed.",
    "Venus is also combust-range close to the Sun only loosely.",
    "The glossary also counts Saturn's aspect on the 12th house as activating it.",
    "On 1 June 2029 Jupiter is in Virgo. Jupiter's aspect on your 6th house comes from there.",
    "Without Saturn's aspect on the 1st house you would be quicker.",
    "On 3 March 2027 Venus is combust.",
])  # fmt: skip
def test_and_what_is_so_still_passes(text):
    assert wrong(text) == []


# ---------- who stands together, and where a lord stands (ADR 0183) ----------
@pytest.mark.parametrize("text", [
    "Venus is also in the same house as the Sun, Jupiter and Ketu, a cluster that Mars aspects.",  # Claude's
    "Venus is joined with the Sun, Jupiter and Ketu, and Mars aspects that group.",  # Claude's
    "The 10th lord sits in the 12th house in your birth chart, so the career matters are inward.",  # Claude's
    "Venus and Jupiter are together in Cancer.",
    "Venus, your 10th lord, sits together with Jupiter.",
    "Your 7th lord sits in the 5th house.",
    "Jupiter is in the same sign as your natal Venus today.",
    # nothing is said of this chart, or not of its signs
    "Your 10th lord sits in the 3rd house from the Moon.",
    "Jupiter and Saturn are together every twenty years.",
    "When Mars and Saturn are together, the texts see strain.",
    "If your 10th lord is in the 9th house, luck helps the work.",
    "Mars and Saturn are not in the same sign.",
    "Venus and the Moon together shape how you love.",
    "Saturn and Jupiter will be in the same sign in 2040.",
    "In the navamsa Venus and the Moon are together.",
    "Mars and Saturn share a sign lord.",
])  # fmt: skip
def test_what_is_right_of_two_together_and_of_a_lord_passes(text):
    assert wrong(text) == []


@pytest.mark.parametrize("text", [
    "Venus and the Moon are together in your chart.",
    "Mars and Saturn sit in the same sign.",
    "Mars and Saturn share a sign.",
    "Mars is conjunct Saturn.",
    "Mars and Saturn are conjunct.",
    "The Sun, Jupiter and the Moon are in the same house.",
    "Venus is joined by Jupiter and the Moon.",
    "The lord of your 10th house is in the 9th.",
    "Your 10th lord sits in the 9th house.",
    "The ruler of your 7th house stands in your 7th house.",
])  # fmt: skip
def test_two_that_are_never_together_and_a_lord_elsewhere_are_wrong(text):
    assert len(wrong(text)) == 1


@pytest.mark.parametrize("text", [
    # each of these stood in an exam of 31 December, was right, and went back to Claude for it (ADR 0210)
    "Jupiter also aspects your 4th, 6th and 8th houses from there, which brings the work of advising toward your career.",
    "At birth, Jupiter aspects the 4th, the 6th and the 8th from its own place.",
    "From Cancer, Jupiter's aspects fall on the 4th, 6th and 8th houses from the ascendant, and the Moon is not among them.",
    "Jupiter's aspects from Cancer fall on the 4th, 6th and 8th houses, and the 5th is not among them.",
    "Your Mercury is in the 1st house from the ascendant, the house of the self, and Jupiter is aspected by Mars, which is worth noting.",
])  # fmt: skip
def test_houses_counted_from_the_ascendant_are_no_count_from_the_planet(text):
    assert not wrong(text)


@pytest.mark.parametrize("text", [
    "Jupiter also aspects your 3rd, 6th and 8th houses from there.",
    "From Cancer, Jupiter's aspects fall on the 5th, 6th and 8th houses from the ascendant.",
    "Your Mercury is in the 1st house, and Jupiter is aspected by Saturn.",
])  # fmt: skip
def test_and_a_wrong_one_among_them_is_still_seen(text):
    assert wrong(text)
