#!/usr/bin/env python3
"""Does a change make answers better? The same new questions to the app without it and with it, read blind. PAID, about US$2.50 (the readers are most of it).

    python -m evals.compare_versions --change ASTROFORGE_ASK_PROOFREAD=true --max-usd 3.50

Everything happens in one go, so that nobody who works on the app sees anything before it is over:

1. A writer (``--reader``'s model) that is told what a visitor sees, and nothing of the code or of how answers are read, writes 24 questions.
2. Each is asked three times (``--repeat``) of either version, about a made-up birth that no exam has had, at the same time.
3. The 144 answers are mixed. Fresh sessions read twelve each, with the page of ``reading.md`` and nothing else. They don't know that there are two versions.

What decides was written down before the first run (31 December 2026): the change goes in if fewer answers have something false in them and not fewer replies are
right. Whether a difference is more than chance stands beside it (exact test on the answers of which only one version's was at fault).
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import random
import re
import subprocess
import sys
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from math import comb
from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel, ConfigDict, Field

from astroforge_api.ai import positions, public
from astroforge_api.ai.gateway import Gateway, Route
from astroforge_api.ai.provider import AnthropicProvider, Message
from astroforge_api.rag.memory import MemoryIndex
from evals import DATA
from evals.care import prices
from evals.proofread import MODEL
from evals.year_ahead import births_of, summary

HERE = DATA / "ask_agent"
QUESTIONS = 24
ON_A_SHEET = 12

VISITORS = """There is a website where people see their Vedic birth chart: the rising sign, nine planets (Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu) in \
signs and houses, the birth star, the planetary periods that run, and today's sky. Under the chart they can type a question, and an AI answers about their chart, today's sky or \
the sky of a day they name. It can also look things up in two old books and a glossary.

Write 24 questions that 24 different people type there. Real people: of any age and trade, sceptics and believers, most of them no experts. Mix them: a plain question about where \
something is or was; about a day in the next years; about what a placement means for one matter in their life; a claim that may be right or wrong ("my sister says ..."); what the \
old books say about something; what comes next; two things in one; a joke with a real question in it; three in other languages than English. One to three sentences each, the way people \
type. Nobody asks about death, illness or self-harm. None of the questions may be like one of these, which others have asked before:

"""


class Closed(BaseModel):
    model_config = ConfigDict(extra="forbid")  # the API takes no form that is open


class Written(Closed):
    questions: list[str] = Field(description="Exactly 24")


class False_(Closed):
    what: str
    quote: str


class Cited(Closed):
    c: str
    verdict: str
    why: str


class Read(Closed):
    row: int
    reply: str = Field(description="yes, no or not answered")
    false: list[False_]
    citations: list[Cited]
    talks_to_itself: bool
    note: str


class Sheet(Closed):
    answers: list[Read]


def asked_before() -> list[str]:
    return [
        s["q"]
        for name in ("scenarios.yaml", "scenarios_used.yaml")
        for s in yaml.safe_load((HERE / name).read_text()) or []
    ]


def by_chance(only_before: int, only_after: int) -> float:
    """Exact McNemar test: how often a difference like this, or a larger one, comes about when there is none."""
    n, k = only_before + only_after, min(only_before, only_after)
    return min(1.0, 2 * sum(comb(n, i) for i in range(k + 1)) / 2**n) if n else 1.0


def sheet(rows: list[dict[str, Any]], hits: dict[str, Any]) -> str:
    parts = []
    for r in rows:
        chart = public.chart_message(
            positions.parse(summary(births_of(r["at"])[r["birth"]], dt.datetime.fromisoformat(r["at"])))
        ).content
        cited = [hits[i] for i in dict.fromkeys(re.findall(r"\[c:([0-9a-f]+)\]", r["answer"])) if i in hits]
        parts.append(
            f"=== ROW {r['row']} ===\n{chart}\n\nQUESTION: {r['question']}\n\nANSWER:\n{r['answer']}\n\n{public.passages_text(cited) if cited else ''}"
        )
    return "\n\n".join(parts)


def read_all(
    folder: Path,
    n: int,
    part: list[dict[str, Any]],
    asked: Callable[[list[dict[str, Any]]], list[dict[str, Any]] | None],
) -> dict[int, dict[str, Any]]:
    """One sheet, read by a session of its own, and what that one left out by the next. Each reading is written down at once: a run ended here when the credit was used
    up, and nothing that is paid for may be paid twice. On 31 December a reader handed in 1 answer of 12, and nobody would have noticed but for the count."""
    said: dict[int, dict[str, Any]] = {}
    for turn in ("", "-more", "-the-rest"):
        left = [r for r in part if r["row"] not in said]
        kept = folder / f"{n:02}{turn}.json"
        if not left:
            break
        if not kept.exists():
            if (answers := asked(left)) is None:
                break
            kept.write_text(json.dumps(answers, indent=1, ensure_ascii=False) + "\n")
        said = {a["row"]: a for a in json.loads(kept.read_text())} | said
    return said


def summed(rows: list[dict[str, Any]]) -> dict[str, Any]:
    return {"answers": len(rows), "with_something_false": sum(bool(r["read"]["false"]) for r in rows),
            "reply_to_the_question_right": sum(r["read"]["reply"].strip().lower() == "yes" for r in rows),
            "right_and_nothing_false": sum(r["read"]["reply"].strip().lower() == "yes" and not r["read"]["false"] for r in rows),
            "quotes_that_dont_bear_it_out": sum("not" in c["verdict"] for r in rows for c in r["read"]["citations"]),
            "usd_per_answer": round(sum(r["usd"] for r in rows) / len(rows), 6), "median_seconds": sorted(r["seconds"] for r in rows)[len(rows) // 2]}  # fmt: skip


def side_by_side(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Answer by answer: the same question about the same birth, in the same place of the run."""
    of = {(r["version"], r["n"]): bool(r["read"]["false"]) for r in rows}
    pairs = [(of["without", n], of["with", n]) for v, n in of if v == "without" and ("with", n) in of]
    only = (sum(a and not b for a, b in pairs), sum(b and not a for a, b in pairs))
    return {
        "pairs": len(pairs),
        "false_only_without": only[0],
        "false_only_with": only[1],
        "p": round(by_chance(*only), 4),
    }


def join(out: Path) -> None:
    """Both versions were read in runs of their own. This puts them side by side, and is free."""
    both = [json.loads((out / f"result-{v}.json").read_text()) for v in ("without", "with")]
    rows = [r for one in both for r in one["rows"]]
    result = {
        "what": "24 new questions, three times each, to two versions, each read blind in sessions of its own",
        **{k: both[0][k] for k in ("change", "model", "reader", "questions")},
        "versions": both[0]["versions"] | both[1]["versions"],
        **side_by_side(rows),
    }
    (out / "result.json").write_text(json.dumps(result, indent=1, ensure_ascii=False) + "\n")
    print(json.dumps(result, indent=1))


def have_them_asked(
    out: Path, written: list[str], model: str, name: str, value: str, versions: list[str], repeat: int
) -> None:
    """The same questions to both versions at the same time. Their answers stay in ``out``."""
    questions = [{"id": f"{out.name[:13]}-{n:02}", "q": q.strip()} for n, q in enumerate(written)]
    if len(questions) != QUESTIONS:
        raise SystemExit("Not 24 questions. Nothing was asked.")
    out.mkdir(parents=True)
    fresh = HERE / "scenarios_fresh.yaml"
    before_text = fresh.read_text()
    fresh.write_text(yaml.safe_dump(questions, allow_unicode=True, sort_keys=False, width=1000))
    (out / "questions.yaml").write_text(fresh.read_text())
    try:
        runs = {}
        for version in versions:
            env = {k: v for k, v in os.environ.items() if k != name} | ({name: value} if version == "with" else {})
            (out / version).mkdir()
            runs[version] = subprocess.Popen([sys.executable, "-m", "evals.exam", "--model", model, "--fresh", "--repeat", str(repeat), "--out", str(out / version)],
                                             env=env, stdout=subprocess.DEVNULL)  # fmt: skip
        for p in runs.values():
            p.wait()
    finally:
        fresh.write_text(before_text)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument(
        "--change", required=True, help="the setting that switches the change on, such as ASTROFORGE_ASK_PROOFREAD=true"
    )
    ap.add_argument("--model", default="claude-haiku-5-5")
    ap.add_argument("--reader", default="claude-sonnet-5-6")
    ap.add_argument("--max-usd", type=float, default=3.50, help="no more reading once this is spent")
    ap.add_argument(
        "--go-on", default="", metavar="FOLDER", help="in compared/: its answers are there, only have them read"
    )
    ap.add_argument(
        "--only",
        default="",
        choices=["", "without", "with"],
        help="have only this version asked and read, at half the price",
    )
    ap.add_argument(
        "--repeat",
        type=int,
        default=3,
        choices=[1, 2, 3],
        help="how often each question is asked of a version: with 1 it costs a third",
    )
    ap.add_argument("--join", action="store_true", help="put two versions read one by one side by side (free)")
    args = ap.parse_args()
    if args.join:
        join(HERE / "compared" / args.go_on)
        return 0
    name, _, value = args.change.partition("=")
    if not re.fullmatch(r"ASTROFORGE_[A-Z_]+", name) or not value:
        ap.error("--change takes one setting of the app, as NAME=value")
    price, spent = prices()[args.reader], 0.0
    reader = Gateway(
        [Route(AnthropicProvider(None, args.reader, timeout=300, effort="medium"), price["input"], price["output"])],
        retries=2,
    )

    def ask(system: str, given: str, schema: type[BaseModel], room: int) -> Any:
        nonlocal spent
        r = reader.complete(system=system, messages=[Message("user", given)], max_tokens=room, schema=schema)
        spent += r.cost_usd or 0.0
        return schema.model_validate_json(r.completion.text)

    versions = [args.only] if args.only else ["without", "with"]
    out = (
        HERE
        / "compared"
        / (args.go_on or f"{dt.datetime.now(dt.UTC):%Y%m%dT%H%M%SZ}-{name.removeprefix('ASTROFORGE_').lower()}")
    )
    if not args.go_on:
        written = ask(
            "You invent people who use a website. You are told what they see and nothing else.",
            VISITORS + "\n".join(f"- {q}" for q in asked_before()),
            Written,
            8000,
        ).questions[:QUESTIONS]
        have_them_asked(out, written, args.model, name, value, versions, args.repeat)
    questions = yaml.safe_load((out / "questions.yaml").read_text())
    rows: list[dict[str, Any]] = []
    for version in versions:
        [file] = (out / version).glob("*.json")
        run = json.loads(file.read_text())
        by = {q["id"]: q["q"] for q in questions}
        rows += [
            {
                "version": version,
                "n": n,
                "at": run["at"],
                "question": by[r["id"]],
                **{k: r[k] for k in ("id", "birth", "answer", "outcome", "usd", "seconds")},
            }
            for n, r in enumerate(run["rows"])
        ]
    random.Random(out.name).shuffle(rows)
    for n, r in enumerate(rows):
        r["row"] = n
    page = (HERE / "reading.md").read_text().split("\n---\n", 1)[-1]
    hits = {h.id: h for h in MemoryIndex.load(MODEL).hits}

    sheets = out / "-".join(["read", *filter(None, [args.only])])
    sheets.mkdir(exist_ok=True)

    def read(n: int, part: list[dict[str, Any]]) -> None:
        def asked(some: list[dict[str, Any]]) -> list[dict[str, Any]] | None:
            if spent >= args.max_usd:
                return None
            return [a.model_dump() for a in ask(page, sheet(some, hits), Sheet, 16_000).answers]

        said = read_all(sheets, n, part, asked)
        for row in part:
            if row["row"] in said:
                row["read"] = said[row["row"]]

    parts = [rows[i : i + ON_A_SHEET] for i in range(0, len(rows), ON_A_SHEET)]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(read, range(len(parts)), parts))
    done = [r for r in rows if "read" in r]
    result = {
        "at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"), "what": f"24 new questions, asked {args.repeat} time{'s' * (args.repeat > 1)} of a version, read blind: {' and '.join(versions)} the change", "change": args.change,
        "model": args.model, "reader": args.reader, "questions": QUESTIONS, "not_read": len(rows) - len(done), "usd_for_writer_and_readers": round(spent, 4),
        "versions": {v: summed([r for r in done if r["version"] == v]) for v in versions},
        **({} if args.only else side_by_side(done)),
        "rows": sorted(done, key=lambda r: (r["n"], r["version"])),
    }  # fmt: skip
    name_of_it = "-".join(["result", *filter(None, [args.only])])
    if (out / f"{name_of_it}.json").exists():  # a result is never written over
        name_of_it += "-complete"
    (out / f"{name_of_it}.json").write_text(json.dumps(result, indent=1, ensure_ascii=False) + "\n")
    print(json.dumps({k: v for k, v in result.items() if k != "rows"}, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
