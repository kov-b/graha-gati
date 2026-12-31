"""The auditor on the Claude Agent SDK. A stand-in plays the SDK: it uses the desk's tools as Claude would, and starts no program."""

from __future__ import annotations

from collections.abc import AsyncIterator, Callable
from pathlib import Path
from typing import Any

import pytest
from claude_agent_sdk import ClaudeAgentOptions, ResultMessage
from exam_auditor import with_agent_sdk
from exam_auditor.agent import RULES
from exam_auditor.desk import Desk
from exam_auditor.exam import Exam
from test_agent import LOOKS_FOR_A_WORD, blind

Make = Callable[..., Exam]


def result(**changes: Any) -> ResultMessage:
    said = {"subtype": "success", "duration_ms": 1, "duration_api_ms": 1, "is_error": False, "num_turns": 3, "session_id": "s",
            "total_cost_usd": 0.004, "usage": {"input_tokens": 10, "cache_read_input_tokens": 900, "output_tokens": 50}, "result": "The claim can't be made."}  # fmt: skip
    return ResultMessage(**(said | changes))


def played(desk: Desk, *calls: tuple[str, dict[str, Any]], end: ResultMessage | None = None) -> tuple[Any, list[Any]]:
    """What stands in for ``query``, and what comes back from each call."""
    back: list[Any] = []

    async def ask(*, prompt: str, options: ClaudeAgentOptions) -> AsyncIterator[Any]:
        back.append((prompt, options, Path(str(options.cwd)).is_dir()))
        tools = {t.name: t for t in with_agent_sdk.desk_tools(desk)}
        for name, given in calls:
            back.append(await tools[name].handler(given))
        yield end or result()

    return ask, back


def test_a_finding_goes_through_the_same_desk(make: Make) -> None:
    desk = Desk(make(grader=LOOKS_FOR_A_WORD))
    ask, back = played(desk, ("read_exam", {}), ("report_finding", blind()))
    done = with_agent_sdk.audit("claude-haiku-5-5", desk, ask=ask)
    assert [f.ids for f in done.desk.found if f.by == "agent"] == [["q0"]]
    assert not any(b["is_error"] for b in back[1:])
    assert (done.verdict, done.ended, desk.cut_short) == ("The claim can't be made.", "it had asked for enough", "")
    assert (done.spent.requests, done.spent.read, done.spent.written, done.spent.usd) == (3, 910, 50, 0.004)


def test_what_cant_be_proven_goes_back_with_the_reason(make: Make) -> None:
    desk = Desk(make(grader=LOOKS_FOR_A_WORD))
    ask, back = played(desk, ("report_finding", blind(answer="Oslo.") | {"kind": "no such kind"}))
    with_agent_sdk.audit("claude-haiku-5-5", desk, ask=ask)
    assert back[1]["is_error"] and "kind" in back[1]["content"][0]["text"]


def test_claude_gets_the_desk_and_nothing_of_this_computer(make: Make) -> None:
    desk = Desk(make())
    ask, back = played(desk)
    with_agent_sdk.audit("claude-haiku-5-5", desk, max_rounds=7, max_usd=0.05, effort="low", ask=ask)
    prompt, options, folder_was_there = back[0]
    assert prompt == desk.beginning() and options.system_prompt == RULES
    assert options.tools == [] and options.permission_mode == "dontAsk"
    assert options.allowed_tools == [f"mcp__desk__{name}" for name in desk.tools]
    assert list(options.mcp_servers) == ["desk"] and options.strict_mcp_config
    assert options.setting_sources == [] and options.verbatim_prompts
    assert options.env["CLAUDE_CODE_SKIP_PROMPT_HISTORY"] == "1"
    assert (options.max_turns, options.max_budget_usd, options.effort) == (7, 0.05, "low")
    assert folder_was_there and not Path(options.cwd).exists()  # an empty folder of its own, gone afterwards


@pytest.mark.parametrize(
    ("subtype", "ended"),
    [("error_max_turns", "it had used all its rounds"), ("error_max_budget_usd", "the money was used up")],
)
def test_an_audit_that_was_cut_short_says_so(make: Make, subtype: str, ended: str) -> None:
    desk = Desk(make())
    ask, _ = played(desk, end=result(subtype=subtype, is_error=True, result=None))
    done = with_agent_sdk.audit("claude-haiku-5-5", desk, ask=ask)
    assert (done.ended, desk.cut_short, done.verdict) == (ended, ended, "")


def test_when_claude_cant_be_asked_nothing_is_called_finished(make: Make) -> None:
    desk = Desk(make())
    ask, _ = played(desk, end=result(is_error=True, result="Invalid API key"))
    done = with_agent_sdk.audit("claude-haiku-5-5", desk, ask=ask)
    assert desk.cut_short == done.ended == "Claude couldn't be asked"
