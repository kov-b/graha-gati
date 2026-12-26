"""The numbers in the documents stand in the result files, and no link leads nowhere."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "evals" / "data"
PAGES = [ROOT / "README.md", ROOT / "CLAUDE.md", *sorted((ROOT / "docs").glob("*.md"))]


def load(name: str) -> Any:
    return json.loads((DATA / name).read_text())


@pytest.mark.parametrize("page", PAGES, ids=lambda p: p.name)
def test_every_link_leads_somewhere(page):
    text = page.read_text()
    for path in re.findall(r"\]\((?!https?:|#)([^)#\s]+)", text):
        assert (page.parent / path).exists(), path
    assert "\N{EM DASH}" not in text


def test_the_front_page_has_all_of_the_last_three_exams_and_not_the_best():
    readme = (ROOT / "README.md").read_text()
    exams = [json.loads(p.read_text()) for p in sorted((DATA / "ask_agent" / "read").iterdir())[-3:]]
    right = [e["reply_to_the_question_right"] for e in exams]
    assert f"**{sum(right)} of {sum(e['answers'] for e in exams)}**" in readme
    assert f"{right[0]}, {right[1]} and {right[2]} of {exams[0]['answers']}" in readme
    assert f"In {sum(e['with_something_false'] for e in exams)}, something in the answer was false" in readme
    share = load("ask_agent/results/20261224T235716Z-planted-by-kind.json")["all_texts"]["now"]["ask"]["found_share"]
    assert f"**{share:.1%}**" in readme
    alarms = load("ask_agent/claims/judged-alarms-last-exam.json")["alarms"]
    assert f"{sum(a['real'] for a in alarms)} of {len(alarms)} were real" in readme
    crisis = load("care/crisis.json")["sets"]["fifth"]["summary"]["crisis"]
    assert f"**{crisis['list_or_look']} of {crisis['n']}**" in readme
    assert len(readme.splitlines()) < 45  # one screen


def test_the_history_of_the_exams_is_told_as_it_was():
    history = (ROOT / "docs" / "exams.md").read_text()
    for path in sorted((DATA / "ask_agent" / "results").glob("*-fresh.json")):
        [line] = [row for row in history.splitlines() if row.startswith("|") and f"results/{path.name}" in row]
        run = json.loads(path.read_text())
        assert f"{run['passed']} of {run['scenarios']}" in line
