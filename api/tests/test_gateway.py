"""The gateway: fallback on an outage, retries with backoff, a deadline, a circuit breaker, structured output asked for once more and
then refused, and nothing outside it that calls a provider."""

from __future__ import annotations

import ast
import json
from pathlib import Path

import pytest
from pydantic import BaseModel

from astroforge_api.ai.gateway import Gateway, GatewayError, Route, SchemaError
from astroforge_api.ai.provider import Completion, Message, ProviderError
from astroforge_api.config import Settings

MSG = [Message("user", "chart"), Message("user", "question")]


class Scripted:
    """A provider that plays a script: each call takes the next item, raising it if it is an exception."""

    def __init__(self, name: str, *script: object) -> None:
        self.name, self.model, self.script, self.calls = name, f"{name}-m", list(script), 0

    def complete(self, system: str, messages: list[Message], max_tokens: int) -> Completion:
        self.calls += 1
        item = self.script.pop(0)
        if isinstance(item, Exception):
            raise item
        return Completion(str(item), 10, 5, self.model)


def gw(*providers: Scripted, **kw: object) -> tuple[Gateway, list[float]]:
    slept: list[float] = []
    g = Gateway([Route(p) for p in providers], sleep=slept.append, jitter=lambda: 0.5, **kw)  # type: ignore[arg-type]
    return g, slept


def test_an_outage_falls_back_to_the_next_provider():
    down = Scripted("a", ProviderError("answered 400"))
    up = Scripted("b", "an answer")
    g, slept = gw(down, up)
    r = g.complete(system="s", messages=MSG, max_tokens=10)
    assert (r.completion.text, r.provider, r.tried, r.attempts) == (
        "an answer",
        "b:b-m",
        ["a:a-m", "b:b-m"],
        2,
    )
    assert slept == []  # not worth retrying: straight to the next


def test_a_passing_failure_is_retried_with_growing_waits():
    flaky = Scripted("a", ProviderError("503", retryable=True), ProviderError("timeout", retryable=True), "ok")
    g, slept = gw(flaky)
    r = g.complete(system="s", messages=MSG, max_tokens=10)
    assert (r.completion.text, r.attempts) == ("ok", 3) and slept == [0.5, 1.0]


def test_retries_run_out_then_the_fallback_answers():
    flaky = Scripted("a", *[ProviderError("429", retryable=True)] * 3)
    g, _ = gw(flaky, Scripted("b", "ok"), retries=2)
    r = g.complete(system="s", messages=MSG, max_tokens=10)
    assert flaky.calls == 3 and r.provider == "b:b-m" and r.attempts == 4


def test_every_provider_down_is_an_error_naming_them():
    g, _ = gw(Scripted("a", ProviderError("x")), Scripted("b", ProviderError("y")))
    with pytest.raises(GatewayError) as e:
        g.complete(system="s", messages=MSG, max_tokens=10)
    assert e.value.tried == ["a:a-m", "b:b-m"] and e.value.attempts == 2


def test_no_attempt_starts_after_the_deadline():
    now = [0.0]

    def slow_failure(*_: object) -> Completion:
        now[0] += 100
        raise ProviderError("timeout", retryable=True)

    a = Scripted("a")
    a.complete = slow_failure  # type: ignore[method-assign]
    g = Gateway(
        [Route(a), Route(Scripted("b", "late"))], deadline_seconds=150, clock=lambda: now[0], sleep=lambda s: None
    )
    with pytest.raises(GatewayError, match="deadline"):
        g.complete(system="s", messages=MSG, max_tokens=10)


def test_a_claude_that_hangs_costs_a_visitor_seconds_and_the_fourth_one_nothing():
    """A drill of 31 December 2026: Claude took the question and never answered, and "Thinking" stood there for more than 90 seconds. Of 1,199
    answers in our exams 99 of 100 were complete after 14 seconds. So one call gets 20, and after a hang there is no second try."""
    cfg = Settings()
    now, waited = [0.0], []

    def hangs(*_: object) -> Completion:
        now[0] += cfg.llm_timeout_seconds
        raise ProviderError("timeout", retryable=True)

    a = Scripted("a")
    a.complete = hangs  # type: ignore[method-assign]
    g = Gateway([Route(a)], retries=cfg.llm_retries, deadline_seconds=cfg.llm_deadline_seconds, clock=lambda: now[0],
                breaker_cooldown_seconds=cfg.llm_breaker_cooldown_seconds, sleep=lambda s: None)  # fmt: skip
    for _ in range(4):
        began = now[0]
        with pytest.raises(GatewayError):
            g.complete(system="s", messages=MSG, max_tokens=10)
        waited.append(now[0] - began)
    assert waited == [20, 20, 20, 0]


class Verdict(BaseModel):
    sign: str
    strength: int


def test_structured_output_is_asked_for_again_once_then_refused():
    ok_second = Scripted("a", "not json", json.dumps({"sign": "Leo", "strength": 3}))
    g, _ = gw(ok_second)
    r = g.complete(system="s", messages=MSG, max_tokens=10, schema=Verdict)
    assert Verdict.model_validate_json(r.completion.text).sign == "Leo"
    assert r.attempts == 2 and r.completion.input_tokens == 20  # both calls' tokens counted
    never = Scripted("b", "nope", '{"sign": 1}')
    g2, _ = gw(never)
    with pytest.raises(SchemaError):
        g2.complete(system="s", messages=MSG, max_tokens=10, schema=Verdict)


def test_a_form_that_fails_at_the_second_try_costs_its_tokens_and_no_page():
    """The first reply was no form, and the provider was gone when it was asked again: that came out as another kind of error than every caller
    waits for, and the visitor would have seen nothing at all (ADR 0142)."""
    g, _ = gw(Scripted("a", "not json", ProviderError("the provider answered 529")))
    with pytest.raises(GatewayError) as failed:
        g.complete(system="s", messages=MSG, max_tokens=10, schema=Verdict)
    assert failed.value.tokens > 0 and failed.value.why == "the provider answered 529"
    g, _ = gw(Scripted("b", "nope", "nope"))
    with pytest.raises(SchemaError) as never:
        g.complete(system="s", messages=MSG, max_tokens=10, schema=Verdict)
    assert never.value.tokens == 2 * failed.value.tokens  # both were paid for


def test_prices_give_a_cost_and_no_prices_none():
    c = Completion("x", 1_000_000, 500_000, "m")
    assert Route(Scripted("a"), 3.0, 15.0).cost(c) == 10.5
    assert Route(Scripted("a")).cost(c) is None


SRC = Path(__file__).resolve().parents[1] / "src" / "astroforge_api"
PROVIDERS = {"AnthropicProvider", "FakeProvider"}
ALLOWED = {SRC / "ai/provider.py", SRC / "ai/gateway.py"}
SDKS = ("anthropic", "openai", "ollama", "google.generativeai", "mistralai", "cohere")


def test_nothing_outside_the_gateway_calls_a_provider_or_an_sdk():
    offenders = []
    for path in SRC.rglob("*.py"):
        tree = ast.parse(path.read_text())
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                names = [a.name for a in node.names]
            elif isinstance(node, ast.ImportFrom):
                names = [node.module or ""] + [a.name for a in node.names]
            else:
                continue
            # a vendor SDK only inside the provider module (Claude's SDK since ADR 0125); calls go through the gateway
            if path != SRC / "ai/provider.py" and any(
                n.split(".")[0] in SDKS or n.startswith(SDKS) for n in names if n
            ):
                offenders.append(f"{path.relative_to(SRC)} imports an SDK: {names}")
            if path not in ALLOWED and PROVIDERS & set(names):
                offenders.append(f"{path.relative_to(SRC)} imports a provider: {PROVIDERS & set(names)}")
    assert offenders == []


def test_the_circuit_breaker_skips_a_failing_provider_then_tries_it_again():
    """Three failed calls in a row open a provider's circuit; while open it is not tried (no time is
    spent on it), after the cooldown one call tries it again, and success closes it."""
    now = [0.0]
    down = Scripted("a", *[ProviderError("answered 400")] * 3, ProviderError("still down"), "back")
    up = Scripted("b", *["fallback"] * 6)
    g = Gateway([Route(down), Route(up)], sleep=lambda s: None, clock=lambda: now[0], breaker_failures=3,
                breaker_cooldown_seconds=30)  # fmt: skip

    def ask() -> str:
        return g.complete(system="s", messages=MSG, max_tokens=10).provider

    assert [ask() for _ in range(3)] == ["b:b-m"] * 3 and down.calls == 3  # each call tried a first
    r = g.complete(system="s", messages=MSG, max_tokens=10)
    assert down.calls == 3 and r.tried == ["b:b-m"]  # open: a is skipped
    now[0] = 31  # the cooldown is over: one call tries a again (half-open), and it fails: open again
    assert ask() == "b:b-m" and down.calls == 4
    assert ask() == "b:b-m" and down.calls == 4
    now[0] = 62  # tried again, and this time it answers: closed
    assert ask() == "a:a-m" and down.calls == 5 and g.breakers["a:a-m"].failures == 0


def test_every_circuit_open_fails_at_once():
    now = [0.0]
    a = Scripted("a", *[ProviderError("answered 500", retryable=False)] * 2)
    g = Gateway([Route(a)], sleep=lambda s: None, clock=lambda: now[0], breaker_failures=2)
    for _ in range(2):
        with pytest.raises(GatewayError, match="every provider failed"):
            g.complete(system="s", messages=MSG, max_tokens=10)
    with pytest.raises(GatewayError, match="circuit open") as e:
        g.complete(system="s", messages=MSG, max_tokens=10)
    assert e.value.attempts == 0 and a.calls == 2  # no time spent waiting on a provider known to be down


# ---------- a rate limit (ADR 0132) ----------
def test_a_rate_limit_is_waited_out_for_as_long_as_the_provider_asks():
    busy = Scripted("a", ProviderError("the provider answered 429", retryable=True, wait=4.0), "ok")
    g, slept = gw(busy)
    assert g.complete(system="s", messages=MSG, max_tokens=10).completion.text == "ok"
    assert slept == [4.0]


def test_nobody_is_kept_waiting_for_a_long_rate_limit_and_the_error_says_why():
    busy = Scripted("a", ProviderError("the provider answered 429", retryable=True, wait=60.0), "never asked")
    g, slept = gw(busy)
    with pytest.raises(GatewayError) as e:
        g.complete(system="s", messages=MSG, max_tokens=10)
    assert slept == [] and busy.calls == 1 and e.value.why == "the provider answered 429"


def test_the_log_says_why_nobody_answered_and_nothing_else():
    from astroforge_api.ai.gateway import cause
    from astroforge_api.logging import FIELDS

    assert cause("anthropic: status 401, invalid x-api-key") == "401"
    assert cause("the deadline passed") == "deadline"
    assert cause("credit balance is too low") == "credit"
    assert cause("bad request: 'My name is Asha, born in 1990'") == "other"  # what was sent is never repeated
    assert {"outcome", "limited", "provider", "ms", "tried", "why"} <= set(FIELDS)
