"""The gateway: every call to a language model goes through here.

- **Routes and fallback.** An ordered list of models: the configured one first, then the fallbacks
  (``ASTROFORGE_LLM_FALLBACKS``, none in the public container). One that fails moves the call to the next.
- **Retries.** A failure worth repeating (a timeout, an unreachable host, 429, a 5xx: ``ProviderError.retryable``)
  is retried on the same model with exponential backoff and jitter, up to ``retries`` times, and never sooner than the
  provider asked (``retry-after``). When it asks for longer than ``longest_wait_seconds``, a person would wait for
  nothing: that attempt was the last. Anything else goes straight to the next route.
- **A deadline.** No new attempt starts after ``deadline_seconds``, whichever route it would be. Each attempt
  also has the provider's own timeout.
- **A circuit breaker per route.** After ``breaker_failures`` calls in a row that failed (their retries spent), it is
  skipped for ``breaker_cooldown_seconds``: calls go straight to the next one, without waiting out its timeouts. After
  the cooldown one call tries it again (half-open). Success closes it, and failure opens it for another cooldown. With
  every route open, the call fails at once.
- **Structured output.** With ``schema`` (a pydantic model), the answer must be JSON matching it: a provider that can
  hold the model to a schema does (``complete_json``), and the answer is validated either way. An invalid
  answer is asked for once more, with the schema stated, and then refused (``SchemaError``).
- **The record.** ``Result`` says which model answered, after how many attempts, which were tried, the tokens, the
  latency and the cost. Never the text.

Callers never import the Anthropic SDK: a test fails if one does (``test_gateway.py``).
"""

from __future__ import annotations

import json
import random
import re
import time
from collections.abc import Callable
from dataclasses import dataclass, field

from pydantic import BaseModel, ValidationError

from astroforge_api.ai.provider import (
    AnthropicProvider,
    Completion,
    FakeProvider,
    LLMProvider,
    Message,
    ProviderError,
    Tools,
)
from astroforge_api.config import Settings


@dataclass(frozen=True)
class Route:
    provider: LLMProvider
    #: US dollars per million input and output tokens; None: not configured, and the cost is then not recorded (never guessed)
    price_in: float | None = None
    price_out: float | None = None

    @property
    def name(self) -> str:
        return f"{self.provider.name}:{getattr(self.provider, 'model', '-')}"

    def cost(self, c: Completion) -> float | None:
        if self.price_in is None or self.price_out is None:
            return None
        return round((c.input_tokens * self.price_in + c.output_tokens * self.price_out) / 1_000_000, 6)


@dataclass
class Result:
    completion: Completion
    provider: str
    attempts: int
    tried: list[str]
    latency_ms: float
    cost_usd: float | None
    #: spent by attempts that failed part of the way (``ProviderError.tokens``); not in ``completion``
    lost_tokens: int = 0


def cause(why: str) -> str:
    """Why nobody answered, for the log: a status such as 401, or one word. What a provider writes about it stays out, because it may quote what
    it was sent."""
    found = re.search(r"\b[45]\d\d\b|deadline|time(?:d )?\s?out|refus|credit|connect", why, re.IGNORECASE)
    return found[0].lower().replace(" ", "") if found else "other"


class GatewayError(ProviderError):
    """Every route failed (or the deadline passed): ``tried`` lists them, ``attempts`` counts the calls, ``why`` is the
    last failure in our own words, such as "the provider answered 429"."""

    def __init__(self, message: str, tried: list[str], attempts: int, tokens: int = 0, why: str = "") -> None:
        super().__init__(message, tokens=tokens)
        self.tried, self.attempts, self.why = tried, attempts, why or message


class SchemaError(GatewayError):
    """The answer was not JSON matching the schema, also when asked again."""


@dataclass
class Breaker:
    """One provider's circuit: consecutive failures, and until when it is open."""

    failures: int = 0
    open_until: float = 0.0


@dataclass
class Gateway:
    routes: list[Route]
    retries: int = 2
    backoff_seconds: float = 0.5
    longest_wait_seconds: float = 8.0
    deadline_seconds: float = 120.0
    sleep: Callable[[float], None] = time.sleep
    clock: Callable[[], float] = time.monotonic
    jitter: Callable[[], float] = random.random
    breaker_failures: int = 3
    breaker_cooldown_seconds: float = 10.0
    breakers: dict[str, Breaker] = field(default_factory=dict, init=False, repr=False)

    def _breaker(self, route: Route) -> Breaker:
        return self.breakers.setdefault(route.name, Breaker())

    def _failed(self, route: Route) -> None:
        b = self._breaker(route)
        b.failures += 1
        if b.failures >= self.breaker_failures:
            b.open_until = self.clock() + self.breaker_cooldown_seconds

    def complete(
        self,
        *,
        system: str,
        messages: list[Message],
        max_tokens: int,
        schema: type[BaseModel] | None = None,
        tools: Tools | None = None,
    ) -> Result:
        """``tools``: what a provider that can use tools may call before it answers (ADR 0128); the others answer without."""
        began = self.clock()
        tried: list[str] = []
        attempts = lost = 0
        why = ""
        for route in self.routes:
            if self._breaker(route).open_until > self.clock():
                continue  # open: not tried, no time spent on it
            tried.append(route.name)
            for attempt in range(self.retries + 1):
                if self.clock() - began > self.deadline_seconds:
                    if attempt:  # what took so long was this one: the next visitor needn't find out as well
                        self._failed(route)
                    raise GatewayError("the deadline passed", tried, attempts, lost, why)
                attempts += 1
                try:
                    agent = getattr(route.provider, "complete_with_tools", None) if tools else None
                    held = getattr(route.provider, "complete_json", None) if schema is not None else None
                    c = (agent(system, messages, max_tokens, tools,
                               **({} if schema is None else {"schema": schema.model_json_schema()})) if agent
                         else held(system, messages, max_tokens, schema.model_json_schema(),
                                   **({"think": True} if getattr(schema, "THINKS", False) else {})) if held and schema
                         else route.provider.complete(system, messages, max_tokens))  # fmt: skip
                except ProviderError as exc:
                    lost += exc.tokens
                    why = str(exc)
                    if exc.retryable and attempt < self.retries and exc.wait <= self.longest_wait_seconds:
                        self.sleep(max(exc.wait, self.backoff_seconds * 2**attempt * (0.5 + self.jitter())))
                        continue
                    self._failed(route)
                    break  # the next route
                if schema is not None:
                    c, extra = self._structured(route, system, messages, max_tokens, schema, c, tried)
                    attempts += extra
                self.breakers[route.name] = Breaker()  # it answered: closed
                return Result(c, route.name, attempts, tried, (self.clock() - began) * 1000, route.cost(c), lost)
        if not tried:
            raise GatewayError("every provider is cooling down after failures (circuit open)", tried, attempts)
        raise GatewayError("every provider failed", tried, attempts, lost, why)

    def _structured(
        self, route: Route, system: str, messages: list[Message], max_tokens: int, schema: type[BaseModel],
        c: Completion, tried: list[str],
    ) -> tuple[Completion, int]:  # fmt: skip
        """The answer if it is JSON matching ``schema``; else one more request stating the schema; else
        SchemaError. How many extra calls it took. An error leaves here as a ``GatewayError`` too, with the tokens that were spent for nothing."""
        try:
            schema.model_validate_json(c.text)
            return c, 0
        except ValidationError:
            pass
        again = [*messages, Message("assistant", c.text), Message("user", (
            "Answer again with only a JSON object matching this JSON Schema, nothing else: "
            + json.dumps(schema.model_json_schema())))]  # fmt: skip
        spent = c.input_tokens + c.output_tokens
        try:
            c2 = route.provider.complete(system, again, max_tokens)
        except ProviderError as exc:
            raise GatewayError("the provider failed at the second try", tried, 2, spent + exc.tokens, str(exc)) from exc
        try:
            schema.model_validate_json(c2.text)
        except ValidationError as exc:
            spent += c2.input_tokens + c2.output_tokens
            raise SchemaError("the answer did not match the schema", tried, 2, spent) from exc
        # the tokens of both calls were spent
        return Completion(c2.text, c.input_tokens + c2.input_tokens, c.output_tokens + c2.output_tokens, c2.model,
                          c2.truncated, cache_read_tokens=c.cache_read_tokens + c2.cache_read_tokens,
                          cache_written_tokens=c.cache_written_tokens + c2.cache_written_tokens), 1  # fmt: skip


def _route(settings: Settings, name: str, model: str | None) -> Route:
    """One route: the provider ``name`` with ``model``, priced from the settings when it is the configured one."""
    if name == "fake":
        return Route(FakeProvider())
    if name != "anthropic":
        raise ValueError(f"unknown provider {name!r}")
    if not model:
        raise ValueError(
            "the anthropic provider needs a model (ASTROFORGE_LLM_MODEL, or provider:model in the fallbacks)"
        )
    key = settings.anthropic_api_key.get_secret_value() if settings.anthropic_api_key else None
    provider = AnthropicProvider(key, model, settings.llm_timeout_seconds, effort=settings.llm_effort,
                                 thinking=settings.llm_thinking,
                                 refusal_fallback=settings.anthropic_refusal_fallback)  # fmt: skip
    priced = name == settings.llm_provider and model == settings.llm_model
    return Route(provider, settings.llm_price_input_per_mtok if priced else None,
                 settings.llm_price_output_per_mtok if priced else None)  # fmt: skip


def gateway_for(settings: Settings) -> Gateway | None:
    """The gateway over the configured model and its fallbacks; None when asking is off."""
    if settings.llm_provider == "none":
        return None
    routes = [_route(settings, settings.llm_provider, settings.llm_model)]
    for item in (f.strip() for f in settings.llm_fallbacks.split(",") if f.strip()):
        name, _, model = item.partition(":")
        routes.append(_route(settings, name, model or None))
    return Gateway(routes, retries=settings.llm_retries, deadline_seconds=settings.llm_deadline_seconds,
                   breaker_cooldown_seconds=settings.llm_breaker_cooldown_seconds)  # fmt: skip
