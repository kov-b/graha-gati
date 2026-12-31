"""The language model behind an interface, and its two implementations.

- ``AnthropicProvider``: Claude through the official ``anthropic`` Python SDK (the Messages API). Its request and
  answer shapes are pinned by tests against the SDK with a mock transport.
- ``FakeProvider``: deterministic and offline, for tests and development. It answers from the chart text it is given and
  counts one token per four characters, rounded up. Those counts are its own, not a model's.

Callers never use these directly: they go through ``gateway.Gateway``, which retries, falls back and records. A provider
returns text and its token counts; the gateway computes the cost from configured prices, never guessed.
"""

from __future__ import annotations

import json
import math
import re
import time
from collections.abc import Callable
from dataclasses import dataclass, field, replace
from typing import Any, Literal, Protocol

Role = Literal["user", "assistant"]


@dataclass(frozen=True, slots=True)
class Message:
    role: Role
    content: str


@dataclass(frozen=True, slots=True)
class Completion:
    text: str
    input_tokens: int
    output_tokens: int
    model: str
    truncated: bool = False
    #: how many requests the answer took (more than one when the model used tools, ADR 0128)
    requests: int = 1
    #: how much of ``input_tokens`` came from Claude's cache, and was put there: both have a price of their own (ADR 0173)
    cache_read_tokens: int = field(default=0, compare=False)
    cache_written_tokens: int = field(default=0, compare=False)


class ProviderError(Exception):
    """The provider could not answer (unreachable, refused the request, rate-limited). ``retryable``: worth asking
    again (a timeout, an unreachable host, 429 or a 5xx); not for a request the provider refused as such (another
    4xx) or an answer it cannot have meant (the gateway then moves to the next route). ``tokens``: what
    was already spent when it failed, in a call that takes several requests: a budget must count them too. ``wait``: how
    many seconds the provider asked for before the next attempt (``retry-after``), when it said."""

    def __init__(self, message: str, retryable: bool = False, tokens: int = 0, wait: float = 0.0) -> None:
        super().__init__(message)
        self.retryable, self.tokens, self.wait = retryable, tokens, wait


def _retry_after(exc: Any) -> float:
    """The seconds in the answer's ``retry-after``; 0 when it has none, or not as a number."""
    try:
        return max(0.0, float(exc.response.headers.get("retry-after", 0)))
    except (AttributeError, TypeError, ValueError):
        return 0.0


def _unreachable(exc: Exception) -> ProviderError:
    return ProviderError(f"the provider could not be reached ({type(exc).__name__})", retryable=True)


class LLMProvider(Protocol):
    name: str

    def complete(self, system: str, messages: list[Message], max_tokens: int) -> Completion: ...


class Tools(Protocol):
    """What a provider that can use tools is given (``ask_tools.AskTools``, ADR 0128)."""

    specs: list[dict[str, Any]]
    max_rounds: int
    rules: str

    def reset(self) -> None: ...
    def run(self, name: str, given: Any) -> str: ...


def _tokens(text: str) -> int:
    return math.ceil(len(text) / 4)


class FakeProvider:
    """Answers deterministically from the chart lines in the conversation; makes no network call."""

    name = "fake"
    model = "fake-1"

    def complete(self, system: str, messages: list[Message], max_tokens: int) -> Completion:
        context = messages[0].content if messages else ""
        question = messages[-1].content if messages else ""

        def line(prefix: str) -> str:
            m = re.search(rf"^{re.escape(prefix)}(.*)$", context, re.MULTILINE)
            return m.group(1).strip() if m else "not given"

        text = (
            "This answer comes from the offline test provider, not a language model. "
            f'You asked: "{question[:200]}". '
            f"From the chart supplied: the ascendant is {line('ASCENDANT:')} "
            f"The running periods: {line('VIMSHOTTARI:')} "
            "A real model would read these placements in the Parashari idiom; this one only shows what it was given."
        )
        words = text.split()
        truncated = len(words) > max_tokens
        text = " ".join(words[:max_tokens])
        prompt = system + "".join(m.content for m in messages)
        return Completion(text, _tokens(prompt), _tokens(text), self.model, truncated)


class AnthropicProvider:
    """Claude through the official ``anthropic`` Python SDK (the Messages API, https://docs.claude.com).

    - **One attempt per call:** the SDK's own retries are off (``max_retries=0``); the gateway retries, falls back
      and opens the circuit.
    - **The rules are cached, the person is not:** the system prompt (Ask's rules, the same for every chart of an
      ayanamsa) carries a prompt-cache breakpoint; the chart and the question come after it, so nothing personal is
      ever part of a cached prefix. A prefix shorter than the model's minimum is simply not cached.
    - **No sampling parameters:** current Claude models reject them. ``effort`` and ``thinking`` are passed only
      when configured (``ASTROFORGE_LLM_EFFORT``, ``ASTROFORGE_LLM_THINKING``); thinking tokens count against
      ``max_tokens`` and are billed as output.
    - **A refusal is a failed call:** ``stop_reason == "refusal"`` raises a non-retryable ``ProviderError``, so the
      gateway moves to the next provider. With ``refusal_fallback`` the API first tries the model's own default
      fallback in the same call, on the models that have one. Claude Haiku 5.5 has none and the API answers the
      parameter with a 400, so it is sent only for ``FALLBACK_MODELS``.
    - **Token counts are the API's own;** cache reads and writes are counted as input, so a configured price
      over-states the cost a little rather than under-stating it.
    """

    name = "anthropic"
    #: models that answer ``thinking: disabled`` with a 400 (checked 2026-12-22): they get no such setting, and think as
    #: little as their effort asks
    ALWAYS_THINK = ("claude-sonnet-5-5", "claude-sonnet-5-6", "claude-opus-5-5", "claude-opus-5-6", "claude-fable-",
                    "claude-mythos-")  # fmt: skip
    #: after this long, no more tools: one more request to answer with
    LOOP_SECONDS = 25.0
    #: for the first round of an answer in a form: enough for several calls
    CALLS_TOKENS = 500
    FALLBACK_BETA = "server-side-fallback-2026-07-01"
    #: the models Anthropic lists as supporting server-side fallback (checked 2026-12-22)
    FALLBACK_MODELS = frozenset({
        "claude-fable-5", "claude-fable-5-1", "claude-fable-5-2", "claude-opus-5", "claude-opus-5-5",
        "claude-opus-5-6", "claude-sonnet-5-5", "claude-sonnet-5-6"})  # fmt: skip

    def __init__(
        self,
        api_key: str | None,
        model: str,
        timeout: float = 60.0,
        *,
        effort: str | None = None,
        thinking: str | None = None,
        refusal_fallback: bool = True,
        cache_system: bool = True,
        client: Any = None,
    ) -> None:
        if client is None:
            import anthropic

            # An empty key falls through to the SDK's own credentials (ANTHROPIC_API_KEY, or `ant auth login`).
            client = anthropic.Anthropic(api_key=api_key or None, timeout=timeout, max_retries=0)
        self.model, self._client = model, client
        self._effort, self._thinking = effort, thinking
        self._clock: Callable[[], float] = time.monotonic
        self._fallback, self._cache_system = refusal_fallback and model in self.FALLBACK_MODELS, cache_system

    def _request(self, system: str, messages: list[Message], max_tokens: int) -> dict[str, Any]:
        kw: dict[str, Any] = {
            "model": self.model,
            "max_tokens": max_tokens,
            "system": [{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}]
            if self._cache_system
            else system,
            "messages": [{"role": m.role, "content": m.content} for m in messages],
        }
        if self._effort:
            kw["output_config"] = {"effort": self._effort}
        if self._thinking and not (self._thinking == "disabled" and self.model.startswith(self.ALWAYS_THINK)):
            kw["thinking"] = {"type": self._thinking}
        if self._fallback:
            kw["betas"], kw["fallbacks"] = [self.FALLBACK_BETA], "default"
        return kw

    def complete(self, system: str, messages: list[Message], max_tokens: int) -> Completion:
        return self._read(self._send(self._request(system, messages, max_tokens)))

    def complete_json(
        self, system: str, messages: list[Message], max_tokens: int, schema: dict[str, Any], think: bool = False
    ) -> Completion:
        """An answer held to a JSON schema by the API itself (structured outputs, generally available). A refusal or
        ``max_tokens`` can still end it early, so the gateway validates it all the same. ``think``: whoever looks for a mistake has to look it up first,
        also where the writer answers without thinking."""
        request = self._request(system, messages, max_tokens)
        if think:
            request["thinking"] = {"type": "adaptive"}
        return self._read(self._send(request | {"output_config": self._form(request, schema)}))

    @staticmethod
    def _form(request: dict[str, Any], schema: dict[str, Any]) -> dict[str, Any]:
        return {**request.get("output_config", {}), "format": {"type": "json_schema", "schema": schema}}

    def complete_with_tools(self, system: str, messages: list[Message], max_tokens: int, tools: Tools,
                            schema: dict[str, Any] | None = None) -> Completion:  # fmt: skip
        """The agent loop (ADR 0128): Claude asks for tools, they run here, and it reads the results, until it
        answers. After ``tools.max_rounds`` rounds, or ``LOOP_SECONDS``, it is told to answer with what it has: a person
        is waiting. The tokens of every round are added up: that is what the answer cost, also when a later one fails.
        With ``schema`` the answer it ends with is held to that form. The form only joins after the first round: a model that
        sees one fills it in at once and looks nothing up, 12 times out of 12 (ADR 0134)."""
        tools.reset()
        request = self._request(system + tools.rules, messages, max_tokens) | {"tools": tools.specs}
        final = getattr(tools, "final", "")
        if getattr(tools, "think", False):
            request["thinking"] = {"type": "adaptive"}
        if effort := getattr(tools, "effort", None):
            request["output_config"] = {"effort": effort}
        form = None if schema is None else self._form(request, schema)
        if form is not None:  # room for the calls; what it writes instead of them is thrown away
            request["max_tokens"] = min(max_tokens, self.CALLS_TOKENS)
        tokens_in = tokens_out = read = written = 0
        began = self._clock()
        for round_ in range(tools.max_rounds + 1):
            if round_ == tools.max_rounds or self._clock() - began > self.LOOP_SECONDS:
                request["tool_choice"] = {"type": "none"}
                if final:  # it can't call for the answer any more, so it writes into the form
                    request["output_config"] = self._form(request, tools.form)  # type: ignore[attr-defined]
            held = form is not None and (round_ > 0 or "tool_choice" in request)
            if held:
                request["output_config"], request["max_tokens"] = form, max_tokens
            try:
                r = self._send(request)
                c = self._read(r)
            except ProviderError as exc:
                exc.tokens = tokens_in + tokens_out
                raise
            tokens_in, tokens_out = tokens_in + c.input_tokens, tokens_out + c.output_tokens
            read, written = read + c.cache_read_tokens, written + c.cache_written_tokens
            calls = [b for b in r.content if b.type == "tool_use"]
            if done := next(
                (b for b in calls if b.name == final), None
            ):  # the answer itself comes as a call (ADR 0210)
                c = replace(c, text=json.dumps(done.input, ensure_ascii=False))
                break
            if r.stop_reason != "tool_use" or not calls:
                if form is None or held:
                    break
                continue  # it wrote without looking anything up, and not in the form: the same again, with the form
            results = []
            for call in calls:
                try:
                    results.append(
                        {"type": "tool_result", "tool_use_id": call.id, "content": tools.run(call.name, call.input)}
                    )
                except ValueError as exc:  # a call it can correct: the reason goes back to it
                    results.append(
                        {"type": "tool_result", "tool_use_id": call.id, "content": str(exc), "is_error": True}
                    )
            # its own turn goes back whole (thinking blocks included), then every result in one message
            request["messages"] = [*request["messages"], {"role": "assistant", "content": r.content},
                                   {"role": "user", "content": results}]  # fmt: skip
        return replace(c, input_tokens=tokens_in, output_tokens=tokens_out, requests=round_ + 1,
                       cache_read_tokens=read, cache_written_tokens=written)  # fmt: skip

    def _send(self, request: dict[str, Any]) -> Any:
        import anthropic

        api = self._client.beta.messages if self._fallback else self._client.messages
        try:
            r = api.create(**request)
        except anthropic.APIStatusError as exc:
            raise ProviderError(f"the provider answered {exc.status_code}",
                                retryable=exc.status_code == 429 or exc.status_code >= 500,
                                wait=_retry_after(exc)) from exc  # fmt: skip
        except anthropic.APIConnectionError as exc:  # timeouts included
            raise _unreachable(exc) from exc
        if getattr(r, "stop_reason", None) == "refusal":
            raise ProviderError("the provider declined the request")
        return r

    def _read(self, r: Any) -> Completion:
        try:
            text = "".join(str(b.text) for b in r.content if b.type == "text").strip()
            u = r.usage
            read = int(getattr(u, "cache_read_input_tokens", 0) or 0)
            written = int(getattr(u, "cache_creation_input_tokens", 0) or 0)
            return Completion(text, int(u.input_tokens) + read + written, int(u.output_tokens), str(r.model or self.model),
                              r.stop_reason == "max_tokens", cache_read_tokens=read, cache_written_tokens=written)  # fmt: skip
        except (AttributeError, TypeError, ValueError) as exc:
            raise ProviderError("unexpected answer from the provider") from exc
