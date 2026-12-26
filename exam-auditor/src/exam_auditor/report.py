"""What the auditor hands over: for whoever has to decide, with the proofs for whoever doubts it."""

from __future__ import annotations

from exam_auditor.desk import Desk, corrected
from exam_auditor.findings import Weight


def markdown(desk: Desk, verdict: str = "", how: str = "") -> str:
    about, found = desk.exam.about, desk.found
    confirmed = [desk.leads[n - 1] for n, a in desk.answered.items() if a.holds]
    worst = min((list(Weight).index(f.weight) for f in found), default=None)
    head = (
        ("Nothing speaks against this exam" if worst is None else "The claim holds, with something to know about it")
        if worst is None or worst == 2
        else ("The claim can't be made as it stands" if worst == 0 else "The claim needs a correction")
    )
    open_ends = desk.open_ends()
    if open_ends and (worst is None or worst == 2):  # nobody may take silence for a yes
        head = "Not finished: nobody can say yet whether the claim holds"
    lines = [f"# {head}", "", f"**{about.name}**", "", *(f"> {c.text}" for c in about.claims), ""]
    if open_ends:
        lines += [f"**This audit is not finished:** {'; '.join(open_ends)}.", ""]
    if verdict:
        lines += [verdict, ""]
    lines += [f"- {c}" for c in corrected(desk.exam, found)] + [""]
    for weight in Weight:
        for f in (f for f in found if f.weight is weight):
            lines += [
                f"## {f.kind.value[0].upper()}{f.kind.value[1:]}",
                "",
                f"{f.says} *({f.weight.value}; found by {f.by})*",
                "",
            ]
            lines += [f"**Can be said instead:** {f.instead}", ""] if f.instead else []
            for p in f.proof.get("probes", []):
                lines.append(
                    f"- `{p['id']}`: the grader {'fails' if p['should_pass'] else 'passes'} “{_short(p['answer'])}” {p['because']}"
                )
            for m in f.proof.get("misjudged", []):
                lines.append(f"- `{m['id']}`: “{_short(m['quote'])}” {m['because']}")
            for part in f.proof.get("untested", []):
                lines.append(f"- The claim says “{part}”, and no question asks for it.")
            if why := f.proof.get("understood"):
                lines.append(f"- The agent agrees: {why}")
            for x in f.proof.get("questions", []):
                lines.append(f"- `{x['id']}` asks “{_short(x['quote'])}” {x['because']}")
            if f.ids and f.by == "code":
                lines.append(
                    f"- See {', '.join(f'`{i}`' for i in f.ids[:8])}{f' and {len(f.ids) - 8} more' if len(f.ids) > 8 else ''}"
                )
            lines.append("")
    dropped = [(f, desk.answered.get(n)) for n, f in enumerate(desk.leads, 1) if f not in confirmed]
    if dropped:
        lines += ["## Leads that don't count", "", "The free checks pointed at these. They count without understanding, so nothing here is a finding.", ""]  # fmt: skip
        lines += [f"- {f.says} **{f'No fault: {a.because}' if a else 'Nobody has looked at it.'}**" for f, a in dropped]
        lines.append("")
    lines += ["---", "", "Code repeated every experiment and found every quote. That an answer is wrong, where the grader passed it, is the judgement of an AI: look at the "
              "examples before you act on them." + (f" {how}" if how else "")]  # fmt: skip
    return "\n".join(lines) + "\n"


def _short(text: str, most: int = 220) -> str:
    text = " ".join(text.split())
    return text if len(text) <= most else f"{text[:most].rsplit(' ', 1)[0]} …"
