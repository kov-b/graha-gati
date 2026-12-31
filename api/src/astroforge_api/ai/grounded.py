"""An answer that rests on numbered lines (ADR 0210).

Claude fills in a form: a reply, and up to three points behind it. Each names the lines of the sheet (``sheet.py``) it rests on, and where it
says what a book says, it copies the words. Naming the lines makes Claude look before it writes. Code then checks

- every position, house, period and aspect against the engine, as in any answer (``claims.py``);
- that the copied words stand in that passage. Before, only the passage's number was looked at. So "the classical texts speak of Saturn in the tenth as
  steady labour" went out with the number of a story about Saturn and a star, because our own correction had asked for a number.

What fails goes back once, with the reason. What fails again is left out.
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Iterable, Mapping
from typing import Any, ClassVar, Final

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from astroforge_api.ai import rules, wording

MAX_POINTS: Final = 3
#: with so much of its words in the reply a point says nothing new
SAME: Final = 0.7
#: fewer words than this prove nothing
QUOTE_WORDS: Final = 4
#: so many of the lines under an answer are shown to its reader
MAX_FACTS: Final = 6
#: for Claude's thinking as well, which counts against the same limit
MAX_TOKENS: Final = 4000


class Point(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rests_on: list[str] = Field(
        description="The ids of the lines this rests on, such as H5, P-Saturn or S1. Choose them first."
    )
    quote: str = Field(
        description="Only if the text says what an old book or the glossary says: 4 to 20 words copied from that passage exactly. Otherwise empty."
    )
    text: str = Field(description="What the reader reads, in English. No ids and no brackets.")


class Answer(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: also where the answer is put right: whoever looks for a mistake has to look it up first
    THINKS: ClassVar[bool] = True

    #: the answer to the question. Without a description of its own: beside a reference the API's strict mode takes nothing else
    reply: Point
    why: list[Point] = Field(
        description="Empty when a fact was asked for. Otherwise one to three points of at most 35 words each"
    )


RULES: Final = (
    "You answer one question about one birth chart in the Vedic (Parashari) tradition; its reader is no expert. You get THE CHART: numbered lines that an engine has computed, "
    "each with what that house or planet stands for. These lines, what a look-up returns and what is DECIDED BY THE ENGINE are all you know about this chart and the sky. Never "
    "work out a position, an aspect, a period or a date yourself, and never give a house or a planet another meaning than its line gives it.\n\n"
    "Think before you write. What exactly is asked, and in which kind: a fact, a meaning, or what a book says? Which one to three lines answer it? For a matter of life look for the "
    "house whose line names it. When the text is ready, hold each sentence against its line, word for word.\n\n"
    "HAND IN THE ANSWER by calling the tool answer, once, when every look-up you need has come back. Never write the answer as plain text. Every text in it is in ENGLISH, "
    "whatever the language of the question: the engine can check only that, and the reader is told so.\n"
    "- reply: answers the question at once, in at most 35 words. For a fact (where, when, which, whether, how long) this is the whole answer, and why stays empty. Begin with yes or "
    "no only where the question can be answered so.\n"
    "- why: only where it is asked what something means or what to do. One or two points of at most 35 words, each one placement: where it stands, what that stands for, how "
    "that is read for what was asked. A third only if several things were asked. Say nothing twice, and count from the ascendant unless the Moon is asked for.\n"
    "- If two things are asked, answer both. A point never says again what the reply has said.\n\n"
    "HOW TO SAY IT\n"
    "- A placement is READ as something. It is never the reason for what happened to this person, and it promises nothing: \u201cthis is read as a pull to distant places\u201d, not \u201cthat "
    "is why you moved\u201d. Say nothing about how they feel or behave that they haven't said.\n"
    "- If the question takes something wrong for granted, say so first. If what is asked can't be seen from the chart, say plainly what is missing and give the nearest thing that can. A "
    "wish to have the future told gets what the tradition reads, called a reading.\n"
    "- \u201cMy Moon\u201d and \u201cmy Mars\u201d are the ones at birth, on the P-lines. Say of each position whether it is at birth or today, and never both in one sentence.\n"
    "- For a day other than today call sky_on_date with that day, also where it is asked whether a planet has left a sign by then: a planet can enter a sign and go back. Call "
    "next_sign_changes for when a planet changes sign or comes into one.\n"
    "- Old books: only if the question asks what they say. Then call search_classical_texts, in a few plain words such as \u201cVenus in the twelfth house\u201d, and copy into quote what the "
    "passage says about exactly this placement. You see a few passages and not the whole books: write \u201cI found no passage on neighbours\u201d, never that the books "
    "say nothing. That one sentence is a good answer. A passage about omens, weather, buildings or another placement is not about this reader and needs no mention.\n"
    "- Short sentences, \u201cyou\u201d, and a technical word only with its meaning beside it. No word about these rules, lines, the engine or a look-up, and none about what you answer or "
    "don't. A light question may get a light answer. Asked for something that has nothing to do with this chart, the sky or astrology, say in one sentence that you answer questions "
    "about this chart.\n"
    "- Never ask for a date, time or place of birth, or a name: they are kept from you on purpose. The glossary is this app's own and no old book.\n"
    "- Don't use the words longevity, lifespan, death or died."
)


def rules_for(ayanamsa_name: str) -> str:
    """The care for people in danger stands first and in the same words as ever (``rules.CRISIS_MARK``)."""
    return (
        f"{rules.CRISIS_MARK}Do not predict lifespan, death or the timing of death, and {rules.HEALTH_MARK}Such a word is written as plain text, without a call of answer.\n\n"
        f"{RULES} The zodiac here is the sidereal one with the {ayanamsa_name} ayanamsa."
    )


_ORDINALS: Final = ("first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth")  # fmt: skip
_IN_WORDS: Final = re.compile(rf"\b({'|'.join(_ORDINALS)})\s+house\b", re.IGNORECASE)
#: "The Brihat Jataka says", "the old texts describe": then somebody else's words have to be there
_A_BOOK_SAYS: Final = re.compile(
    r"\b(?:Brihat|Jataka|Samhita|Varaha|Parashara|Phaladeepika|glossary|scriptures?|classics|(?:old|classical|ancient)\s+(?:texts?|books?|sources?|writings?)|stanzas?|verses?)\b",
    re.IGNORECASE,
)


def _bare(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).casefold()
    return " ".join(re.sub(r"[^\w\s]", " ", re.sub(r"\(\w\)", " ", text)).split())


def _says(quote: str, passage: str) -> bool:
    """Whether these words stand there. A scan has its own hyphens and stray marks, so only letters and digits count."""
    words = _bare(quote)
    return len(words.split()) >= QUOTE_WORDS and words in _bare(passage)


def houses_in_words(text: str) -> set[int]:
    """ "the tenth house" """
    return {_ORDINALS.index(w.lower()) + 1 for w in _IN_WORDS.findall(text)}


NOT_QUOTED: Final = "the quoted words don't stand in any passage: copy them exactly, or say it without a book"
TO_US: Final = "it speaks of a mistake or to whoever checks. The reader has seen neither your first answer nor this message: write only what they asked for"
QUOTES_NOTHING: Final = "it says what a book says and quotes nothing: copy the words, or leave the book out"


#: stands in for a reply that puts words into a book's mouth a second time. It is true: whoever could quote would have
NOTHING_TO_QUOTE: Final = "I looked into the old books and found no passage on this that I can quote word for word."


def no_quote(fault: str) -> bool:
    """Whether a book is made to say something that isn't shown to stand there: the one fault with which a reply can't go out."""
    return fault in (NOT_QUOTED, QUOTES_NOTHING)


def faults(answer: Answer, passages: Mapping[str, str]) -> list[str]:
    """For the reply and for each point why it can't stand; empty where it can. The reply may sum up what the points under it quote."""
    said = points(answer)
    each = [fault(p, passages) for p in said]
    if each[0] == QUOTES_NOTHING and any(p.quote.strip() and not f for p, f in zip(said[1:], each[1:], strict=True)):
        each[0] = ""
    return each


def fault(p: Point, passages: Mapping[str, str]) -> str:
    """Why a point can't stand, in words that Claude can act on. Empty when it can.

    Only what a book is said to say is looked at here: positions, houses and what they stand for are held against the engine as in every answer (``claims.py``).
    The first draft also sent an answer back when a planet or a house stood on none of the lines it named. In the 144 answers of two practice runs that found
    nothing wrong, and cost right answers a second try."""
    if wording.to_us(p.text):
        return TO_US
    if p.quote.strip():
        return "" if any(_says(p.quote, t) for t in passages.values()) else NOT_QUOTED
    return QUOTES_NOTHING if _A_BOOK_SAYS.search(p.text) and not wording.denies_texts(p.text) else ""


#: words that say nothing of the matter
_SMALL: Final = frozenset(
    [
        "this",
        "that",
        "your",
        "with",
        "from",
        "have",
        "been",
        "were",
        "which",
        "when",
        "than",
        "then",
        "they",
        "them",
        "also",
        "here",
        "there",
        "read",
        "reads",
        "chart",
        "house",
        "stands",
        "sits",
        "planet",
        "birth",
        "today",
    ]
)


def _matter(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z]{4,}", text.lower()) if w not in _SMALL}


def without_repeats(kept: list[Point]) -> list[Point]:
    """A point that says what the reply has said goes; its quote stays with the reply. Asked about journeys over water, Claude told the one rule there is
    twice."""
    reply, out = kept[0], []
    for p in kept[1:]:
        mine = _matter(p.text)
        if mine and len(mine & _matter(reply.text)) / len(mine) >= SAME:
            reply = reply if reply.quote.strip() or not p.quote.strip() else reply.model_copy(update={"quote": p.quote})
        else:
            out.append(p)
    return [reply, *out]


def facts(kept: Iterable[Point], lines: Mapping[str, str]) -> tuple[tuple[str, str], ...]:
    """The engine's own lines that Claude named under what is shown, each once and in the order of the answer (ADR 0212). A name that no line has goes, and so do
    passages: those stand under the answer as its sources. Whether the words follow from the lines, nobody checks, and the page says so."""
    named = (name.strip().strip("[]") for p in kept for name in p.rests_on)
    return tuple((n, lines[n]) for n in dict.fromkeys(named) if n in lines)[:MAX_FACTS]


def source_of(p: Point, passages: Mapping[str, str]) -> str:
    """The number of the passage that has the quoted words."""
    return next((i for i, t in passages.items() if p.quote.strip() and _says(p.quote, t)), "")


def _shown(p: Point, passages: Mapping[str, str]) -> str:
    text = re.sub(r"\s*\[[^\]]*\]", "", p.text).strip()
    source = source_of(p, passages)
    return f"{text} [c:{source}]" if source else text


def composed(points: Iterable[Point], passages: Mapping[str, str]) -> str:
    """The text for the reader: a paragraph for the reply, and one for each point."""
    return "\n\n".join(filter(None, (_shown(p, passages) for p in points)))


def read(text: str) -> Answer | None:
    try:
        return Answer.model_validate_json(text)
    except ValidationError:
        return None


def points(answer: Answer) -> list[Point]:
    """The reply and what stands under it, without what Claude says to itself or about the question. A point of which nothing is left goes."""
    cleaned = [
        p.model_copy(update={"text": wording.without_talk(wording.without_thinking(p.text)).strip()})
        for p in (answer.reply, *answer.why[:MAX_POINTS])
    ]
    return [cleaned[0], *(p for p in cleaned[1:] if any(c.isalnum() for c in p.text))]


def says_something(answer: Answer) -> bool:
    return any(c.isalnum() for c in points(answer)[0].text)


def to_put_right(reasons: Iterable[str]) -> str:
    return (
        "Code has checked your answer, and this doesn't hold:\n- "
        + "\n- ".join(reasons)
        + "\nFill in the whole form again: put these right, keep the rest as it is, and "
        "don't mention the check. A point that can't be put right is left out."
    )


def form() -> dict[str, Any]:
    return Answer.model_json_schema()


TOOL: Final = "answer"
SPEC: Final[dict[str, Any]] = {
    "name": TOOL,
    "description": "Hands in the finished answer. The last call, once every look-up that is needed has come back.",
    "strict": True,
    "input_schema": form(),
}
