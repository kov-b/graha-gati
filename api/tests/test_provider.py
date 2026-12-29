"""Claude through the official SDK, against a mock transport: what is sent, what is read, and how failures reach the gateway."""

from __future__ import annotations

import json

import pytest

from astroforge_api.ai.provider import AnthropicProvider, Completion, Message, ProviderError


def _claude(answers, seen, model="claude-haiku-5-5", **kw):
    """The real anthropic SDK client, answered by a mock transport: no network, no key."""
    import anthropic
    import httpx2

    queue = list(answers)

    def handler(request):
        seen.append(request)
        status, body = queue.pop(0)
        return httpx2.Response(status, json=body)

    sdk = anthropic.Anthropic(api_key="k-test", max_retries=0,
                              http_client=anthropic.DefaultHttpxClient(transport=httpx2.MockTransport(handler)))  # fmt: skip
    return AnthropicProvider("k-test", model, timeout=5, client=sdk, **kw)


def _answer(text, model="claude-haiku-5-5", stop="end_turn"):
    return {"id": "msg_1", "type": "message", "role": "assistant", "model": model, "stop_reason": stop,
            "stop_sequence": None, "content": [{"type": "text", "text": text}] if text else [],
            "usage": {"input_tokens": 1000, "output_tokens": 56, "cache_read_input_tokens": 234,
                      "cache_creation_input_tokens": 0}}  # fmt: skip


def test_the_anthropic_provider_request_and_answer_shape():
    """Claude through the official SDK, against a mock transport: the request the SDK sends and the answer read."""
    seen = []
    p = _claude([(200, _answer("A reading."))], seen, effort="low", thinking="disabled")
    c = p.complete("rules", [Message("user", "chart"), Message("user", "question")], 300)
    assert c == Completion("A reading.", 1234, 56, "claude-haiku-5-5", False)  # cache reads counted as input
    assert (c.cache_read_tokens, c.cache_written_tokens) == (234, 0)  # and known apart: they cost a tenth (ADR 0173)
    body = json.loads(seen[0].content)
    assert seen[0].url.path == "/v1/messages" and "authorization" in seen[0].headers  # SDK 2.x: key as a bearer header
    assert body["max_tokens"] == 300 and "temperature" not in body
    # the rules carry the cache breakpoint; the chart and the question come after it and are never cached
    assert body["system"] == [{"type": "text", "text": "rules", "cache_control": {"type": "ephemeral"}}]
    assert body["messages"] == [{"role": "user", "content": "chart"}, {"role": "user", "content": "question"}]
    assert body["output_config"] == {"effort": "low"} and body["thinking"] == {"type": "disabled"}
    # Haiku 5.5 has no server-side fallback: the API answers the parameter with a 400, so it is never sent
    assert "fallbacks" not in body and AnthropicProvider.FALLBACK_BETA not in seen[0].headers.get("anthropic-beta", "")


def test_the_anthropic_provider_asks_for_a_fallback_only_where_the_model_has_one():
    seen = []
    ask = [Message("user", "q")]
    _claude([(200, _answer("ok"))], seen, model="claude-opus-5-6").complete("r", ask, 10)
    assert json.loads(seen[-1].content)["fallbacks"] == "default"
    assert AnthropicProvider.FALLBACK_BETA in seen[-1].headers["anthropic-beta"]
    _claude([(200, _answer("ok"))], seen, model="claude-opus-5-6", refusal_fallback=False).complete("r", ask, 10)
    assert "fallbacks" not in json.loads(seen[-1].content)


def test_the_anthropic_provider_maps_failures_for_the_gateway():
    seen = []
    with pytest.raises(ProviderError, match="429") as rate:
        _claude([(429, {"type": "error", "error": {"type": "rate_limit_error", "message": "slow down"}})], seen
                ).complete("r", [Message("user", "q")], 10)  # fmt: skip
    assert rate.value.retryable
    with pytest.raises(ProviderError, match="400") as bad:
        _claude([(400, {"type": "error", "error": {"type": "invalid_request_error", "message": "no"}})], seen
                ).complete("r", [Message("user", "q")], 10)  # fmt: skip
    assert not bad.value.retryable
    with pytest.raises(ProviderError, match="declined") as refused:
        _claude([(200, _answer("", stop="refusal"))], seen).complete("r", [Message("user", "q")], 10)
    assert not refused.value.retryable  # the gateway moves on to the next provider
    assert _claude([(200, _answer("ok", stop="max_tokens"))], seen).complete("r", [Message("user", "q")], 10).truncated
