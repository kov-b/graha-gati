"""The example on Astro AI is an answer that the app gave, and by the rules that were written down before (ADR 0213). Claude is a stand-in here."""

from __future__ import annotations

import json
from types import SimpleNamespace as Some
from typing import Any

import pytest

from astroforge_api.ai import caps, positions, public
from astroforge_api.ai.gateway import Gateway, Route
from astroforge_api.ai.provider import AnthropicProvider
from astroforge_api.config import Settings
from evals import exam_reader, example_answer


def said(text: str) -> str:
    return json.dumps({"reply": {"rests_on": ["P-Sun"], "quote": "", "text": text}, "why": []})


GOOD = said("No, your Sun is in Cancer in this chart, in your 12th house, which is read as work behind the scenes.")
#: right for the check that every answer goes through, and useless as an example
NO_REPLY = said("Your Sun is read as pride in what you do.")


def app(*answers: str) -> Any:
    left = list(answers)

    def create(**request: Any) -> Any:
        usage = Some(input_tokens=10, output_tokens=5, cache_read_input_tokens=0, cache_creation_input_tokens=0)
        danger = not request.get("tools") and "danger" in json.dumps(request.get("output_config", {})).lower()
        if danger or not request.get("tools"):
            text = '{"words": "", "danger": "no"}' if danger else left.pop(0)
            return Some(content=[Some(type="text", text=text)], stop_reason="end_turn", usage=usage, model="stand-in")
        call = Some(type="tool_use", name="answer", input=json.loads(left.pop(0)), id="t")
        return Some(content=[call], stop_reason="tool_use", usage=usage, model="stand-in")

    provider = AnthropicProvider(None, "claude-haiku-5-5", effort="low", thinking="disabled",
                                 client=Some(messages=Some(create=create)))  # fmt: skip
    return public.PublicAsk(Settings(ask_tools=True, ask_grounded=True, ask_read=False), Gateway([Route(provider)], retries=0), None,
                            caps.DailyQuestions(9), caps.MonthlyTokens(10**9))  # fmt: skip


@pytest.fixture
def files(tmp_path, monkeypatch):
    monkeypatch.setattr(example_answer, "KEPT", tmp_path / "example.json")
    monkeypatch.setattr(example_answer, "PAGE", tmp_path / "page.json")
    return Some(kept=lambda: json.loads((tmp_path / "example.json").read_text()), page=tmp_path / "page.json")


def test_the_first_answer_that_stands_is_shown_and_the_ones_before_are_kept(files):
    tries: list[dict[str, Any]] = []
    assert example_answer.until_one_stands(app(NO_REPLY, GOOD), tries)
    shown = json.loads(files.page.read_text())
    assert shown["try"] == 2 and shown["answer"].startswith("No, your Sun is in Cancer")
    assert shown["facts"][0]["id"] == "P-Sun" and shown["facts"][0]["says"].startswith("Sun at birth: Cancer, 12th")
    first, second = files.kept()
    assert "doesn't name Cancer" in first["faults"] and second["faults"] == []


def test_after_three_nothing_is_shown(files):
    assert not example_answer.until_one_stands(app(*[NO_REPLY] * 4), [])
    assert len(files.kept()) == 3 and not files.page.exists()


def test_the_example_on_the_page_is_the_last_answer_that_was_kept_and_holds_by_the_check_of_today():
    tries, shown = json.loads(example_answer.KEPT.read_text()), json.loads(example_answer.PAGE.read_text())
    assert shown == example_answer.for_the_page(tries) and 1 <= len(tries) <= example_answer.TRIES
    assert tries[-1]["faults"] == [] and tries[-1]["read"] == ""
    assert all(t["faults"] or t["read"] for t in tries[:-1])  # nobody asked again because another one might be nicer
    chart = positions.parse(example_answer.chart_at(shown["at"]))
    assert public.check(shown["answer"], chart)[1].wrong == [] and exam_reader.read(shown["answer"], chart) == []


def test_the_person_is_the_made_up_one_of_the_page():
    demo = (example_answer.ROOT / "web" / "page" / "demo.js").read_text()
    assert (
        "{ y: 1990, m: 8, d: 15, h: 6, mi: 30, s: 0, tz: 'Asia/Kolkata', clk: 'zone', lat: 17.385, lon: 78.4867 }"
        in demo
    )
    from evals.year_ahead import BIRTHS

    assert BIRTHS[0] == ("1990-08-15", "06:30", "Asia/Kolkata", 17.385, 78.4867)
