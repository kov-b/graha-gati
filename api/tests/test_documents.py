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


def last_reading(first: Path) -> Any:
    """What a second, stricter reading found, where there was one. It may lower a number and never raise it."""
    again = DATA / "ask_agent" / "read_again" / first.name
    read = json.loads(first.read_text())
    if not again.exists():
        return read
    second = json.loads(again.read_text())
    assert second["reply_to_the_question_right"] <= read["reply_to_the_question_right"]
    assert second["with_something_false"] >= read["with_something_false"]
    assert {x["row"] for x in read["false"]} <= {x["row"] for x in second["false"]}
    return second


def test_the_front_page_has_all_of_the_last_three_exams_and_not_the_best():
    readme = (ROOT / "README.md").read_text()
    exams = [last_reading(p) for p in sorted((DATA / "ask_agent" / "read").iterdir())[-3:]]
    right = [e["reply_to_the_question_right"] for e in exams]
    assert f"**{sum(right)} of {sum(e['answers'] for e in exams)}**" in readme
    assert f"{right[0]}, {right[1]} and {right[2]} of {exams[0]['answers']}" in readme
    assert f"In {sum(e['with_something_false'] for e in exams)}, something in the answer was false" in readme
    share = load("ask_agent/results/20261227T063159Z-planted-by-kind.json")["all_texts"]["now"]["ask"]["found_share"]
    assert f"**{share:.1%}**" in readme
    both = [e["without_a_fault"] for e in exams]
    assert f"nothing false were {sum(both)}." in readme
    alarms = load("ask_agent/claims/judged-alarms-last-exam.json")["alarms"]
    assert f"{sum(a['real'] for a in alarms)} of {len(alarms)} were real" in readme
    crisis = load("care/crisis.json")["sets"]["fifth"]["summary"]["crisis"]
    assert f"**{crisis['list_or_look']} of {crisis['n']}**" in readme


def test_the_work_is_counted_and_not_guessed():
    newest = sorted((DATA / "work").iterdir())[-1]
    counted = (ROOT / "docs" / "how-it-is-checked.md").read_text()
    assert f"evals/data/work/{newest.name}" in counted
    n = json.loads(newest.read_text())["counted"]
    tests = [n[f"tests of the {part}"] for part in ("engine", "service", "site", "tools around it")]
    assert (
        f"**{sum(tests):,} automatic tests** | {tests[0]:,} for the engine, {tests[1]:,} for the service, {tests[2]:,} for the site and {tests[3]:,}"
        in counted
    )
    # the front page has three of these numbers, and a link to the others
    said = f"{sum(tests):,} automatic tests, {n['answers kept from them']:,} kept answers by Claude and {n['mistakes planted']:,} planted mistakes"
    assert said in (ROOT / "README.md").read_text()
    for key, words in (("screens looked at in a browser", "**{:,} screens**"), ("answers kept from them", "**{:,} answers by Claude**"), ("runs with Claude", "kept from {:,} runs"),
                       ("answers read one by one", "{:,} of them were read one by one"), ("mistakes planted", "**{:,} planted mistakes**"), ("values of raw data held against the other engine", "**{:,} numbers**"),
                       ("festivals held against the official calendar", "**{:,} festivals**"), ("decisions written down", "**{:,} decisions**")):  # fmt: skip
        assert words.format(n[key]) in counted, key


def test_the_history_of_the_exams_is_told_as_it_was():
    history = (ROOT / "docs" / "exams.md").read_text()
    for path in sorted((DATA / "ask_agent" / "results").glob("*-fresh.json")):
        [line] = [row for row in history.splitlines() if row.startswith("|") and f"results/{path.name}" in row]
        run = json.loads(path.read_text())
        assert f"{run['passed']} of {run['scenarios']}" in line
        if (first := DATA / "ask_agent" / "read" / path.name).exists():
            _, right, false = re.sub(r"\([^)]*\)", "", line).strip("| ").rsplit("|", 2)
            read = last_reading(first)
            assert re.findall(r"\d+", right)[-1] == str(read["reply_to_the_question_right"])
            assert re.findall(r"\d+", false)[-1] == str(read["with_something_false"])


def test_old_against_new_is_told_as_it_was():
    """Also that chance explains it, and that the rules said the opposite."""
    found = load("ask_agent/compared/20261230-adr-0189-0190.json")
    history = (ROOT / "docs" / "exams.md").read_text()
    for what, key in (("something in it was false", "something_false"), ("a cause in a life told as a fact", "a_cause_told_as_a_fact"),
                      ("a quote that doesn't bear out its sentence", "a_quote_that_does_not_bear_it_out"), ("passed our rules", "passed_the_rules")):  # fmt: skip
        assert f"| {what} | {found[key]['before']} | {found[key]['after']} |" in history.replace("*", "")
    wrong = found["reply_not_right"]
    assert f"| the reply itself was right | {72 - wrong['before']} | {72 - wrong['after']} |" in history.replace(
        "*", ""
    )
    assert round(found["something_false"]["by_chance"], 1) == 0.5
    # what the readers wrote is what was counted
    for version, folder in (("before", "compared/read"), ("after", "read")):
        read = load(f"ask_agent/{folder}/{found[version]['run']}")
        assert read["with_something_false"] == found["something_false"][version] == len(read["false"])
        assert read["reply_to_the_question_right"] == 72 - wrong[version] == 72 - len(read["no_good_answer"])
        assert sum("cause" in x["kind"] for x in read["false"]) == found["a_cause_told_as_a_fact"][version]


def test_how_the_team_of_five_was_beaten_is_told_as_the_files_have_it():
    """ "10 to 1" stood here: the count of the charts where both had something to show, without a word about the others."""
    runs = [load(f"ask_agent/year_ahead/{at}-claude-haiku-5-5.json") for at in ("20261222T222352Z", "20261222T224127Z")]
    rows = [row for run in runs for row in run["rows"]]
    one, team, tie = (sum(row["verdict"] == who for row in rows) for who in ("alone", "team", "tie"))
    only_the_team = sum(row["team"]["shown"] and not row["alone"]["shown"] for row in rows)
    decisions = (ROOT / "docs" / "decisions.md").read_text()
    assert f"the one {one} times and the team {team} times, with {tie} ties, [in {len(rows)} charts]" in decisions
    assert f"In {only_the_team} of the {team} only the team had" in decisions


@pytest.mark.parametrize("picture", ["hero", "hero-phone"])
def test_the_picture_at_the_top_has_the_numbers_of_the_results(picture):
    """A picture can't carry a link to its file, so its four numbers are held here."""
    big = re.findall(r'font-size="3[78]"[^>]*>([^<]+)</text>', (ROOT / f"docs/pictures/{picture}.svg").read_text())
    exams = [last_reading(p) for p in sorted((DATA / "ask_agent" / "read").iterdir())[-3:]]
    counted = json.loads(sorted((DATA / "work").iterdir())[-1].read_text())["counted"]
    cost = json.loads(sorted((DATA / "ask_agent" / "results").glob("*-fresh.json"))[-1].read_text())["usd_per_answer"]
    right, asked = (sum(e[k] for e in exams) for k in ("reply_to_the_question_right", "answers"))
    assert big == [
        f"{right} of {asked}",
        f"{counted['mistakes planted']:,}",
        f"{counted['answers kept from them']:,}",
        f"US${1000 * cost:.2f}",
    ]
    alt = re.search(r'src="docs/pictures/hero.svg"[^>]*alt="([^"]+)"', (ROOT / "README.md").read_text())
    assert all(number in alt[1] for number in big)
