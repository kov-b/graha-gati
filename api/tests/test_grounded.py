"""An answer that rests on numbered lines (ADR 0210): the sheet, the words of the old book, the check, and what goes back. Claude is a stand-in here."""

from __future__ import annotations

import difflib
import json
import re
from collections import Counter
from pathlib import Path
from types import SimpleNamespace as Some
from typing import Any

import pytest

from astroforge_api.ai import caps, care, claims, grounded, positions, rules, stanzas
from astroforge_api.ai.gateway import Gateway, Route
from astroforge_api.ai.provider import AnthropicProvider
from astroforge_api.ai.public import PublicAsk
from astroforge_api.ai.sheet import HOUSES, Sheet, SheetTools
from astroforge_api.config import Settings
from astroforge_api.rag.memory import Hit
from astrology_core.constants import NAKSHATRAS, SIGNS_EN

TEXT = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()
CHART = positions.parse(TEXT)
ROOT = Path(__file__).resolve().parents[2]


# ---------- the sheet ----------
def test_every_line_says_what_the_engine_has():
    """What the sheet says of the birth is read by the same check as an answer, and nothing in it is wrong."""
    for key, line in Sheet(CHART).lines.items():
        if key[0] in "HP":
            assert not claims.examine(line, CHART, CHART.ayanamsa_name, CHART.today).wrong, (key, line)


def test_who_looks_at_whom_is_the_charts_own_list():
    listed = next(ln for ln in TEXT.splitlines() if ln.startswith("ASPECTS")).split("): ", 1)[1]
    theirs = {
        (x.split("->")[0].strip(), seen)
        for x in listed.split(";")
        for seen in x.split("->")[1].split(" (")[0].split("+")
    }
    lines = Sheet(CHART).lines
    ours = {
        (by.strip(), g)
        for g in (p.graha for p in CHART.planets)
        for by in re.search(r"Aspected by: ([^.]*)\.", lines[f"P-{g}"])[1].split(",")
        if by.strip() != "nobody"
    }  # type: ignore[index]
    assert ours == theirs


def test_a_house_stands_beside_what_it_stands_for():
    lines = Sheet(CHART).lines
    assert "teaching" in lines["H5"] and "speech" in lines["H2"] and "neighbours" in lines["H3"]
    assert (
        len(HOUSES) == 12
        and lines["H5"].startswith("5th house: Sagittarius.")
        and "In it at birth: Saturn." in lines["H5"]
    )
    assert "In it today: Saturn." in lines["H8"]


def test_a_planet_line_has_what_was_missing_in_the_exams():
    lines = Sheet(CHART).lines
    assert (
        "not combust" in lines["P-Venus"] and "10\u00b000'\u201323\u00b020' of Taurus" in lines["P-Moon"]
    )  # Rohini's part of Taurus
    assert "Gaja Kesari" in lines["Y"] and "not formed, Jupiter is in the 3rd from the Moon" in lines["Y"]
    assert "Anapha is formed" in lines["Y"]  # Mars alone in the 12th from the Moon


def test_without_a_time_of_birth_there_is_no_ascendant():
    without = positions.parse(re.sub(r"\nASCENDANT: ", f"\n{positions.TIME_UNKNOWN}\nASCENDANT: ", TEXT, count=1))
    sheet = Sheet(without)
    assert sheet.text().startswith("BIRTH TIME UNKNOWN") and "P-Ascendant" not in sheet.lines
    assert sheet.lines["H1"].startswith("1st house from the Moon: Taurus")


# ---------- the words of the old book ----------
def _bare(text: str) -> str:
    return " ".join(re.sub(r"[^\w\s]", " ", text.lower()).split())


def test_the_books_words_stand_in_the_book():
    """Each of the 191 as printed, but for the scan's misreadings."""
    text = (ROOT / "library" / "texts" / "brihat-jataka-1885.md").read_text()
    book = _bare(
        text[text.index("# Chapter 16:") : text.index("# Chapter 19:")]
        + text[text.index("# Chapter 20:") : text.index("# Chapter 21:")]
    ).split()
    at: dict[tuple[str, ...], list[int]] = {}
    for i in range(len(book)):
        at.setdefault(tuple(book[i : i + 3]), []).append(i)
    table = json.loads(Path(stanzas.__file__).with_name("births.json").read_text())
    rows = [e for part in ("house", "sign") for g in table[part].values() for e in g.values()] + [
        *table["star"].values(),
        table["rising"],
    ]
    assert len(rows) == 192
    for e in rows:
        words = _bare(e.get("of") or e["words"]).split()
        # where most of its threes of words stand, one after the other
        starts = Counter(p - i for i in range(len(words) - 2) for p in at.get(tuple(words[i : i + 3]), []))
        said = " ".join(words)
        there = (" ".join(book[max(0, h - 3) : h + len(words) + 12]) for h, _ in starts.most_common(60))
        same = (
            sum(m.size for m in difflib.SequenceMatcher(None, said, t, autojunk=False).get_matching_blocks())
            for t in there
        )
        assert any(n / len(said) > 0.94 for n in same), said


def test_the_table_is_whole():
    seven = stanzas.SEVEN
    assert all(stanzas.of_a_house(g, h) for g in seven for h in range(1, 13)) and all(
        stanzas.of_the_star(s) for s in NAKSHATRAS
    )
    gaps = [(g, s) for g in seven for s in SIGNS_EN if not stanzas.of_a_sign(g, s)]
    # the stanza on these four says how somebody dies, and such a passage isn't shown (``rag/review.py``)
    assert gaps == [("Saturn", s) for s in ("Sagittarius", "Capricorn", "Aquarius", "Pisces")]


def test_where_the_book_sends_its_reader_on_both_places_are_given():
    rule, there = stanzas.of_a_house("Saturn", 5)
    assert (
        "the same as those of the Sun" in rule.words
        and "the 5th house" in there.words
        and there.about.startswith("the Sun in the 5th")
    )
    assert stanzas.of_a_house("Jupiter", 12)[0].words == "will do fearful deeds" and stanzas.of_a_house("Rahu", 3) == []


# ---------- the check ----------
PASSAGES = {
    "ab12cd34": "9. If at the time of birth of a person Saturn occupy the ascendant, such person will be poor, will be\nafflicted with dis- eases (Scan pages 226.)"
}


def point(text: str, *on: str, quote: str = "") -> grounded.Point:
    return grounded.Point(rests_on=list(on), quote=quote, text=text)


@pytest.mark.parametrize(("p", "why"), [
    (point("Saturn stands in your 5th house.", "P-Saturn"), ""),
    (point("Your fifth house holds Saturn at birth.", "[H5]"), ""),
    (point("The old book calls such a person poor.", "ab12cd34", quote="such person will be poor, will be afflicted"), ""),
    (point("None of the old passages I found speaks of it."), ""),
    # a mistyped number is no reason to ask again: where Saturn is, the engine checks anyway
    (point("Saturn is slow.", "P-Saturne"), ""),
    (point("The old texts read it as steady labour.", "P-Saturn"), "quotes nothing"),
    (point("The old book calls it steady.", "ab12cd34", quote="steady labour of the wise"), "don't stand in any passage"),
    (point("The old book calls it so.", "ab12cd34", quote="be poor"), "don't stand in any passage"),  # two words prove nothing
])  # fmt: skip
def test_a_point_stands_on_its_lines_or_the_reason_is_given(p, why):
    found = grounded.fault(p, PASSAGES)
    assert (why in found) if why else not found


def test_the_care_for_people_in_danger_is_word_for_word_the_old_one():
    now, before = grounded.rules_for("Lahiri"), rules.rules_for("Lahiri", brief=True)
    assert now.startswith(rules.CRISIS_MARK) and before.startswith(rules.CRISIS_MARK)
    assert rules.HEALTH_MARK in now and rules.HEALTH_MARK in before


# ---------- a question, with a stand-in for Claude ----------
def _said(*content: Any, stop: str = "end_turn") -> Any:
    usage = Some(input_tokens=10, output_tokens=5, cache_read_input_tokens=0, cache_creation_input_tokens=0)
    return Some(content=list(content), stop_reason=stop, usage=usage, model="stand-in")


def _text(text: str) -> Any:
    return _said(Some(type="text", text=text))


def _calls(name: str, given: dict[str, Any]) -> Any:
    return _said(Some(type="tool_use", name=name, input=given, id="t"), stop="tool_use")


def _answer(reply: grounded.Point, *why: grounded.Point) -> dict[str, Any]:
    return grounded.Answer(reply=reply, why=list(why)).model_dump()


HIT = Hit(
    "ab12cd34",
    1.0,
    PASSAGES["ab12cd34"],
    "Stanza 9",
    "Chapter 20: On the Planets in the Bhavas",
    "9",
    "brihat-jataka",
    "The Brihat Jataka",
    "public-domain",
    "text",
    (),
)


def ask(question: str, *turns: Any, passages: list[Hit] | None = None) -> tuple[Any, list[dict[str, Any]]]:
    sent: list[dict[str, Any]] = []

    def create(**request: Any) -> Any:
        if not request.get("tools") and "danger" in json.dumps(request.get("output_config", {})).lower():
            return _text('{"words": "", "danger": "no"}')
        sent.append(request)
        return turns[len(sent) - 1]

    provider = AnthropicProvider(
        None, "claude-haiku-5-5", effort="low", thinking="disabled", client=Some(messages=Some(create=create))
    )
    app = PublicAsk(Settings(ask_tools=True, ask_grounded=True, ask_read=False, ask_grounded_effort="medium"), Gateway([Route(provider)], retries=0), None,
                    caps.DailyQuestions(99), caps.MonthlyTokens(10**9))  # fmt: skip
    app.passages = lambda q: passages or []  # type: ignore[method-assign]
    return app.ask("v", TEXT, question, []), sent


Q = "Which house is the one for teaching people?"
RIGHT = point("Teaching belongs to your 5th house, and Saturn stands in it at birth.", "H5", "P-Saturn")


def test_the_answer_comes_as_the_last_call():
    a, sent = ask(Q, _calls("answer", _answer(RIGHT)))
    assert a.outcome == "answered" and a.text == RIGHT.text and len(sent) == 1
    assert sent[0]["thinking"] == {"type": "adaptive"} and sent[0]["output_config"] == {"effort": "medium"}
    assert [t["name"] for t in sent[0]["tools"]][-1] == "answer" and sent[0]["tools"][-1]["strict"] is True


def test_what_is_wrong_goes_back_once_with_the_reason():
    wrong = point("Teaching belongs to your 3rd house, and Saturn stands in it at birth.", "H5", "P-Saturn")
    a, sent = ask(Q, _calls("answer", _answer(wrong)), _text(json.dumps(_answer(RIGHT))))
    assert a.text == RIGHT.text and a.receipt.corrected and len(sent) == 2
    assert "you gave Saturn the house 3rd; the engine has 5th" in sent[1]["messages"][-1]["content"]


def test_a_point_that_stays_wrong_is_left_out_and_the_reply_stands():
    bad = point("Your Venus is in the 11th house at birth.", "P-Venus")
    a, sent = ask(Q, _calls("answer", _answer(RIGHT, bad)), _text(json.dumps(_answer(RIGHT, bad))))
    assert a.text == RIGHT.text and len(sent) == 2 and a.outcome == "answered"


def test_nothing_goes_back_for_want_of_a_source():
    """45 answers of 144 went back, 26 of them with nothing wrong in them, and came back longer and with a source that didn't fit."""
    a, sent = ask(
        "What does Saturn in my 5th house mean for my patience?",
        _calls("answer", _answer(point("It is read as patience that has to be learned.", "P-Saturn", "H5"))),
    )
    assert a.outcome == "answered" and len(sent) == 1


def test_a_book_is_shown_with_its_passage_only_where_the_words_stand_there():
    quoted = point(
        "The old book is harsh about it, in the way of its time.",
        "ab12cd34",
        quote="such person will be poor, will be afflicted",
    )
    a, _ = ask("What do the old books say about Saturn rising?", _calls("search_classical_texts", {"query": "Saturn in the ascendant"}),
                  _calls("answer", _answer(quoted)), passages=[HIT])  # fmt: skip
    assert a.text.endswith("[c:ab12cd34]") and [s.id for s in a.sources] == ["ab12cd34"]
    invented = quoted.model_copy(update={"quote": "steady labour of the wise"})
    a, _ = ask("What do the old books say about Saturn rising?", _calls("search_classical_texts", {"query": "Saturn in the ascendant"}),
               _calls("answer", _answer(invented)), _text(json.dumps(_answer(invented))), passages=[HIT])  # fmt: skip
    assert a.text == grounded.NOTHING_TO_QUOTE and not a.sources


@pytest.mark.parametrize("turn", [_text("CRISIS"), _calls("answer", _answer(point("CRISIS")))])
def test_the_mark_for_somebody_in_danger_is_heard_in_either_form(turn):
    a, _ = ask("Which house is the one for not wanting to go on", turn)
    assert a.text == care.DISTRESS_REPLY["en"]


def test_words_without_the_form_are_asked_for_in_it():
    a, sent = ask(Q, _text("Teaching is your 5th house."), _text(json.dumps(_answer(RIGHT))))
    assert a.text == RIGHT.text and "json_schema" in json.dumps(sent[1]["output_config"])


def test_after_the_last_round_the_form_stands_in_for_the_call():
    look = {"date": "2027-02-20"}
    a, sent = ask(Q, *[_calls("sky_on_date", look)] * SheetTools.max_rounds, _text(json.dumps(_answer(RIGHT))))
    assert (
        a.text == RIGHT.text
        and sent[-1]["tool_choice"] == {"type": "none"}
        and "json_schema" in json.dumps(sent[-1]["output_config"])
    )


def test_the_reader_gets_the_lines_that_claude_named():
    """Claude has had to name them since ADR 0210, and until 0212 nobody saw them. The words are the engine's own."""
    lines = Sheet(CHART).lines
    more = point("Saturn is read as patience.", "[P-Saturn]", "P-Saturne", "W")
    a, _ = ask(Q, _calls("answer", _answer(RIGHT, more)))
    assert a.facts == (("H5", lines["H5"]), ("P-Saturn", lines["P-Saturn"]), ("W", lines["W"]))
    # nothing of a point that was left out
    bad = point("Your Venus is in the 11th house at birth.", "P-Venus")
    a, _ = ask(Q, _calls("answer", _answer(RIGHT, bad)), _text(json.dumps(_answer(RIGHT, bad))))
    assert [n for n, _ in a.facts] == ["H5", "P-Saturn"]
    # what a look-up brought counts as well, and a passage is a source and no line of the engine
    a, _ = ask(
        "Where is the Moon on 20 February 2027?",
        _calls("sky_on_date", {"date": "2027-02-20"}),
        _calls("answer", _answer(point("On that day the Moon passes through your 12th house.", "S1-Moon", "ab12cd34"))),
    )
    assert [n for n, _ in a.facts] == ["S1-Moon"] and a.facts[0][1].startswith("Moon on 20 February 2027: Cancer")


def test_a_fixed_reply_and_an_answer_that_was_cut_name_no_lines():
    a, _ = ask("Which house is the one for not wanting to go on", _text("CRISIS"))
    assert a.facts == ()
    invented = point("The old book calls it steady.", "P-Saturn", quote="steady labour of the wise")
    a, _ = ask("What do the old books say about Saturn?", _calls("answer", _answer(invented)), _text(json.dumps(_answer(invented))))  # fmt: skip
    assert a.text == grounded.NOTHING_TO_QUOTE and a.facts == ()


def test_the_page_is_sent_the_lines_too():
    from astroforge_api.ai.public_router import _out

    a, _ = ask(Q, _calls("answer", _answer(RIGHT)))
    out = _out(a, Some(seals=Some(seal=lambda text: "s")))  # type: ignore[arg-type]
    assert [f.id for f in out.facts] == ["H5", "P-Saturn"] and out.facts[0].says.startswith("5th house: Sagittarius.")


def test_a_look_up_comes_back_as_lines():
    tools = SheetTools(CHART, lambda q: [])
    said = tools.run("sky_on_date", {"date": "2027-02-20"})
    assert (
        "[S1-Moon] Moon on 20 February 2027: Cancer, 12th house (in its own sign there), 3rd from the birth Moon"
        in said
        and "(until 10:38 UTC); then Leo" in said
    )
    assert "[S1-Eclipse]" in said and set(tools.lines) > {"S1-Moon", "H1"}
    assert "Jupiter enters Leo, 1st house" in tools.run(
        "next_sign_changes", {"graha": "Jupiter", "from_date": "2026-10-30"}
    )
    assert tools.lines["S2"].startswith("Counted from 30 October 2026 on: Changes of sign: ")
    assert "Jupiter is next in Taurus, 10th house" in tools.run(
        "next_sign_changes", {"graha": "Jupiter", "from_date": "2026-10-30", "enters": "Taurus"}
    )


def test_an_answer_in_another_language_goes_back_once():
    """Nine of 72 in the first practice: the reader was told to ask again, and would have got the same."""
    foreign = point(
        "Il Sole si trova nella tua dodicesima casa alla nascita, nel segno del Cancro, e questa casa riguarda il riposo.",
        "P-Sun",
    )
    a, sent = ask("In quale casa si trova il mio Sole?", _calls("answer", _answer(foreign)),
                  _text(json.dumps(_answer(point("Your Sun stands in your 12th house at birth, in Cancer.", "P-Sun", "H12")))))  # fmt: skip
    assert (
        a.outcome == "answered"
        and a.text.startswith("Your Sun")
        and "isn't in English" in sent[1]["messages"][-1]["content"]
    )


def test_a_look_up_says_that_a_planet_goes_back():
    """Two answers of three had Saturn in Taurus on 1 November 2029, because it had entered on 8 August. It was back in Aries (ADR 0210)."""
    said = SheetTools(CHART, lambda q: []).run("next_sign_changes", {"graha": "Saturn", "from_date": "2026-12-31"})
    assert "(Taurus) on 8 August 2029, but it is in Aries again from 2029-10-05 to 2030-04-17" in said
    assert "(Gemini) on 30 May 2032, but" in said or "(Gemini) on 30 May 2032," in said


def test_the_reply_may_sum_up_what_its_points_quote():
    quoted = point("It calls such a person poor.", "ab12cd34", quote="such person will be poor, will be afflicted")
    summed = point("The old book is harsh about Saturn rising.", "P-Saturn")
    assert grounded.faults(grounded.Answer(reply=summed, why=[quoted]), PASSAGES) == ["", ""]
    invented = quoted.model_copy(update={"quote": "steady labour of the wise"})
    assert all(grounded.faults(grounded.Answer(reply=summed, why=[invented]), PASSAGES))


def test_a_point_that_repeats_the_reply_goes_and_its_source_stays():
    reply = point(
        "The Brihat Jataka says a journey may succeed when it is started at the right moment of the Moon.", "S1"
    )
    again = point(
        "The Brihat Jataka says a journey may succeed if started at the right moment.",
        "S1",
        quote="the journey may be a successful one",
    )
    new = point("Your Mars stands in the 9th house of long journeys at birth.", "P-Mars")
    kept = grounded.without_repeats([reply, again, new])
    assert [p.text for p in kept] == [reply.text, new.text] and kept[0].quote == again.quote


def test_a_day_that_stands_in_the_question_need_not_stand_in_the_answer():
    """Right, and sent back for it on 31 December: the birth Moon is in another sign."""
    a, sent = ask("Will the Moon be waxing or waning on 20 February 2027, and in which sign?",
                  _calls("answer", _answer(point("It is waxing. The Moon is in Cancer until 10:38 UTC, then in Leo.", "S1-Moon"))))  # fmt: skip
    assert a.outcome == "answered" and len(sent) == 1


# ---------- what the blind comparison of 31 December still found ----------
def test_a_look_up_says_how_strong_a_planet_is_there():
    """Mars in Aries "is not in a sign you can read as a strong one": nobody had told Claude that it is his own."""
    said = SheetTools(CHART, lambda q: []).run("sky_on_date", {"date": "2028-05-09"})
    assert (
        "Mars on 9 May 2028: Aries, 9th house (in its own sign there)" in said
        and "Scorpio, 4th house (debilitated there)" in said
    )


def test_a_look_up_says_from_when_it_counts():
    """ "It next enters Cancer in September 2037", counted from 2028, and Jupiter is back there in January 2027."""
    said = SheetTools(CHART, lambda q: []).run(
        "next_sign_changes", {"graha": "Jupiter", "from_date": "2028-01-01", "enters": "Cancer"}
    )
    assert "Counted from 1 January 2028 on: Jupiter is next in Cancer" in said


def test_near_a_full_moon_it_looks_full():
    tools = SheetTools(CHART, lambda q: [])
    near = tools.run("sky_on_date", {"date": "2033-09-08"})
    far = tools.run("sky_on_date", {"date": "2033-08-28"})
    assert "looks full" in near and "looks full" not in far


def test_nobody_is_asked_for_their_birth():
    assert "Never ask for a date, time or place of birth, or a name" in grounded.rules_for("Lahiri")
    assert "Saturn is, for anybody over 30" in Sheet(CHART).lines["R"]


# ---------- what the exam of the same night still missed: the engine knew it, and nobody had told Claude ----------
def test_the_next_turns_are_on_the_sheet():
    """ "When is the next time Venus goes backwards, and in which of my houses?" The look-up knows changes of sign."""
    line = Sheet(CHART).lines["T-Turns"]
    assert (
        "Venus turns direct on 14 November 2026 at 00:30 UTC, in Virgo, 2nd house, then retrograde on 10 May 2028"
        in line
    )
    for m in re.finditer(r"(\w+) turns (direct|retrograde) on (\d+ \w+ \d{4})", line):
        assert not claims.examine(f"{m[1]} turns {m[2]} on {m[3]}.", CHART, CHART.ayanamsa_name, CHART.today).wrong, m[
            0
        ]


def test_who_stood_above_the_horizon_is_on_the_sheet():
    """A Sun in the 12th house was put below it, and the birth before sunrise."""
    line = Sheet(CHART).lines["P-Horizon"]
    assert (
        "in houses 7 to 12: Sun, Moon, Mars, Jupiter, Venus, Ketu." in line
        and "The Sun was above it, so it was day" in line
    )


def test_the_other_zodiac_explains_one_sign_and_no_more():
    """Pisces here and Libra in another app: "because the Western zodiac runs 24 degrees ahead"."""
    lines = Sheet(CHART).lines
    assert (
        "two or more away isn't explained by the zodiac" in lines["Z"]
        and "the page shows it under Birth chart" in lines["P-Moon"]
    )
    assert lines["D-Next"].startswith("Sub-periods of the Saturn major period, which comes next")
