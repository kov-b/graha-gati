from __future__ import annotations

import pytest
from pydantic import ValidationError

from astroforge_api.ai.gateway import gateway_for
from astroforge_api.config import Environment, Settings


def test_production_never_answers_with_made_up_words():
    for made_up in ({"llm_provider": "fake"}, {"llm_provider": "anthropic", "llm_model": "m", "llm_fallbacks": "fake"}):
        with pytest.raises(ValidationError, match="cannot be fake in production"):
            Settings(environment=Environment.PRODUCTION, **made_up)  # type: ignore[arg-type]


def test_settings_come_from_prefixed_environment_variables(monkeypatch):
    monkeypatch.setenv("ASTROFORGE_ENVIRONMENT", "production")
    monkeypatch.setenv("ASTROFORGE_PUBLIC_ASK_PER_DAY", "7")
    s = Settings()
    assert s.environment is Environment.PRODUCTION and s.public_ask_per_day == 7


def test_the_gateway_is_built_from_the_settings():
    assert gateway_for(Settings(llm_provider="none")) is None
    with pytest.raises(ValueError, match="needs a model"):
        gateway_for(Settings(llm_provider="anthropic"))
    s = Settings(llm_provider="anthropic", llm_model="claude-haiku-5-5", anthropic_api_key="k-test",  # type: ignore[arg-type]
                 llm_price_input_per_mtok=0.1, llm_price_output_per_mtok=0.5, llm_fallbacks="anthropic:claude-sonnet-5-6")  # fmt: skip
    g = gateway_for(s)
    assert g is not None and [r.name for r in g.routes] == ["anthropic:claude-haiku-5-5", "anthropic:claude-sonnet-5-6"]
    assert [r.price_in for r in g.routes] == [
        0.1,
        None,
    ]  # the prices are those of the first; another's is never guessed


@pytest.mark.parametrize("name", ["ASTROFORGE_ANTHROPIC_API_KEY", "ANTHROPIC_API_KEY"])
def test_claude_takes_its_key_from_either_name_and_keeps_it_secret(monkeypatch: pytest.MonkeyPatch, name: str):
    monkeypatch.delenv("ASTROFORGE_ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setenv(name, "k-test-not-a-key")
    s = Settings()
    assert s.anthropic_api_key is not None and s.anthropic_api_key.get_secret_value() == "k-test-not-a-key"
    assert "k-test-not-a-key" not in repr(s)
