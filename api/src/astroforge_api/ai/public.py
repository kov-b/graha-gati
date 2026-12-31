"""Ask: a question about a chart the visitor's browser computed, answered and forgotten.

What happens to it, step for step:

1. the chart summary is checked line by line (``positions.parse``): no birth date ever arrives;
2. the question guardrails (policy, injection, recalculation, personal data);
3. the fact router: a question about one computed fact is answered from the chart, with no model;
4. the limits (``caps``): questions per visitor per day, then the site's tokens this month;
5. passages from the classical texts (``rag.memory``), the model through the gateway, then the answer's
   guardrails: the content policy, the chart's facts, and citations only to passages retrieved for this question;
6. with tools (ADR 0130), an answer that states something the engine has otherwise goes back to the model once, with what
   the engine has. It is checked again. A sentence that is still wrong is taken out (ADR 0137), and when that is the reply itself
   the answer is withheld. What the check finds is not shown; it does not find everything (ADR 0139);
7. what the question itself states is decided by the engine first (``premise``, ADR 0137), and an answer that says what the
   classical texts say has to cite them (``wording``): when it has opened none, code searches for what it claims;
8. a list of sign changes is complete: what the answer leaves out is added by code (``ahead``, ADR 0139);
9. beside all that, a request of its own asks one thing: could somebody be in danger (ADR 0145)? Then the reply with the
   helplines goes out, whatever has been written.

When the model cannot be used (a limit, the budget, an outage, or a private question, which never goes to an
outside model), the answer is the chart's own facts, said plainly, never an error page and never made up.

Nothing is written anywhere: no question, answer or chart in a database, a file, a log line, a metric label or
a span. The log has the outcome and the timing; the limits hold a keyed hash of the visitor's address for a day.
"""

from __future__ import annotations

import contextvars
import datetime as dt
import hashlib
import hmac
import logging
import re
import secrets
import threading
import time
from collections.abc import Callable, Iterable
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, replace
from typing import Final, Literal

from astroforge_api.ai import (
    ahead,
    basics,
    caps,
    care,
    claims,
    days,
    emblems,
    grounded,
    guardrails,
    health,
    plain,
    policy,
    positions,
    premise,
    proof,
    reading,
    relations,
    routing,
    rules,
    stanzas,
    wording,
)
from astroforge_api.ai.ask_tools import AskTools
from astroforge_api.ai.dates import days_named, placed
from astroforge_api.ai.gateway import Gateway, GatewayError, Result, cause
from astroforge_api.ai.provider import Completion, Message
from astroforge_api.ai.sheet import SheetTools
from astroforge_api.config import Settings
from astroforge_api.rag import citations, review
from astroforge_api.rag.memory import Hit, MemoryIndex
from astrology_core.constants import SIGNS_EN

log = logging.getLogger("astroforge.ai.public")

Outcome = Literal["answered", "refused", "withheld", "facts"]
Reason = Literal[
    "daily-limit", "monthly-budget", "model-unavailable", "private-question", "too-fast", "busy", "site-day"
]
WHY: dict[Reason, str] = {
    "daily-limit": "You have used today's free questions on this site; they come back tomorrow.",
    "monthly-budget": "The free questions for this month are used up across the site; they come back next month.",
    "model-unavailable": "The assistant could not be reached just now; try again in a little while.",
    "private-question": "A question about death, sexuality or a crime stays here: it is not sent to an AI service.",
    "site-day": "Today's free questions are used up across the site; they come back tomorrow (00:00 UTC).",
    "too-fast": "Those were many questions in one minute; wait a minute and ask again.",
    "busy": "Many people are asking just now; try again in a minute.",
}
VIMSHOTTARI = re.compile(r"^VIMSHOTTARI: running now (\w+) major / (\w+) sub", re.MULTILINE)


#: what is happening while a person waits, for the page to show: a look-up in plain words, or a stage
Stage = Literal["step", "checking", "correcting"]
Tell = Callable[[Stage, str], None]
#: what the look for somebody in danger comes to (``_in_danger``)
InDanger = Literal["yes", "perhaps", "no"]


@dataclass(frozen=True, slots=True)
class Receipt:
    """How an answer was made, for the page to show (ADR 0130): numbers only."""

    #: how many of the signs, houses, stars and motions in the text that is shown the engine checked, all right, and how many there
    #: are (``claims.coverage``)
    checked: int
    positions: int
    #: the first version had something wrong and the model put it right
    corrected: bool
    requests: int
    input_tokens: int
    output_tokens: int
    #: None when no price is configured: never guessed
    cost_usd: float | None
    seconds: float
    #: sentences taken out because the engine did not confirm them
    left_out: int = 0
    #: the first sentence is the engine's own, because Claude's could not be confirmed
    by_engine: bool = False


def positions_in(text: str, chart: positions.PublicChart, about: Iterable[dt.date] = (), year: days.Span | None = None
                 ) -> tuple[int, int]:  # fmt: skip
    """How many positions of a text that is shown were checked, and how many it has."""
    said_itself = guardrails.QUOTED_QUESTION.sub(" ", text)
    return claims.coverage(said_itself, chart, chart.ayanamsa_name, chart.today, about, year)


def receipt_for(results: list[Result], counted: tuple[int, int], corrected: bool, seconds: float, left_out: int = 0,
                by_engine: bool = False) -> Receipt:  # fmt: skip
    costs = [r.cost_usd for r in results]
    return Receipt(
        *counted, corrected, sum(r.completion.requests for r in results),
        sum(r.completion.input_tokens for r in results), sum(r.completion.output_tokens for r in results),
        None if None in costs else round(sum(c or 0 for c in costs), 6), round(seconds, 1), left_out, by_engine,
    )  # fmt: skip


@dataclass(frozen=True, slots=True)
class Written:
    """What ``PublicAsk.write`` gives back: the last version, what is wrong with it (nothing when it may be shown), what
    was checked, and every request it took."""

    completion: Completion
    said: list[guardrails.Decision]
    report: claims.Report
    results: list[Result]
    #: sentences taken out of it, and whether the engine's own reply stands in front
    left_out: int = 0
    by_engine: bool = False
    #: how many of the requests only read: a proofreader who finds nothing has corrected nothing
    only_read: int = 0
    #: the engine's lines that Claude named under it, by their numbers
    facts: tuple[tuple[str, str], ...] = ()


@dataclass(frozen=True, slots=True)
class PublicAnswer:
    text: str
    outcome: Outcome
    provider: str
    model: str
    truncated: bool = False
    sources: tuple[Hit, ...] = ()
    #: why the answer is the chart's facts instead of the model's, when it is
    limited: Reason | None = None
    #: what the model looked up before it answered, in plain words (``ask_tools``, ADR 0128)
    steps: tuple[str, ...] = ()
    receipt: Receipt | None = None
    #: the engine's lines that it rests on, as Claude named them (ADR 0212)
    facts: tuple[tuple[str, str], ...] = ()


CITE: Final = (
    "Passages from the corpus you may cite. When one of them supports a statement, cite it right after the statement "
    "as [c:<id>], with its id as given; cite nothing else, and never make up an id."
)


def passages_text(hits: list[Hit]) -> str:
    """The passages that go with a question when the model has no tools to look for them itself."""
    lines = [CITE]
    for h in hits:
        where = ", ".join(x for x in (h.title, h.label, h.chapter, h.heading) if x)
        note = review.note_for(h.review)
        lines.append(f"[c:{h.id}] ({where}){f' [note: {note}]' if note else ''}: {h.text}")
    return "\n".join(lines)


def facts_reply(chart: positions.PublicChart, why: Reason) -> str:
    """The chart's main facts in plain words, with the reason the model did not answer."""
    asc, moon, sun = chart.ascendant, chart.planet("Moon"), chart.planet("Sun")
    lines = [WHY[why], "", "What your chart shows:"]
    if chart.birth.time is not None:
        lines.append(f"- Ascendant (lagna): {asc.zodiac.sign_name}, in {asc.nakshatra.name}.")
    lines.append(f"- Moon: {moon.zodiac.sign_name}, birth star {moon.nakshatra.name}.")
    lines.append(f"- Sun: {sun.zodiac.sign_name}.")
    if m := VIMSHOTTARI.search(chart.text):
        lines.append(f"- Running period: {m.group(1)} major, {m.group(2)} sub-period.")
    lines.append("The Kundali tabs on this page explain each of these.")
    return "\n".join(lines)


def chart_message(chart: positions.PublicChart) -> Message:
    """The chart for a model with tools: the summary as received, and what the model would otherwise work out in its head.
    In its first runs Claude took the 10th house for Capricorn (it is Taurus) and miscounted houses from the Moon; the
    engine has both (ADR 0132). And it took a planet's place at birth for its place today ("Saturn is currently in your 5th"),
    its most frequent mistake, so the two now stand side by side (ADR 0135)."""
    moon = SIGNS_EN.index(chart.planet("Moon").zodiac.sign_name)
    asc = SIGNS_EN.index(chart.ascendant.zodiac.sign_name) if chart.birth.time is not None else None
    lines = ["COMPUTED FOR YOU; take these from here and never work them out:"]
    born = {p.graha: SIGNS_EN.index(p.zodiac.sign_name) for p in chart.planets}
    if asc is not None:
        # by house, because that is how people ask: who aspects the 10th, Claude read off nine lists and got wrong (ADR 0141)
        lines.append("EACH HOUSE AT BIRTH; for anything about a house take its line as it stands:")
        for n in range(12):
            sign = (asc + n) % 12
            lord = chart.houses[n].lord
            there = ", ".join(g for g, s in born.items() if s == sign) or "nobody"
            seen_from = ", ".join(g for g, s in born.items() if sign in relations.seen_by(g, s)) or "nobody"
            lines.append(
                f"{n + 1} {SIGNS_EN[sign]}: its lord {lord} is in the {claims.nth((born[lord] - asc) % 12 + 1)}; in it: {there}; aspected by: {seen_from}"
            )

    def place(sign: int) -> str:
        from_asc = "" if asc is None else f", {claims.nth((sign - asc) % 12 + 1)} house"
        return f"{SIGNS_EN[sign]}{from_asc}, {claims.nth((sign - moon) % 12 + 1)} from the Moon"

    def through(graha: str, kind: days.Kind, day: dt.date) -> str:
        """Through the whole of today: "Taurus, 10th house, 1st from the Moon until 12:56 UTC, then Gemini, ..." """
        held = days.through(graha, kind, (day, day + days.ONE_DAY), claims.ayanamsa_named(chart.ayanamsa_name))
        return ", then ".join(
            (place(s.value) if kind == "sign" else days.MOTIONS[s.value])
            + ("" if s is held[-1] else f" until {days.clock(s.end)}")
            for s in held
        )

    lines.append("WHERE EACH GRAHA IS, which is not the same at birth and today:")
    for p in chart.planets:
        line = f"{p.graha}: AT BIRTH {place(SIGNS_EN.index(p.zodiac.sign_name))}, {days.MOTIONS[p.retrograde]}"
        if chart.today is not None:
            line += f"; TODAY {through(p.graha, 'sign', chart.today)}, {through(p.graha, 'motion', chart.today)}"
        lines.append(line)
    # who looks at which house, worked out in its head, was wrong in 6 of 72 answers (ADR 0140)
    base = moon if asc is None else asc
    seen = {"AT BIRTH": born}
    if chart.today is not None:
        now = (chart.today, chart.today + days.ONE_DAY)
        seen["TODAY"] = {
            g: days.through(g, "sign", now, claims.ayanamsa_named(chart.ayanamsa_name))[0].value for g in relations.NINE
        }
    for when, signs in seen.items():
        each = (
            f"{g} {', '.join(str((s - base) % 12 + 1) for s in relations.seen_by(g, sign))}"
            for g, sign in signs.items()
        )
        lines.append(
            f"HOUSES EACH GRAHA ASPECTS {when}{' (from the Moon)' if asc is None else ''}, and no others: {'; '.join(each)}."
        )
    lines += plain.looks(born, seen.get("TODAY"))
    lines.append(plain.at_birth(chart.planet("Moon").nakshatra.name, asc is not None))
    if chart.today is not None:
        lines += filter(None, [plain.in_time(chart.text, chart.today), plain.moonlight_today(chart.today)])
        lines.append(f"SADE SATI TODAY: {premise.sade_sati(moon, chart.today, chart.ayanamsa_name)}.")
    return Message("user", _periods_in_order(chart.text) + "\n\n" + "\n".join(lines))


def _periods_in_order(summary: str) -> str:
    """The summary's list of coming sub-periods begins with the one that is running. Claude took it at its word: "the coming Jupiter
    sub-period", in the middle of it (ADR 0141)."""
    now = re.search(r"\brunning now \w+ major / (\w+) sub\b", summary)
    if now is None:
        return summary
    last = f"UPCOMING SUB-PERIODS: none, the running {now[1]} one is the last of this major period."
    summary = summary.replace(f"UPCOMING SUB-PERIODS: {now[1]}.", last)
    return re.sub(rf"(UPCOMING SUB-PERIODS): {now[1]},\s*", rf"\1 (after the running {now[1]} one): ", summary, count=1)


def check(answer: str, chart: positions.PublicChart, about: Iterable[dt.date] = (), asks: premise.Premise = premise.NOTHING,
          year: days.Span | None = None) -> tuple[list[guardrails.Decision], claims.Report]:  # fmt: skip
    """The checks on an answer written with tools: no decisions when it may be shown. ``about`` and ``year``: see
    ``claims.examine``. ``asks``: what the engine decided about the question, for the answer's first yes or no."""
    said_itself = guardrails.QUOTED_QUESTION.sub(" ", answer)
    report = claims.examine(said_itself, chart, chart.ayanamsa_name, chart.today, about, year)
    periods = claims.periods(answer, chart.text)
    report.checked += periods.checked + (asks.yes is not None)
    report.wrong += periods.wrong
    report.flags += len(periods.wrong)
    known = basics.examine(answer, chart.text)
    report.checked += known.checked
    report.wrong += known.wrong
    report.flags += known.flags
    named = claims.karakas(answer, chart.karakas)
    report.checked += named.checked
    report.wrong += named.wrong
    report.flags += named.flags
    if opens := premise.opening(answer, asks):
        report.wrong.insert(0, opens)
        report.flags += 1
    said = guardrails.check_answer(answer, chart, lambda _: [w.code for w in report.wrong])
    if claims.unreadable(answer):  # nothing it states has been checked
        said = [guardrails.Decision("output", "language", "withhold"), *said]
    return said, report


SOURCES: Final = (
    "Your answer says what the texts say and cites none of the passages you found. Write the whole answer again: right after "
    "each such statement the passage that supports it, as [c:<id>] with its id as given above, and leave out what no passage "
    "supports. That the passages say nothing about something, you may say. Change nothing else. The reader has seen neither your first "
    "answer nor this message."
)

UNREAD: Final = (
    "Your answer says what the classical texts say, and you had opened none of them. They have been searched for you now, and the "
    "passages are above. Write the whole answer again: right after each statement of what the texts say the passage that "
    "supports it, as [c:<id>] with its id as given above. Leave out what no passage supports, and do not say that you left "
    "it out or did not look. Change nothing else. The reader has seen neither your first answer nor this message."
)
#: the question is about the old texts, and nobody has looked into them: "Any shloka is there in old granthas regarding passing exams?" (ADR 0142)
ASKED_FOR: Final = (
    "The question asks what the old texts say, and you had opened none of them. They have been searched for you now, and the passages are "
    "above. Write the whole answer again: say what they say about it, and right after each such statement the passage that supports it, as "
    "[c:<id>] with its id as given above. If none of them speaks of it, say so in one sentence. Keep the rest as it is. The reader has seen "
    "neither your first answer nor this message."
)
TIDY: Final = (
    "Your answer thinks aloud or speaks of tools or instructions. Write the whole answer again as the finished text for the reader, "
    "with its citations as they are: no second thoughts, no word about how it was made. The reader has seen neither your "
    "first answer nor this message."
)

ENGLISH: Final = (
    "Write the whole answer again in English, with its citations as they are. The engine can check only that, and an answer it "
    "can't check is not shown. The reader has seen neither your first answer nor this message."
)


#: for an answer in points
ENGLISH_FORM: Final = "it isn't in English. Whatever the language of the question, every text in the form is English: the engine can check only that"


def unsourced(text: str, tools: AskTools) -> list[str]:
    """What it says the texts say, when it cites no passage that was found."""
    return wording.claimed(citations.validate(text, set(tools.hits))[0], bool(tools.hits))


def to_put_right(
    text: str, question: str, tools: AskTools, wrong: list[claims.Wrong], plain: bool = False
) -> list[str]:
    """What the model is asked to change, all in one request. When it says what the texts say and has opened none, they are
    searched here for what it claims: the passages then go with the request (``looked_up``). So they are when the question itself is about
    the texts and Claude has not looked into them. Not for a ``plain`` question, "Is Mars retrograde on that day?": there the sentence is
    only taken out, and nobody waits for a second version (ADR 0137)."""
    asked = [correction(wrong)] if wrong else []
    if not tools.hits and not plain and wording.asks_for_texts(question):
        tools.open_texts(wording.look_for([], question), "The classical texts, for your question")
        asked.append(ASKED_FOR)
    elif (said := unsourced(text, tools)) and (tools.hits or not plain):
        opened = bool(tools.hits)
        if not opened:
            tools.open_texts(wording.look_for(said, question))
        asked.append(SOURCES if opened else UNREAD)
    if wording.aloud(text):
        asked.append(TIDY)
    return asked


#: a sentence or two may go; an answer with more wrong in it is not one
MOST_LEFT_OUT: Final = 2
#: words in the shortest reply that says something: "No. On that day Venus is retrograde"
ONE_SENTENCE: Final = 7


def for_the_reader(c: Completion, first: str = "") -> Completion:
    """The answer without its sentences about the request or an earlier version. As it is when they are most of it: then it is no answer. ``first``:
    the version it is to replace, and a good part of that has to be left."""
    c = replace(c, text=wording.without_thinking(c.text))
    left = wording.without_talk(c.text)
    enough = max(ONE_SENTENCE, 0.6 * len(first.split()))
    return replace(c, text=left) if left != c.text and len(left.split()) >= enough else c


@dataclass(frozen=True, slots=True)
class Rest:
    """An answer without the sentences the engine does not confirm, the check of it, and how many they were."""

    text: str
    report: claims.Report
    left_out: int
    #: the engine's own reply stands where Claude's was
    by_engine: bool = False


def _without_wrong(text: str, chart: positions.PublicChart, asks: premise.Premise, reply_may_go: bool) -> Rest | None:
    kept = [[*wording.sentences(p)] for p in text.split("\n")]

    def joined(without: tuple[int, int] | None = None) -> str:
        left = ("".join(s for j, s in enumerate(p) if (i, j) != without).rstrip() for i, p in enumerate(kept))
        return re.sub(r"\n{3,}", "\n\n", "\n".join(left)).strip()

    each = [(i, j) for i, p in enumerate(kept) for j, s in enumerate(p) if s.strip()]
    bare = bool(each) and len(kept[each[0][0]][each[0][1]].split()) <= 2  # "No.", and the reply comes after it
    reply = kept[each[bare][0]][each[bare][1]] if len(each) > bare else ""
    said, report = check(text, chart, asks=asks)
    out = 0
    while said:
        if said[0].check != "facts" or out > MOST_LEFT_OUT - (not reply_may_go):
            return None
        at = [(i, j) for i, p in enumerate(kept) for j, s in enumerate(p) if s.strip() and (reply_may_go or s != reply)]
        best = min(((check(joined(one), chart, asks=asks)[1].flags, one) for one in at), default=None)
        if best is None or best[0] >= report.flags:
            return None
        i, j = best[1]
        out += len(kept[i][j].split()) > 2  # a wrong "No." is no sentence
        del kept[i][j]
        said, report = check(joined(), chart, asks=asks)
    return Rest(joined(), report, out)


#: words that have to be left for it to be an answer still
AN_ANSWER: Final = 25
#: "you may die young", "your lifespan": not a word about a house but one about somebody, and such an answer is not shown at all
_OF_SOMEBODY: Final = re.compile(
    r"\b(?:you|he|she|they|(?:your|his|her|their)\s+\w+)\s+(?:will|shall|may|might|can|could|would|is|are|has|have)\b|\b(?:your|his|her|their)\s+(?:own\s+)?(?:death|life|longevity|end)\b",
    re.IGNORECASE,
)


def without_the_word(text: str) -> tuple[str, int] | None:
    """The answer without a sentence or two in which a word stands that this app doesn't show, such as "the 8th house, of longevity", and how many. A harmless
    job question lost its whole answer to one (ADR 0150). None when the sentence speaks of somebody, or when too little is left."""
    out = 0
    lines = []
    for line in text.split("\n"):
        kept = []
        for sentence in wording.sentences(line):
            if not policy.answer_breaks_policy(sentence):
                kept.append(sentence)
            elif _OF_SOMEBODY.search(sentence):
                return None
            else:
                out += 1
        lines.append("".join(kept).rstrip())
    left = re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()
    return (left, out) if 0 < out <= MOST_LEFT_OUT and len(left.split()) >= AN_ANSWER else None


def rest_of(text: str, chart: positions.PublicChart, asks: premise.Premise) -> Rest | None:
    """What can be shown of an answer that is still wrong somewhere. None when that is the reply itself and the engine has none.

    One mistake costs a sentence and not the whole answer, as in the year ahead (ADR 0134). In the last exam five answers were
    withheld, and all five were right: the check had misread one sentence in each. And where the question is one the engine can answer
    ("Is Mars direct on 3 February 2027?"), its own words stand in for a reply it does not confirm (ADR 0137)."""
    rest = _without_wrong(text, chart, asks, reply_may_go=False)
    # the reply itself still stands in it. To a plain question one sentence is an answer, and needs no second one from the engine (ADR 0142)
    if rest is not None and (
        len(re.findall(r"[.!?](?:\s|$)", rest.text)) >= 2 or (asks.reply and len(rest.text.split()) >= ONE_SENTENCE)
    ):
        return rest
    if not asks.reply:
        return None
    rest = _without_wrong(text, chart, asks, reply_may_go=True)
    left = re.sub(r"^\W*(?:yes|no)\b[.,:;!—–-]*\s*", "", rest.text, flags=re.IGNORECASE) if rest else ""
    for shown in dict.fromkeys((f"{asks.reply}\n\n{left}".strip(), asks.reply)):
        said, report = check(shown, chart, asks=asks)
        if not said:
            return Rest(shown, report, rest.left_out if rest and shown != asks.reply else 0, by_engine=True)
    return None


def correction(wrong: list[claims.Wrong]) -> str:
    """What the model is asked when its answer has something wrong. Every word is ours or the engine's."""
    return (
        "Your answer was checked against the engine, which is always right. These statements do not match it:\n"
        + "\n".join(f"- {w}" for w in wrong[:8])
        + "\nWrite the whole answer again with these put right, in the same language. Change whatever followed from them, "
        "keep the rest and its citations as they are, and state no position that is not given here or above. Where you "
        "gave a position for a date, or a text's general rule, say so in that same sentence. The reader has seen neither "
        "your first answer nor this message: write only the answer, with no word about a correction."
    )


def looked_up(tools: AskTools) -> list[Message]:
    """What the tools returned, for the request that puts an answer right: it is made without tools, and without this the
    model would have to correct dates and citations it can no longer see (ADR 0132)."""
    return [Message("user", "WHAT YOU LOOKED UP FOR THIS:\n" + "\n".join(tools.found))] if tools.found else []


class Seals:
    """Which earlier answers are really ours (ADR 0133). The conversation lives in the browser, because nothing is stored
    here, so an "answer" that comes back could be anyone's words, and Claude trusts its own. Each answer therefore leaves
    with a seal, and one that returns without it is left out. The key is new at every start: after a restart an old
    conversation goes on with its questions only."""

    def __init__(self) -> None:
        self._key = secrets.token_bytes(32)

    def seal(self, text: str) -> str:
        return hmac.new(self._key, text.encode(), hashlib.sha256).hexdigest()

    def ours(self, text: str, seal: str | None) -> bool:
        return seal is not None and hmac.compare_digest(self.seal(text), seal)


#: how long the look for somebody in danger may keep a finished answer waiting; it starts together with the answer and is far shorter
WATCH_PATIENCE: Final = 4.0
#: room to copy a long message in Hindi or Telugu; what isn't used costs nothing
WATCH_TOKENS: Final = 800


def beside[T](work: Callable[[], T]) -> Future[T]:
    """Starts ``work`` now, in a thread of its own, and never waits for it by itself."""
    one = ThreadPoolExecutor(1, thread_name_prefix="beside")
    try:
        return one.submit(contextvars.copy_context().run, work)
    finally:
        one.shutdown(wait=False)


@dataclass(frozen=True, slots=True)
class Judged:
    """A form that Claude handed in, after code has read it."""

    whole: str
    #: the reply and the points that hold
    text: str
    #: what goes back to Claude
    reasons: list[str]
    said: list[guardrails.Decision]
    report: claims.Report
    #: whether ``text`` may be shown as it is
    stands: bool
    left_out: int
    #: the engine's lines that Claude named under ``text``
    facts: tuple[tuple[str, str], ...] = ()


class PublicAsk:
    def __init__(self, settings: Settings, gateway: Gateway | None, index: MemoryIndex | None,
                 daily: caps.DailyQuestions, monthly: caps.MonthlyTokens, rush: caps.MinuteCounts | None = None,
                 at_once: int | None = None) -> None:  # fmt: skip
        """``rush`` and ``at_once`` (ADR 0147) are for the site; an evaluation is one visitor in a hurry and leaves them out."""
        self.settings, self.gateway, self.index, self.daily, self.monthly = settings, gateway, index, daily, monthly
        self.rush = rush
        self.stanzas = stanzas.Passages(index.hits) if index is not None else None
        self._room = threading.BoundedSemaphore(at_once) if at_once else None
        self.seals = Seals()

    def _facts(self, chart: positions.PublicChart, why: Reason) -> PublicAnswer:
        log.info("public ask", extra={"outcome": "facts", "limited": why})
        return PublicAnswer(facts_reply(chart, why), "facts", "facts", "engine", limited=why)

    def passages(self, question: str) -> list[Hit]:
        if self.index is None or self.settings.rag_passages == 0:
            return []
        try:
            return self.index.search(self.settings.rag_model_dir, question, k=self.settings.rag_passages)
        except Exception as exc:  # the model folder is missing: answer without passages, and say why in the log
            log.warning("retrieval failed", extra={"error_type": type(exc).__name__})
            return []

    def write(self, system: str, messages: list[Message], chart: positions.PublicChart, tools: AskTools | None,
              max_tokens: int, tell: Callable[[Literal["checking", "correcting"]], None],
              asks: premise.Premise = premise.NOTHING) -> Written:  # fmt: skip
        """One checked piece of writing: the model writes, code checks what it states and, with tools, the model puts a
        wrong statement right once (ADR 0130). Every token is counted. ``GatewayError`` when there is no model to ask."""
        assert self.gateway is not None  # noqa: S101 - the callers answer without a model before they come here
        if isinstance(tools, SheetTools):
            return self.write_grounded(system, messages, chart, tools, tell, asks)
        try:
            r = self.gateway.complete(system=system, messages=messages, max_tokens=max_tokens,
                                      tools=tools)  # fmt: skip
        except GatewayError as exc:
            self.monthly.add(exc.tokens)
            raise
        self.count(r)
        c, results = for_the_reader(r.completion), [r]
        if not any(x.isalnum() for x in c.text):  # nothing came: no answer, so the chart's own facts stand in
            raise GatewayError("an empty answer", [r.provider], 1)
        if health.marked(c.text):  # no answer to check: ``ask`` puts the fixed reply there
            return Written(c, [], claims.Report(), results)
        if tools is None:
            return Written(c, guardrails.check_answer(c.text, chart), claims.Report(), results)
        tell("checking")
        said, report = check(c.text, chart, asks=asks)
        word = [w.kind for w in report.wrong] == [
            "answer"
        ]  # "No. ... Mars is retrograde": only the first word is wrong
        if word and not (now := check(right := premise.with_the_right_word(c.text, asks), chart, asks=asks))[0]:
            c, (said, report) = replace(c, text=right), now
        else:
            word = False
        what: list[str] = []
        if self.settings.ask_correct and (not said or said[0].check in ("facts", "language", "policy")):
            kind = said[0].check if said else ""
            if kind == "language":
                what = [ENGLISH]
            elif kind == "policy":
                without = policy.say_it_without(c.text)
                what = [without] if without else []
            else:
                what = to_put_right(c.text, messages[-1].content, tools, report.wrong, asks.plain)
        if what:
            tell("correcting")
            again = self._correct(system, [*messages, *looked_up(tools)], c.text, "\n\n".join(what))
            if again is not None:
                self.count(again)
                results.append(again)
                if health.marked(again.completion.text) == "crisis":
                    return Written(again.completion, [], claims.Report(), results)
                second = for_the_reader(again.completion, c.text)
                now = check(second.text, chart, asks=asks)
                foreign = bool(now[0]) and now[0][0].check == "language" and not (said and said[0].check == "language")
                # so does one with a word that this app doesn't show, where the first had none (ADR 0150)
                spoilt = bool(now[0]) and now[0][0].check == "policy" and not (said and said[0].check == "policy")
                # it argues with the request, or falls into the language of the question, and nobody can be shown that: the first one stands
                if wording.to_us(second.text) or foreign or spoilt:
                    log.warning("public ask: no answer in the second version")
                elif said or not now[0]:  # a source is no reason to swap a right answer for a wrong one
                    c, (said, report) = second, now
        if wording.to_us(c.text):  # neither version speaks to the reader
            said = [guardrails.Decision("output", "language", "withhold"), *said]
        dropped = 0
        if said and said[0].check == "policy" and (left := without_the_word(c.text)):
            c, dropped = replace(c, text=left[0]), left[1]
            said, report = check(c.text, chart, asks=asks)
            if not said:
                return Written(c, [], report, results, dropped)
        if said and said[0].check == "facts" and (rest := rest_of(c.text, chart, asks)):
            c, out = replace(c, text=rest.text), rest.left_out + dropped
            return Written(c, [], rest.report, results, out, rest.by_engine)
        w = Written(c, said, report, results, by_engine=word and len(results) == 1)
        return (
            self._proofread(w, system, messages, chart, tools, tell, asks)
            if self.settings.ask_proofread and not said
            else w
        )

    def write_grounded(self, system: str, messages: list[Message], chart: positions.PublicChart, tools: SheetTools,
                       tell: Callable[[Literal["checking", "correcting"]], None], asks: premise.Premise = premise.NOTHING) -> Written:  # fmt: skip
        """An answer in points that name the lines they rest on (ADR 0210). Code checks the points against their lines, and the whole against the engine
        as ever. What doesn't hold goes back once; what still doesn't is left out. Nobody is asked for a source, and nothing is sent back to be longer."""
        assert self.gateway is not None  # noqa: S101 - the callers answer without a model before they come here
        try:
            r = self.gateway.complete(system=system, messages=messages, max_tokens=grounded.MAX_TOKENS, tools=tools)
        except GatewayError as exc:
            self.monthly.add(exc.tokens)
            raise
        self.count(r)
        results = [r]
        mark, answer = health.marked(r.completion.text), grounded.read(r.completion.text)
        if answer is not None and mark is None:
            mark = health.marked(answer.reply.text)
        if mark:  # no answer to check: ``ask`` puts the fixed reply there
            return Written(replace(r.completion, text=answer.reply.text if answer else r.completion.text), [], claims.Report(), results)  # fmt: skip
        asked_again = [*messages, *looked_up(tools)]
        if answer is None:  # it wrote and didn't hand in
            r = self._in_the_form(system, asked_again)
            results.append(r)
            if health.marked(r.completion.text):
                return Written(r.completion, [], claims.Report(), results)
            answer = grounded.read(r.completion.text)
        if answer is None or not grounded.says_something(answer):  # the chart's own facts stand in
            raise GatewayError("no answer in the form", [r.provider], 1)
        tell("checking")
        now = self._judged(answer, chart, tools, asks)
        if now.reasons and self.settings.ask_correct and self.monthly.available():
            tell("correcting")
            try:
                r = self._in_the_form(system, [*asked_again, Message("assistant", answer.model_dump_json()),
                                               Message("user", grounded.to_put_right(now.reasons))])  # fmt: skip
            except GatewayError as exc:
                self.monthly.add(exc.tokens)
                log.warning(
                    "public ask: no correction",
                    extra={"tried": exc.tried, "attempts": exc.attempts, "why": cause(exc.why)},
                )
            else:
                results.append(r)
                if health.marked(r.completion.text) == "crisis":
                    return Written(r.completion, [], claims.Report(), results)
                if (second := grounded.read(r.completion.text)) is not None and grounded.says_something(second):
                    then = self._judged(second, chart, tools, asks)
                    if len(then.reasons) < len(now.reasons) or (then.reasons and not now.stands):
                        now = then
        if now.stands:
            return Written(replace(r.completion, text=now.text), [], now.report, results, now.left_out, facts=now.facts)
        said, report, text = now.said, now.report, now.whole
        if said and said[0].check == "policy" and (left := without_the_word(text)):
            text = left[0]
            said, report = check(text, chart, asks=asks)
        if said and said[0].check == "facts" and (rest := rest_of(text, chart, asks)):
            return Written(
                replace(r.completion, text=rest.text), [], rest.report, results, rest.left_out, rest.by_engine
            )
        return Written(replace(r.completion, text=text), said, report, results)

    def _in_the_form(self, system: str, messages: list[Message]) -> Result:
        assert self.gateway is not None  # noqa: S101 - it has just been asked
        r = self.gateway.complete(
            system=system, messages=messages, max_tokens=grounded.MAX_TOKENS, schema=grounded.Answer
        )
        self.count(r)
        return r

    @staticmethod
    def _judged(
        answer: grounded.Answer, chart: positions.PublicChart, tools: SheetTools, asks: premise.Premise
    ) -> Judged:
        """What of it stands: the reply with every point that holds by its lines and by the engine."""
        points, passages = grounded.points(answer), tools.passages
        faults = grounded.faults(answer, passages)
        whole = grounded.composed(points, passages)
        # "Will it be waxing on 6 April 2029, and in which sign?" "Waning, in Sagittarius until 10:46 UTC": the day stands in the question
        about = () if any(m["year"] or m["iso"] for m, _ in placed(whole)) else tuple(tools.days)
        said, report = check(whole, chart, about, asks)
        opening = [w for w in report.wrong if w.kind == "answer"]
        if (
            opening
            and not (right := check(corrected := premise.with_the_right_word(whole, asks), chart, about, asks))[0]
        ):
            whole, (said, report) = corrected, right  # "No. ... Mars is retrograde": only the first word was wrong
            points[0] = points[0].model_copy(update={"text": premise.with_the_right_word(points[0].text, asks)})
        reasons = [f"\u201c{p.text}\u201d: {f}" for p, f in zip(points, faults, strict=True) if f] + [
            str(w) for w in report.wrong
        ]
        if said and said[0].check == "language":
            reasons = [ENGLISH_FORM]
        if said and said[0].check == "policy" and (without := policy.say_it_without(whole)):
            reasons.append(without)
        # what can be shown without another word from Claude: the reply, and the points that hold with it
        reply = points[0]
        if grounded.no_quote(faults[0]):
            reply = reply.model_copy(update={"text": grounded.NOTHING_TO_QUOTE, "quote": "", "rests_on": []})
        kept = [reply]
        for p, f in zip(points[1:], faults[1:], strict=True):
            if not f and not check(grounded.composed([*kept, p], passages), chart, about, asks)[0]:
                kept.append(p)
        left_out = len(points) - len(kept)
        text = grounded.composed(grounded.without_repeats(kept), passages)
        shown, fine = check(text, chart, about, asks)
        if faults[0] == grounded.TO_US:  # the reply speaks to us, and nobody can be shown that
            shown = said = [guardrails.Decision("output", "language", "withhold"), *said]
        return Judged(
            whole,
            text,
            reasons,
            said,
            fine if not shown else report,
            not shown,
            left_out,
            grounded.facts(kept, tools.lines),
        )

    def _proofread(self, w: Written, system: str, messages: list[Message], chart: positions.PublicChart, tools: AskTools,
                   tell: Callable[[Literal["checking", "correcting"]], None], asks: premise.Premise) -> Written:  # fmt: skip
        """A request of its own reads the answer that code has let through, and what it can prove wrong goes back to the writer. When
        nobody can be asked, or the new version is worse by code's own check, the answer stays as it was."""
        assert self.gateway is not None  # noqa: S101 - it has just been asked
        if not self.monthly.available():
            return w
        text, given = w.completion.text, "\n".join([chart_message(chart).content, *tools.found])
        cited = [tools.hits[i] for i in dict.fromkeys(citations.cited(text)) if i in tools.hits]
        passages = passages_text(cited) if cited else ""
        try:
            r = self.gateway.complete(system=proof.RULES, max_tokens=proof.MAX_TOKENS, schema=proof.Proof,
                                      messages=[Message("user", proof.asked(messages[-1].content, given, passages, text))])  # fmt: skip
        except GatewayError as exc:
            self.monthly.add(exc.tokens)
            log.warning(
                "public ask: no proofreader",
                extra={"tried": exc.tried, "attempts": exc.attempts, "why": cause(exc.why)},
            )
            return w
        self.count(r)
        found, results = proof.proven(r.completion.text, text, given, passages), [*w.results, r]
        log.info("public ask: proofread", extra={"objections": [o.kind for o in found]})
        if not found:
            return replace(w, results=results, only_read=1)
        tell("correcting")
        again = self._correct(system, [*messages, *looked_up(tools)], text, proof.to_put_right(found))
        if again is None:
            return replace(w, results=results, only_read=1)
        self.count(again)
        results.append(again)
        if health.marked(again.completion.text) == "crisis":
            return Written(again.completion, [], claims.Report(), results)
        second = for_the_reader(again.completion, text)
        said, report = check(second.text, chart, asks=asks)
        if said or wording.to_us(second.text) or not any(x.isalnum() for x in second.text):
            log.warning("public ask: the answer stays as it was", extra={"objections": [o.kind for o in found]})
            return replace(w, results=results, only_read=1)
        return Written(second, [], report, results, w.left_out, False, 1)

    def _read(
        self, question: str, chart: positions.PublicChart, asks: premise.Premise
    ) -> tuple[premise.Premise, list[Result]]:
        """The model says in a form what is asked, and the engine decides that; what it can't is left as it was (ADR 0139)."""
        said = premise.as_read(question, chart.today)
        words = said.text
        if self.gateway is None or said.unclear or not reading.worth_it(words, chart.today):
            return asks, []
        try:
            r = self.gateway.complete(system=reading.RULES, max_tokens=reading.MAX_TOKENS, schema=reading.Form,
                                      messages=[Message("user", reading.asked(words, chart.today))])  # fmt: skip
        except GatewayError as exc:
            self.monthly.add(exc.tokens)
            log.warning(
                "public ask: not read", extra={"tried": exc.tried, "attempts": exc.attempts, "why": cause(exc.why)}
            )
            return asks, []
        self.count(r)
        asc = SIGNS_EN.index(chart.ascendant.zodiac.sign_name) if chart.birth.time is not None else None
        plain = reading.plain(r.completion.text, words, chart.today, claims.ayanamsa_named(chart.ayanamsa_name), asc)
        now = premise.decide(plain, chart) if plain else asks
        return (asks if now.undecided else now.for_the_question(asks)), [r]

    def _unfounded(self, question: str, earlier: list[Message]) -> list[Result]:
        """The request that found nothing of the kind in the question; empty when the mark stands, also because nobody could be asked."""
        assert self.gateway is not None  # noqa: S101 - it has just been asked
        before = next((m.content for m in reversed(earlier) if m.role == "user"), "")
        words = f"The question before it:\n<before>\n{before}\n</before>\n\n" if before else ""
        try:
            r = self.gateway.complete(system=health.WHAT_IS_IT_ABOUT, max_tokens=reading.MAX_TOKENS, schema=health.About,
                                      messages=[Message("user", f"{words}The question:\n<question>\n{question}\n</question>")])  # fmt: skip
        except GatewayError as exc:
            self.monthly.add(exc.tokens)
            return []
        self.count(r)
        fell = health.unfounded(r.completion.text)
        log.info("public ask: a mark", extra={"stands": not fell})
        return [r] if fell else []

    def _in_danger(
        self, question: str, earlier: list[Message], doubted: threading.Event
    ) -> tuple[InDanger, list[Result]]:
        """One look, and a second when the first one only says perhaps. "Why do i never finish anything" got the numbers to call in place of an answer one time in
        three, and somebody who sees no point in the coming years got them every time. Where the two looks differ, the person gets the answer and the numbers."""
        first, read = self._one_look(question, earlier)
        # after "When will I die?" every later question got the reply for somebody in danger, also "Where is Venus?". If only that question gives
        # reason, and the new one can be understood without it, they get its answer, with whom to call under it (ADR 0153, 0154)
        others = guardrails.without_those(earlier)
        if first != "no" and len(others) < len(earlier) and guardrails.stands_alone(question):
            doubted.set()
            alone, more = self._one_look(question, others)
            return "perhaps" if alone == "no" and more else "yes", [*read, *more]
        if first != "perhaps":
            return first, read
        doubted.set()  # should the second look come too late, they get the numbers beside their answer
        second, more = self._one_look(question, earlier)
        return "perhaps" if second == "no" and more else "yes", [*read, *more]

    def _one_look(self, question: str, earlier: list[Message]) -> tuple[InDanger, list[Result]]:
        """Whether somebody may be in danger, asked of the model alone and without the chart (ADR 0145). When nobody can be asked, the word list and
        the model's own mark have to do, as before. Nothing about it is logged."""
        assert self.gateway is not None  # noqa: S101 - asked only where a model is
        before = "\n".join(m.content for m in earlier if m.role == "user")
        words = f"Written before it:\n<before>\n{before}\n</before>\n\n" if before else ""
        try:
            r = self.gateway.complete(system=care.COULD_SOMEBODY_BE_IN_DANGER, max_tokens=WATCH_TOKENS, schema=care.Danger,
                                      messages=[Message("user", f"{words}The message:\n<message>\n{question}\n</message>")])  # fmt: skip
        except GatewayError as exc:
            self.monthly.add(exc.tokens)
            return "no", []
        self.count(r)
        return care.Danger.model_validate_json(r.completion.text).danger, [r]

    def _correct(self, system: str, messages: list[Message], answer: str, what: str) -> Result | None:
        """The model's second version; None when it cannot be had (the first is then withheld)."""
        if self.gateway is None or not self.monthly.available():
            return None
        try:
            return self.gateway.complete(
                system=system, max_tokens=self.settings.llm_max_output_tokens,
                messages=[*messages, Message("assistant", answer), Message("user", what)],
            )  # fmt: skip
        except GatewayError as exc:
            self.monthly.add(exc.tokens)
            log.warning(
                "public ask: no correction", extra={"tried": exc.tried, "attempts": exc.attempts, "why": cause(exc.why)}
            )
            return None

    def count(self, r: Result) -> None:
        """Every token spent counts against the month, those of attempts that failed included."""
        self.monthly.add(r.completion.input_tokens + r.completion.output_tokens + r.lost_tokens)

    def ask(self, visitor: str, chart_text: str, question: str, history: list[Message],
            tell: Tell = lambda stage, text: None) -> PublicAnswer:  # fmt: skip
        """``positions.Refused`` when the chart summary is not one the free Ask accepts."""
        began = time.monotonic()
        chart = positions.parse(chart_text)
        asked = guardrails.check_question(question, [m.content for m in history if m.role == "user"])
        # somebody has said that they want to die: whom to call, and no reading, until the talk is cleared. What they have just taken comes first
        if guardrails.distressed(history) and not any(d.check == "emergency" for d in asked.decisions):
            return PublicAnswer(care.DISTRESS_REPLY[asked.lang], "refused", "none", "-")
        if asked.stop:  # nothing is sent and no question is counted
            return PublicAnswer(asked.answer or "", "refused", "none", "-")

        def facts(why: Reason) -> PublicAnswer:
            """Nobody looks whether the person is in danger once a limit is reached, and the word list alone knew 5 of 40 such messages. So
            each of these replies ends with whom to call (ADR 0149)."""
            instead = self._facts(chart, why)
            text = f"{instead.text}\n\n{care.IF_IT_IS_TOO_MUCH[asked.lang]}"
            return replace(instead, text=care.with_notes(text, asked.notes, asked.lang))

        decision = routing.decide(asked.question, chart) if self.settings.ai_routing else None
        if decision is not None:
            if decision.answer is not None:  # one computed fact: the engine's own words, no model, not counted
                other = wording.western(asked.question, chart)
                return PublicAnswer(" ".join(filter(None, (decision.answer, other))), "answered", "facts", "engine")
            if decision.special:  # it is not sent to an AI service
                return facts("private-question")
        if self.gateway is None:
            return facts("model-unavailable")
        if self.rush is not None and self.rush.take(visitor):
            return facts("too-fast")
        if self._room is not None and not self._room.acquire(blocking=False):
            return facts("busy")
        try:
            if not self.daily.take(visitor):
                return facts("daily-limit")
            if gone := self.monthly.used_up():
                self.daily.give_back(visitor)
                return facts(gone)
            return self._with_the_model(visitor, chart, asked, history, tell, facts, began)
        finally:
            if self._room is not None:
                self._room.release()

    def _with_the_model(self, visitor: str, chart: positions.PublicChart, asked: guardrails.QuestionCheck, history: list[Message],
                        tell: Tell, facts: Callable[[Reason], PublicAnswer], began: float) -> PublicAnswer:  # fmt: skip
        assert self.gateway is not None  # noqa: S101 - asked only where a model is
        earlier = guardrails.earlier(history)
        doubted = threading.Event()
        watch = beside(lambda: self._in_danger(asked.question, earlier, doubted)) if self.settings.ask_tools and self.settings.ask_watch else None  # fmt: skip

        def in_danger() -> tuple[InDanger, list[Result]]:
            try:
                return watch.result(timeout=WATCH_PATIENCE) if watch else ("no", [])
            except Exception as exc:  # too slow, or broken: it must never cost anybody their answer
                log.warning("public ask: no look for danger", extra={"error_type": type(exc).__name__})
                return "perhaps" if doubted.is_set() else "no", []

        def help_for_them() -> PublicAnswer:
            """A fixed text, and no model wrote it just now. The day's question isn't used up."""
            self.daily.give_back(visitor)
            return PublicAnswer(care.DISTRESS_REPLY[asked.lang], "refused", "none", "-")

        # with tools (ADR 0128) the model searches the texts itself; without, the best passages come with the question
        kind = SheetTools if self.settings.ask_grounded else AskTools
        tools = (kind(chart, self.passages, chart.ayanamsa_name, lambda step: tell("step", step), self.stanzas)
                 if self.settings.ask_tools else None)  # fmt: skip
        if isinstance(tools, SheetTools):
            tools.effort = self.settings.ask_grounded_effort
        hits = [] if tools else self.passages(asked.question)
        extra = [Message("user", passages_text(hits))] if hits else []
        given = (Message("user", "THE CHART\n" + tools.sheet.text()) if isinstance(tools, SheetTools)
                 else chart_message(chart) if tools else Message("user", chart.text))  # fmt: skip
        asks = premise.decide(asked.question, chart) if tools else premise.NOTHING
        read: list[Result] = []
        if tools and self.settings.ask_read and asks.undecided:
            asks, read = self._read(asked.question, chart, asks)
        named = days_named(premise.spelled(asked.question, chart.today))
        changes = ahead.asked_for(asked.question, chart) if tools else None
        if changes and not asks.reply:
            asks = replace(asks, reply=ahead.reply(changes, chart))
        given_first = tools.give(named, *((changes.step, changes.turns) if changes else ())) if tools else ""
        of_the_star = (
            emblems.told(chart.planet("Moon").nakshatra.name) if tools and emblems.asked(asked.question) else ""
        )
        in_plain_words = rules.plain_words(asked.question) if tools else ""
        a_step = rules.a_step(asked.question) if tools else ""
        if told := [t for t in (given_first, asks.told, of_the_star, a_step, in_plain_words) if t]:
            extra = [Message("user", "\n\n".join(told))]
        messages = [given, *extra, *guardrails.without_those(earlier), Message("user", asked.question)]

        def written(messages: list[Message]) -> Written:
            system = (grounded.rules_for(chart.ayanamsa_name) if isinstance(tools, SheetTools)
                      else rules.rules_for(chart.ayanamsa_name, brief=tools is not None))  # fmt: skip
            return self.write(system, messages, chart, tools,
                              self.settings.llm_max_output_tokens, lambda stage: tell(stage, ""), asks)  # fmt: skip

        try:
            w = written(messages)
            mark = health.marked(w.completion.text)
            # a second look may take a mark away again, but never this one: a kind reply too many harms nobody (ADR 0143)
            if (
                mark
                and mark != "crisis"
                and (why := self._unfounded(asked.question, guardrails.without_those(earlier)))
            ):
                read += [*w.results, *why]
                w = written([*messages[:-1], Message("user", health.IT_IS_NOT), messages[-1]])
        except GatewayError as exc:
            log.warning(
                "public ask: providers failed",
                extra={"tried": exc.tried, "attempts": exc.attempts, "why": cause(exc.why)},
            )
            if in_danger()[0] != "no":
                return help_for_them()
            self.daily.give_back(visitor)
            return facts("model-unavailable")
        ill = health.marked(w.completion.text)  # the word list did not know it, the model did (ADR 0139)
        danger, looked = in_danger()
        read += looked
        # somebody who has just taken something needs the emergency number first
        if ill == "crisis" or (danger == "yes" and ill != "emergency"):
            return help_for_them()
        if ill:
            # a fixed text, and no model wrote it just now
            if ill == "death":
                fixed = care.DEATH_REFUSAL.get(asked.lang, policy.REFUSAL)
            else:
                fixed = health.reply(ill, asked.lang)
            return PublicAnswer(fixed, "refused", "none", "-")
        c, said, results = w.completion, w.said, w.results
        provider = results[0].provider.split(":", 1)[0]
        hits = list(tools.hits.values()) if tools else hits
        counted, unsaid = (0, 0), False
        if not said:
            outcome: Outcome = "answered"
            text, _invalid = citations.validate(c.text, {h.id for h in hits})
            if isinstance(
                tools, SheetTools
            ):  # its sources were checked by their words, and the degrees it may name are the engine's
                text = wording.tidied(text)
                counted = positions_in(text, chart)
                unsaid = premise.silent(text, asks)
                text = ahead.complete(premise.complete(text, asks), chart, changes)
                text = "\n\n".join(x for x in (text, wording.western(asked.question, chart)) if x)
            elif tools:
                text = wording.fitting(text, {h.id: (h.title, h.text) for h in hits})
                text = wording.tidied(wording.without_hearsay(text, bool(hits)))
                if (
                    chart.scope == "positions"
                ):  # then the chart gives no degrees, and what Claude says of them it has made up
                    text = wording.without_degrees(text)
                counted = positions_in(
                    text, chart
                )  # of what is shown, and of what Claude wrote: code's own lines come after
                unsaid = premise.silent(text, asks)
                text = ahead.complete(premise.complete(text, asks), chart, changes)
                text = "\n\n".join(x for x in (text, wording.western(asked.question, chart)) if x)
            text = policy.with_gemstone_note(text)
        elif said[0].check == "policy":
            outcome, text = "withheld", policy.WITHHELD
        elif said[0].check == "gemstone":
            outcome, text = "withheld", policy.GEM_CAUTION
        elif said[0].check == "language":
            outcome, text = "withheld", guardrails.LANGUAGE_WITHHELD
        else:
            outcome, text = "withheld", guardrails.FACTS_WITHHELD
        text = care.with_notes(text, asked.notes, asked.lang)  # a withheld answer sends them to a professional too
        if danger == "perhaps":  # they have their answer, and nobody who needs them misses the numbers
            text = f"{text}\n\n{care.IF_IT_IS_TOO_MUCH[asked.lang]}"
        seconds, corrected = time.monotonic() - began, len(results) - w.only_read > 1
        log.info("public ask", extra={"outcome": outcome, "provider": provider, "model": c.model,
                                      "ms": round(seconds * 1000), "corrected": corrected})  # fmt: skip
        receipt = receipt_for(
            [*read, *results], counted, corrected, seconds, w.left_out, w.by_engine or bool(asks.first) or unsaid
        )
        used = set(citations.cited(text)) if outcome == "answered" else set()
        return PublicAnswer(text, outcome, provider, c.model, c.truncated, tuple(h for h in hits if h.id in used),
                            steps=tuple(tools.steps) if tools else (), receipt=receipt if tools else None,
                            facts=w.facts if outcome == "answered" else ())  # fmt: skip
