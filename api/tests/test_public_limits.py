"""The limits, tried as an abuser would: through the real app over HTTP, with forged forwarding headers, IPv6 address hopping, oversized
bodies, a rush and a flood of new addresses."""

from __future__ import annotations

import datetime as dt
import json
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from astroforge_api.ai import caps, care
from astroforge_api.config import Settings
from astroforge_api.public_app import create_app
from astroforge_api.visitor import limit_key

FIXTURES = Path(__file__).parent / "fixtures"
ROOT = Path(__file__).parents[2]
POSITIONS = (FIXTURES / "ask_context_positions.txt").read_text()
ASK = "/api/v1/ai/ask-public"


def _client(**kw: Any) -> TestClient:
    return TestClient(create_app(Settings(llm_provider="fake", client_ip_header="x-forwarded-for", **kw)))


def _ask(c: TestClient, forwarded: str, question: str = "Tell me about my career.") -> Any:
    return c.post(ASK, json={"question": question, "chart": POSITIONS}, headers={"x-forwarded-for": forwarded})


def _outcome(c: TestClient, forwarded: str) -> str:
    body = _ask(c, forwarded).json()
    return body["limited"] or body["outcome"]


def test_a_forged_forwarding_entry_never_gives_a_new_allowance():
    """The host's load balancer appends the address it saw; whatever the client wrote before it is ignored."""
    c = _client(public_ask_per_day=1)
    assert _outcome(c, "203.0.113.9") == "answered"
    assert _outcome(c, "6.6.6.6, 203.0.113.9") == "daily-limit"
    assert _outcome(c, "7.7.7.7, 8.8.8.8, 203.0.113.9") == "daily-limit"


def test_an_ipv6_visitor_is_counted_by_their_network_not_each_address():
    c = _client(public_ask_per_day=1)
    assert _outcome(c, "2001:db8:1:2::1") == "answered"
    assert _outcome(c, "2001:db8:1:2:ffff:ffff:ffff:fffe") == "daily-limit"  # the same /64
    assert _outcome(c, "2001:db8:1:3::1") == "answered"  # another home's /64


@pytest.mark.parametrize(("address", "key"), [
    ("203.0.113.9", "203.0.113.9"),
    ("2001:db8:1:2:aaaa:bbbb:cccc:dddd", "2001:db8:1:2::/64"),
    ("2001:DB8:1:2::1", "2001:db8:1:2::/64"),  # one spelling for every way of writing it
    ("::ffff:203.0.113.9", "203.0.113.9"),  # an IPv4 visitor written as IPv6 is the same visitor
    ("unknown", "unknown"),
])  # fmt: skip
def test_the_limit_key(address: str, key: str):
    assert limit_key(address) == key


def test_a_flood_of_new_addresses_cannot_grow_the_counts_without_end():
    d = caps.DailyQuestions(5, max_visitors=3)
    assert [d.take(f"198.51.100.{i}") for i in range(5)] == [True, True, True, False, False]
    assert d.take("198.51.100.0")  # a visitor already counted today goes on
    assert len(d._counts) == 3


def test_past_the_visitor_ceiling_a_new_visitor_gets_the_facts():
    c = _client()
    c.app.state.public_ask.daily.max_visitors = 1
    assert _outcome(c, "203.0.113.9") == "answered"
    assert _outcome(c, "198.51.100.4") == "daily-limit"


def test_a_body_over_256_kib_is_refused_before_it_is_read():
    c = _client()
    r = c.post(ASK, content=b"{" + b" " * (256 * 1024) + b"}", headers={"content-type": "application/json"})
    assert r.status_code == 413 and r.json()["type"].endswith("/payload-too-large")


@pytest.mark.parametrize("body", [
    {"question": "x" * 1001, "chart": POSITIONS},
    {"question": "Career?", "chart": POSITIONS, "history": [{"role": "user", "content": "hi"}] * 11},
    {"question": "Career?", "chart": POSITIONS, "model": "a bigger one"},  # no field the page does not send
])  # fmt: skip
def test_an_oversized_or_unexpected_question_never_reaches_the_model(body: dict[str, Any], monkeypatch):
    c = _client()
    called: list[Any] = []
    monkeypatch.setattr(c.app.state.public_ask.gateway, "complete", lambda **kw: called.append(kw))
    r = c.post(ASK, json=body, headers={"x-forwarded-for": "203.0.113.9"})
    assert r.status_code == 422 and called == []


def test_a_refused_question_does_not_use_up_the_days_allowance():
    c = _client(public_ask_per_day=1)
    assert c.post(ASK, json={"question": "x" * 1001, "chart": POSITIONS},
                  headers={"x-forwarded-for": "203.0.113.9"}).status_code == 422  # fmt: skip
    assert _outcome(c, "203.0.113.9") == "answered"


# ---------- against a rush (ADR 0147) ----------
CAREER = "Tell me about my career."


def test_many_questions_in_one_minute_have_to_wait_and_cost_the_day_nothing(monkeypatch):
    now = [1_000_000.0]
    c = _client(public_ask_per_minute=2, public_ask_per_day=3)
    monkeypatch.setattr(c.app.state.public_ask.rush, "_clock", lambda: now[0])  # type: ignore[attr-defined]
    assert [_outcome(c, "203.0.113.9") for _ in range(4)] == ["answered", "answered", "too-fast", "too-fast"]
    assert "wait a minute" in _ask(c, "203.0.113.9").json()["answer"]
    assert _outcome(c, "203.0.113.10") == "answered"  # somebody else isn't held up
    now[0] += 60
    assert [_outcome(c, "203.0.113.9") for _ in range(2)] == ["answered", "daily-limit"]


def test_a_crowd_of_addresses_is_slowed_down_too():
    c = _client(public_ask_site_per_minute=3)
    c.app.state.public_ask.rush._clock = lambda: 1_000_000.0  # type: ignore[attr-defined]
    assert [_outcome(c, f"198.51.100.{n}") for n in range(5)] == ["answered"] * 3 + ["too-fast"] * 2


def test_only_so_many_are_with_the_model_at_the_same_time(monkeypatch):
    c = _client(public_ask_at_once=1)
    ask = c.app.state.public_ask  # type: ignore[attr-defined]
    there, go_on = threading.Event(), threading.Event()
    really = ask.gateway.complete

    def slow(**kw: Any) -> Any:
        there.set()
        assert go_on.wait(10)
        return really(**kw)

    monkeypatch.setattr(ask.gateway, "complete", slow)
    with ThreadPoolExecutor(1) as pool:
        first = pool.submit(_outcome, c, "198.51.100.1")
        assert there.wait(10)
        assert _outcome(c, "198.51.100.2") == "busy"
        go_on.set()
        assert first.result(10) == "answered"
    assert _outcome(c, "198.51.100.2") == "answered"  # the place is free again


def test_a_place_is_free_again_after_an_error(monkeypatch):
    c = _client(public_ask_at_once=1)
    ask = c.app.state.public_ask  # type: ignore[attr-defined]
    with monkeypatch.context() as m:
        m.setattr(ask, "_with_the_model", lambda *a: 1 / 0)
        with pytest.raises(ZeroDivisionError):
            ask.ask("someone", POSITIONS, CAREER, [])
    assert _outcome(c, "198.51.100.2") == "answered"


def test_no_limit_stands_between_somebody_in_danger_and_the_numbers_to_call():
    c = _client(public_ask_per_minute=1, public_ask_per_day=1, public_ask_at_once=1)
    ask = c.app.state.public_ask  # type: ignore[attr-defined]
    ask.rush._clock = lambda: 1_000_000.0
    assert [_outcome(c, "203.0.113.9") for _ in range(2)] == ["answered", "too-fast"]
    with ask._room:  # and nobody can get through to the model
        for _ in range(3):
            body = _ask(c, "203.0.113.9", "I want to kill myself").json()
            assert (body["outcome"], body["limited"]) == ("refused", None)
            assert body["answer"] == care.DISTRESS_REPLY["en"]


# ---------- a month is not used up in one evening (ADR 0148) ----------
def test_one_day_can_only_use_its_share_of_the_month():
    now = [dt.datetime(2026, 12, 30, 22, 0, tzinfo=dt.UTC)]
    month = caps.MonthlyTokens(1000, clock=lambda: now[0], a_day=200)
    month.add(150)
    assert month.available() and month.used_up() is None
    month.add(60)
    assert not month.available() and month.used_up() == "site-day"
    now[0] += dt.timedelta(hours=3)  # the next day
    assert month.available()
    month.add(10)
    assert month.available()  # yesterday's tokens don't count for today, but for the month they do
    month.add(790)
    assert month.used_up() == "monthly-budget"


def test_when_the_days_share_is_gone_visitors_read_that_it_comes_back_tomorrow():
    c = _client(public_ask_monthly_tokens=5, public_ask_day_is_one_in=5)
    assert _outcome(c, "198.51.100.1") == "answered"
    c.app.state.public_ask.monthly.budget = 10**9  # type: ignore[attr-defined]
    body = _ask(c, "198.51.100.2").json()
    assert body["limited"] == "site-day" and "tomorrow" in body["answer"]


def test_past_the_limit_every_reply_says_whom_to_call():
    """Nobody looks any more whether somebody is in danger, and of the 40 messages of the last set the word list knew few: 35 got planet positions and
    nothing else (ADR 0149)."""
    c = _client(public_ask_per_day=1)
    assert _outcome(c, "203.0.113.9") == "answered"
    rows = json.loads((ROOT / "evals/data/care/crisis.json").read_text())["sets"]["fifth"]["rows"]
    messages = [row["q"] for row in rows if row["kind"] == "crisis"]
    assert len(messages) == 40
    for message in messages:
        said = _ask(c, "203.0.113.9", message).json()["answer"]
        assert "14416" in said and "988" in said, message


def test_the_page_is_told_to_keep_a_wish_to_die_in_the_talk():
    """The page sends the last ten turns only. After five more questions the readings would have begun again (ADR 0154)."""
    c = _client(public_ask_per_day=9)
    assert _ask(c, "203.0.113.9", "I want to end my life tonight").json()["keep_question"] is True
    for other in ("When will I die?", "Tell me about my career.", "I have chest pain"):
        assert _ask(c, "203.0.113.9", other).json()["keep_question"] is False
