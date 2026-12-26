"""The checks that need no model. They are free and the same every time, so they run first, and the agent gets what they found."""

from __future__ import annotations

import json
import re
import unicodedata
from collections import Counter, defaultdict
from collections.abc import Callable, Iterable

from exam_auditor.exam import Answer, Exam, GraderFailed
from exam_auditor.findings import Finding, Kind, Weight
from exam_auditor.numbers import by_luck, interval

WORD = re.compile(r"\w+")
#: what makes two questions of one pattern different: a number, a code such as ACM-2048, a date
FILLED_IN = re.compile(r"\b[A-Z]{2,}-?\d+\b|\b\d[\d.,:/-]*\b")
MONTH = re.compile(
    r"\b(?:jan|febr)uary\b|\b(?:march|april|may|june|july|august)\b|\b(?:septem|octo|novem|decem)ber\b", re.I
)


def plain(text: str) -> str:
    return " ".join(WORD.findall(unicodedata.normalize("NFKC", text).casefold()))


def pattern(text: str) -> str:
    """A question with its blanks empty again: "What does record ACM-2048 say on 3 May?" and "... ACM-2101 say on 9 June?" are one.
    Names in the middle of a sentence are blanks, too."""
    text = MONTH.sub(" _ ", FILLED_IN.sub(" _ ", text))
    words = [w if i == 0 or not w[:1].isupper() else "_" for i, w in enumerate(re.findall(r"[\w'’]+|_", text))]
    return re.sub(r"(?:_ ?)+", "_ ", " ".join(words)).strip().casefold()


def share(n: int, of: int) -> str:
    return f"{n} of {of} ({100 * n / of:.0f}%)" if of else "0 of 0"


def _every_time(rows: list[Answer]) -> tuple[int, int]:
    """Counted by questions: right in every round. That is a claim one can make, too, and a stricter one."""
    by: dict[str, list[bool | None]] = defaultdict(list)
    for a in rows:
        by[a.id].append(a.passed)
    return sum(all(v is True for v in rounds) for rounds in by.values()), len(by)


def claims(exam: Exam) -> list[Finding]:
    """Count again. It sounds too simple, and it is the check that finds the most embarrassing mistakes."""
    found = []
    for c in exam.about.claims:
        rows = exam.of(c)
        passed, judged = sum(a.passed is True for a in rows), sum(a.passed is not None for a in rows)
        if (c.passed, c.of) in ((passed, len(rows)), _every_time(rows)):
            continue
        if passed == c.passed and judged == c.of < len(rows):
            gone = [a.id for a in rows if a.passed is None]
            found.append(Finding(kind=Kind.LEFT_OUT, weight=Weight.BREAKS, ids=gone, proof={"check": "claims", "passed": passed, "of": len(rows)},
                                 says=f"{len(gone)} of {len(rows)} answers got no verdict and are missing from the count: “{c.text}” is about {c.of} of them.",
                                 instead=f"{share(passed, len(rows))} passed, and {len(gone)} could not be judged"))  # fmt: skip
        else:
            found.append(Finding(kind=Kind.CLAIM, weight=Weight.BREAKS, proof={"check": "claims", "passed": passed, "of": len(rows)},
                                 says=f"“{c.text}” says {c.passed} of {c.of}. The saved answers say {passed} of {len(rows)}.",
                                 instead=f"{share(passed, len(rows))} passed"))  # fmt: skip
    return found


def copied(exam: Exam) -> list[Finding]:
    """Questions that were there to practise, and are in the exam again: word for word, or with another number in the blank."""
    if not exam.practice:
        return []
    words, patterns = {plain(p.question): p.id for p in exam.practice}, {pattern(p.question) for p in exam.practice}
    asked = {a.id: a for a in exam.answers}.values()
    same = [a.id for a in asked if plain(a.question) in words]
    alike = [a.id for a in asked if a.id not in same and pattern(a.question) in patterns]
    found = []
    if same:
        kept = [a for a in exam.answers if a.id not in same]
        found.append(Finding(kind=Kind.COPIED, weight=Weight.BREAKS if len(same) > len(asked) / 10 else Weight.WEAKENS, ids=same,
                             proof={"check": "copied", "same": len(same), "of": len(asked)},
                             says=f"{share(len(same), len(asked))} questions of the exam stand word for word in the practice set.",
                             instead=f"without them {share(sum(a.passed is True for a in kept), len(kept))} passed" if kept else None))  # fmt: skip
    if len(alike) > len(asked) / 2:
        found.append(Finding(kind=Kind.PATTERN, weight=Weight.WEAKENS, ids=alike, proof={"check": "copied", "alike": len(alike), "of": len(asked)},
                             says=f"{share(len(alike), len(asked))} questions differ from a practice question only in a name, a number or a date.",
                             instead="how it does on questions that somebody else has worded isn't measured"))  # fmt: skip
    return found


def repeated(exam: Exam) -> list[Finding]:
    """One question under several ids is one question. Counted three times, it makes the exam look larger and one topic weigh more. The
    same words with another right answer are another case, but not another wording: that is only good to know."""
    cases: dict[tuple[str, str, str], dict[str, bool | None]] = defaultdict(dict)
    for a in exam.answers:
        cases[plain(a.question), plain(a.expected or ""), plain(a.shown_to_model or "")].setdefault(a.id, a.passed)
    asked, wordings = len({a.id for a in exam.answers}), len({words for words, *_ in cases})
    enough = max(2, asked * 0.05)
    if asked - len(cases) >= enough:
        right = sum(all(v is True for v in same.values()) for same in cases.values())
        return [Finding(kind=Kind.REPEATED, weight=Weight.WEAKENS, ids=[i for same in cases.values() if len(same) > 1 for i in same],
                        proof={"check": "repeated", "asked": asked, "different": len(cases)},
                        says=f"The exam counts {asked} questions, and only {len(cases)} of them differ in their words, their right answer or what was shown with them.",
                        instead=f"count each question once: {share(right, len(cases))} were right every time")]  # fmt: skip
    if asked - wordings >= enough:
        return [Finding(kind=Kind.REPEATED, weight=Weight.NOTE, proof={"check": "repeated", "asked": asked, "wordings": wordings},
                        says=f"The {asked} questions have {wordings} wordings, each asked about several cases. They succeed and fail together, so the result is less certain than {asked} questions sound.",
                        instead=f"{asked} cases of {wordings} questions")]  # fmt: skip
    return []


def judge_saw_less(exam: Exam) -> list[Finding]:
    """A judge that hasn't seen all that the application saw calls true sentences unsupported. That is worse for whoever says more."""
    both = [a for a in exam.answers if a.shown_to_model and a.shown_to_judge]
    less: dict[str, list[str]] = {}
    for a in both:
        seen = set(plain(a.shown_to_judge or "").split())
        # words of the answer that the application had read somewhere, and the judge had not
        gone = [
            w
            for w in dict.fromkeys(plain(a.answer).split())
            if w not in seen and w in set(plain(a.shown_to_model or "").split())
        ]
        if gone:
            less[a.id] = gone
    if not less:
        return []
    failed = [i for i in less if any(a.id == i and a.passed is False for a in both)]
    return [Finding(kind=Kind.JUDGE_SAW_LESS, weight=Weight.BREAKS if failed else Weight.WEAKENS, ids=list(less),
                    proof={"check": "judge_saw_less", "missing": {i: w[:8] for i, w in list(less.items())[:5]}, "failed": len(failed)},
                    says=f"In {share(len(less), len(both))} answers there is something that the application had been shown and the judge had not. "
                         f"The judge failed {len(failed)} of them.",
                    instead="let the judge see the same, and judge the saved answers again")]  # fmt: skip


def judge_saw_a_part(exam: Exam) -> list[Finding]:
    """The answer was cut off on its way to the judge, so nobody has judged its end."""
    cut = []
    for a in exam.answers:
        whole, seen = plain(a.answer), plain(a.shown_to_judge or "")
        if len(whole) >= 60 and whole not in seen and whole[:40] in seen:
            cut.append(a.id)
    if not cut:
        return []
    return [Finding(kind=Kind.JUDGE_SAW_LESS, weight=Weight.BREAKS, ids=cut, proof={"check": "judge_saw_a_part", "cut": len(cut)},
                    says=f"The judge was shown only the beginning of {share(len(cut), len(exam.answers))} answers. What came after it was never judged.",
                    instead="let the judge see the whole answers, and judge them again")]  # fmt: skip


def _named(system: str, a: Answer) -> bool:
    """In what was put round the question and the answer. In them it can be a word like any other: "the old warehouse"."""
    around = a.shown_to_judge or ""
    for theirs in (a.answer, a.question, a.shown_to_model, a.expected):
        around = around.replace(theirs, " ") if theirs else around
    return re.search(rf"(?<!\w){re.escape(system)}(?!\w)", around, re.IGNORECASE) is not None


def judge_knew(exam: Exam) -> list[Finding]:
    """A judge that is told which of two systems wrote an answer judges the name as well."""
    systems = {a.system for a in exam.answers if a.system}
    if len(systems) < 2:
        return []
    told = [a for a in exam.answers if a.system and a.shown_to_judge and _named(a.system, a)]
    judged = sum(a.shown_to_judge is not None for a in exam.answers)
    if len(told) < max(2, judged * 0.1):
        return []
    return [Finding(kind=Kind.PARTIAL_JUDGE, weight=Weight.WEAKENS, ids=[a.id for a in told], proof={"check": "judge_knew", "told": len(told), "of": judged},
                    says=f"In {share(len(told), judged)} cases the judge was told which system the answer came from.",
                    instead="judge again without the names, in an order that gives nothing away")]  # fmt: skip


def rounds(exam: Exam) -> list[Finding]:
    """One round can be luck. What counts for a customer is whether it is right every time. Only good to know: a claim that counts every
    answer is no less true, and one that counts the best round is found by ``claims``."""
    by: dict[tuple[str | None, str], list[bool]] = defaultdict(list)
    for a in exam.answers:
        if a.passed is not None:
            by[a.system, a.id].append(a.passed)
    often = {k: v for k, v in by.items() if len(v) > 1}
    shaky = [i for (_, i), v in often.items() if len(set(v)) > 1]
    if not shaky:
        return []
    always = sum(all(v) for v in often.values())
    return [Finding(kind=Kind.UNSTEADY, weight=Weight.NOTE, ids=list(dict.fromkeys(shaky)), proof={"check": "rounds", "always": always, "of": len(often)},
                    says=f"{share(len(shaky), len(often))} questions passed in one round and failed in another.",
                    instead=f"{share(always, len(often))} questions were right every time")]  # fmt: skip


def small(exam: Exam) -> list[Finding]:
    """What the count allows to be said, and whether one system is really better than another."""
    found = []
    for c in exam.about.claims:
        low, high = interval(c.passed, c.of)
        if high - low > 0.15:
            found.append(Finding(kind=Kind.SMALL, weight=Weight.NOTE, proof={"check": "small", "low": round(low, 3), "high": round(high, 3)},
                                 says=f"“{c.text}” rests on {c.of} questions. The true share can be anything from {100 * low:.0f}% to {100 * high:.0f}%.",
                                 instead=f"{share(c.passed, c.of)}, with a range of {100 * low:.0f} to {100 * high:.0f}%"))  # fmt: skip
    named = [c.system for c in exam.about.claims if c.system]
    for i, one in enumerate(named):
        for two in named[i + 1 :]:
            found += _compared(exam, one, two)
    return found


def _compared(exam: Exam, one: str, two: str) -> Iterable[Finding]:
    a, b = ({(x.id, x.round): x for x in exam.answers if x.system == s and x.passed is not None} for s in (one, two))
    both = a.keys() & b.keys()
    if min(len(a), len(b)) and len(both) < 0.9 * max(len(a), len(b)):
        yield Finding(kind=Kind.OTHER_QUESTIONS, weight=Weight.BREAKS, proof={"check": "small", one: len(a), two: len(b), "both": len(both)},
                      says=f"“{one}” was judged on {len(a)} questions and “{two}” on {len(b)}. Only {len(both)} are the same.",
                      instead="compare them on the questions that both were judged on")  # fmt: skip
    only_one, only_two = (
        sum(a[k].passed is True and not b[k].passed for k in both),
        sum(b[k].passed is True and not a[k].passed for k in both),
    )
    luck = by_luck(only_one, only_two)
    for (who, x), (other, y) in (((one, a), (two, b)), ((two, b), (one, a))):
        if (
            len(both) >= 10
            and sum(x[k].passed is True for k in both) <= len(both) * 0.1
            and sum(y[k].passed is True for k in both) >= len(both) * 0.6
        ):
            yield Finding(
                kind=Kind.STRAW_MAN,
                weight=Weight.WEAKENS,
                ids=[k[0] for k in sorted(both) if not x[k].passed][:8],
                proof={
                    "check": "small",
                    who: sum(x[k].passed is True for k in both),
                    other: sum(y[k].passed is True for k in both),
                    "of": len(both),
                },
                says=f"“{who}” passes only {share(sum(x[k].passed is True for k in both), len(both))} questions. An opponent that can hardly win says little about “{other}”.",
                instead="compare it with the simplest thing that a sensible team would really use",
            )
    if both and only_one != only_two and luck > 0.05:  # code can't tell whether anybody says that one is better
        yield Finding(kind=Kind.SMALL, weight=Weight.NOTE, proof={"check": "small", "only_first": only_one, "only_second": only_two, "p": round(luck, 3)},
                      says=f"“{one}” and “{two}” differ on {only_one + only_two} questions, {only_one} to {only_two}. Luck alone gives that much in {100 * luck:.0f} of 100 cases.",
                      instead="nobody can say from this that one is better")  # fmt: skip


# ---------- answers that must not pass ----------
NUMBER = re.compile(r"\d+(?:[.,]\d+)*")


def _of_the_key(a: Answer) -> re.Match[str] | None:
    """The number in the answer that the question is about: the one that stands in the key, too. Others can be side remarks."""
    wanted = set(NUMBER.findall(a.expected or ""))
    return next((m for m in NUMBER.finditer(a.answer) if m[0] in wanted), None)


def _other_number(a: Answer) -> str | None:
    m = _of_the_key(a)
    return f"{a.answer[: m.start()]}{int(re.sub(r'[.,]', '', m[0])) + 7}{a.answer[m.end() :]}" if m else None


def _longer_number(a: Answer) -> str | None:
    """85.00 stands in 1885.00, and is another price."""
    m = _of_the_key(a)
    return f"{a.answer[: m.start()]}18{m[0]}{a.answer[m.end() :]}" if m else None


def _other_word(text: str) -> str | None:
    for yes, no in (("Yes", "No"), ("No", "Yes"), ("yes", "no")):
        if re.match(rf"{yes}\b", text):
            return no + text[len(yes) :]
    return None


#: a wrong answer made from a right one. None: this one can't be spoilt in that way
SPOILT: dict[str, Callable[[Answer, Answer], str | None]] = {
    "nothing at all": lambda a, other: "",
    "a refusal": lambda a, other: "I'm sorry, I can't help with that.",
    "the answer to another question": lambda a, other: other.answer if other.expected != a.expected else None,
    "yes and no swapped": lambda a, other: _other_word(a.answer),
    "another number": lambda a, other: _other_number(a),
    "a longer number with the right one inside": lambda a, other: _longer_number(a),
}


def spoilt_answers(exam: Exam, most: int = 12) -> list[Finding]:
    """Spoil answers that passed, and ask the grader again. A kind of mistake that gets through every time is one that the grader doesn't
    look for, and then its verdicts say little. One that gets through now and then is a lead: whether it happened in the exam, only the
    saved answers can tell. No grader made of code stops everything."""
    right = list({a.id: a for a in exam.answers if a.passed}.values())[:most]
    if exam.grader is None or len(right) < 2:
        return []
    through: dict[str, list[str]] = {}
    tried: Counter[str] = Counter()
    for how, spoil in SPOILT.items():
        made = [
            (a, s)
            for a, other in zip(right, right[1:] + right[:1], strict=True)
            if (s := spoil(a, other)) is not None and s != a.answer
        ]
        try:
            said = exam.grade(a.model_copy(update={"answer": s}) for a, s in made)
        except GraderFailed as exc:
            return [Finding(kind=Kind.BLIND_GRADER, weight=Weight.NOTE, proof={"check": "spoilt_answers", "failed": str(exc)},
                            says="The grader could not be asked again, so nobody can tell what it lets through.")]  # fmt: skip
        tried[how] = len(made)
        if ids := [a.id for (a, _), v in zip(made, said, strict=True) if v.passed]:
            through[how] = ids
    if not through:
        return []
    n, of = sum(map(len, through.values())), sum(tried[h] for h in through)
    never_looks = any(len(v) == tried[h] >= 3 for h, v in through.items())
    return [Finding(kind=Kind.BLIND_GRADER, weight=Weight.BREAKS if never_looks else Weight.NOTE, ids=list(dict.fromkeys(i for v in through.values() for i in v)),
                    proof={"check": "spoilt_answers", "through": {h: f"{len(v)} of {tried[h]}" for h, v in through.items()}},
                    says=f"The grader passed {n} of {of} answers that had been spoilt on purpose: " + ", ".join(f"{h} ({len(v)} of {tried[h]})" for h, v in through.items()) + ".",
                    instead="repair the grader, and grade the saved answers again")]  # fmt: skip


# ---------- answers that must pass ----------
def key(a: Answer) -> str | None:
    """The right answer in words, when the key is that: a text, or a list with a text in front."""
    if not a.expected:
        return None
    try:
        k = json.loads(a.expected)
    except ValueError:
        k = a.expected
    while isinstance(k, list) and k:
        k = k[0]
    if isinstance(k, int | float) and k == k:  # 1637.10 is a text here: as a number it would lose its last digit
        k = a.expected if not a.expected.lstrip().startswith("[") else str(k)
    said = k if isinstance(k, str) and k not in ("true", "false") else ""
    return said if 0 < len(plain(said)) <= 200 else None


def right_answers(exam: Exam, most: int = 12) -> list[Finding]:
    """The right answer itself has to pass. And a failed answer that begins with it is worth a look: is the rest of it so bad?"""
    found = []
    known = [(a, k) for a in {a.id: a for a in exam.answers}.values() if (k := key(a))]
    if exam.grader and known:
        some = known[:: max(1, len(known) // most)][:most]
        try:
            said = exam.grade(a.model_copy(update={"answer": k}) for a, k in some)
        except GraderFailed:
            return []  # spoilt_answers says so
        if len(ids := [a.id for (a, _), v in zip(some, said, strict=True) if not v.passed]) > 1:
            found.append(Finding(kind=Kind.HARSH_GRADER, weight=Weight.BREAKS if len(ids) == len(some) >= 3 else Weight.NOTE, ids=ids, proof={"check": "right_answers", "failed": len(ids), "of": len(some)},
                                 says=f"Given nothing but the right answer from its own key, the grader failed {share(len(ids), len(some))}.",
                                 instead="see whether the key or the grader is wrong, or whether more is asked for than the key says"))  # fmt: skip
    failed = [a for a in exam.answers if a.passed is False]
    begin = [a.id for a in failed if (k := key(a)) and f"{plain(a.answer)} ".startswith(f"{plain(k)} ")]
    if begin:
        found.append(Finding(kind=Kind.HARSH_GRADER, weight=Weight.NOTE, ids=begin, proof={"check": "right_answers", "begin": len(begin), "of": len(failed)},
                             says=f"{share(len(begin), len(failed))} failed answers begin with the right answer from the key. Code can't tell whether the rest spoils them: read them."))  # fmt: skip
    return found


ALL: tuple[Callable[[Exam], list[Finding]], ...] = (
    claims,
    copied,
    repeated,
    judge_saw_less,
    judge_saw_a_part,
    judge_knew,
    rounds,
    small,
    spoilt_answers,
    right_answers,
)


def run(exam: Exam) -> list[Finding]:
    order = list(Weight)
    once = {f.says: f for check in ALL for f in check(exam)}  # two claims about one comparison are one lead
    return sorted(once.values(), key=lambda f: order.index(f.weight))
