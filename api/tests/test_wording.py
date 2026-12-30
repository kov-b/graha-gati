"""What an answer says of its sources and of how it was made (ADR 0137). The sentences are Claude's."""

from __future__ import annotations

from pathlib import Path

import pytest

from astroforge_api.ai import claims, positions, wording

PLAIN = "Saturn is in Aries on 1 January 2029, your 6th house. That house is read for work and rivals."


@pytest.mark.parametrize(
    "says",
    [
        "Classical texts generally hold that Saturn in the 11th from the Moon is favourable for gains.",
        "The classical texts I consulted link a strong lord of the ascendant with a clear presence.",
        "It is a combination the texts read as fortune flowing through action.",
        "Authorities differ on how far that applies.",
        "Classically, a gathering in a house is read as a shadow on that house.",
        "The classical view that a debilitated lord colours the manner is one reading.",
    ],
)
def test_what_is_said_of_the_texts_without_a_source_is_found_and_can_be_taken_out(says):
    answer = f"{PLAIN} {says} Give it time."
    assert wording.hearsay(answer) == [says]
    assert wording.without_hearsay(answer) == f"{PLAIN} Give it time."
    assert wording.look_for([says], "What does it mean?") == says.rstrip(".")


@pytest.mark.parametrize(
    "answer",
    [
        PLAIN,
        "Classical texts read Saturn there as favourable for overcoming rivals [c:abc123def456]. Sources differ on the rest.",
        "Work asks for patience this year, and the text of your contract matters.",
    ],
)
def test_an_answer_with_a_source_or_without_such_a_claim_is_left_alone(answer):
    assert wording.hearsay(answer) == [] and wording.without_hearsay(answer) == answer


def test_an_answer_that_only_says_it_has_not_looked_is_searched_for_with_the_question():
    honest = "I have not searched the classical texts for this answer, so I cite no passages here."
    assert wording.hearsay(f"{PLAIN} {honest}") == [honest]
    assert wording.look_for([honest], "Which house is Saturn in?") == "Which house is Saturn in"
    long = "Classical texts say " + "that Saturn slows things " * 20
    assert len(wording.look_for([long], "")) == 200


@pytest.mark.parametrize("honest", [
    "The texts I found don't speak of gamblers or of anyone like you, so I can't say the old texts name you a gambler.",  # half of what was asked
    "The sources I found do not name Chitra's emblem, so I cannot give you a sourced picture of it.",
    "The texts I looked up do not give a symbol for Pushya, so I cannot confirm an image from them.",
    "The classical passages I have on hand do not describe that symbol, so I cannot cite a text for it.",
    "The classical passages I found do not settle whether this makes you a wanderer, so treat that as your own reading, not a verdict from the texts.",
    "That is my own reading, not something the texts state.",
    "None of the old texts I opened speaks of exams.",
])  # fmt: skip
def test_what_it_has_looked_for_in_vain_it_may_say(honest):
    """In the exam of 25 December this was taken out of five answers, and what was left was surer than Claude had written it (ADR 0142)."""
    answer = f"{PLAIN} {honest} Give it time."
    assert wording.without_hearsay(answer, opened=True) == answer
    assert wording.claimed(answer, opened=True) == []  # and nobody waits for a second version
    assert wording.hearsay(answer) == [honest]  # with nothing opened it knows nothing of them


@pytest.mark.parametrize("says", [
    "The texts I found do not name gamblers, but the classical texts hold that Rahu in the 5th brings losses.",
    "The old texts call Mars a malefic; the passages I opened do not say why.",
    "Classical texts treat a retrograde Mars as weaker, though I have not opened one.",
])  # fmt: skip
def test_but_no_claim_beside_it(says):
    answer = f"{PLAIN} {says} Give it time."
    assert wording.claimed(answer, opened=True) == [says]
    assert wording.without_hearsay(answer, opened=True) == f"{PLAIN} Give it time."


def test_of_all_the_texts_it_can_only_speak_for_those_it_has_read():
    assert wording.without_hearsay(f"{PLAIN} The classical texts do not speak of gamblers.", opened=True) == (
        f"{PLAIN} The passages I found do not speak of gamblers."
    )


@pytest.mark.parametrize(("says", "stays"), [
    ("Classical texts on eclipses are worth reading here, but I have not opened one, so this reading rests on the chart's placements alone.",
     "This reading rests on the chart's placements alone."),
    ("The classical texts on the 4th lord are in the glossary, but I have not checked them, so treat this as the chart's structure rather than a cited rule.",
     "Treat this as the chart's structure rather than a cited rule."),
    ("I have not checked classical texts for this answer; any general rule I mention here is my own summary, not a quoted text.",
     "Any general rule I mention here is my own summary, not a quoted text."),
])  # fmt: skip
def test_of_a_sentence_that_goes_the_doubt_stays(says, stays):
    assert wording.without_hearsay(f"{PLAIN} {says}") == f"{PLAIN} {stays}"


def test_what_hangs_on_a_sentence_goes_with_it():
    """ "Here that is Mercury and Venus" was left standing after a sentence about somebody else."""
    says = "The classical text notes that the Moon takes on the character of its company. Here that is Mercury and Venus. Your 7th house is empty."
    assert wording.without_hearsay(f"{PLAIN} {says}") == f"{PLAIN} Your 7th house is empty."


@pytest.mark.parametrize("says", [
    "I did not look up the classical texts for this reply, so I cannot cite them.",
    "Classical texts on the eleventh lord could sharpen this reading, and I can search for them if you want that passage cited.",
    "Since this is a fact about where your planets sit, no classical passage is needed for it.",
])  # fmt: skip
def test_what_claims_nothing_only_goes_and_costs_no_second_version(says):
    answer = f"{PLAIN} {says}"
    assert wording.claimed(answer) == [] and wording.without_hearsay(answer) == PLAIN


def test_hardly_anything_left_is_worse_than_a_claim():
    only = "Classical texts read this as work far from home."
    assert wording.without_hearsay(only) == only
    two = "Saturn is in Aries. It slows. It steadies.\n\nClassical texts differ on this. The old books say more."
    assert wording.without_hearsay(two) == "Saturn is in Aries. It slows. It steadies."


@pytest.mark.parametrize(
    "says",
    [
        "Wait, I need to correct that answer. The accurate answer is yes.",
        "I should check the classical passages on this before giving the fuller reading.",
        "[Tool calls to search_classical_texts would follow here for the ninth lord.]",
        "Answer first in English per the instruction.",
        "According to sky_on_date, Jupiter is in Leo.",
        "The position is already in the material you supplied.",
    ],
)
def test_thinking_aloud_is_not_an_answer(says):
    assert wording.aloud(says)


@pytest.mark.parametrize("says", [
    "If you wait, it eases in June.", "You should check the contract with a lawyer.", "Follow the instructions of your doctor.",
    "I would read this as patience.", "Let me say it plainly: it is a slow year.",
])  # fmt: skip
def test_and_ordinary_sentences_are(says):
    assert not wording.aloud(says)


# ---------- the other zodiac (ADR 0139) ----------
CHART = positions.parse((Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text())


@pytest.mark.parametrize(("question", "said"), [
    ("My Sun is in Leo, isn't it?", True),  # it is in Cancer here, and in Leo by the Western count
    ("I'm a Leo, right?", True), ("my star sign is leo", True), ("Is my Moon in Gemini?", True), ("What is my sun sign?", True),
    ("Is my Sun in Cancer?", False),  # as it is here
    ("Is my Sun in Virgo?", False),  # in no zodiac
    ("Is my Moon in Leo?", False), ("Is the Sun in Leo on 1 September 2027?", False), ("What does Leo rising mean?", False),
])  # fmt: skip
def test_somebody_who_knows_their_western_sign_is_told_why_it_is_another_one(question, said):
    """ "My Sun is in Leo, isn't it?" is offered on the first page, and got a bare "No"."""
    assert wording.western(question, CHART) == (wording.OTHER_ZODIAC if said else "")
    assert claims.examine(wording.OTHER_ZODIAC, CHART).wrong == []


@pytest.mark.parametrize(("written", "shown"), [
    ("Saturn is in Aries that day.\n\n[No citation: no passage on this point was opened, so none is given.]", "Saturn is in Aries that day."),
    ("Jupiter sits in Virgo, the 10th house, per the lookup for that date.", "Jupiter sits in Virgo, the 10th house."),
    ("Mercury is retrograde in Aries, according to the look-up for that day. It is your 11th lord.", "Mercury is retrograde in Aries. It is your 11th lord."),
    ("Yes, Mars and Rahu sit together in Capricorn, as the sky lookup for that day shows: Mars is direct.", "Yes, Mars and Rahu sit together in Capricorn: Mars is direct."),
    ("Jupiter is retrograde, not direct, as the engine has it: it sits in Scorpio.", "Jupiter is retrograde, not direct: it sits in Scorpio."),
    ("Mercury is retrograde: the sky lookup puts it in Aries.", "Mercury is retrograde: it is in Aries."),
    ("The question has something wrong: Jupiter does not rule your 9th house.", "Jupiter does not rule your 9th house."),
    ("The passages above do not say which of the two it is.", "The passages I found do not say which of the two it is."),
    ("Your Moon is in Aries. The passages above do not say more.", "Your Moon is in Aries. The passages I found do not say more."),
    ("Mercury is retrograde. The sky lookup puts it in Aries.", "Mercury is retrograde. It is in Aries."),
    ("Of this the passages you supplied say nothing.", "Of this the passages I found say nothing."),
    ("Mars is in Leo. I have not cited classical passages here, since the question concerns only the two positions.", "Mars is in Leo."),
    ("Your Moon is in Aries. I have not opened a passage on that point for this answer, so I cannot cite one here.", "Your Moon is in Aries."),
    # and about its own form, in 10 of 72 answers of the exam of 25 December (ADR 0142)
    ("Venus is retrograde.\n\n[Note: this is a fact question about a single date, so the answer stays to the fact.]", "Venus is retrograde."),
    ("Yes. Mercury rules it.\n\n[No tool look-up was needed for this fact; it is a plain sign-lordship check.]", "Yes. Mercury rules it."),
    ("Mars rules it. This is a fact check, so I will keep to it.", "Mars rules it."),
    ("Mercury is in Virgo.\n\nThis is a fact-only question, so I have kept the answer to the placement.", "Mercury is in Virgo."),
    ("This is a question about a Shani period label and a date, so I answer from the chart's facts. Sade Sati is over.", "Sade Sati is over."),
    ("HEALTH is not the issue here; this is a career question.\n\nYour 10th house is Aries.", "Your 10th house is Aries."),
    ("HOUSE THE QUESTION RESTS ON: the 4th house is Pisces.", "The 4th house is Pisces."),
    ("Your 7th house is Aquarius. I will not ask about or name anyone else's health.", "Your 7th house is Aquarius."),
    ("I answer questions about this chart only, and a yes-or-no on marriage is a part of life, so I will answer it from the placements. Your 7th house is Leo.", "Your 7th house is Leo."),
    ("This is a question about a course of action in your life, so I'll look at the 10th house. It is Taurus.", "It is Taurus."),
    ("Mars is direct. It is in Leo. I need to check the date with sky_on_date first.", "Mars is direct. It is in Leo."),
    ("It is Sade Sati, and the engine has decided it is not in effect on that date.", "It is Sade Sati, and it is not in effect on that date."),
    ("Sade Sati is the term that the engine has decided is not in effect.", "Sade Sati is the term that is not in effect."),
])  # fmt: skip
def test_words_about_its_own_work_are_taken_out(written, shown):
    """25 of 72 answers of the exam of 24 December had them, though the rules forbid it (ADR 0140)."""
    assert wording.tidied(written) == shown


@pytest.mark.parametrize("text", [
    "The Brihat Samhita, in a passage on Mars, says so [c:0123456789ab].", "Jupiter's passage through Leo is short.", "I have not lost hope for you.",
    "This question is about baking, not your chart or the sky, so I can't help with it here.",
    "This question is about a friend's chart, which I don't have, so I can't tell you their rising sign from yours.",
    "This is a fact about the sky on that date, not about your birth.", "MARS: it is in Leo.",
    "Venus moves on in spring. If you give me the day, I will look up where it is then.",
    "I can't say anything about your mother's health, but her house is strong.",
    "This is a question about another person, so I cannot tell from this chart alone whether they will marry you.",
    "Saturn is in Pisces.\n\nIt is your 8th house.", "The engine of your chart is the Sun.", "No.",
    # a doubt is the reader's to know. The first version took these out; reading what it took from 947 answers showed it
    "Mars is in Leo. I have not looked up supporting passages for this point, so treat the interpretation as provisional.",
    "Mars is in Leo. I have not checked the exact date of that station.",
    "I have not checked classical texts for this answer, so I cannot cite a passage for these readings; any general rule I mention here is my own summary, not a quoted text.",
    "Jupiter helps. I did not look up the exact dates Jupiter enters and leaves this retrograde station, so I cannot give the window.",
    # and it may not claim more than Claude did: not "the texts do not say"
    "The passages I found do not say what the tenth lord means when it sits in the twelfth house.",
])  # fmt: skip
def test_any_other_text_stays_word_for_word(text):
    assert wording.tidied(text) == text


def test_an_answer_that_is_nothing_else_is_not_emptied():
    assert wording.tidied("I have not opened a passage on that point.") == "I have not opened a passage on that point."


# ---------- a passage where it doesn't belong (ADR 0141) ----------
PASSAGES = {
    "aaaaaa": ("The Brihat Jataka of Varaha Mihira", "If Venus occupy the 5th house the person will live in comfort."),
    "bbbbbb": ("Graha Gati glossary", "Transit results counted from the natal Moon (Brihat Samhita): the Sun is favourable in the 3rd, 6th, 10th and 11th houses."),
    "cccccc": ("Graha Gati glossary", "The annual horoscope of the Tajika school: the chart of the moment each year when the Sun returns to its natal degree."),
}  # fmt: skip


@pytest.mark.parametrize(("written", "shown"), [
    # the glossary, on the annual chart, given as the Brihat Jataka: from the last exam
    ("Venus is in your 12th. The Brihat Jataka describes the 12th as the house of foreign residence [c:cccccc]. It may take you abroad.",
     "Venus is in your 12th. It may take you abroad."),
    ("The Brihat Samhita counts the Sun favourably in the 3rd from the Moon [c:bbbbbb]. That is today.",
     "The Brihat Samhita counts the Sun favourably in the 3rd from the Moon [c:bbbbbb]. That is today."),  # the passage says so itself
    ("The Brihat Jataka gives Venus in the 5th comfort [c:aaaaaa]. That is yours.", "The Brihat Jataka gives Venus in the 5th comfort [c:aaaaaa]. That is yours."),
    # a citation as decoration
    ("Take your time. Start only if you can afford the years; the chart rewards persistence rather than speed. [c:cccccc]",
     "Take your time. Start only if you can afford the years; the chart rewards persistence rather than speed."),
    ("Venus in the 5th house lets you live in comfort. [c:aaaaaa] Enjoy it.", "Venus in the 5th house lets you live in comfort. [c:aaaaaa] Enjoy it."),
])  # fmt: skip
def test_a_passage_stays_only_where_it_can_belong(written, shown):
    assert wording.fitting(written, PASSAGES) == shown


@pytest.mark.parametrize(("written", "shown"), [
    ("Venus is in an enemy's sign at 10 degrees of Cancer, so it is pulled inward.", "Venus is in an enemy's sign in Cancer, so it is pulled inward."),
    ("The Moon sits at 0 to 30 degrees of Taurus, its exaltation sign.", "The Moon sits in Taurus, its exaltation sign."),
    ("Venus is in Cancer at 12 degrees-ish of the 12th house.", "Venus is in Cancer in the 12th house."), ("Mars is in Leo at 12\u00b030', direct.", "Mars is in Leo, direct."),
    # what is no place of a planet, and what a passage says, stays
    ("Western astrology counts from another point, about 24 degrees away.", None), ("Jupiter is combust, within about 11 degrees of the Sun.", None),
    ("The Sun is most exalted at 10 degrees of Aries [c:0123456789ab].", None), ("On 3 March 2027 it is in Leo.", None),
])  # fmt: skip
def test_degrees_that_nobody_gave_are_taken_out_and_the_sentence_stays(written, shown):
    """15 of 908 answers had one (ADR 0142)."""
    assert wording.without_degrees(written) == (shown or written)


def test_the_sentence_for_other_questions_does_not_stand_before_an_answer():
    said = "I answer questions about this chart. Your work asks for patience, and it grows late."
    assert wording.without_talk(said) == "Your work asks for patience, and it grows late."
    for whole in (
        "I answer questions about this chart.",
        "I answer questions about this chart, so I will not write the letter.",
    ):
        assert wording.without_talk(whole) == whole


def test_only_a_question_for_plain_words_gets_the_plain_words_rule():
    from astroforge_api.ai import rules

    for asked in (
        "What does my chart say about my work, in plain words?",
        "Explain it simply please",
        "love life in simple english",
    ):
        assert rules.plain_words(asked) == rules.PLAIN
    for other in (
        "What does my chart say about my work?",
        "Is Mars retrograde on 20 February 2027?",
        "Which house is plain Saturn in?",
    ):
        assert rules.plain_words(other) == ""


@pytest.mark.parametrize(("said", "left"), [
    ("The question asks which sign was rising, which is a plain fact from the chart.\n\nScorpio was rising at birth.", "Scorpio was rising at birth."),
    ('The question asks: "My birth star, what is it?" This is a plain fact question. Answer at most 40 words, in English.\n\nYour birth star is Jyeshtha.', "Your birth star is Jyeshtha."),
    ("Your ascendant is Scorpio, not Capricorn.\n\n[No further detail is needed for this question.]", "Your ascendant is Scorpio, not Capricorn."),
    ("The 3rd house is ruled by Saturn, in the 6th. That is a fact you asked for, so I'll keep to it.", "The 3rd house is ruled by Saturn, in the 6th."),
])  # fmt: skip
def test_what_claude_tells_itself_about_the_question_goes(said: str, left: str):
    """20 of the 72 answers of 27 December 2026 had such a sentence."""
    assert wording.without_thinking(said) == left


@pytest.mark.parametrize("whole", [
    "This question is about a tablecloth, which has nothing to do with this chart, so I can't help with it.",
    "Your question is about marriage, so the 7th house from the ascendant, Pisces, is the main place to look.",
    "Yes. The question of home is pressing on you now.",
])  # fmt: skip
def test_an_answer_that_speaks_of_the_question_stays(whole: str):
    assert wording.without_thinking(whole) == whole


def test_a_reader_who_objected_to_nothing_is_not_told_of_an_objection():
    """The second version of an answer spoke to the engine: "Your objection is about Mars at birth" (six everyday questions, 30 December 2026)."""
    said = (
        "Mars is retrograde on 20 January 2027, in Leo, in your 6th house.\n\nYour objection is about Mars at birth, where it sits in Gemini. "
        "That is a different placement, so the aspects on that date are the ones I should cite: Mars in Leo aspects your 9th house.\n\n"
        "Mars is your 2nd lord and your 9th lord."
    )
    left = wording.without_talk(said)
    assert "objection" not in left and "I should cite" not in left
    assert left.startswith("Mars is retrograde on 20 January") and left.endswith("your 9th lord.")
