"""The same auditor on the Claude Agent SDK: Claude Code as a library brings the loop, and the desk stays ours.

``agent.py`` has the loop written out in 40 lines. This one hands it over: asking again until Claude is done, carrying out calls, shortening a
conversation that gets too long, stopping at a number of rounds or an amount of money. An audit is what the SDK is made for: long, with many
steps, and nobody waits at a page for it. What Claude may touch is the desk and nothing else. Most of the options take away what the SDK would
bring along.
"""

from __future__ import annotations

import asyncio
import tempfile
from collections.abc import Awaitable, Callable
from typing import Any, Literal

from claude_agent_sdk import ClaudeAgentOptions, ResultMessage, create_sdk_mcp_server, query, tool

from exam_auditor.agent import ENOUGH, RULES, Audit, Spent, specs
from exam_auditor.desk import Desk

SERVER = "desk"
#: how the SDK says that it stopped, and what the report says
ENDED = {
    "success": ENOUGH,
    "error_max_turns": "it had used all its rounds",
    "error_max_budget_usd": "the money was used up",
}


def desk_tools(desk: Desk) -> list[Any]:
    """The tools of the desk, inside this program: no server to start and no port to open."""

    def carried_out(name: str) -> Callable[[dict[str, Any]], Awaitable[dict[str, Any]]]:
        async def run(given: dict[str, Any]) -> dict[str, Any]:
            try:
                said, wrong = await asyncio.to_thread(desk.use, name, given), False
            except ValueError as exc:  # something it can put right: the reason goes back to it
                said, wrong = str(exc), True
            return {"content": [{"type": "text", "text": said}], "is_error": wrong}

        return run

    return [tool(s["name"], s["description"], s["input_schema"])(carried_out(s["name"])) for s in specs(desk)]


def options(desk: Desk, model: str, folder: str, max_rounds: int, max_usd: float, effort: Literal["low", "medium", "high"] | None) -> ClaudeAgentOptions:  # fmt: skip
    return ClaudeAgentOptions(
        model=model,
        system_prompt=RULES,
        effort=effort,
        tools=[],  # none of its own: no shell, no files, no web
        mcp_servers={SERVER: create_sdk_mcp_server(SERVER, tools=desk_tools(desk))},
        strict_mcp_config=True,  # no other servers that this computer has set up
        allowed_tools=[f"mcp__{SERVER}__{name}" for name in desk.tools],
        permission_mode="dontAsk",  # what isn't allowed is refused, and nobody is asked
        setting_sources=[],  # no CLAUDE.md, hooks or permissions of this computer
        verbatim_prompts=True,  # an "@/some/file" in an exam must not read that file
        max_turns=max_rounds,
        max_budget_usd=max_usd,
        cwd=folder,  # empty: the SDK tells Claude where it was started
        env={"CLAUDE_CODE_SKIP_PROMPT_HISTORY": "1"},  # no copy of the exam on this disk
    )


async def _audit(model: str, desk: Desk, max_rounds: int, max_usd: float, effort: Any, ask: Any) -> Audit:
    spent, verdict, ended = Spent(), "", "the SDK ended without a word"
    with tempfile.TemporaryDirectory() as folder:
        async for message in ask(prompt=desk.beginning(), options=options(desk, model, folder, max_rounds, max_usd, effort)):  # fmt: skip
            if isinstance(message, ResultMessage):
                used = message.usage or {}
                spent.requests, spent.usd = message.num_turns, float(message.total_cost_usd or 0.0)
                spent.read = sum(int(used.get(k) or 0) for k in ("input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"))  # fmt: skip
                spent.written = int(used.get("output_tokens") or 0)
                verdict = (message.result or "").strip()
                ended = ENDED.get(message.subtype, message.subtype) if message.subtype != "success" or not message.is_error else "Claude couldn't be asked"  # fmt: skip
    desk.cut_short = "" if ended == ENOUGH else ended
    return Audit(desk, verdict, ended, spent)


def audit(model: str, desk: Desk, max_rounds: int = 24, max_usd: float = 0.50, effort: Any = None, ask: Any = query) -> Audit:  # fmt: skip
    """``ask`` is the SDK's ``query``, or whatever stands in for it in a test. The key comes from ``ANTHROPIC_API_KEY``."""
    return asyncio.run(_audit(model, desk, max_rounds, max_usd, effort, ask))
