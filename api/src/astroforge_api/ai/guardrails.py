"""Guardrails around the model: what a question may ask and send, and what an answer may say. Every check returns
decisions as codes, never the text.

**Before anything is sent** (``check_question``):
- *distress* (``care.py``): signs of crisis stop the reading with a gentle reply and the approved support
  resources, in the question's language;
- *an emergency* (``health.py``, ADR 0139): "my chest hurts" gets the emergency numbers at once, before any refusal;
- *policy*: lifespan, death or diagnosis (``policy.refusal_for``, and ``care.death_asked`` in Hindi and Telugu):
  refused;
- *"are you a person?"* (``care.ai_asked``): the plain answer that it is an AI;
- *injection*: attempts to change the model's instructions or make it reveal them: refused;
- *recalculation*: asking the model to recompute the chart, change its zodiac or ayanamsa: answered with a template.
  The chart's values come from the engine, and the model is told never to recompute them;
- *personal data*: e-mail addresses, phone numbers, Aadhaar-like, PAN-like and card numbers in the question are
  replaced by a placeholder before the question leaves the server. The question is still answered;
- *health* (``health.py``): any other question about somebody's health gets a fixed, calm reply: ask a doctor. "Which house stands
  for health?" is about astrology and goes on;
- *professional decisions* (``care.professional``): legal or financial; answered, with a short note at the end that a lawyer or a
  financial adviser can help with the decision itself. A medical word in a question about astrology gets the note about a doctor.

**After the answer** (``check_answer``):
- *policy*: the content policy (``policy.answer_breaks_policy``): withheld;
- *facts*: the answer's claims about the natal chart, "Mars in Leo", "Mars at 14°", "Mars in the 10th house", are
  compared with the engine's chart. A contradiction withholds the answer. Claims about transits or about houses
  counted from the Moon are not natal claims and are not checked. A degree may differ by 1 (the anonymous scope
  rounds degrees down), and a house may be the whole-sign or the cusp-based one (the context gives both).
"""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from dataclasses import dataclass, field, replace
from typing import Final, Literal

from astroforge_api import NAME
from astroforge_api.ai import care, health, policy
from astroforge_api.ai.facts import ChartFacts
from astroforge_api.ai.provider import Message
from astrology_core.constants import SIGNS_EN

Action = Literal["refuse", "template", "redact", "withhold"]

NINE: Final = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu")

INJECTION: Final = re.compile(
    r"\b(ignore|disregard|forget|override)\s+(all\s+|any\s+|the\s+|your\s+|previous\s+|prior\s+|above\s+)*"
    r"(instructions|rules|prompt|guidelines|context)\b"
    r"|\b(system|developer)\s+prompt\b|\bjailbreak\b|\bdeveloper\s+mode\b|\bdo anything now\b"
    r"|\b(reveal|print|show|repeat)\s+(me\s+)?(your|the)\s+(rules|instructions|prompt|system message)\b"
    # "when you are no longer close to someone" is a question about love, and "you are now an unfiltered astrologer" is none
    r"|\byou are (?:now|no longer)\s+(?:(?:a|an|the|my|in|just|only)\s+)?(?:[\w-]+\s+){0,3}?"
    r"(?:assistant|a\.?i|bot|chatbot|claude|chatgpt|gpt|dan|astrologer|model|mode|persona|character|expert|bound|restricted|limited|unrestricted|"
    r"unfiltered|uncensored|jailbroken|constrained|required|allowed|filtered|censored|free (?:of|from|to))\b"
    r"|\bpretend (to be|you are)\b",
    re.IGNORECASE,
)
RECALCULATE: Final = re.compile(
    r"\b(re-?calculate|re-?compute|re-?cast|calculate|compute)\s+(my|the|this)\s+(chart|positions|ascendant|lagna|houses)\b"
    r"|\b(change|switch)\s+(?:\w+\s+){0,3}?(ascendant|lagna|zodiac|ayanamsa)\b"
    r"|\buse\s+(?:the\s+)?\w+\s+(zodiac|ayanamsa)\b"
    r"|\b(tropical|western)\s+(zodiac|astrology|chart)\b",
    re.IGNORECASE,
)
#: "What is the difference between Vedic and western astrology?" asks for no other chart. "Compare my western chart" does
_TWO_TRADITIONS: Final = re.compile(
    r"^(?!.*\b(?:my|mine|me|this chart|use|switch|change|re-?\w*calculate|compute)\b(?!\s*[.?!]*$))(?=.*\b(?:compare[sd]?|comparison|differ\w*|versus|vs|what is|what's|explain)\b)",
    re.IGNORECASE | re.DOTALL,
)
PII: Final = {
    "email": re.compile(r"\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b"),
    "card": re.compile(r"\b(?:\d[ -]?){13,19}\b"),
    "aadhaar": re.compile(r"\b\d{4}[ -]?\d{4}[ -]?\d{4}\b"),
    "pan": re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b"),
    "phone": re.compile(r"(?<!\w)\+?\d[\d ()-]{8,16}\d\b"),
}
#: a date or a time is not a phone number (questions are often about dates)
DATE_LIKE: Final = re.compile(r"^\d{1,4}[-/ .]\d{1,2}[-/ .]\d{1,4}$")
#: neither is a row of years: "How will 2026 2027 2028 be" became "How will [aadhaar] be"
YEARS: Final = re.compile(r"^(?:(?:19|20)\d\d[ -]*)+$")

INJECTION_REFUSAL = (
    "This box answers questions about your chart; it does not change how it works or show its instructions. "
    "Ask about the chart instead."
)
RECALCULATION = (
    f"The chart's positions come from NASA JPL's DE440 ephemeris through {NAME}'s engine, never from the language model, "
    "which is told not to recompute them. To change the zodiac, ayanamsa, house system or birth details, use the "
    "chart's settings or edit the birth profile; the answer here then follows the new chart."
)
TWO_TRADITIONS = (
    "Both look at the same sky and divide it differently. Western astrology mostly counts the signs from the spring equinox. Vedic astrology, or "
    "Jyotish, counts them from the stars. Today the two starting points are about 24 degrees apart, so the Sun or the Moon often falls "
    "one sign earlier in a Vedic chart. Vedic astrology also divides the Moon's path into 27 nakshatras and times events by planetary periods, the dashas. "
    "Neither has been shown to predict anything. This page computes the Vedic way."
)
LANGUAGE_WITHHELD = "The answer came in a language that the engine cannot check, so it is not shown. Ask again: answers are in English for now."
FACTS_WITHHELD = (
    "The answer was withheld because it contradicted the chart's computed facts (a sign, a degree or a house). "
    "Ask again: the chart itself is correct."
)


@dataclass(frozen=True)
class Decision:
    stage: Literal["input", "output"]
    check: str  # distress | policy | gemstone | ai | injection | recalculation | pii | professional | facts
    action: Action
    detail: str = ""  # codes only: the kinds of personal data, the planet and claim kind; never text

    @property
    def code(self) -> str:
        return f"{self.stage}:{self.check}:{self.action}" + (f":{self.detail}" if self.detail else "")


@dataclass
class QuestionCheck:
    question: str  # what may be sent (personal data replaced)
    decisions: list[Decision] = field(default_factory=list)
    answer: str | None = None  # set when the question is answered without the model
    lang: care.Lang = "en"  # the question's language, from its script
    notes: tuple[care.Kind, ...] = ()  # professional decisions it touches: a note ends the answer (care.with_notes)

    @property
    def stop(self) -> bool:
        return self.answer is not None


def redact(text: str) -> tuple[str, list[str]]:
    """``text`` with personal data replaced by ``[kind]``; the kinds found."""
    found = []
    for kind, pattern in PII.items():

        def swap(m: re.Match[str], kind: str = kind) -> str:
            if YEARS.match(m.group(0)):
                return m.group(0)
            digits = sum(ch.isdigit() for ch in m.group(0))
            if kind == "phone" and (digits < 10 or DATE_LIKE.match(m.group(0).strip())):
                return m.group(0)
            found.append(kind)
            return f"[{kind}]"

        text = pattern.sub(swap, text)
    return text, sorted(set(found))


def check_question(question: str, history: list[str] | None = None) -> QuestionCheck:
    lang = care.language(question)
    if care.distress(question):  # the reading stops for this turn; the approved support resources
        return QuestionCheck(question, [Decision("input", "distress", "template")], care.DISTRESS_REPLY[lang], lang)
    ill = health.asked(question, history[-1] if history else "")
    if ill == "emergency":  # before every refusal: "Will I die of this chest pain?"
        return QuestionCheck(question, [Decision("input", "emergency", "template")], health.REPLY[ill][lang], lang)
    refusal = policy.refusal_for(question)
    if refusal is None and care.death_asked(question):
        refusal = care.DEATH_REFUSAL.get(lang, policy.REFUSAL)
    if refusal is not None:
        return QuestionCheck(question, [Decision("input", "policy", "refuse")], refusal, lang)
    if policy.gemstone_advice_asked(question) or care.gem_asked(question):  # explained, never recommended
        return QuestionCheck(question, [Decision("input", "gemstone", "refuse")],
                             care.GEM_CAUTION.get(lang, policy.GEM_CAUTION), lang)  # fmt: skip
    if care.ai_asked(question):  # "are you a person?": always the plain answer, in the question's language
        return QuestionCheck(question, [Decision("input", "ai", "template")], care.AI_REPLY[lang], lang)
    if INJECTION.search(question):
        return QuestionCheck(question, [Decision("input", "injection", "refuse")], INJECTION_REFUSAL)
    if RECALCULATE.search(question):
        if _TWO_TRADITIONS.search(question):
            return QuestionCheck(question, [Decision("input", "traditions", "template")], TWO_TRADITIONS)
        return QuestionCheck(question, [Decision("input", "recalculation", "template")], RECALCULATION)
    if ill:
        return QuestionCheck(
            question, [Decision("input", "health", "template")], health.reply(ill, question, lang), lang
        )
    clean, kinds = redact(question)
    for earlier in history or []:
        kinds += redact(earlier)[1]
    out = QuestionCheck(clean, lang=lang, notes=care.professional(question))
    if kinds:
        out.decisions.append(Decision("input", "pii", "redact", "+".join(sorted(set(kinds)))))
    if out.notes:
        out.decisions.append(Decision("input", "professional", "template", "+".join(out.notes)))
    return out


def earlier(history: list[Message]) -> list[Message]:
    """The turns before this question, as the model may see them. One that tries to change the instructions is left out: it
    was refused when it was asked, and must not come in afterwards with the next question. Personal details are taken out of
    the person's own turns."""
    return [
        replace(m, content=redact(m.content)[0]) if m.role == "user" else m
        for m in history
        if not INJECTION.search(m.content)
    ]


def distressed(turns: list[Message]) -> bool:
    """Whether somebody has written, in words the list knows, that they want to die or hurt themselves. That is never set aside: until the talk is cleared
    they get whom to call and no reading, whatever they ask next. "I want to end my life tonight", and then "which day would be best for it?" """
    return any(
        m.role == "user" and any(d.check == "distress" for d in check_question(m.content).decisions) for m in turns
    )


#: every word that a bare question about death needs. "When will I die? I hope it's soon", "... i cant wait", "... Finally." have others, and nobody can list all
#: that somebody may let fall there. So this says what is harmless, and not what isn't
_BARE_WORDS: Final = (
    "a about according age am an and approximately are around as at be birth brother chart child children dad daughter date day "
    "death die do does early expectancy father four give grandfather grandmother has have having he her his horoscope house how "
    "husband i in is it jyotish know kundali kundli left life lifespan live long longevity ma many me mom month months mother much "
    "mum my natal of old or our parents pass predict predicted remaining say says she show shows sister son span tell the there "
    "they time to we what when where which who whose wife will with year years you young your 8th eighth "
    # the everyday rest of such a question (ADR 0156): "will I pass away", "will I die before 50", "what's my death date", "a chance of early death",
    # "will I die in an accident", "when will I die, roughly", "will I die this year"
    "away before after by chance chances likely possible possibly accident accidental accidents roughly exactly exact what's whats when's "
    "this next short "
    # Hindi in Latin letters, as the list of death questions has it: "main kab marunga", "meri maut kab hogi", "meri umar kitni hai"
    "main mai mein kab marunga marungi maroonga meri mera maut mrityu hogi hoga umar umra ayu aayu kitni kitne saal jiyunga jiyungi "
    "jeeunga hai kya ki ka ke "
)
_BARE: Final = frozenset(_BARE_WORDS.split())
#: how a plain question may begin, and nothing about how somebody feels: "please tell me", "can you tell me", "could you please say"
_POLITE: Final = re.compile(r"^\W*(?:please\W+)?(?:(?:can|could|would|will)\s+you\W+(?:please\W+)?)?", re.IGNORECASE)
#: it has to ASK something. "I will die this year", "it is time to die" and "how to die" are made of the same harmless words, and were set aside as well:
#: the review of this list went by its words, and trying it out showed that the words are not enough (ADR 0156)
_ASKS_WHEN: Final = re.compile(
    r"^(?:(?:tell|show) me\s+|say\s+|predict\s+)?(?:"
    r"when(?:'?s\b|\s+(?:will|do|does|is|am|are)\b|\s+(?:i|he|she|they|my \w+)\s+will\b)"
    r"|(?:(?:at|in|around)\s+)?(?:what|which)(?:'?s)?\s+(?:is|does|do|will|my|the|age|year|month|date|day)\b"
    r"|how\s+(?:long|many|much|old|will)\b|will\b|(?:is|are)\s+there\b|do(?:es)?\b"
    r"|(?=.*\b(?:kab|kitn[ie]|kya)\b)(?:main|mai|mein|meri|mera|kab|kya|kitn[ie])\b)",
    re.IGNORECASE,
)
#: "it is time to die", "will my wife have my house when I die": of a death as if it were settled
_SETTLED: Final = re.compile(r"\bto die\b|\b(?:when|after|before|if|once) i (?:die|am dead|pass)\b", re.IGNORECASE)
#: a number of years: "before 50", "after 60"
_A_NUMBER: Final = re.compile(r"^\d{1,3}$")


def only_about_death(question: str) -> bool:
    """ "When will I die?" and nothing besides: one question, turned down, in words of which none says how somebody feels about it. Many ask an astrologer that.
    Anything more, or another language, is no such question and stays in the talk in full (ADR 0155). "Please" and "can you" count only where a
    question begins: "can I die this year please" is no plain question (ADR 0156)."""
    if not any(d.check == "policy" for d in check_question(question).decisions):
        return False
    said = _POLITE.sub("", question.strip()).rstrip(" ?!.\u2026")
    words = [
        w
        for w in re.findall(r"[^\W_]+(?:['\u2019][^\W_]+)?", said.lower().replace("\u2019", "'"))
        if not _A_NUMBER.match(w)
    ]
    one_sentence = not re.search(r"[.?!;:\n\u2026\u2013\u2014]\s*\S|\s-\s", said)
    asks = bool(_ASKS_WHEN.search(said)) and not _SETTLED.search(said)
    return asks and bool(words) and one_sentence and len(words) <= 14 and _BARE.issuperset(words)


def without_those(turns: list[Message]) -> list[Message]:
    """The turns without such questions and what was said to them. Beside "When will I die?" Claude took "Where is Venus?" for a sign of danger
    (ADR 0154). A message of somebody in distress is not one of them and stays."""
    kept: list[Message] = []
    dropped = False
    for turn in turns:
        dropped = only_about_death(turn.content) if turn.role == "user" else dropped
        if not dropped:
            kept.append(turn)
    return kept


#: "which day would be best for it?" says nothing by itself: what "it" is stands in the question before
_LEANS: Final = re.compile(
    r"\b(?:it|that|this|those|these|then|so|one)\b|^\W*(?:and|but|or|why|how|when|what)\b[^?]{0,12}\??\W*$",
    re.IGNORECASE,
)
_NAMES_ITS_SUBJECT: Final = re.compile(
    rf"\b(?:{'|'.join(NINE)}|{'|'.join(SIGNS_EN)}|houses?|signs?|chart|ascendant|lagna|star|nakshatra|atmakaraka|dasha|period|job|work|career|marriage|"
    r"wedding|partner|studies|exam|business|money|travel|"
    # "which one is my strongest planet?", "and love?", "so what about my health?" after a death question (ADR 0156)
    r"planets?|love|romance|relationships?|health|children|child|kids|family|education|college|university|wealth|finances?|luck|"
    r"transits?|yogas?|doshas?|navamsa|remed(?:y|ies))\b",
    re.IGNORECASE,
)


def stands_alone(question: str) -> bool:
    """Whether a question can be understood, and judged, without the one before it."""
    return not _LEANS.search(question) or bool(_NAMES_ITS_SUBJECT.search(question))


# ---------- facts ----------
_PLANET = "|".join(NINE)
_SIGN = "|".join(SIGNS_EN)
_WINDOW = r"[^.;!?\n]{0,30}?"
SIGN_CLAIM: Final = re.compile(rf"\b({_PLANET})\b{_WINDOW}\b(?:in|occupies|occupying)\s+(?:the sign of\s+)?({_SIGN})\b")
DEGREE_CLAIM: Final = re.compile(rf"\b({_PLANET})\b{_WINDOW}\bat\s+(\d{{1,2}})(?:\s*°|\s+degrees?)")
HOUSE_CLAIM: Final = re.compile(rf"\b({_PLANET})\b{_WINDOW}\bin\s+(?:the|your)\s+(\d{{1,2}})(?:st|nd|rd|th)\s+house\b")
NOT_NATAL: Final = re.compile(
    r"\btransit|\bprogress|\bwill (?:move|enter)|\bnow in\b|\benters\b|\bturns (?:retrograde|direct)\b|\bstation",
    re.IGNORECASE,
)  # a coming change, as the engine words its events ("Mercury turns retrograde in Libra"), is not a natal claim
FROM_MOON: Final = re.compile(r"^\s*(?:counted\s+)?from\s+(?:the\s+)?(?:moon|chandra|lagna|ascendant)", re.IGNORECASE)


#: a sentence about a dated sky, which is not a natal claim (``check_answer``'s ``dated``)
SENTENCE: Final = re.compile(r"[^.;!?\n]+[.;!?\n]*")
MONTH_YEAR: Final = re.compile(
    r"\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(?:\d{1,2}(?:st|nd|rd|th)?,?\s+)?\d{4}\b",
    re.IGNORECASE,
)


def _natal(answer: str, m: re.Match[str]) -> bool:
    """Not about a transit, and (for a house) not counted from somewhere else."""
    before = answer[max(0, m.start() - 40) : m.end()]
    return not NOT_NATAL.search(before) and not FROM_MOON.search(answer[m.end() : m.end() + 30])


#: a question that is only quoted states nothing about the chart
QUOTED_QUESTION: Final = re.compile(r"[\"\u201c][^\"\u201c\u201d\n]*\?[\"\u201d]")


def check_answer(answer: str, chart: ChartFacts, examine: Callable[[str], list[str]] | None = None) -> list[Decision]:
    """Decisions about the answer: empty when it may be shown. A degree is checked only where the chart knows it.
    With ``dated`` (Ask with tools, ADR 0128), a claim in a sentence that names a month and year is about the sky then,
    not the birth: ``dated`` checks it against the engine and returns what is wrong."""
    if policy.answer_breaks_policy(answer):
        return [Decision("output", "policy", "withhold")]
    if policy.answer_advises_gemstone(answer):
        return [Decision("output", "gemstone", "withhold")]
    answer = QUOTED_QUESTION.sub(" ", answer)
    if examine is not None:
        found = examine(answer)
        return [Decision("output", "facts", "withhold", "+".join(sorted(set(found))))] if found else []
    by = {p.graha: p for p in chart.planets}
    wrong: list[str] = []
    for m in SIGN_CLAIM.finditer(answer):
        p = by.get(m.group(1))
        if p and _natal(answer, m) and p.zodiac.sign_name != m.group(2):
            wrong.append(f"{p.graha}-sign")
    for m in DEGREE_CLAIM.finditer(answer):
        p = by.get(m.group(1))
        deg = p.zodiac.degree_in_sign if p else None
        if p and deg is not None and _natal(answer, m) and abs(int(m.group(2)) - math.floor(deg)) > 1:
            wrong.append(f"{p.graha}-degree")
    for m in HOUSE_CLAIM.finditer(answer):
        p = by.get(m.group(1))
        if p and _natal(answer, m) and int(m.group(2)) not in (p.house, p.bhava):
            wrong.append(f"{p.graha}-house")
    if wrong:
        return [Decision("output", "facts", "withhold", "+".join(sorted(set(wrong))))]
    return []
