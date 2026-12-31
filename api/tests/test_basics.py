"""What the engine and every textbook know, and no position check read (ADR 0202). The first shapes are those of the answers that readers called false in
the exams of 30 December 2026; the true ones beside them are what a first draft of the rules had objected to."""

from pathlib import Path

import pytest

from astroforge_api.ai import positions, public

CHART = positions.parse((Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text())

WRONG = {
    "Your 9th house of home and fortune holds Mars.": "the 9th house stands for home; that is the 4th",
    "Jupiter rules your 5th house of friendship and children.": "stands for friendship; that is the 4th or the 11th",
    "Saturn sits in your fifth house of Sagittarius, the house of speculation and gains.": "gains; that is the 11th",
    "The 4th house of siblings is empty.": "siblings; that is the 3rd or the 11th",
    "The Moon's lord Saturn sits in the 5th house.": "that sign is Taurus, and Venus rules it",
    "Mercury's sign lord is Venus.": "that sign is Leo, and the Sun rules it",
    "Your 10th house has the Sun-ruled Taurus sign around it.": "the Sun rules Taurus; Venus rules it",
    "Mars is in Aries and does not aspect Jupiter.": "Mars does not aspect Jupiter; at birth it does",
    "Venus is in your 12th house now and at birth.": "at birth it is in the 12th and today in the",
    "Your Jupiter-Venus period is running.": "they are Jupiter, Mercury and Rahu",
    "Mars is a 6th-house lord for your chart.": "Mars rules the 6th house; its ruler is Saturn",
}
RIGHT = (
    "Your 9th house of father and fortune holds Mars.",
    "Jupiter rules your 5th house of children and play.",
    "Your 5th house of speculation is ruled by Jupiter, and the 11th house of gains by Mercury.",
    "The 4th house of home and land is empty.",
    "The Moon's lord Venus sits in the 12th house.",
    "The Moon's star lord is the Moon itself.",
    "Your 1st house has the Sun-ruled Leo sign around it.",
    "Mars is in Aries and does not aspect Saturn.",
    "Jupiter is in your 12th house now and at birth.",
    "Your Jupiter-Mercury period is running.",
    "The Jupiter-Ketu period comes next.",
    "The Mercury-Rahu period is running within it.",
    "Mars is a 9th-house lord for your chart.",
    "The Brihat Jataka calls the 5th house of friendship a rare reading.",
    "On 4 March Mars does not aspect Jupiter.",
    "The 8th house of sudden gains and losses holds nobody.",
    "Venus, the lord of your 3rd house of siblings and effort, is in Cancer.",
    # the schools differ: the old texts have friends in the 4th, and the father is the 9th or the 10th
    "The 4th house of friends and home is empty.",
    "Your 11th house of gains, friends and siblings holds nobody.",
    "The 10th house of father and career holds the Moon.",
    "Rahu-ruled Aquarius is your 7th house.",
    # another chart, another frame, or only one kind of look
    "In the navamsa the Moon's lord is Mars.",
    "In the navamsa Mars does not aspect Jupiter.",
    "By its star, Mercury's lord Venus matters.",
    "Mars does not aspect Jupiter by its 8th glance, but by its 4th.",
    "Mars does not aspect Jupiter fully.",
    # not said as a fact
    "Is your 9th house of home? No, that is the 4th.",
    "People often call the 9th house of home and hearth, which is wrong.",
    "It is not true that your Jupiter-Venus period is running.",
    "Your 5th house is not the house of friendship.",
)


@pytest.mark.parametrize(("sentence", "engine"), WRONG.items())
def test_a_false_one_is_noticed_and_claude_is_told_what_is_right(sentence: str, engine: str) -> None:
    wrong = public.check(sentence, CHART)[1].wrong
    assert wrong and engine in public.correction(wrong)


@pytest.mark.parametrize("sentence", RIGHT)
def test_a_true_one_passes(sentence: str) -> None:
    assert not public.check(sentence, CHART)[1].wrong


def test_one_false_sentence_goes_and_the_answer_stays() -> None:
    """As with a wrong position: what is still wrong after Claude's second try costs that sentence, and not the answer."""
    kept = "Your 4th house of home is empty. Its lord Mars stands in the 9th house, in Aries. That is its own sign."
    rest = public.rest_of(f"{kept} Your 9th house of friendship is strong.", CHART, public.premise.NOTHING)
    assert rest is not None and rest.text == kept and rest.left_out == 1
