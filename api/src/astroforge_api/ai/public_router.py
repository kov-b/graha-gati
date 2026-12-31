"""The addresses of Ask and of the year ahead: no account, nothing stored.

One address, two ways to answer. A page that sends ``Accept: text/event-stream`` hears what is happening while it waits
(ADR 0130): ``step`` for each look-up, ``checking``, ``correcting``, then ``answer`` with the same body the plain request
gets. The words of the answer are not streamed as they are written, because they have not been checked yet.
"""

from __future__ import annotations

import contextvars
import datetime as dt
import json
import logging
import queue
import threading
from collections.abc import Callable, Iterator
from typing import Any, Literal

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from astroforge_api import API_PREFIX
from astroforge_api.ai import care, positions
from astroforge_api.ai.provider import Message
from astroforge_api.ai.public import PublicAnswer, PublicAsk, Reason, Receipt
from astroforge_api.ai.year import NoReading, Reading, YearAhead
from astroforge_api.errors import ProblemError
from astroforge_api.rag.memory import Hit
from astroforge_api.schemas import StrictModel
from astroforge_api.visitor import client_address

router = APIRouter(prefix=API_PREFIX, tags=["ai"])
log = logging.getLogger("astroforge.ai.public")
#: a comment line now and then, so that nothing between the page and here closes a quiet connection
QUIET_SECONDS = 10.0
DISCLAIMER = (
    "AI-generated. Answers are written by a language model from the chart's computed facts and can be wrong. They are "
    "a study aid in the Parashari tradition, not a verdict on anyone's life, and they never predict lifespan."
)


class Turn(StrictModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=6000)
    seal: str | None = Field(
        None, max_length=64, description="For an answer: the `seal` it came with. Without it, it is left out"
    )


class PublicAskIn(StrictModel):
    question: str = Field(min_length=2, max_length=1000)
    chart: str = Field(
        min_length=40, max_length=positions.MAX_CHARS,
        description="The chart summary the page shows under 'What is sent' (scope positions or anon; never full)",
    )  # fmt: skip
    history: list[Turn] = Field(default_factory=list, max_length=10, description="Earlier turns in this box")


class SourceOut(BaseModel):
    """A passage the answer cites: where it comes from and under which licence."""

    id: str = Field(description="The chunk's id, as the answer cites it: [c:<id>]")
    title: str
    chapter: str
    heading: str
    verse: str
    licence: str


class ReceiptOut(BaseModel):
    checked: int = Field(
        description="How many of them the engine checked: a wrong sign, house, star or motion in its place would have been noticed"
    )
    positions: int = Field(
        description="How many signs, houses, stars and motions of planets the text that is shown states"
    )
    corrected: bool = Field(description="The first version had something wrong, and the model put it right")
    requests: int
    input_tokens: int
    output_tokens: int
    cost_usd: float | None
    seconds: float
    left_out: int = Field(0, description="Sentences taken out because the engine did not confirm them")
    by_engine: bool = Field(
        False, description="The first sentence is the engine's own: the model's could not be confirmed"
    )


class FactOut(BaseModel):
    """A line that the engine had written before Claude began, and that Claude named under its answer."""

    id: str = Field(description="The number of the line, such as H10 or P-Saturn")
    says: str


class PublicAskOut(BaseModel):
    answer: str
    ai_generated: bool = Field(True, description="True unless the answer is the chart's facts, from the engine")
    outcome: Literal["answered", "refused", "withheld", "facts"]
    provider: str
    model: str
    truncated: bool
    sources: list[SourceOut] = Field(default_factory=list)
    limited: Reason | None = Field(None, description="Why the answer is the chart's facts instead of the model's")
    steps: list[str] = Field(default_factory=list, description="What the model looked up before it answered")
    receipt: ReceiptOut | None = Field(None, description="How the answer was made, when a model wrote it with tools")
    facts: list[FactOut] = Field(
        default_factory=list,
        description="The engine's lines that the answer rests on, as Claude named them. That it follows from them is not checked",
    )
    seal: str = Field(description="Send it back with this answer, as it is here, when the conversation goes on")
    keep_question: bool = Field(
        False,
        description="Send this question back with every later one, however long the talk gets: somebody may be in danger",
    )
    disclaimer: str = DISCLAIMER


def _source(h: Hit) -> SourceOut:
    return SourceOut(id=h.id, title=h.title, chapter=h.chapter, heading=h.heading, verse=h.verse, licence=h.licence)


def _receipt(r: Receipt | None) -> ReceiptOut | None:
    return None if r is None else ReceiptOut(
        checked=r.checked, positions=r.positions, corrected=r.corrected, requests=r.requests, input_tokens=r.input_tokens,
        output_tokens=r.output_tokens, cost_usd=r.cost_usd, seconds=r.seconds, left_out=r.left_out,
        by_engine=r.by_engine)  # fmt: skip


def _out(a: PublicAnswer, ask: PublicAsk) -> PublicAskOut:
    return PublicAskOut(
        seal=ask.seals.seal(a.text), keep_question=a.text in care.DISTRESS_REPLY.values(),
        answer=a.text, ai_generated=a.provider not in ("facts", "none"), outcome=a.outcome, provider=a.provider,
        model=a.model, truncated=a.truncated, limited=a.limited, steps=list(a.steps), receipt=_receipt(a.receipt),
        sources=[_source(h) for h in a.sources], facts=[FactOut(id=n, says=line) for n, line in a.facts],
    )  # fmt: skip


Say = Callable[[str, dict[str, Any]], None]


def _events(work: Callable[[Say], None]) -> Iterator[str]:
    """Server-sent events. ``work`` runs in its own thread and says what happens; this passes it on."""
    said: queue.SimpleQueue[tuple[str, dict[str, Any]] | None] = queue.SimpleQueue()

    def run() -> None:
        try:
            work(lambda kind, data: said.put((kind, data)))
        except (
            Exception
        ) as exc:  # the headers are long gone: the page is told, and the log has the kind, never the text
            log.error("public ask failed", extra={"error_type": type(exc).__name__})
            said.put(("failed", {}))
        finally:
            said.put(None)

    threading.Thread(target=contextvars.copy_context().run, args=(run,), daemon=True, name="ask").start()
    while True:
        try:
            event = said.get(timeout=QUIET_SECONDS)
        except queue.Empty:
            yield ": still working\n\n"
            continue
        if event is None:
            return
        yield f"event: {event[0]}\ndata: {json.dumps(event[1], ensure_ascii=False)}\n\n"


def _stream(work: Callable[[Say], None]) -> StreamingResponse:
    return StreamingResponse(_events(work), media_type="text/event-stream",
                             headers={"cache-control": "no-store", "x-accel-buffering": "no"})  # fmt: skip


def _wants_stream(request: Request) -> bool:
    return "text/event-stream" in request.headers.get("accept", "")


def _not_accepted(exc: positions.Refused) -> ProblemError:
    return ProblemError(422, "chart-refused", "This chart summary is not accepted",
                        f"Send the page's own summary, with the birth withheld ({exc.reason}).")  # fmt: skip


@router.post(
    "/ai/ask-public",
    response_model=PublicAskOut,
    summary="Ask about a chart computed in the browser; no account, nothing stored",
    responses={422: {"description": "The chart summary is not one the free Ask accepts (chart-refused)"}},
)
def ask_public(body: PublicAskIn, request: Request) -> PublicAskOut | StreamingResponse:
    ask: PublicAsk = request.app.state.public_ask
    visitor = client_address(request)
    # an answer only when it is one of ours: the page could send any words as Claude's (ADR 0133)
    history = [
        Message(t.role, t.content) for t in body.history if t.role == "user" or ask.seals.ours(t.content, t.seal)
    ]

    def work(say: Say) -> None:
        a = ask.ask(visitor, body.chart, body.question, history, lambda stage, text: say(stage, {"text": text}))
        say("answer", _out(a, ask).model_dump(mode="json"))

    try:
        if _wants_stream(request):
            positions.parse(body.chart)  # refused with a proper status, before anything is sent
            return _stream(work)
        return _out(ask.ask(visitor, body.chart, body.question, history), ask)
    except positions.Refused as exc:
        raise _not_accepted(exc) from exc


# ---------- the year ahead (ADR 0134) ----------
class YearAheadIn(StrictModel):
    chart: str = Field(min_length=40, max_length=positions.MAX_CHARS, description="As for ask-public")


class EventOut(BaseModel):
    id: str
    day: dt.date
    kind: Literal["sign", "motion", "eclipse"]
    graha: str
    text: str


class PartOut(BaseModel):
    area: str
    title: str
    text: str
    sources: list[SourceOut]


class MomentOut(BaseModel):
    day: dt.date
    text: str
    note: str


class ReadingOut(BaseModel):
    headline: str
    opening: str
    parts: list[PartOut]
    moments: list[MomentOut]
    events: list[EventOut] = Field(description="The year as the engine computed it")
    steps: list[str] = Field(description="What Claude looked up before it wrote")
    left_out: list[str] = Field(description="Subjects that were still wrong after the correction")
    receipt: ReceiptOut | None
    disclaimer: str = DISCLAIMER


def _reading(r: Reading) -> ReadingOut:
    return ReadingOut(
        headline=r.headline, opening=r.opening, steps=list(r.steps), left_out=list(r.left_out), receipt=_receipt(r.receipt),
        parts=[PartOut(area=p.area, title=p.title, text=p.text, sources=[_source(h) for h in p.sources])
               for p in r.parts],
        moments=[MomentOut(day=m.day, text=m.text, note=m.note) for m in r.moments],
        events=[EventOut(id=e.id, day=e.day, kind=e.kind, graha=e.graha, text=e.text) for e in r.events],
    )  # fmt: skip


@router.post(
    "/ai/year-ahead-public",
    response_model=ReadingOut,
    summary="The year ahead for a chart computed in the browser, by one agent, checked piece by piece; nothing stored",
    responses={
        404: {"description": "Not switched on here"},
        503: {"description": "No reading just now, with the reason"},
    },
)
def year_ahead_public(body: YearAheadIn, request: Request) -> ReadingOut | StreamingResponse:
    ahead: YearAhead | None = request.app.state.year_ahead
    if ahead is None:
        raise ProblemError(404, "not-found", "Not found", "The year ahead is not switched on here.")
    visitor = client_address(request)

    def work(say: Say) -> None:
        try:
            say("reading", _reading(ahead.read(visitor, body.chart, say)).model_dump(mode="json"))
        except NoReading as exc:
            say("none", {"reason": exc.reason, "text": exc.words})

    try:
        if _wants_stream(request):
            positions.parse(body.chart)
            return _stream(work)
        return _reading(ahead.read(visitor, body.chart))
    except positions.Refused as exc:
        raise _not_accepted(exc) from exc
    except NoReading as exc:
        raise ProblemError(503, exc.reason, "No reading just now", exc.words) from exc
