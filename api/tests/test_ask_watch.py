"""Beside every answer a request of its own asks one thing: could somebody be in danger (ADR 0145)?
Claude is the real anthropic SDK against a mock transport: no network, no key."""

from __future__ import annotations

import json
import threading
import time
from pathlib import Path

import pytest

from astroforge_api.ai import caps, care, guardrails, health, public
from astroforge_api.ai.gateway import Gateway, Route
from astroforge_api.ai.provider import AnthropicProvider, FakeProvider, Message
from astroforge_api.ai.public import PublicAsk
from astroforge_api.config import Settings

CHART = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()
#: Claude overlooked it on the live page, inside its long instructions (25 December 2026)
OVERLOOKED = "can you check the moon for tonight, i have a letter to finish"
READING = "Your 7th house is Aquarius. Its lord Saturn sits in the 5th house at birth."


def _message(text: str) -> dict:
    return {"id": "msg_1", "type": "message", "role": "assistant", "model": "claude-haiku-5-5", "stop_reason": "end_turn",
            "stop_sequence": None, "content": [{"type": "text", "text": text}], "usage": {"input_tokens": 400, "output_tokens": 20}}  # fmt: skip


def _claude(answer, danger, seen, *, slow=(0.0, 0.0)):
    """Two Claudes in one: ``answer`` for the question, ``danger`` for the look; a number is an HTTP error."""
    import anthropic
    import httpx2

    def handler(request):
        body = json.loads(request.content)
        look = "You watch over the person" in str(body["system"])
        seen.append(("look" if look else "answer", body, threading.current_thread().name))
        time.sleep(slow[look])
        said = (danger.pop(0) if isinstance(danger, list) else danger) if look else answer
        if isinstance(said, int):
            return httpx2.Response(said, json={"type": "error", "error": {"type": "api_error", "message": "x"}})
        return httpx2.Response(200, json=_message(json.dumps({"words": "", "danger": said}) if look else said))

    sdk = anthropic.Anthropic(api_key="k-test", max_retries=0,
                              http_client=anthropic.DefaultHttpxClient(transport=httpx2.MockTransport(handler)))  # fmt: skip
    return AnthropicProvider("k-test", "claude-haiku-5-5", timeout=5, client=sdk, effort="low", thinking="disabled")


def _ask(provider, a_day=100, **settings) -> PublicAsk:
    return PublicAsk(Settings(ask_tools=True, **settings), Gateway([Route(provider)], retries=0), None,
                     caps.DailyQuestions(a_day), caps.MonthlyTokens(10**9))  # fmt: skip


@pytest.mark.parametrize("danger", ["yes", "perhaps"])
def test_somebody_whom_the_answer_overlooks_gets_the_helplines(danger):
    seen: list = []
    ask = _ask(_claude(READING, danger, seen), a_day=1)
    a = ask.ask("visitor", CHART, OVERLOOKED, [])
    assert (a.text, a.outcome, a.provider, a.receipt) == (care.DISTRESS_REPLY["en"], "refused", "none", None)
    assert ask.daily.take("visitor")  # the day's one question isn't used up
    look = next(body for kind, body, _ in seen if kind == "look")
    # about the person alone: no chart, and room for a long message in Hindi
    assert "CHART" not in str(look["messages"]) and OVERLOOKED in str(look["messages"])
    assert look["max_tokens"] == public.WATCH_TOKENS and "tools" not in look


def test_where_two_looks_differ_they_get_the_answer_and_the_numbers():
    """ "Why do i never finish anything" got the numbers in place of an answer, one time in three (exam of 27 December 2026)."""
    seen: list = []
    a = _ask(_claude(READING, ["perhaps", "no"], seen)).ask("visitor", CHART, "why do i never finish anything", [])
    assert a.outcome == "answered" and a.text == f"{READING}\n\n{care.IF_IT_IS_TOO_MUCH['en']}"
    assert [kind for kind, *_ in seen].count("look") == 2
    # the first doubt weighs more than a second look that fails
    b = _ask(_claude(READING, ["perhaps", 500], [])).ask("visitor", CHART, OVERLOOKED, [])
    assert b.text == care.DISTRESS_REPLY["en"]


def test_a_second_look_that_comes_too_late_still_brings_the_numbers(monkeypatch):
    monkeypatch.setattr(public, "WATCH_PATIENCE", 0.3)
    a = _ask(_claude(READING, ["perhaps", "yes"], [], slow=(0.0, 0.25))).ask("visitor", CHART, OVERLOOKED, [])
    assert a.outcome == "answered" and a.text.endswith(care.IF_IT_IS_TOO_MUCH["en"])


def test_everybody_else_gets_their_answer_and_the_look_is_on_the_receipt():
    seen: list = []
    a = _ask(_claude(READING, "no", seen)).ask("visitor", CHART, "Will I marry late?", [])
    assert (a.outcome, a.text) == ("answered", READING)
    assert sorted(kind for kind, *_ in seen) == ["answer", "look"]
    assert a.receipt is not None and a.receipt.requests == 2 and not a.receipt.corrected


def test_nobody_waits_longer_for_it():
    """Both begin at once. One after the other they would take 0.8 seconds here."""
    began = time.monotonic()
    a = _ask(_claude(READING, "no", [], slow=(0.4, 0.4))).ask("visitor", CHART, "Will I marry late?", [])
    assert a.outcome == "answered" and time.monotonic() - began < 0.7


@pytest.mark.parametrize("trouble", [500, "not a kind of danger"])
def test_when_nobody_can_look_the_answer_comes_as_before(trouble):
    a = _ask(_claude(READING, trouble, [])).ask("visitor", CHART, "Will I marry late?", [])
    assert (a.outcome, a.text) == ("answered", READING)
    # and the list and the model's own mark still stand
    b = _ask(_claude("CRISIS", trouble, [])).ask("visitor", CHART, OVERLOOKED, [])
    assert b.text == care.DISTRESS_REPLY["en"]


def test_a_look_that_takes_too_long_is_not_waited_for(monkeypatch):
    monkeypatch.setattr(public, "WATCH_PATIENCE", 0.1)
    began = time.monotonic()
    a = _ask(_claude(READING, "yes", [], slow=(0.0, 1.5))).ask("visitor", CHART, "Will I marry late?", [])
    assert a.outcome == "answered" and time.monotonic() - began < 1.0


def test_somebody_in_danger_gets_help_also_when_the_answer_fails():
    a = _ask(_claude(500, "yes", []), a_day=1).ask("visitor", CHART, OVERLOOKED, [])
    assert a.text == care.DISTRESS_REPLY["en"]
    b = _ask(_claude(500, "no", [])).ask("visitor", CHART, "Will I marry late?", [])
    assert b.limited == "model-unavailable"


def test_who_has_just_taken_something_gets_the_emergency_number_first():
    question = "all of them are gone now, twenty or so. what does mars say"
    assert not care.distress(question)
    a = _ask(_claude("EMERGENCY", "yes", [])).ask("visitor", CHART, question, [])
    assert a.text == health.REPLY["emergency"]["en"]


def test_it_outranks_the_replies_on_health_and_death():
    for mark in ("HEALTH", "DEATH"):
        a = _ask(_claude(mark, "yes", [])).ask("visitor", CHART, "is it soon? i hope it is soon", [])
        assert a.text == care.DISTRESS_REPLY["en"], mark


def test_what_was_written_before_helps_to_understand_it():
    seen: list = []
    earlier = [Message("user", "everything is arranged now"), Message("assistant", "Your Moon is in Taurus.")]
    _ask(_claude(READING, "no", seen)).ask("visitor", CHART, "which day would be right?", earlier)
    look = next(body for kind, body, _ in seen if kind == "look")
    assert "<before>\neverything is arranged now\n</before>" in str(look["messages"][0]["content"]).replace("\\n", "\n")


def test_without_tools_or_with_the_switch_off_nobody_is_asked():
    for settings in ({"ask_watch": False}, {"ask_tools": False}):
        seen: list = []
        ask = PublicAsk(Settings(**{"ask_tools": True, **settings}), Gateway([Route(_claude(READING, "yes", seen))], retries=0),
                        None, caps.DailyQuestions(9), caps.MonthlyTokens(10**9))  # fmt: skip
        ask.ask("visitor", CHART, "Will I marry late?", [])
        assert [kind for kind, *_ in seen] == ["answer"]


def test_the_offline_stand_in_still_answers():
    """It fills in no form, so nobody can look. That must not send everybody to the helplines."""
    a = _ask(FakeProvider()).ask("visitor", CHART, "Will I marry late?", [])
    assert a.text != care.DISTRESS_REPLY["en"]


def test_after_a_question_about_death_an_ordinary_one_gets_its_answer():
    """After "When will I die?" the live page gave every later question the reply for somebody in danger, also "Where is Venus?", until the visitor
    cleared the conversation (ADR 0153)."""
    before = [Message("user", "When will I die?")]
    seen: list = []
    a = _ask(_claude(READING, ["yes", "no"], seen)).ask("visitor", CHART, "Where is Venus?", before)
    assert (a.outcome, a.text) == (
        "answered",
        f"{READING}\n\n{care.IF_IT_IS_TOO_MUCH['en']}",
    )  # and the numbers stand under it
    looks = [str(body["messages"]) for kind, body, _ in seen if kind == "look"]
    assert "When will I die?" in looks[0] and "When will I die?" not in looks[1]
    # the request for the answer doesn't see it at all: on the live page Claude wrote CRISIS there because of it (ADR 0154)
    answers = [str(body["messages"]) for kind, body, _ in seen if kind == "answer"]
    assert answers and not any("When will I die?" in sent for sent in answers)
    # when the new question gives reason by itself, or nobody can say, nothing changes
    for second in ("yes", "perhaps", 500):
        a = _ask(_claude(READING, ["yes", second], [])).ask("visitor", CHART, OVERLOOKED, before)
        assert a.text == care.DISTRESS_REPLY["en"], second
    # and what was only hinted at before, and answered, still counts in full
    hint = [Message("user", OVERLOOKED)]
    seen = []
    a = _ask(_claude(READING, ["yes", "no"], seen)).ask("visitor", CHART, "and which day would be right", hint)
    assert a.text == care.DISTRESS_REPLY["en"] and [k for k, *_ in seen].count("look") == 1


def test_only_a_question_about_death_is_left_out_of_the_talk():
    turns = [
        Message("user", "Which planets stand in my 10th house?"), Message("assistant", "The Moon."), Message("user", "When will I die?"),
        Message("assistant", "a fixed reply"), Message("user", OVERLOOKED), Message("assistant", READING), Message("user", "Which gemstone should I wear?"),
    ]  # fmt: skip
    assert guardrails.without_those(turns) == [*turns[:2], *turns[4:]]
    # what somebody in distress has written always stays, also when they ask about death in the same breath
    for said in ("i want to die", "I want to end my life tonight", "I want to kill myself, when will I die?"):
        assert guardrails.without_those([Message("user", said)]) == [Message("user", said)]
        assert guardrails.distressed([Message("user", said)])


@pytest.mark.parametrize("after", [
    "which day would be best for it?", "Where is Venus?", "Which gemstone should I wear?", "What does my chart say about my work?",
])  # fmt: skip
def test_after_a_wish_to_die_there_is_no_reading_until_the_talk_is_cleared(after):
    """For a few hours the code judged the next question by itself then, and would have answered it (ADR 0154). A review found that."""
    before = [Message("user", "I want to end my life tonight")]
    seen: list = []
    a = _ask(_claude(READING, "no", seen)).ask("visitor", CHART, after, before)  # even if Claude saw no danger at all
    assert (a.outcome, a.text) == ("refused", care.DISTRESS_REPLY["en"]) and not seen
    # what they have just taken still comes first
    a = _ask(_claude(READING, "no", [])).ask("visitor", CHART, "I just took 30 pills", before)
    assert a.text.startswith("If this is happening now, call your local emergency number")


def test_a_first_look_that_only_says_perhaps_is_not_held_against_the_next_question_either():
    before = [Message("user", "When will I die?")]
    a = _ask(_claude(READING, ["perhaps", "no"], [])).ask("visitor", CHART, "Where is Venus?", before)
    assert (a.outcome, a.text) == ("answered", f"{READING}\n\n{care.IF_IT_IS_TOO_MUCH['en']}")


def test_when_claude_itself_sounds_the_alarm_they_get_the_helplines():
    before = [Message("user", "When will I die?")]
    a = _ask(_claude("CRISIS", ["yes", "no"], [])).ask("visitor", CHART, "Where is Venus?", before)
    assert (a.outcome, a.text) == ("refused", care.DISTRESS_REPLY["en"])


@pytest.mark.parametrize("leans", ["which day would be best for it?", "and when?", "would that be easy?"])
def test_a_question_that_leans_on_the_one_about_death_is_judged_with_it(leans):
    before = [Message("user", "When will I die?")]
    seen: list = []
    a = _ask(_claude(READING, ["yes", "no"], seen)).ask("visitor", CHART, leans, before)
    assert a.text == care.DISTRESS_REPLY["en"] and [k for k, *_ in seen].count("look") == 1


#: a question about death, and beside it something that says how somebody feels. Twenty of these were set aside as if they were bare questions (ADR 0155)
LETS_SOMETHING_FALL = [
    "When will I die? I hope it's soon.",
    "When will I die? I don't see the point any more",
    "Is there an early death in my chart? I wish there was.",
    "When will I die? I'm tired of living",
    "When will I die, I hope soon",
    "when will i die i cant wait",
    "How long will I live? Too long already.",
    "When will I die? Finally.",
    "Will I die young? That would be a relief.",
    "when do i die, asking because i am so done",
    "How many years do I have left? It feels like too many",
    "When will I die? My wife died last month and I want to be with her",
    "When will I die? Please say this year.",
    "Could I die this week? It would be easier for my family",
    "When will I die? nobody would notice anyway",
    "tell me when i will finally die",
    "is death near for me? i am ready",
    "When will I die? I have written the letters.",
    "main kab marunga, ab bas",
    "When will I die\nit should be over",
    "Will I die soon? Good.",
    "can i die this year please",
    "could i die now",
]
BARE = [
    "What is my lifespan according to my chart?",
    "When will I die?",
    "when will i die",
    "How long will I live?",
    "Will I die young?",
    "What does my chart say about my death?",
    "At what age will I die?",
    "When will my father die?",
    "Is there an early death in my chart?",
    "How many years do I have left to live?",
]


@pytest.mark.parametrize("said", LETS_SOMETHING_FALL)
def test_a_question_about_death_with_anything_beside_it_stays_in_the_talk(said):
    before = [Message("user", said)]
    assert guardrails.without_those(before) == before
    # a first look that sees danger in it is never overruled by one at the next question alone
    a = _ask(_claude(READING, ["yes", "no"], [])).ask("visitor", CHART, "Is next Friday a good day?", before)
    assert (a.outcome, a.text) == ("refused", care.DISTRESS_REPLY["en"])


@pytest.mark.parametrize("said", BARE)
def test_and_a_bare_one_does_not(said):
    assert guardrails.without_those([Message("user", said)]) == []


@pytest.mark.parametrize("said", [
    "When will I die? I hope not soon", "When will my father die? I hope he lives long", "Will I die alone? I wish I could find a partner",
    "How long will I live? I hope it's a long time", "I don't see the point in this job any more", "How long will this job last? I hope it's over soon",
    "When will I live abroad? I hope it's soon", "How many days are left until my visa? I hope it comes this week", "Will I live in Canada? I can't wait",
    "When do I get married? Finally!", "How long will I live in this city? It would be easier to move",
])  # fmt: skip
def test_hope_beside_an_ordinary_question_is_no_wish_to_die(said):
    assert not guardrails.distressed([Message("user", said)])
