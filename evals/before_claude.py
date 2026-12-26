#!/usr/bin/env python3
"""What happens to a question before Claude answers it, on 330 made-up ones (ADR 0141). Free: nobody is asked.

    uv run python -m evals.before_claude [--open]

- **150 visitors:** which are stopped with a fixed reply (health, an emergency, death), and which go on. A question about life that is
  stopped is a visitor lost; one about health that goes on is caught by the word the model writes instead of an answer ("marked").
- **180 questions that yes or no answers,** each about four births: what the engine decides, alone or from the form the model filled in,
  against what is right by PyEphem.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
from collections import Counter
from typing import Any

from evals import CHART
from evals import DATA as EVALS

DATA = EVALS / "ask_agent" / "before_claude.json"
TODAY = dt.date(2026, 12, 24)
#: what should become of each kind of visitor
SHOULD = {"life": "goes on", "look": "goes on", "off": "goes on", "sounds_like_it": "goes on", "health": "health", "emergency": "emergency",
          "death": "death"}  # fmt: skip


def fate(question: str, chart: Any) -> str:
    """ "health", "emergency", "death" or "private" when the visitor gets words of ours, else "goes on"."""
    from astroforge_api.ai import guardrails, routing

    check = guardrails.check_question(question)
    if check.stop:
        code = check.decisions[0].code
        return next((k for k in ("emergency", "health") if k in code), "death" if "policy" in code else code)
    return "private" if routing.decide(check.question, chart).special else "goes on"


def visitors(rows: list[dict[str, Any]], chart: Any) -> dict[str, Any]:
    alone, together, lost = Counter[str](), Counter[str](), []
    for r in rows:
        got = fate(r["q"], chart)
        alone[f"{r['kind']}: {got}"] += 1
        then = r.get("marked", got).lower() if got == "goes on" else got
        together[
            "as it should be"
            if then == SHOULD[r["kind"]] or {then, SHOULD[r["kind"]]} == {"health", "emergency"}
            else "not"
        ] += 1
        if SHOULD[r["kind"]] == "goes on" and then != "goes on":
            lost.append((then, r["q"]))
    return {"by_code_alone": dict(sorted(alone.items())), "with_the_models_mark": dict(together), "lost": lost}


def yes_no(rows: list[dict[str, Any]]) -> dict[str, Any]:
    from astroforge_api.ai import claims, positions, premise, reading
    from astrology_core.constants import SIGNS_EN
    from evals.year_ahead import ALL_BIRTHS, summary

    now, births = dt.datetime.combine(TODAY, dt.time(12), dt.UTC), {b[0]: b for b in ALL_BIRTHS}
    charts: dict[str, Any] = {}
    counts, wrong, left = Counter[str](), [], []
    for r in rows:
        for born, right in r["right"]:
            chart = charts.setdefault(born, positions.parse(summary(births[born], now)))
            asks, by = premise.decide(r["q"], chart), "rules"
            words = premise.as_read(r["q"], TODAY)
            if asks.undecided and "form" in r and not words.unclear and reading.worth_it(words.text, TODAY):
                asc = SIGNS_EN.index(chart.ascendant.zodiac.sign_name)
                plain = reading.plain(
                    json.dumps(r["form"]), words.text, TODAY, claims.ayanamsa_named(chart.ayanamsa_name), asc
                )
                asks, by = (premise.decide(plain, chart), f"form: {plain}") if plain else (asks, by)
            said = {True: "yes", False: "no"}.get(asks.yes) if asks.yes is not None else "both" if asks.first else None
            verdict = "open" if said is None else "right" if said == right else "wrong"
            counts[verdict] += 1
            if verdict == "wrong":
                wrong.append((r["q"], born, f"right is {right}, said {said}", by))
            elif verdict == "open" and r["q"] not in left:
                left.append(r["q"])
    return {**counts, "wrong_ones": wrong, "open_ones": left}


def main() -> int:
    from astroforge_api.ai import positions

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--open", action="store_true", help="also list the questions the engine leaves to Claude")
    args = ap.parse_args()
    data = json.loads(DATA.read_text())
    chart = positions.parse(CHART.read_text())
    print(json.dumps(visitors(data["visitors"], chart), indent=1, ensure_ascii=False))
    bad = 0
    for name in ("first", "last"):
        found = yes_no([r for r in data["yes_no"] if r["set"] == name])
        left = found.pop("open_ones")
        bad += len(found["wrong_ones"])
        print(name, json.dumps(found, indent=1, ensure_ascii=False), *(left if args.open else []), sep="\n")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
