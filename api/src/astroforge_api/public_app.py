"""The whole service: ``uvicorn --factory astroforge_api.public_app:create_app``.

Ask and the year ahead (``ai/public_router.py``), the MCP tools at ``/mcp`` (``graha_mcp.public``), two health checks, and
the pages (``demo_pages.py``). No database, no accounts, no sessions: the page computes every chart in the browser, and this
process forgets each question once it is answered.
"""

from __future__ import annotations

import re
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, asynccontextmanager
from typing import Any

from fastapi import FastAPI
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool
from starlette.requests import Request
from starlette.routing import Route

from astroforge_api import API_PREFIX, NAME, __version__
from astroforge_api.ai import caps
from astroforge_api.ai.gateway import gateway_for
from astroforge_api.ai.public import PublicAsk
from astroforge_api.ai.public_router import router as public_router
from astroforge_api.ai.year import YearAhead
from astroforge_api.config import Environment, Settings, get_settings
from astroforge_api.demo_pages import DemoPages
from astroforge_api.errors import ProblemError, install_error_handlers
from astroforge_api.hardening import SecurityHeadersMiddleware
from astroforge_api.logging import RequestLogMiddleware, configure_logging
from astroforge_api.rag import embeddings
from astroforge_api.rag.memory import MemoryIndex
from astroforge_api.visitor import client_address


class Health(BaseModel):
    status: str
    version: str


def _mcp(settings: Settings) -> tuple[Any, Any] | None:
    """The MCP tools (ADR 0121): the server and its limited endpoint; None without the package or when switched off."""
    if not settings.public_mcp:
        return None
    try:
        from graha_mcp import public as mcp_public
    except ImportError:  # installed without graha-mcp: no /mcp
        return None
    server = mcp_public.build()
    counts = caps.MinuteCounts(settings.public_mcp_per_minute, settings.public_mcp_site_per_minute)
    return server, mcp_public.endpoint(server, counts, lambda scope: client_address(Request(scope)))


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level, settings.log_format)
    index = MemoryIndex.load(settings.rag_index) if settings.rag_index else None
    mcp = _mcp(settings)

    @asynccontextmanager
    async def lifespan(app_: FastAPI) -> AsyncIterator[None]:
        if index is not None and settings.rag_model_dir:  # the first question must not pay for loading the model
            await run_in_threadpool(embeddings.embed, settings.rag_model_dir, ["ready"])
        async with AsyncExitStack() as stack:
            if mcp is not None:
                await stack.enter_async_context(mcp[0].session_manager.run())
            yield

    app = FastAPI(
        title=f"{NAME} free Ask", version=__version__, lifespan=lifespan,
        openapi_url=f"{API_PREFIX}/openapi.json",
        docs_url=None if settings.environment is Environment.PRODUCTION else f"{API_PREFIX}/docs", redoc_url=None,
    )  # fmt: skip
    app.state.settings = settings
    app.state.public_ask = PublicAsk(
        settings, gateway_for(settings), index, caps.DailyQuestions(settings.public_ask_per_day),
        caps.MonthlyTokens(settings.public_ask_monthly_tokens,
                           a_day=max(1, settings.public_ask_monthly_tokens // settings.public_ask_day_is_one_in)),
        rush=caps.MinuteCounts(settings.public_ask_per_minute, settings.public_ask_site_per_minute),
        at_once=settings.public_ask_at_once,
    )  # fmt: skip
    app.state.year_ahead = YearAhead(app.state.public_ask) if settings.year_ahead else None
    install_error_handlers(app)
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(RequestLogMiddleware)

    # "1.0.0+212ab43": so that anybody can see whether a change is online
    commit = re.fullmatch(r"([0-9a-f]{7})[0-9a-f]*", settings.commit)
    running = f"{__version__}+{commit[1]}" if commit else __version__

    @app.get(f"{API_PREFIX}/health/live", response_model=Health, tags=["health"])
    def live() -> Health:
        return Health(status="ok", version=running)

    @app.get(f"{API_PREFIX}/health/ready", response_model=Health, tags=["health"])
    def ready() -> Health:
        if settings.rag_index and index is None:
            raise ProblemError(503, "not-ready", "Not ready", "The corpus is not loaded.")
        return Health(status="ok", version=running)

    app.include_router(public_router)
    if mcp is not None:
        app.router.routes.append(Route("/mcp", endpoint=mcp[1], methods=["GET", "POST", "DELETE"]))
    if settings.demo_site:  # last, so that every address above is its own (ADR 0128)
        app.mount("/", DemoPages(settings.demo_site), name="demo")
    return app
