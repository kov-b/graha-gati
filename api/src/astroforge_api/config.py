"""Configuration from the environment, validated once at start-up.

Every variable has the ``ASTROFORGE_`` prefix, for example ``ASTROFORGE_ASK_TOOLS``. The Dockerfile sets what the public
container runs with; a key is given at start-up and never written anywhere.
"""

from __future__ import annotations

from enum import StrEnum
from functools import lru_cache
from typing import Literal

from pydantic import AliasChoices, Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Environment(StrEnum):
    DEVELOPMENT = "development"
    TEST = "test"
    PRODUCTION = "production"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="ASTROFORGE_", extra="ignore", frozen=True)

    environment: Environment = Environment.DEVELOPMENT
    log_level: str = "INFO"
    #: json (one object per line, for machines) or text (plain lines, for reading in a terminal)
    log_format: Literal["json", "text"] = "json"
    #: the commit this was built from, for the health check. Render gives it to each deploy; unset: only the version is told
    commit: str = Field("", validation_alias=AliasChoices("ASTROFORGE_COMMIT", "RENDER_GIT_COMMIT", "commit"))

    #: the folder of the pages (``npm run build`` in web/ writes it); unset: only the API and the MCP tools
    demo_site: str | None = None
    #: the request header whose last entry is the visitor's address as the host's load balancer saw it, for the limits
    #: below; unset: the connection's address
    client_ip_header: str | None = None
    #: proxies that add their own address after the load balancer's entry
    client_ip_hops: int = Field(0, ge=0, le=5)

    #: Ask's model: none (off), fake (made up and offline: tests and development) or anthropic (Claude)
    llm_provider: Literal["none", "fake", "anthropic"] = "none"
    llm_model: str | None = None
    #: Claude's key: ANTHROPIC_API_KEY, or ASTROFORGE_ANTHROPIC_API_KEY. Unset, the SDK still finds its own credentials
    anthropic_api_key: SecretStr | None = Field(
        None, validation_alias=AliasChoices("ASTROFORGE_ANTHROPIC_API_KEY", "ANTHROPIC_API_KEY", "anthropic_api_key")
    )
    #: effort (low, medium, high, xhigh, max) and thinking (adaptive, disabled); unset, the model's own defaults. Thinking
    #: tokens count against llm_max_output_tokens and are billed as output
    llm_effort: Literal["low", "medium", "high", "xhigh", "max"] | None = None
    llm_thinking: Literal["adaptive", "disabled"] | None = None
    #: if the model declines, the API retries on its default fallback model in the same call; no effect on a model without
    #: one, Claude Haiku 5.5 included
    anthropic_refusal_fallback: bool = True
    llm_max_output_tokens: int = Field(1200, ge=64, le=8000)
    #: for one call. In our exams 99 of 100 whole answers, of several calls each, were there after 14 seconds (ADR 0200)
    llm_timeout_seconds: float = Field(20, gt=0, le=300)
    #: US dollars per million tokens, from the price list; unset: costs are not shown (never guessed)
    llm_price_input_per_mtok: float | None = Field(None, ge=0)
    llm_price_output_per_mtok: float | None = Field(None, ge=0)
    #: tried in order after the model above, as provider:model (``anthropic:claude-…``). Empty: no fallback
    llm_fallbacks: str = ""
    #: retries of a failure worth repeating, before the next model
    llm_retries: int = Field(2, ge=0, le=5)
    #: no new attempt starts after this long, whichever model it would be. Shorter than one call may take: after a hang
    #: nobody waits for a second one
    llm_deadline_seconds: float = Field(15, gt=0, le=600)
    #: how long a model that failed three calls in a row is skipped
    llm_breaker_cooldown_seconds: float = Field(10, gt=0, le=600)

    #: the folder of the embedding model that searches the classical texts; never fetched at run time. Unset: no search
    rag_model_dir: str | None = None
    #: the texts as one file (``python -m astroforge_api.rag.memory build``); unset: no passages
    rag_index: str | None = None
    #: the best passages of one search, each citable as [c:<id>]; 0: Ask without passages
    rag_passages: int = Field(4, ge=0, le=12)

    #: a question for one computed fact is answered from the chart, without a model
    ai_routing: bool = True
    #: Claude may use tools: the sky on a date, sign changes, the classical texts (ADR 0128)
    ask_tools: bool = False
    #: with tools, an answer that states something the engine has otherwise goes back to Claude once (ADR 0130); off, it is
    #: withheld straight away, which the evaluation uses to measure what the correction is worth
    ask_correct: bool = True
    #: with tools, a question of yes or no that the rules don't understand is put into a form by Claude first (ADR 0139)
    ask_read: bool = True
    #: with tools, a request of its own asks beside the answer whether somebody may be in danger (ADR 0145)
    ask_watch: bool = True
    #: with tools, a second Claude reads the finished answer beside the chart, and what it can prove wrong is put right (``ai/proof.py``)
    ask_proofread: bool = False
    #: with tools, the answer rests on numbered lines and is checked against them (``ai/grounded.py``, ADR 0210)
    ask_grounded: bool = False
    #: how hard Claude thinks before such an answer; unset: as hard as for everything else
    ask_grounded_effort: Literal["low", "medium", "high"] | None = None
    #: the year ahead (ADR 0134): two to five requests to the model for one reading
    year_ahead: bool = False

    #: questions one visitor's address may ask a day, and the model tokens the whole site may spend a month
    public_ask_per_day: int = Field(5, ge=1, le=1000)
    public_ask_monthly_tokens: int = Field(2_000_000, ge=0)
    #: at most the n-th part of the month's tokens in one day (ADR 0148)
    public_ask_day_is_one_in: int = Field(5, ge=1, le=31)
    #: against a rush (ADR 0147): questions for the model that one address, and all together, may ask a minute, and how many
    #: may be with it at the same time. Past them the chart's facts are the answer, and nothing is counted for the day
    public_ask_per_minute: int = Field(6, ge=1, le=1000)
    public_ask_site_per_minute: int = Field(60, ge=1, le=10_000)
    public_ask_at_once: int = Field(10, ge=1, le=1000)

    #: the MCP tools at /mcp (ADR 0121): requests an address may make a minute, and all together
    public_mcp: bool = True
    public_mcp_per_minute: int = Field(30, ge=1, le=1000)
    public_mcp_site_per_minute: int = Field(1200, ge=1, le=100_000)

    @model_validator(mode="after")
    def _no_made_up_answers_in_production(self) -> Settings:
        names = [self.llm_provider, *(f.strip().split(":", 1)[0] for f in self.llm_fallbacks.split(",") if f.strip())]
        if self.environment is Environment.PRODUCTION and "fake" in names:
            raise ValueError("ASTROFORGE_LLM_PROVIDER cannot be fake in production")
        return self


@lru_cache
def get_settings() -> Settings:
    """Settings read from the environment once per process."""
    return Settings()
