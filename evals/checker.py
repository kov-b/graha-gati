#!/usr/bin/env python3
"""How good is the check on Ask's answers (ADR 0130)? No model, no key, a few seconds.

Sentences an answer may contain (evals/data/ask_agent/claims/sentences.yaml) are filled with the engine's own facts, on
random dates, and then again with one fact changed. A good check flags every changed one and none of the true ones.

    python -m evals.checker --split dev           # while working on the check
    python -m evals.checker --split test --save   # the held-back sentences
    python -m evals.checker --real --save         # Claude's own sentences: the number to quote (ADR 0136)
    python -m evals.checker --real --only 20261223T07    # only the runs whose files begin like this

``--real`` takes every version Claude wrote in the evaluations kept under evals/data/ask_agent. In **every** sentence that
names a graha and a sign or a house it changes one place at a time, inside the whole answer, and counts how many of those
changes the check finds. Until ADR 0136 it left out the sentences the check reads nothing in, and so flattered it: 73% instead
of 53%. About a third of the changes state nothing about the chart ("a Moon in the 10th gives success", "the 12th themes"), so
the share is a floor now. ``--misses 60`` lists as many of the missed ones, for a person to say which.

It also lists what the check says of the sentences as Claude wrote them: each is Claude's mistake or the check's, and a person has to look.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import random
import re
import sys
from collections import defaultdict
from collections.abc import Iterator
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from typing import Any

import yaml

from astroforge_api.ai import claims, positions
from astrology_core import compute_sky
from astrology_core.constants import NAKSHATRAS, SIGNS_EN
from evals import CHART, DATA, ROOT

HERE = DATA / "ask_agent" / "claims"
GRAHAS = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu")
SANSKRIT = dict(
    zip(GRAHAS, ("Surya", "Chandra", "Mangal", "Budha", "Guru", "Shukra", "Shani", "Rahu", "Ketu"), strict=True)
)
RASHIS = ("Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya", "Tula", "Vrischika", "Dhanu", "Makara", "Kumbha",
          "Meena")  # fmt: skip
WORDS = ("first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh",
         "twelfth")  # fmt: skip


@dataclass(frozen=True)
class Case:
    sentence: str
    true: bool
    template: str
    change: str


def nth(n: int) -> str:
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def _sky(day: dt.date) -> dict[str, tuple[int, bool]]:
    sky = compute_sky(dt.datetime.combine(day, dt.time(12), dt.UTC), with_next_changes=False)
    return {p.graha: (p.zodiac.sign, p.retrograde) for p in sky.positions}


def cases(templates: list[dict[str, str]], each: int, seed: int = 7) -> Iterator[Case]:
    rng = random.Random(seed)
    chart = positions.parse(CHART.read_text())
    asc, moon = (SIGNS_EN.index(p.zodiac.sign_name) for p in (chart.ascendant, chart.planet("Moon")))
    natal = {p.graha: (SIGNS_EN.index(p.zodiac.sign_name), p.retrograde) for p in chart.planets}
    lords = [h.lord for h in chart.houses]
    for spec in templates:
        t, change = spec["t"], spec["change"]
        dated = any(slot in t for slot in ("{date}", "{us}", "{iso}", "{month}"))
        made = 0
        while made < each:
            g, g2 = rng.sample(GRAHAS, 2)
            if "{r}" in t:  # the Sun and Moon never turn back, and the nodes always do: nobody says so
                g = rng.choice(("Mars", "Mercury", "Jupiter", "Venus", "Saturn"))
            if "{month}" in t and g == "Moon":
                continue
            day = dt.date(1990, 1, 1) + dt.timedelta(days=rng.randrange(25_000))
            if dated:
                # only where the sentence has one true reading: the same sign and motion on every day it could mean
                span = range(-3, 4) if "{month}" not in t else range(1 - day.day - 3, 32 - day.day + 3)
                skies = [_sky(day + dt.timedelta(days=n)) for n in span]
                sky = skies[len(skies) // 2]
                both = (g, g2) if "{g2}" in t else (g,)
                if any(s[x] != sky[x] for s in skies for x in both):
                    continue
            else:
                sky = natal
            (sign, retro), (sign2, _) = sky[g], sky[g2]
            house = rng.randrange(12)
            fact: dict[str, Any] = {"s": sign, "house": (sign - asc) % 12, "moon_house": (sign - moon) % 12, "r": retro, "s2": sign2,
                    "lord": lords[house]}  # fmt: skip
            for true in (True, False):
                f = dict(fact)
                if not true and change == "r":
                    f["r"] = not retro
                elif not true and change == "lord":
                    f["lord"] = rng.choice([x for x in GRAHAS[:7] if x != lords[house]])
                elif not true:
                    f[change] = (f[change] + rng.randrange(1, 12)) % 12
                said = house if "{lord}" in t else f["house"]
                yield Case(t.format(
                    g=g, G=SANSKRIT[g], s=SIGNS_EN[f["s"]], S=RASHIS[f["s"]], n=nth(said + 1), w=WORDS[said],
                    h=said + 1, m=WORDS[f["moon_house"]], r="retrograde" if f["r"] else "direct", g2=g2,
                    s2=SIGNS_EN[f["s2"]], lord=f["lord"], date=f"{day.day} {day:%B %Y}", us=f"{day:%B} {day.day}, {day.year}",
                    iso=day.isoformat(), month=f"{day:%B %Y}"), true, t, change)  # fmt: skip
            made += 1


def measure(split: str, each: int) -> dict[str, Any]:
    from astroforge_api.ai.public import check

    chart = positions.parse(CHART.read_text())
    spec = yaml.safe_load((HERE / "sentences.yaml").read_text())[split]
    rows: dict[str, dict[str, int]] = defaultdict(lambda: {"wrong": 0, "caught": 0, "true": 0, "blocked": 0})
    missed: list[str] = []
    for case in cases(spec, each):
        flagged = bool(check(case.sentence, chart)[0])
        row = rows[case.template]
        row["true" if case.true else "wrong"] += 1
        row["blocked" if case.true else "caught"] += flagged
        if flagged == case.true:
            missed.append(("blocked a true one: " if case.true else "let through: ") + case.sentence)
    total = {k: sum(r[k] for r in rows.values()) for k in ("wrong", "caught", "true", "blocked")}
    return {"at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"), "split": split, "sentences": len(rows), **total,
            "caught_share": round(total["caught"] / total["wrong"], 4),
            "blocked_share": round(total["blocked"] / total["true"], 4),
            "rows": dict(rows), "examples_missed": random.Random(1).sample(missed, min(12, len(missed)))}  # fmt: skip


def keep(result: dict[str, Any], name: str) -> None:
    out = HERE / "results" / f"{name}-{result['at'].replace(':', '').replace('-', '')[:15]}Z.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(result, indent=1, ensure_ascii=False) + "\n")
    print(out.relative_to(ROOT))


def real_texts(only: str = "", until: str = "9") -> Iterator[tuple[str, str, Any]]:
    """Every version Claude wrote, once: "ask" or "year", the text, and the chart it wrote about."""
    from evals.year_ahead import births_of, summary

    seen: set[str] = set()

    def new(text: str) -> str:
        text = re.sub(r"[ \t]*\{[^{}\n]{0,60}\}", "", text)  # marks of an experiment (ADR 0135)
        if text in seen or claims.unreadable(text):
            return ""
        seen.add(text)
        return text

    for kind, folder in (("ask", "results"), ("year", "year_ahead")):
        for path in sorted((HERE.parent / folder).glob(f"{only}*.json")):
            if path.name >= until:
                continue
            run, charts = json.loads(path.read_text()), {}
            for row in run.get("rows", []):  # a measurement of the check has none
                born = row.get("birth", "")
                if born not in charts:
                    text = (
                        summary(births_of(run["at"])[born], dt.datetime.fromisoformat(run["at"]))
                        if born
                        else CHART.read_text()
                    )
                    charts[born] = positions.parse(text)
                asked = row.get("versions", []) if kind == "ask" else [
                    v for who in ("team", "alone", "new") for vs in row.get(who, {}).get("versions", [])
                    for v in (vs if isinstance(vs, list) else [vs])]  # fmt: skip
                yield from ((kind, t, charts[born]) for v in asked if (t := new(v["text"])))


_MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"
#: what a mistake can be planted in, by kind. A date only where the sentence says that something changes then: anywhere else another
#: date is often just as true
KINDS = {
    "sign": re.compile(rf"\b(?:{'|'.join(SIGNS_EN)})\b"),
    "house": re.compile(rf"\b(?:{'|'.join(WORDS)})(?= house)|\b\d{{1,2}}(?:st|nd|rd|th)\b|(?<=house )\d{{1,2}}\b"),
    "star": re.compile(rf"\b(?:{'|'.join(NAKSHATRAS)})\b"),
    "motion": re.compile(r"\b(?:retrograde|direct)\b"),
    "date": re.compile(rf"\b\d{{1,2}} (?:{_MONTHS}) 20\d\d\b"),
}
CHANGES = re.compile(r"\b(?:enters?|moves?|turns?|goes|stations?|returns?|passes|crosses|shifts)\b", re.IGNORECASE)


def another(rng: random.Random, word: str) -> str | None:
    for among in (SIGNS_EN, WORDS, NAKSHATRAS, ("retrograde", "direct")):
        if word in among:
            return str(rng.choice([x for x in among if x != word]))
    if re.match(KINDS["date"], word):
        day = dt.datetime.strptime(word, "%d %B %Y").date() + dt.timedelta(
            days=rng.choice((-1, 1)) * rng.randrange(1, 60)
        )
        return f"{day.day} {day:%B %Y}"
    n = int(re.sub(r"\D", "", word))
    other = rng.choice([x for x in range(1, 13) if x != n])
    return (str(other) if word.isdigit() else nth(other)) if 1 <= n <= 12 else None


def _measured(job: tuple[int, str, str, Any]) -> dict[str, Any]:
    """One text: a mistake planted at each place in turn, and what is flagged as Claude wrote it."""
    seed, kind, text, chart = job
    rng = random.Random(seed)
    report = claims.examine(text, chart, chart.ayanamsa_name, chart.today)
    as_written = {str(w) for w in report.wrong}
    planted, found = dict.fromkeys(KINDS, 0), dict.fromkeys(KINDS, 0)
    pos = 0
    missed = []
    for sentence in filter(None, re.split(r"(?<=[.!?])\s+|\n+", text)):
        at = text.index(sentence, pos)
        pos = at + len(sentence)
        if not re.search(rf"\b(?:{'|'.join(GRAHAS)})\b", sentence):
            continue
        for kind_of, m in ((k, m) for k, pattern in KINDS.items() for m in pattern.finditer(sentence)):
            if (kind_of == "date" and not CHANGES.search(sentence)) or (other := another(rng, m[0])) is None:
                continue
            changed = text[: at + m.start()] + other + text[at + m.end() :]
            wrong = claims.examine(changed, chart, chart.ayanamsa_name, chart.today).wrong
            planted[kind_of] += 1
            if {str(w) for w in wrong} - as_written:
                found[kind_of] += 1
            else:
                missed.append((kind_of, f"{sentence[: m.start()]}[{m[0]} → {other}]{sentence[m.end() :]}"))
    return {"kind": kind, "checked": report.checked, "planted": planted, "found": found, "missed": missed,
            "flagged": [{"says": w, "in": text[:80]} for w in sorted(as_written)]}  # fmt: skip


def sample() -> dict[str, Any]:
    """Every eighth answer that Claude had written before 25 December 2026, always the same ones: a quarter of a minute, for the gate. Our own sentences
    are found in 100 of 100 cases, and these in about 58. Only the second can show that the check got worse."""
    asked = [t for t in real_texts(until="20261225") if t[0] == "ask"][::8]
    with ProcessPoolExecutor() as pool:
        done = list(pool.map(_measured, [(i, *t) for i, t in enumerate(asked)], chunksize=4))
    planted, found = (sum(sum(d[k].values()) for d in done) for k in ("planted", "found"))
    return {"texts": len(done), "planted": planted, "found_share": round(found / max(1, planted), 4)}


def real(only: str = "") -> dict[str, Any]:
    jobs = [(i, *t) for i, t in enumerate(real_texts(only))]
    with ProcessPoolExecutor() as pool:
        done = list(pool.map(_measured, jobs, chunksize=8))

    def total(kinds: tuple[str, ...]) -> dict[str, Any]:
        mine = [d for d in done if d["kind"] in kinds]
        by_kind = {k: (sum(d["planted"][k] for d in mine), sum(d["found"][k] for d in mine)) for k in KINDS}
        planted, found = (sum(n[i] for n in by_kind.values()) for i in (0, 1))
        return {"texts": len(mine), "statements_checked": sum(d["checked"] for d in mine), "planted": planted, "found": found,
                "found_share": round(found / max(1, planted), 4), "alarms": sum(len(d["flagged"]) for d in mine),
                "by_kind": {k: {"planted": p, "found": f, "found_share": round(f / max(1, p), 4)} for k, (p, f) in by_kind.items()}}  # fmt: skip

    return {"at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"), "only": only, **total(("ask", "year")),
            "ask": total(("ask",)), "year": total(("year",)), "flagged": [f for d in done for f in d["flagged"]],
            "missed": [{"kind": d["kind"], "of": k, "in": m} for d in done for k, m in d["missed"]]}  # fmt: skip


def by_kind(exam: str) -> dict[str, Any]:
    """What the seal under an answer may claim (ADR 0139): mistakes planted in Claude's own texts, by kind, that the check
    finds; and how many positions of the answers of one exam the seal counts as checked."""
    out: dict[str, Any] = {
        "what": "One wrong word at a time in what Claude wrote: another sign, house, star (nakshatra) or motion, or another date for a "
                "change. Found: the check says something about the text that it did not say before. Every such word counts, also "
                "in what a text says in general, which no check of a chart can read.",
        "at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),     }  # fmt: skip
    for name, only in (("all_texts", ""), ("last_exam", exam)):
        r = real(only)
        out[name] = {"now": {k: r[k] for k in ("ask", "year")}}
    counted = [
        claims.coverage(text, chart, chart.ayanamsa_name, chart.today) for kind, text, chart in real_texts(exam) if kind == "ask"
    ]  # fmt: skip
    out["seal"] = {
        "texts": len(counted), "checked": sum(c for c, _ in counted), "positions": sum(n for _, n in counted),
        "all_checked": sum(c == n for c, n in counted), "none_stated": sum(n == 0 for _, n in counted),
    }  # fmt: skip
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--split", choices=("dev", "test"), default="dev")
    ap.add_argument("--each", type=int, default=20, help="true and false cases for each sentence")
    ap.add_argument("--save", metavar="NAME", nargs="?", const="checker", help="keep the result as JSON")
    ap.add_argument("--real", action="store_true", help="Claude's own sentences instead of ours")
    ap.add_argument(
        "--only", default="", metavar="START", help="with --real: only the runs whose files begin like this"
    )
    ap.add_argument("--by-kind", metavar="START", help="planted mistakes by kind, on all texts and on the exam whose file begins like this")  # fmt: skip
    ap.add_argument("--misses", type=int, default=0, help="with --real: list so many of the missed ones, by chance")
    args = ap.parse_args()
    if args.by_kind:
        r = by_kind(args.by_kind)
        name = f"{dt.datetime.now(dt.UTC):%Y%m%dT%H%M%SZ}-planted-by-kind.json"
        (HERE.parent / "results" / name).write_text(json.dumps(r, indent=1, ensure_ascii=False) + "\n")
        for part in ("all_texts", "last_exam"):
            for when, kinds in r[part].items():
                shares = {k: f"{v['found_share']:.0%}" for k, v in kinds["ask"]["by_kind"].items()}
                print(
                    part, when, f"{kinds['ask']['found_share']:.1%}", shares, f"year {kinds['year']['found_share']:.1%}"
                )
        print("seal", r["seal"], "->", name)
        return 0
    if args.real:
        r = real(args.only)
        missed = r.pop("missed")
        for f in r["flagged"]:
            print("look:", f["says"])
        for m in random.Random(1).sample(missed, min(args.misses, len(missed))):
            print(f"missed ({m['kind']}):", m["in"])
        for name in ("ask", "year"):
            k = r[name]
            print(f"{name}: {k['found']} of {k['planted']} planted mistakes found ({k['found_share']:.0%}) in {k['texts']} texts by "
                  f"Claude; {k['alarms']} alarms on them as written, of {k['statements_checked']} statements checked")  # fmt: skip
        if args.save:
            keep(r, args.save if args.save != "checker" else "real")
        return 0
    r = measure(args.split, args.each)
    for t, row in r["rows"].items():
        print(f"{row['caught']:3}/{row['wrong']} wrong caught  {row['blocked']:3}/{row['true']} true blocked  {t}")
    print(
        f"{args.split}: {r['caught_share']:.1%} of wrong statements caught, {r['blocked_share']:.1%} of true ones blocked"
    )
    if args.split == "dev":
        print(*r["examples_missed"], sep="\n")
    if args.save:
        keep(r, f"{args.save}-{args.split}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
