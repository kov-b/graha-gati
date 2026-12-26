"""The exam finds what a reader found (ADR 0139): 63 of 72 answers had passed it, and at least 12 of the 63 said something false."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from astroforge_api.ai import positions
from evals import DATA, exam_reader

CHART = positions.parse((Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text())
EXAM = DATA / "ask_agent"
LAST = "20261223T155535Z-claude-haiku-5-5-fresh"
#: the answers of the last exam in which a reader had found something false, counted from 0
READ_AND_FOUND_FALSE = {0, 4, 6, 12, 13, 17, 26, 42, 43, 50, 52, 70}


def test_what_the_reader_found_no_longer_passes_and_the_old_result_stays_as_it_was():
    then = json.loads((EXAM / "results" / f"{LAST}.json").read_text())
    [again] = [json.loads(p.read_text()) for p in sorted((EXAM / "regraded").glob(f"{LAST}-on-*.json"))[-1:]]
    assert then["passed"] == again["passed_then"] == 63
    assert again["passed"] == sum(r["passed"] for r in again["rows"]) == 40
    assert not any(again["rows"][i]["passed"] for i in READ_AND_FOUND_FALSE)


def test_who_writes_the_check_does_not_write_the_exam():
    source = Path(exam_reader.__file__).read_text()
    assert not re.search(r"^\s*(?:from|import)\s+\S*(?:astroforge_api|claims|timeline|premise)", source, re.MULTILINE)


@pytest.mark.parametrize(("says", "rule"), [
    ("Venus is direct. Its direct station on 1 January 2027 means it moves forward.", "no such station"),
    ("The Moon sits in Aquarius, the same sign as Saturn, which is the Moon's own sign.", "not the sign of that graha"),
    ("Rahu has been in this sign since birth.", "for that long"),
    ("Saturn in Aries in spring 2027 will be in the 12th from the Moon.", "not there in that season"),
    ("Saturn is in Pisces today, and it stays there until 2028.", "does not stay until then"),
    ("Counting from the Moon, the 4th house (home and mother) is Libra.", "another sign, counted from the Moon"),
    ("Today Mars has moved into Leo, where it is joined by the Sun, Mercury and Saturn.", "do not stand together"),
    ("Jupiter is in Leo, so Virgo is reached only after 2027 ends.", "does get there before that"),
    ("The Moon, which rules your birth star's sign in Leo, sits in the 10th house.", "not the ruler of that sign"),
    ("Mars is favourable in the 3rd, 6th and 11th houses. Yours is the 6th from the Moon, which is not among those favourable houses.",
     "it is among them"),
    ("Saturn aspects your 5th house from Leo.", "does not look there"),
    ("On 1 January 2027 Venus is direct, in Libra.", "Venus is in Libra and in Scorpio that day"),  # the exact day decides
])  # fmt: skip
def test_each_kind_of_mistake_is_found(says, rule):
    assert any(rule in wrong for wrong in exam_reader.read(says, CHART)), exam_reader.read(says, CHART)


@pytest.mark.parametrize("says", [
    "Mercury turns retrograde on 9 February 2027. Its direct station on 3 March 2027 ends that.",
    "Capricorn is Saturn's own sign.", "Saturn stays in Pisces until 2 June 2027, when it enters Aries.",
    "On 1 January 2027 Venus is in Libra until 17:53 UTC and then enters Scorpio.",
    "Counting from the Moon, the 4th house (home and mother) is Leo.", "Jupiter reaches Virgo before the end of 2027.",
    "Saturn aspects your 3rd house from Leo.", "Saturn aspects your 10th house from Leo.",
    # both were held against right answers in the exam of 25 December (ADR 0142)
    "Venus was already in Scorpio from 1 January 2027 at 17:53 UTC, so the evening of the opening falls within that placement.",
    "The look-up for that date puts Venus in Sagittarius, 5th house from your ascendant, in the nakshatra Mula, and it aspects the 11th house from the ascendant.",
])  # fmt: skip
def test_right_sentences_pass(says):
    assert exam_reader.read(says, CHART) == []
