"""The numbers in the documents stand in the result files, and no link leads nowhere."""

from __future__ import annotations

import json
import re
import statistics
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
    said = f"{sum(tests):,} automatic tests, {n['all answers kept']:,} kept answers by Claude and {n['mistakes planted']:,} planted mistakes"
    assert said in (ROOT / "README.md").read_text()
    for key, words in (("screens looked at in a browser", "**{:,} screens**"), ("all answers kept", "**{:,} answers by Claude**"), ("answers kept from them", "{:,} from exams"), ("answers kept from trials of one change", "{:,} from trials"),
                       ("repairs", "**{:,} repairs**"), ("changes", "of {:,} changes"), ("pull requests that went in", "{:,} pull requests"), ("releases that it refused", "refused {:,} of"),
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
    counted = json.loads(sorted((DATA / "work").iterdir())[-1].read_text())["counted"]
    today = of_today()  # until 31 December the last three exams; since then another version is online
    assert big == [
        f"{today['right']} of {today['answers']}",
        f"{counted['mistakes planted']:,}",
        f"{counted['all answers kept']:,}",
        f"US${1000 * today['usd']:.2f}",
    ]
    alt = re.search(r'src="docs/pictures/hero.svg"[^>]*alt="([^"]+)"', (ROOT / "README.md").read_text())
    assert all(number in alt[1] for number in big)


def test_the_comparison_of_the_numbered_facts_is_told_as_it_was():
    """ADR 0210: the front page and the history have the numbers of the result file, also the time and the price that got worse."""
    found = load("ask_agent/compared/20261231T190557Z-ask_grounded/result.json")
    old, new = found["versions"]["without"], found["versions"]["with"]
    history = (ROOT / "docs" / "exams.md").read_text().replace("*", "")
    for what, key in (("something in it was false", "with_something_false"), ("the reply itself was right", "reply_to_the_question_right"),
                      ("right, and nothing false", "right_and_nothing_false"), ("quotes that don't bear out their sentence", "quotes_that_dont_bear_it_out")):  # fmt: skip
        assert f"| {what} | {old[key]} | {new[key]} |" in history
    assert f"| typical time | {old['median_seconds']:.1f} seconds | {new['median_seconds']:.1f} seconds |" in history
    assert (
        f"| cost of 1,000 answers | US${1000 * old['usd_per_answer']:.2f} | US${1000 * new['usd_per_answer']:.2f} |"
        in history
    )
    assert (found["false_only_without"], found["false_only_with"], round(found["p"], 3)) == (8, 0, 0.008)
    readme = (ROOT / "README.md").read_text()
    assert (
        f"| **{new['with_something_false']} instead of {old['with_something_false']} of {new['answers']}** | answers had something false"
        in readme
    )


def of_today() -> dict[str, Any]:
    """Every answer of the version that is online to a question that was new: all of its exams (web/numbers.mjs adds up the same for the page), each read to its end.
    A new exam turns the tests below red until the front page and the history have it."""
    runs = []
    for folder in sorted((DATA / "ask_agent" / "compared").glob("*-ask_grounded")):
        found = [json.loads(p.read_text()) for p in sorted(folder.glob("result*.json"))]
        whole = [run for run in found if "with" in run["versions"] and not run.get("not_read")]
        assert whole, f"{folder.name}: no result in which every answer was read"
        runs.append(whole[0])
    rows = [row for run in runs for row in run["rows"] if row["version"] == "with"]
    right = [row["read"]["reply"].strip().lower() == "yes" for row in rows]
    false = [bool(row["read"]["false"]) for row in rows]
    return {"answers": len(rows), "right": sum(right), "false": sum(false), "right_and_nothing_false": sum(a and not b for a, b in zip(right, false, strict=True)),
            "seconds": statistics.median(row["seconds"] for row in rows), "usd": statistics.mean(row["usd"] for row in rows)}  # fmt: skip


def test_the_front_page_begins_with_the_version_of_today():
    n, readme = of_today(), (ROOT / "README.md").read_text()
    assert f"| **{n['right']} of {n['answers']}** | new questions got a right reply from the version of today" in readme
    assert (
        f"In {n['false']} answers something was false. Right and with nothing false were {n['right_and_nothing_false']}."
        in readme
    )
    assert f"**{n['seconds']:.1f} seconds, US${1000 * n['usd']:.2f} per 1,000**" in readme
    history = (ROOT / "docs" / "exams.md").read_text()
    assert (
        f"[{n['right']} of {n['answers']} right, {n['false']} with something false, {n['right_and_nothing_false']} right and with nothing false]"
        in history
    )


def test_the_page_for_other_data_has_the_numbers_of_the_files():
    page, n = (ROOT / "docs" / "for-your-own-data.md").read_text(), of_today()
    found = load("ask_agent/compared/20261231T190557Z-ask_grounded/result.json")
    old, new = (found["versions"][v]["with_something_false"] for v in ("without", "with"))
    assert f"[from {old} to {new} of 24]" in page and f"[US${found['usd_for_writer_and_readers']:.2f}]" in page
    assert f"In {n['false']} of the last {n['answers']} answers something was false" in page
    assert f"US${1000 * n['usd']:.2f} for 1,000" in page and f"about US${10000 * n['usd']:.0f} for Claude" in page
    assert f"{n['seconds']:.1f} seconds is typical" in page
    share = load("ask_agent/results/20261227T063159Z-planted-by-kind.json")["all_texts"]["now"]["ask"]["found_share"]
    assert f"{share:.1%} of planted mistakes" in page


def test_why_answers_were_wrong_is_counted_from_the_files():
    from evals import why_false

    found = load("ask_agent/why_false.json")
    assert why_false.count() == found
    history = (ROOT / "docs" / "exams.md").read_text()
    for name, some in {
        **found["by_length"],
        "with a quote from a book": found["with_a_quote"],
        "without one": found["without_a_quote"],
    }.items():
        assert f"| {name} | {some['with_something_false']} of {some['answers']} |" in history
    assert f"{found['sent_back']} went back to Claude, {found['sent_back_with_no_wrong_position']} of them" in history
    assert f"with the {found['single_faults']} single faults" in history
