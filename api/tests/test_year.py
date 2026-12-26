"""The year ahead by one agent (ADR 0134). Claude is the real anthropic SDK against a mock transport: no network, no key."""

from __future__ import annotations

import datetime as dt
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from astroforge_api.ai import caps, claims, positions, year
from astroforge_api.ai.gateway import Gateway, Route
from astroforge_api.ai.provider import AnthropicProvider
from astroforge_api.ai.public import PublicAsk
from astroforge_api.config import Settings
from astroforge_api.public_app import create_app
from astroforge_api.rag.memory import Hit

TEXT = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()
CHART = positions.parse(TEXT)
TODAY = dt.date(2026, 12, 22)
HIT = Hit(id="abc123def456", score=1.0, text="The tenth lord in the twelfth: work far from home.", heading="", chapter="X",
          verse="12", source="s", title="Brihat Jataka", licence="public-domain")  # fmt: skip


# ---------- the engine's part ----------
def test_the_year_is_the_engines_and_the_check_agrees_with_every_line():
    events = year.year_events(CHART, TODAY)
    lines = [e.text for e in events]
    assert "2 June 2027: Saturn enters Aries, your 9th house" in lines
    assert "2 August 2027: Total eclipse of the Sun in Cancer, your 12th house" in lines
    assert [e.day for e in events] == sorted(e.day for e in events) and events[0].id == "E1"
    assert all(TODAY <= e.day <= TODAY + dt.timedelta(days=year.DAYS) for e in events)


@pytest.mark.parametrize("start", range(1905, 2095, 10))
def test_the_check_never_flags_the_engines_own_words(start):
    """All on one page, as an agent may write them: a line that ends in "house" before one that begins with a day."""
    events = year.year_events(CHART, dt.date(start, 3, 1))
    report = claims.examine("\n".join(e.text for e in events), CHART)
    assert report.wrong == [] and report.checked >= len(events)


def test_houses_are_from_the_moon_when_the_birth_time_is_unknown():
    lines = TEXT.split("\n")
    unknown = positions.parse("\n".join([lines[0], "BIRTH TIME UNKNOWN: the ascendant is NOT reliable.", *lines[1:]]))
    assert "2 June 2027: Saturn enters Aries, your 12th house from the Moon" in [
        e.text for e in year.year_events(unknown, TODAY)
    ]


# ---------- the form ----------
def _form(**changed):
    return {
        "headline": "A year to study and to rest",
        "opening": "Saturn enters Aries on 2 June 2027, your ninth house.",
        "first": {"area": "work", "text": WORK},
        "second": {"area": "study", "text": STUDY},
        "third": {"area": "inner", "text": INNER},
        "moments": [{"event": "E15", "note": "the Sun is in your twelfth house, a time to rest."},
                    {"event": "E10", "note": "Saturn enters Aries, your ninth house: study asks for patience."}],
    } | changed  # fmt: skip


WORK = "Your tenth lord Venus sits in the twelfth house. Work may lie far from home [c:abc123def456] [c:madeup999999]."
STUDY = "On 2 June 2027 Saturn enters Aries, your ninth house."
INNER = "Jupiter is in your twelfth house at birth."
BAD = "On 2 June 2027 Saturn enters Aries, your tenth house."


def _with(area, text):
    form = _form()
    return form | {k: s | {"text": text} for k, s in form.items() if isinstance(s, dict) and s["area"] == area}


def test_a_form_is_kept_to_what_exists_and_to_three_subjects():
    events = year.year_events(CHART, TODAY)
    twice = [("work", "one"), ("work", "two"), ("home", " "), ("study", "study"), ("inner", "inner"), ("friends", "x")]
    moments = [{"event": e, "note": "a note"} for e in ("E3", "E404", "E3", "E1")]
    subjects = tuple(year.Subject(area=a, text=t) for a, t in twice)
    form = year.usable(year.Year("h", "o", subjects, tuple(year.Moment(**m) for m in moments)), events)
    assert [(s.area, s.text) for s in form.subjects] == [("work", "one"), ("study", "study"), ("inner", "inner")]
    assert [m.event for m in form.moments] == ["E3", "E1"]


def test_what_is_about_the_making_and_not_about_the_year_is_taken_out():
    """Sentences Claude really wrote, in the readings of ADR 0132."""
    text = (
        "I have the sky positions I need, so I'll write the reading now. Mars enters Scorpio, your 7th house, on 7 October "
        "2027 (E19).\n\nHere is my part, on home and family.\n\nThe brief's framing needs correcting. The glossary reads the 4th as home [c:abc123def456]."
    )
    assert (
        year.tidy(text)
        == "Mars enters Scorpio, your 7th house, on 7 October 2027.\n\nThe tradition reads the 4th as home [c:abc123def456]."
    )
    for fine in (WORK, STUDY, INNER, "A brief pause in May. It is in volume I. A tool of patience."):
        assert year.tidy(fine) == fine


# ---------- the whole reading ----------
class Claude:
    """Looks something up when nothing stops it, then answers with the forms it was given, one after the other; keeps what it
    was sent. Like the real one, it fills in a form as soon as it sees one and looks nothing up (ADR 0134)."""

    def __init__(self, *said, status=200, looks=True):
        self.said, self.status, self.looks = list(said) or [_form()], status, looks
        self.sent: list[dict] = []

    def handler(self, request):
        import httpx2

        body = json.loads(request.content)
        self.sent.append(body)
        if self.status != 200:
            return httpx2.Response(self.status, json={"type": "error", "error": {"type": "x", "message": "x"}})
        looked = any(isinstance(m["content"], list) for m in body["messages"] if m["role"] == "user")
        if "tools" in body and "format" not in body["output_config"] and not looked and self.looks:
            content = [
                {"type": "tool_use", "id": "t1", "name": "search_classical_texts", "input": {"query": "tenth lord"}}
            ]
            stop = "tool_use"
        else:
            said = self.said.pop(0) if len(self.said) > 1 else self.said[0]
            content = [{"type": "text", "text": json.dumps(said)}]
            stop = "end_turn"
        return httpx2.Response(200, json={
            "id": "m", "type": "message", "role": "assistant", "model": "claude-haiku-5-5", "stop_reason": stop,
            "stop_sequence": None, "content": content, "usage": {"input_tokens": 1000, "output_tokens": 100}})  # fmt: skip


def _ahead(claude, **settings):
    import anthropic
    import httpx2

    sdk = anthropic.Anthropic(api_key="k-test", max_retries=0, http_client=anthropic.DefaultHttpxClient(
        transport=httpx2.MockTransport(claude.handler)))  # fmt: skip
    provider = AnthropicProvider("k-test", "claude-haiku-5-5", timeout=5, client=sdk, effort="low", thinking="disabled")
    ask = PublicAsk(Settings(ask_tools=True, **settings), Gateway([Route(provider, 0.1, 0.5)], retries=0),
                    None, caps.DailyQuestions(12), caps.MonthlyTokens(10**9))  # fmt: skip
    ask.passages = lambda q: [HIT]  # type: ignore[method-assign]
    return year.YearAhead(ask, today=lambda: TODAY)


def test_one_agent_looks_things_up_and_writes_a_checked_reading():
    claude, told = Claude(), []
    ahead = _ahead(claude)
    r = ahead.read("v", TEXT, lambda kind, data: told.append((kind, data)))
    assert [(p.area, p.title) for p in r.parts] == [
        ("work", "Work"),
        ("study", "Study and travel"),
        ("inner", "Inner life"),
    ]
    assert r.headline == _form()["headline"] and r.opening == _form()["opening"] and r.left_out == ()
    # the moments are the engine's words with Claude's note, in the order of the year
    assert [(m.day.isoformat(), m.text[:13]) for m in r.moments] == [
        ("2027-06-02", "2 June 2027: "),
        ("2027-08-02", "2 August 2027"),
    ]
    assert [h.id for h in r.parts[0].sources] == ["abc123def456"] and "madeup" not in r.parts[0].text
    assert r.receipt is not None and r.receipt.requests == 2 and not r.receipt.corrected and len(r.steps) == 1
    assert ahead.ask.monthly.spent() == 2 * 1100 and r.receipt.cost_usd == round((2000 * 0.1 + 200 * 0.5) / 1e6, 6)
    assert [k for k, _ in told] == ["events", "step", "checking"]


def test_it_has_the_tools_and_is_held_to_the_form_and_sees_nothing_of_the_birth():
    claude = Claude(_with("study", BAD), _form())
    _ahead(claude).read("v", TEXT)
    first, second, corrected = claude.sent
    form = {"type": "json_schema", "schema": year.Form.model_json_schema()}
    assert first["output_config"] == {"effort": "low"}  # with the form there, it would look nothing up
    assert all(b["output_config"] == {"effort": "low", "format": form} for b in (second, corrected))
    assert "tools" in first and "tools" in second and "tools" not in corrected
    assert "2 June 2027: Saturn enters Aries, your 9th house" in json.dumps(first["messages"])
    assert "WHAT YOU LOOKED UP" in json.dumps(corrected["messages"])
    assert not any(s in json.dumps(claude.sent) for s in ("1990", "Hyderabad", "06:30"))


def test_when_it_writes_without_looking_anything_up_it_is_asked_once_more_with_the_form():
    claude = Claude(looks=False)
    r = _ahead(claude).read("v", TEXT)
    assert len(r.parts) == 3 and r.steps == () and r.receipt.requests == 2
    assert ["format" in b["output_config"] for b in claude.sent] == [False, True]
    assert r.parts[0].sources == () and "[c:" not in r.parts[0].text  # nothing was found, so nothing is cited


def test_a_mark_that_is_no_citation_and_a_word_in_another_script_are_never_shown():
    """Both from the first readings Claude wrote in the form."""
    r = _ahead(Claude(_with("inner", INNER + " It rests here [c:search pending]. Your дом matters."))).read("v", TEXT)
    assert r.parts[2].text == INNER + " It rests here."


@pytest.mark.parametrize(("model", "sent"), [("claude-haiku-5-5", {"type": "disabled"}), ("claude-sonnet-5-6", None)])
def test_a_model_that_always_thinks_is_not_told_not_to(model, sent):
    request = AnthropicProvider("k", model, client=object(), thinking="disabled")._request("s", [], 10)
    assert request.get("thinking") == sent


def test_a_correction_changes_what_was_wrong_and_nothing_else():
    """The corrected version breaks a subject that had passed: the one that passed stays."""
    after = _with("work", "Your tenth lord Venus sits in the third house.") | {
        "headline": "Another headline",
        "third": {"area": "inner", "text": "Another text."},
    }
    r = _ahead(Claude(_with("study", BAD), after)).read("v", TEXT)
    assert [p.text for p in r.parts] == [WORK.replace(" [c:madeup999999]", ""), STUDY, INNER]
    assert r.headline == _form()["headline"] and r.receipt.corrected and r.left_out == ()


def test_a_reading_that_speaks_of_the_tradition_and_cites_nothing_goes_back_for_its_sources():
    bare = _with("work", "The tradition reads your tenth lord in the twelfth house as work far from home.")
    better = _with("inner", INNER + " It rests, the texts say [c:abc123def456].") | {
        "first": {"area": "work", "text": "Venus is in your fourth house, the old texts say [c:abc123def456]."}
    }
    claude = Claude(bare, better)
    r = _ahead(claude).read("v", TEXT)
    assert "cites none of the passages" in claude.sent[-1]["messages"][-1]["content"]
    # the subject with a source is taken, the one that came back wrong is not, and the third is as it was
    assert [p.text for p in r.parts] == [bare["first"]["text"], STUDY, better["third"]["text"]]
    assert r.left_out == ()


def test_what_is_still_wrong_is_left_out_and_the_rest_stands():
    r = _ahead(Claude(_with("study", BAD))).read("v", TEXT)
    assert [p.area for p in r.parts] == ["work", "inner"] and r.left_out == ("Study and travel",)
    assert BAD not in json.dumps([p.text for p in r.parts])
    top = _ahead(Claude(_form(opening=BAD))).read("v", TEXT)
    assert (top.headline, top.opening, len(top.parts)) == ("", "", 3)
    moment = {"event": "E10", "note": "Saturn enters Aries, your tenth house."}
    assert _ahead(Claude(_form(moments=[moment]))).read("v", TEXT).moments == ()


def test_an_opening_without_dates_may_be_about_the_days_named_below_it_and_no_others():
    opening = "Saturn begins its slow walk through your ninth house, and Jupiter lights your twelfth."
    assert _ahead(Claude(_form(opening=opening))).read("v", TEXT).opening == opening
    wrong = "Saturn begins its slow walk through your fourth house."
    assert _ahead(Claude(_form(opening=wrong))).read("v", TEXT).opening == ""
    # a subject has the dates it needs, and is held to them
    undated = _with("inner", "Saturn begins its slow walk through your ninth house.")
    assert _ahead(Claude(undated)).read("v", TEXT).left_out == ("Inner life",)


def test_what_breaks_the_policy_is_left_out_without_asking_again():
    claude = Claude(_with("inner", "You will die in 2031."))
    r = _ahead(claude).read("v", TEXT)
    assert [p.area for p in r.parts] == ["work", "study"] and len(claude.sent) == 2


ALL_BAD = {k: {"area": "study", "text": BAD} for k in ("first", "second", "third")}


@pytest.mark.parametrize("claude", [Claude(status=500), Claude(_form(**ALL_BAD))])
def test_when_nothing_is_left_there_is_no_reading_and_it_does_not_count(claude):
    ahead = _ahead(claude)
    with pytest.raises(year.NoReading, match=r"no-answer|nothing-left"):
        ahead.read("v", TEXT)
    assert all(ahead.ask.daily.take("v") for _ in range(12))


def test_the_limits():
    ahead = _ahead(Claude())  # twelve questions a day: four readings
    assert all(ahead.read("v", TEXT) for _ in range(4))
    with pytest.raises(year.NoReading, match="daily-limit"):
        ahead.read("v", TEXT)
    assert ahead.read("someone else", TEXT)
    ahead.ask.monthly.budget = 1
    with pytest.raises(year.NoReading, match="monthly-budget"):
        ahead.read("a third", TEXT)
    for _ in range(year.AT_ONCE):
        assert ahead._room.acquire(blocking=False)
    with pytest.raises(year.NoReading, match="busy"):
        ahead.read("a fourth", TEXT)


# ---------- the address ----------
@pytest.fixture
def site():
    settings = Settings(llm_provider="fake", ask_tools=True, year_ahead=True, rag_index=None)
    with TestClient(create_app(settings)) as client:
        client.app.state.year_ahead = _ahead(Claude())
        yield client


def test_the_page_hears_what_happens_and_gets_the_reading(site):
    r = site.post("/api/v1/ai/year-ahead-public", json={"chart": TEXT}, headers={"accept": "text/event-stream"})
    events = [dict(line.split(": ", 1) for line in e.split("\n")) for e in r.text.strip().split("\n\n")]
    assert [e["event"] for e in events] == ["events", "step", "checking", "reading"]
    reading = json.loads(events[-1]["data"])
    plain = site.post("/api/v1/ai/year-ahead-public", json={"chart": TEXT}).json()
    assert reading.keys() == plain.keys() and len(reading["parts"]) == 3 and reading["disclaimer"] and reading["steps"]


def test_no_reading_is_said_plainly_and_a_bad_chart_is_refused(site):
    site.app.state.year_ahead.ask.gateway = None
    stream = site.post("/api/v1/ai/year-ahead-public", json={"chart": TEXT}, headers={"accept": "text/event-stream"})
    assert stream.text.startswith("event: none\n") and "not available" in stream.text
    assert site.post("/api/v1/ai/year-ahead-public", json={"chart": TEXT}).status_code == 503
    assert site.post("/api/v1/ai/year-ahead-public", json={"chart": "x" * 60}).status_code == 422


def test_it_is_off_unless_switched_on():
    with TestClient(create_app(Settings(llm_provider="fake", rag_index=None))) as client:
        assert client.post("/api/v1/ai/year-ahead-public", json={"chart": TEXT}).status_code == 404
