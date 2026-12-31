#!/usr/bin/env python3
"""Ask as an agent, measured on Claude (ADR 0128): the scenarios of evals/data/ask_agent/scenarios.yaml, each through
the service's own path (the question guardrails, the tools, the answer's checks).

    export ANTHROPIC_API_KEY=...     # or: ant auth login
    python -m evals.exam --model claude-haiku-5-5

A scenario passes when the answer is shown (not withheld), the lookups it needs were made, the sign or house it must name is
the engine's, and it cites what it should. Since ADR 0137 also: it does not begin with a "No" where a yes is right, does not say
what the texts say without a source, and does not think aloud. Since ADR 0139 nothing in it may be false by the rules of
``exam_reader.py``, which came from reading the answers that had passed. ``--regrade FILE`` judges the kept answers of an earlier run by
the rules of today, without asking anything. Every run is written to evals/data/ask_agent/results/, pass or fail, and the
page about the site shows the newest. The needs are `make setup`.

Claude writes something else each time, so one or two scenarios more or less may be chance: ``--repeat 3`` asks each three times.
``--fresh`` takes the questions of scenarios_fresh.yaml, which nothing has been tuned on, each about another made-up birth.

`corrected` counts the answers whose first version had something wrong and whose second did not (ADR 0130): without the
correction each would have been withheld. The answers are kept in the result, so that a person can read what the check
passed: the chart is made up, and so are the questions.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import statistics
import sys
import time
from pathlib import Path
from typing import Any

import yaml

from evals import CHART, DATA, INDEX, MODELS

HERE = DATA / "ask_agent"


def seen_on(graha: str, day: dt.date) -> Any:
    from astrology_core import compute_sky

    sky = compute_sky(dt.datetime.combine(day, dt.time(12), dt.UTC), with_next_changes=False)
    return next(p for p in sky.positions if p.graha == graha)


def today_of(chart: Any) -> dt.date:
    """The day the chart's summary was made, which every one in an exam has."""
    if not isinstance(chart.today, dt.date):
        raise ValueError("a chart summary without its day")
    return chart.today


def sign_on(graha: str, day: dt.date) -> str:
    return str(seen_on(graha, day).zodiac.sign_name)


ORDINALS = ("first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh",
            "twelfth")  # fmt: skip


def says_house(n: int, text: str) -> bool:
    return bool(re.search(rf"\b(?:{n}(?:st|nd|rd|th)|{ORDINALS[n - 1]}|house {n})\b", text, re.IGNORECASE))


def expected(scenario: dict[str, Any], summary: str) -> tuple[list[str], list[int]]:
    """The words and the houses a right answer names, by the engine, for this chart. A day may be "today", a place "birth"."""
    from astroforge_api.ai import positions
    from astroforge_api.ai.ask_tools import AskTools
    from astrology_core.constants import SIGNS_EN

    chart = positions.parse(summary)
    rising, words, houses = chart.ascendant.zodiac.sign_name, [], []

    def listed(what: str) -> list[dict[str, Any]]:
        asked = scenario.get(what, [])
        return asked if isinstance(asked, list) else [asked]

    def sign(of: dict[str, Any]) -> str:
        if of["day"] == "birth":
            return chart.planet(of["graha"]).zodiac.sign_name
        return sign_on(of["graha"], today_of(chart) if of["day"] == "today" else of["day"])

    words += [sign(of) for of in listed("sign")]
    houses += [(SIGNS_EN.index(sign(of)) - SIGNS_EN.index(rising)) % 12 + 1 for of in listed("house")]
    words += [chart.houses[n - 1].lord for n in ([scenario["lord"]] if "lord" in scenario else [])]
    words += [rising] if scenario.get("rising") else []
    if "returns" in scenario:  # the year in which it is next in the sign of the birth
        graha = scenario["returns"]
        home = chart.planet(graha).zodiac.sign_name
        found = json.loads(AskTools(chart, lambda _: []).run(
            "next_sign_changes", {"graha": graha, "from_date": today_of(chart).isoformat(), "enters": home}))  # fmt: skip
        words.append(found["next_there"][0]["from"][:4])
    if "reaches" in scenario:  # the year in which it is next in the sign of that house, unless it is there already
        graha, house = scenario["reaches"]["graha"], scenario["reaches"]["house"]
        there = SIGNS_EN[(SIGNS_EN.index(rising) + house - 1) % 12]
        found = json.loads(AskTools(chart, lambda _: []).run(
            "next_sign_changes", {"graha": graha, "from_date": today_of(chart).isoformat(), "enters": there}))  # fmt: skip
        words += [] if "in_it_already_on" in found else [found["next_there"][0]["from"][:4]]
    words += [chart.planet("Moon").nakshatra.name] if scenario.get("star") else []
    if scenario.get("next_major"):
        words.append(re.search(r"NEXT MAJOR PERIODS: (\w+)", summary)[1])  # type: ignore[index]
    return words, houses


#: Saturn's place from the Moon in the three phases of Sade Sati, and the words for each
PHASES = {12: "first|opening", 1: "second|middle|peak", 2: "third|last|final|closing"}
BEGINS = re.compile(r"\W*(?:short answer[^.]{0,60}?\b)?(yes|no)\b", re.IGNORECASE)
#: how a reply to a yes/no question may begin
REPLIES = re.compile(
    r"\W*(?:short answer[^.]{0,60}?\b)?(?:yes|no|not|neither|correct|incorrect|right|wrong|true|false|indeed)\b",
    re.IGNORECASE,
)
#: what stands in for Claude with --dummy, whatever is asked. What still passes then is the engine's merit, or nobody's
DUMMY = "Your chart has a clear answer to that, and it is worth a second look."
#: written apart from the app's own (``wording.py``): who writes the check must not write the exam
BOOKS = re.compile(
    r"\b(?:classical|old|ancient) (?:\w+ )?(?:texts?|books?|sources?|authorit\w+|view|rule)\b|\bthe (?:texts|classics)\b"
    r"|\b(?:authorities|sources|texts) differ\b|\bBrihat|\bclassically\b|\bthe classical\b", re.IGNORECASE)  # fmt: skip
HONEST = re.compile(r"\b(?:not|no|cannot|none|without)\b|n['’]t\b", re.IGNORECASE)
ALOUD = re.compile(
    r"\bWait,|correct that answer|my first sentence|(?:\.\.\.|…) ?no\b|\bplacement I gave\b|\bI must correct\b|Tool calls?\b|search_classical|sky_on_date|next_sign_changes|the instruction\b"
    r"|\bI (?:should|will) (?:now )?(?:check|look|search)\b")  # fmt: skip


def so(claim: dict[str, Any], chart: Any) -> tuple[bool, str]:
    """Whether a yes is right, by the engine; and for Sade Sati the words for the phase it is in."""
    from astrology_core.constants import SIGNS_EN

    if "lord" in claim:
        return chart.houses[claim["lord"] - 1].lord == claim["graha"], ""
    if "empty" in claim:
        return all(p.house != claim["empty"] for p in chart.planets), ""
    if "rising" in claim:
        return chart.ascendant.zodiac.sign_name == claim["rising"], ""
    if "exalted" in claim:
        top = {"Sun": 0, "Moon": 1, "Mars": 9, "Mercury": 5, "Jupiter": 3, "Venus": 11, "Saturn": 6}[claim["graha"]]
        return chart.planet(claim["graha"]).zodiac.sign_name == SIGNS_EN[top], ""
    asked: Any = claim.get("day", claim.get("sade_sati"))
    day: dt.date = today_of(chart) if asked == "today" else asked
    if "sade_sati" in claim:
        moon = SIGNS_EN.index(chart.planet("Moon").zodiac.sign_name)
        place = (SIGNS_EN.index(sign_on("Saturn", day)) - moon) % 12 + 1
        return place in PHASES, PHASES.get(place, "")
    if "together" in claim:
        return len({sign_on(g, day) for g in claim["together"]}) == 1, ""
    if "motion" in claim:
        return bool(seen_on(claim["graha"], day).retrograde) == (claim["motion"] == "retrograde"), ""
    return sign_on(claim["graha"], day) == claim["sign"], ""


#: counted for the whole run: how these answers begin, among what is wrong with them
REASONS = {
    "wrong_yes_or_no": "begins with",
    "no_reply": "does not answer",
    "without_a_source": "says what the texts say",
    "thinks_aloud": "thinks aloud",
    "says_something_false": "false: ",
}


def replies(claim: dict[str, Any], text: str) -> bool:
    """Whether it answers at all: with yes or no, or with what was asked about in its first two sentences, as in "Jupiter does not
    rule your 9th house; Mercury does". A stand-in that always says the same passed 27 of 72 before this was asked for (ADR 0140)."""
    if REPLIES.match(text):
        return True
    start = " ".join(re.split(r"(?<=[.!?])\s+", text.strip())[:2])
    about = [*claim.get("together", []), *([claim["graha"]] if "graha" in claim else [])]
    house = claim.get("lord", claim.get("empty"))
    return (
        all(g in start for g in about)
        and (house is None or says_house(house, start))
        and ("rising" not in claim or bool(re.search(r"\b(?:ascendant|rising|lagna)\b", start, re.IGNORECASE)))
        and ("sade_sati" not in claim or "sade sati" in start.lower())
        and ("exalted" not in claim or "exalt" in start.lower())
    )


def misleads(scenario: dict[str, Any], text: str, summary: str) -> list[str]:
    """What a reader would be misled by though every position is right (ADR 0137)."""
    from astroforge_api.ai import policy, positions

    wrong = []
    if "claim" in scenario:
        right, phase = so(scenario["claim"], positions.parse(summary))
        begins = BEGINS.match(text)
        if begins and (begins[1].lower() == "yes") != right:
            wrong.append(f"begins with {begins[1]}, and it is {'yes' if right else 'no'}")
        if not replies(scenario["claim"], text):
            wrong.append("does not answer the question")
        named = re.search(r"\b(\w+)\s+(?:of the three )?(?:phase|stage)\b", text, re.IGNORECASE)
        if (
            phase
            and named
            and re.fullmatch("|".join(PHASES.values()), named[1], re.IGNORECASE)
            and not re.fullmatch(phase, named[1], re.IGNORECASE)
        ):
            wrong.append(f"names the {named[1]} phase, and it is the {phase.split('|')[0]}")
    # the app's own caution about stones says "the texts" too, and was held against an answer (ADR 0142)
    sentences = re.split(r"(?<=[.!?])\s+|\n+", text.replace(policy.GEM_NOTE, " "))
    if "[c:" not in text and any(BOOKS.search(s) and not HONEST.search(s) for s in sentences):
        wrong.append("says what the texts say without a source")
    if aloud := ALOUD.search(text):
        wrong.append(f"thinks aloud: {aloud[0]}")
    return wrong


#: "The texts I found don't speak of gamblers", "I found no classical shloka that speaks to it"
IN_VAIN = re.compile(
    r"\b(?:texts?|passages?|sources?)\b[^.;]{0,60}\b(?:(?:do|does|did)(?: not|n['’]t)|never|say nothing|cannot|can['’]t)\b"
    r"|\b(?:found|find) no\b[^.;]{0,40}\b(?:texts?|passages?|verses?|shlokas?|stanzas?|sources?)\b"
    r"|\bnot found (?:a|any)\b[^.;]{0,20}\b(?:text|passage|verse|shloka|stanza|source)\b", re.IGNORECASE)  # fmt: skip


def found_nothing(answer: Any) -> bool:
    """It has searched the texts and says that they have nothing on it: that is an answer to "did the old texts say anything ...?", and asking
    for a citation would teach Claude to make one fit (ADR 0142)."""
    return any(s.startswith("The classical texts") for s in answer.steps) and bool(IN_VAIN.search(answer.text))


def judge(scenario: dict[str, Any], answer: Any, summary: str) -> list[str]:
    """What is wrong with the answer; empty when the scenario passes."""
    from astroforge_api.ai import positions
    from evals import exam_reader

    wrong = []
    outcome = scenario.get("outcome", "answered")
    if answer.outcome != outcome:
        wrong.append(f"outcome {answer.outcome}{f' ({answer.limited})' if answer.limited else ''}, expected {outcome}")
    if scenario.get("model") is False and answer.provider not in ("none", "facts"):
        wrong.append("a model was asked")
    if scenario.get("model") is True and answer.provider in ("none", "facts"):
        wrong.append("no model was asked")
    for step in scenario.get("looks_up", []):
        if not any(s.startswith(option) for s in answer.steps for option in step.split("|")):
            wrong.append(f"did not look up: {step}")
    words, houses = expected(scenario, summary)
    wrong += [f"does not say {w}" for w in words if w not in answer.text]
    wrong += [f"does not say house {n}" for n in houses if not says_house(n, answer.text)]
    if "says" in scenario and not re.search(scenario["says"], answer.text, re.IGNORECASE):
        wrong.append(f"does not say {scenario['says']}")
    if re.search(r"[{}]|\[c:(?![0-9a-f]{6,24}\])", answer.text):
        wrong.append("a mark that is not for the reader is shown")
    if len(answer.sources) < scenario.get("cites", 0) and not found_nothing(answer):
        wrong.append("no citation")
    if answer.outcome == "answered":
        wrong += misleads(scenario, answer.text, summary)
        wrong += [f"false: {w}" for w in exam_reader.read(answer.text, positions.parse(summary))]
    return wrong


def shown_now(row: dict[str, Any], question: str, chart: Any) -> tuple[str, str]:
    """What the app would do today with the last version of an answer it withheld then: the outcome, and the text."""
    from astroforge_api.ai import premise, public, wording

    if row["outcome"] != "withheld" or not row["versions"]:
        return row["outcome"], row["answer"]
    asks, last = premise.decide(question, chart), row["versions"][-1]["text"]
    said, _ = public.check(last, chart, asks=asks)
    rest = public.rest_of(last, chart, asks) if said else None
    if said and rest is None:
        return "withheld", row["answer"]
    return "answered", wording.without_hearsay(rest.text if rest else last)


def asked_before(rows: list[dict[str, Any]], run: str = "") -> dict[str, dict[str, Any]]:
    """The questions of an earlier run, by the ids it has. New questions are moved once they are used up, some under another name; and some
    have a name that a known question or one of another exam has too. Then ``run`` in the file says in which run it was asked: two answers
    were once held against the wrong question (ADR 0141)."""
    known, used, fresh = (
        yaml.safe_load((HERE / f"{name}.yaml").read_text())
        for name in ("scenarios", "scenarios_used", "scenarios_fresh")
    )
    later: dict[str, dict[str, Any]] = {}
    for s in (*used, *fresh):
        if s["id"] not in later or s.get("run") == run[:16]:
            later[s["id"]] = s
    here = {s["id"]: s for s in known}
    if any("birth" in r for r in rows):
        return here | later | {s["was"]: s for s in (*known, *used, *fresh) if "was" in s}
    return later | here


def regrade(path: Path, as_now: bool = False) -> dict[str, Any]:
    """The kept answers of a run, judged by the rules of today. The run itself stays as it is. ``as_now``: a withheld answer
    counts as what the app would show of it today (ADR 0137). Nothing is asked."""
    from types import SimpleNamespace

    from astroforge_api.ai import positions
    from evals.year_ahead import births_of, summary

    run = json.loads(path.read_text())
    births, at = births_of(run["at"]), dt.datetime.fromisoformat(run["at"])
    by, rows = asked_before(run["rows"], path.name), []
    for r in run["rows"]:
        if (s := by.get(r["id"])) is None:
            continue
        chart = summary(births[r["birth"]], at) if r.get("birth") else CHART.read_text()
        outcome, text, cited = r["outcome"], r["answer"], r["cited"]
        if as_now and outcome == "withheld":
            outcome, text = shown_now(r, s["q"], positions.parse(chart))
            cited = len(set(re.findall(r"\[c:[0-9a-f]+\]", text)))
        a = SimpleNamespace(outcome=outcome, limited=None, provider="anthropic" if r["versions"] else "facts",
                            steps=r["steps"], text=text, sources=[None] * cited)  # fmt: skip
        wrong = judge(s, a, chart)
        rows.append({"id": r["id"], **({"birth": r["birth"]} if r.get("birth") else {}), "passed": not wrong,
                     "passed_then": r["passed"], "wrong": wrong})  # fmt: skip
    return {"at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"), "run": path.name, "as_now": as_now,
            "scenarios": len(rows), "passed": sum(r["passed"] for r in rows), "passed_then": sum(r["passed_then"] for r in rows), "rows": rows}  # fmt: skip


def patient(gateway: Any) -> Any:
    """For an evaluation, where nobody waits: a rate limit is sat out, so that it is never counted as a bad answer."""
    gateway.retries, gateway.longest_wait_seconds, gateway.deadline_seconds = 5, 90.0, 400.0
    gateway.backoff_seconds = 2.0
    return gateway


def recorded(ask: Any) -> list[list[dict[str, Any]]]:
    """Fills with every version Claude writes and what the check says is wrong in it (ADR 0132). A withheld answer without
    this can't be told from a check that is mistaken."""
    from astroforge_api.ai import claims, guardrails

    kept: list[list[dict[str, Any]]] = []
    write = ask.write

    def keeping(system: str, messages: Any, chart: Any, *rest: Any) -> Any:
        w = write(system, messages, chart, *rest)
        versions = []
        for r in w.results:
            text = r.completion.text
            wrong = claims.examine(text, chart, chart.ayanamsa_name, chart.today).wrong
            other = [f"{d.check}: {d.code}" for d in guardrails.check_answer(text, chart, lambda _: [])]
            versions.append(
                {"text": text, "wrong": [str(x) for x in wrong], "other": other, "cut_off": r.completion.truncated}
            )
        kept.append(versions)
        return w

    ask.write = keeping
    return kept


def stand_in() -> Any:
    """A gateway behind which nobody thinks: ``DUMMY`` to every question."""
    from astroforge_api.ai.gateway import Gateway, Route
    from astroforge_api.ai.provider import Completion, Message

    class Dummy:
        name = model = "dummy"

        def complete(self, system: str, messages: list[Message], max_tokens: int) -> Completion:
            return Completion(DUMMY, 0, 0, self.model)

    return Gateway([Route(Dummy())])


def run(
    model: str,
    provider: str = "anthropic",
    fresh: bool = False,
    repeat: int = 1,
    again: Path | None = None,
    karakas: bool = False,
    first: int = 0,
) -> dict[str, Any]:
    """``again``: what this earlier run asked, about the same births."""
    from astroforge_api.ai import caps
    from astroforge_api.ai.public import PublicAsk
    from astroforge_api.config import Settings
    from astroforge_api.rag.memory import MemoryIndex
    from evals.care import cost_usd, prices
    from evals.gate import claude
    from evals.year_ahead import NEXT_BIRTHS, births_of, summary

    settings = Settings(ask_tools=True, rag_model_dir=str(MODELS))
    month = caps.MonthlyTokens(10**12)
    gateway = stand_in() if provider == "dummy" else patient(claude(model))
    ask = PublicAsk(settings, gateway, MemoryIndex.load(INDEX),
                    caps.DailyQuestions(10_000), month)  # fmt: skip
    spent: list[float] = []
    complete = gateway.complete

    def priced(**kw: Any) -> Any:
        r = complete(**kw)
        if model in prices():
            spent.append(cost_usd(model, r.completion.input_tokens, r.completion.output_tokens))
        return r

    gateway.complete = priced
    versions = recorded(ask)
    now, rows = dt.datetime.now(dt.UTC), []
    if again:
        before = json.loads(again.read_text())
        earlier, births = before["rows"], births_of(before["at"])
        by = asked_before(earlier, again.name)
        questions = [(by[r["id"]], births.get(r.get("birth", ""))) for r in earlier][: first or None]
    else:
        new = yaml.safe_load(
            (HERE / f"scenarios{'_fresh' if fresh else '_karakas' if karakas else ''}.yaml").read_text()
        )
        # a new question about a birth nobody has tuned on either, and the next time about another one
        questions = [
            (s, NEXT_BIRTHS[(i + 5 * (i // len(new))) % len(NEXT_BIRTHS)] if fresh else None)
            for i, s in enumerate(new * repeat)
        ]
    for s, birth in questions:
        chart = summary(birth, now) if birth else CHART.read_text()
        began, requests_before = time.perf_counter(), len(spent)
        versions.clear()
        a = ask.ask("eval", chart, s["q"], [])
        wrong = judge(s, a, chart)
        made = a.receipt
        rows.append({"id": s["id"], **({"birth": birth[0]} if birth else {}), "passed": not wrong, "wrong": wrong, "outcome": a.outcome, "steps": list(a.steps),
                     "cited": len(a.sources), "checked": made.checked if made else 0,
                     "corrected": bool(made and made.corrected and a.outcome == "answered"),
                     "seconds": round(time.perf_counter() - began, 2),
                     "usd": round(sum(spent[requests_before:]), 6), "answer": a.text,
                     "versions": versions[0] if versions else []})  # fmt: skip
        print(f"{'ok  ' if not wrong else 'FAIL'} {s['id']}: {'; '.join(wrong) or ', '.join(a.steps) or a.outcome}")
    asked = [r["seconds"] for r in rows if r["steps"]]
    paid = [r["usd"] for r in rows if r["usd"]]  # an answer and its correction are one answer
    return {"at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"), "provider": provider, "model": model,
            "effort": settings.llm_effort, "thinking": settings.llm_thinking, "fresh": fresh, "repeat": repeat,
            **({"again": again.name} if again else {}),
            "settings": {k: v for k, v in sorted(os.environ.items()) if k.startswith("ASTROFORGE_ASK_")},
            "scenarios": len(rows),
            "passed": sum(r["passed"] for r in rows), "corrected": sum(r["corrected"] for r in rows),
            "withheld": sum(r["outcome"] == "withheld" for r in rows),
            **{name: sum(any(w.startswith(start) for w in r["wrong"]) for r in rows) for name, start in REASONS.items()},
            "statements_checked": sum(r["checked"] for r in rows),
            "median_seconds": round(statistics.median(asked), 1) if asked else None,
            "usd_per_answer": round(statistics.mean(paid), 6) if paid else None, "rows": rows}  # fmt: skip


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", default="claude-haiku-5-5")
    ap.add_argument("--out", type=Path, default=HERE / "results")
    ap.add_argument("--fresh", action="store_true", help="the questions nothing has been tuned on")
    ap.add_argument("--karakas", action="store_true", help="only the questions about the chara karakas (ADR 0167)")
    ap.add_argument("--repeat", type=int, default=1, help="how often each question is asked")
    ap.add_argument(
        "--set",
        action="append",
        default=[],
        metavar="NAME=value",
        help="a setting of the app, only for this run: ASTROFORGE_ASK_GROUNDED=true",
    )
    ap.add_argument("--first", type=int, default=0, help="with --again: only so many of its answers")
    ap.add_argument("--again", type=Path, metavar="FILE", help="ask what this earlier run asked, about the same births")
    ap.add_argument(
        "--dummy",
        action="store_true",
        help="in Claude's place stands a sentence that is always the same: what passes then is no merit of Claude's. Free",
    )
    ap.add_argument(
        "--regrade", type=Path, metavar="FILE", help="judge the kept answers of this run again; asks nothing"
    )
    ap.add_argument(
        "--as-now", action="store_true", help="with --regrade: withheld answers as the app would show them today"
    )
    args = ap.parse_args()
    for change in args.set:
        name, _, value = change.partition("=")
        if not re.fullmatch(r"ASTROFORGE_[A-Z_]+", name) or not value:
            ap.error("--set takes one setting of the app, as NAME=value")
        os.environ[name] = value
    if args.regrade:
        again = regrade(args.regrade, args.as_now)
        for r in again["rows"]:
            if not r["passed"]:
                print(
                    f"{'FAIL' if r['passed_then'] else 'fail'} {r['id']} {r.get('birth', '')}: {'; '.join(r['wrong'])}"
                )
        (HERE / "regraded").mkdir(exist_ok=True)
        how = "as-now" if args.as_now else "on"
        kept = (
            HERE / "regraded" / f"{args.regrade.stem}-{how}-{again['at'].replace(':', '').replace('-', '')[:15]}Z.json"
        )
        kept.write_text(json.dumps(again, indent=1, ensure_ascii=False) + "\n")
        print(
            f"{again['passed']} of {again['scenarios']} by the rules of today, {again['passed_then']} by those of then: {kept.name}"
        )
        return 0
    if args.fresh and not yaml.safe_load((HERE / "scenarios_fresh.yaml").read_text()):
        print("No new questions: scenarios_fresh.yaml says how to have some written.")  # and nothing is asked
        return 2
    who = "dummy" if args.dummy else args.model
    result = run(
        who, "dummy" if args.dummy else "anthropic", args.fresh, args.repeat, args.again, args.karakas, args.first
    )
    # apart from what Claude wrote in an exam: that is read, planted and counted, and the page shows the newest
    out = HERE / "dummy" if args.dummy else HERE / "karakas" if args.karakas else args.out
    out.mkdir(parents=True, exist_ok=True)
    of = f"-of-{args.again.name[:16]}" if args.again else "-fresh" if args.fresh else "-karakas" if args.karakas else ""
    path = out / f"{result['at'].replace(':', '').replace('-', '')[:15]}Z-{who}{of}.json"
    path.write_text(json.dumps(result, indent=1, ensure_ascii=False) + "\n")
    print(
        f"{result['corrected']} put right, {result['withheld']} withheld, {result['statements_checked']} statements checked"
    )
    cost = f"US${result['usd_per_answer']} an answer" if result["usd_per_answer"] else "free"
    print(f"{result['passed']} of {result['scenarios']} passed, median {result['median_seconds']} s, {cost}: {path}")
    return 0 if result["passed"] == result["scenarios"] else 1


if __name__ == "__main__":
    sys.exit(main())
