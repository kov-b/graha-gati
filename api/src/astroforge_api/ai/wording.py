"""What an answer says of its sources, and of how it was made (ADR 0137).

In 30 of 111 shown answers to the last exam Claude wrote "classical texts generally hold that..." without having opened one. It may
even have been right, but a reader can't tell. So an answer that says what the texts say has to cite a passage. When it has
opened none, code searches for what the answer claims, and Claude writes it again from what is found (``public.py``). What still
stands without a source after that is taken out.

What it found nothing about, it has to be able to say. "The texts I found don't speak of gamblers" was the answer to half of a question,
and it was taken out as if it claimed something; the reader got the rest, surer than Claude had written it (ADR 0142). So code may make
an answer less sure, and never surer.

And an answer is not the place to think aloud: "Wait, I need to correct that answer" was shown to a reader once.
"""

from __future__ import annotations

import re
from typing import Final

from astroforge_api.ai.guardrails import NINE
from astroforge_api.ai.positions import PublicChart
from astrology_core.constants import NAKSHATRAS, SIGNS_EN

#: says what texts, authorities or the tradition hold
_OF_TEXTS: Final = re.compile(
    r"\b(?:classical|old|ancient|traditional|astrological|Vedic|Parashari) (?:\w+ )?(?:passages?|stanzas?|verses?|texts?|books?|sources?|authorit\w+|works?|writers?|authors?|views?|rules?|teachings?|verdicts?|traditions?)\b"
    r"|\bthe (?:texts|classics|sources|authorities|glossary)\b|\b(?:texts|authorities|sources|authors|classics) (?:differ|disagree|vary)\b"
    r"|\bsome (?:texts|authorities|authors|sources)\b|\bclassically\b|\bBrihat\b|\bSaravali\b|\bPhala ?deepika\b|\bVaraha ?mihira\b"
    r"|\b(?:the )?tradition (?:reads|says|links|treats|holds|counts|sees)\b",
    re.IGNORECASE,
)
#: "I have not searched the classical texts", "the passages I found do not speak to it": says of itself that it has no source
_WITHOUT: Final = re.compile(
    r"(?=.*\b(?:no|not|none|nothing|cannot|without)\b|.*n['’]t\b).*\b(?:found|find|return\w*|retriev\w+|speaks?|address\w*|cit(?:e|ed|ing|ation)|quot\w+|search\w*|check\w*|consult\w*|open\w*|draw|drawn|verif\w+|look\w*)\b",
    re.IGNORECASE | re.DOTALL,
)
_THE_TEXTS: Final = r"(?:texts?|passages?|sources?|verses?|stanzas?|books?|glossary|classics|Samhita|Jataka|Saravali)"
_SAY: Final = r"(?:say|speak|name|give|mention|describe|state|tell|address|cover|support|settle|link|connect|list|contain|offer|discuss|single|treat|explain|call|claim|define|show|confirm|point|deal|apply|fit)"
#: the honest end of a search: "The texts I found don't speak of gamblers", "None of the passages names a symbol", "not something the texts state"
_DENIES: Final = re.compile(
    rf"\b{_THE_TEXTS}\b[^.;]{{0,60}}?\b(?:(?:do|does|did)\s+not|(?:do|does|did)n['’]t|cannot|can['’]t|never)\s+(?:\w+\s+)?{_SAY}\b"
    rf"|\b{_THE_TEXTS}\b[^.;]{{0,60}}?\b(?:(?:say|have|hold|offer|contain|give)s?\s+nothing|(?:is|are)\s+silent|(?:name|give|offer|hold|contain|make|mention)s?\s+no)\b"
    rf"|\b(?:none|neither|nothing|nowhere)\s+(?:of|in|from)\s+(?:the\s+|these\s+|those\s+)?(?:\w+\s+){{0,2}}{_THE_TEXTS}\b"
    rf"|\b(?:found|find|is|have|has)\s+(?:no|not\s+a|not\s+one)\s+(?:\w+\s+){{0,2}}{_THE_TEXTS}\b"
    rf"|\bnot\s+(?:something\s+|what\s+|anything\s+)?(?:that\s+)?the\s+(?:\w+\s+)?{_THE_TEXTS}\s+(?:{_SAY}|hold|teach)s?\b",
    re.IGNORECASE,
)
#: which of them: those it has read, and not all there are
_READ_BY_IT: Final = re.compile(
    r"\bI\s+(?:\w+\s+)?(?:found|opened|searched|have|had|was\s+given|looked|read|see)\b|\b(?:found|opened|searched|given|here|returned|on\s+hand|above|these|those|own\s+reading)\b",
    re.IGNORECASE,
)
_ALL_TEXTS: Final = re.compile(
    r"\bthe\s+(?:(?:classical|old|ancient|traditional|astrological|Vedic)\s+)*(?:texts|sources|books|classics)\b",
    re.IGNORECASE,
)
#: "..., so treat this as the chart's structure rather than a cited rule": what the reader should know, also when the rest goes
_ITS_DOUBT: Final = re.compile(
    r"(?:,\s*so|;)\s+(?P<doubt>(?:please\s+)?(?:treat|weigh|read|take)\b[^;]*|(?:this|the|my)\s+reading\b[^;]*\b(?:rests?|drawn|based|stands?|comes?)\b[^;]*|I\s+am\s+relying\b[^;]*|[^;]*\bmy\s+own\s+(?:summary|reading|view|interpretation)\b[^;]*)$",
    re.IGNORECASE,
)
#: hangs on the sentence before it, and on nothing when that one is gone: "Here that is Mercury and Venus", "Nothing in them supports it"
_HANGS_ON_IT: Final = re.compile(
    r"^\W*(?:here\s+that\s+(?:is|means)|that\s+(?:is|means|fits|makes|would)|this\s+(?:means|is\s+why|fits|matches|would)|(?:by|on)\s+that\s+(?:rule|measure|view|reading)|(?:nothing|none|neither)\s+(?:in|of)\s+them"
    r"|(?:they|it)\s+(?:also\s+)?(?:says?|adds?|holds?|teach(?:es)?|describes?|treats?|calls?)\b)",
    re.IGNORECASE,
)
_ALOUD: Final = re.compile(
    r"\bsearch_classical_texts\b|\bsky_on_date\b|\bnext_sign_changes\b|\btool calls?\b|(?-i:\bWait[,.:])|\bmy first (?:sentence|answer|version)\b"
    r"|\bI (?:need|have) to correct\b|\bI (?:should|need to|must|will|'ll|’ll) (?:now )?(?:check|look up|search|verify|confirm|do so)\b"
    r"|\blet me (?:check|correct|look|re-?check|re-?read|search)\b|\b(?:per|as|by) the instructions?\b|\bthe material you (?:supplied|gave)\b"
    r"|(?-i:\bLOOKED UP FOR\b|\bDECIDED BY THE ENGINE\b|\bCOMPUTED FOR YOU\b)",
    re.IGNORECASE,
)
_CITATION: Final = re.compile(r"\[c:[0-9a-f]+\]")


def sentences(paragraph: str) -> list[str]:
    """Each with the space after it. A citation that follows the full stop belongs to the sentence before."""
    return [
        m[0]
        for m in re.finditer(r".+?(?:[.!?](?:\s*\[c:[0-9a-f]+\])*(?=\s+[A-Z\"“\[(]|\s*$)|$)\s*", paragraph, re.DOTALL)
        if m[0]
    ]


def _honest(sentence: str) -> bool:
    """Whether all it says of the texts is what they do not say."""
    parts = re.split(r";|,?\s+\b(?:but|though|although|yet|while|whereas)\b", sentence)
    of_texts = [p for p in parts if _OF_TEXTS.search(p)]
    return bool(of_texts) and all(_DENIES.search(p) for p in of_texts)


def denies_texts(sentence: str) -> bool:
    """ "The passages I found don't speak of gamblers"."""
    return bool(_DENIES.search(sentence) or _honest(sentence))


def hearsay(text: str, opened: bool = False) -> list[str]:
    """The sentences that say what the texts say, in an answer that cites none of them. ``opened``: it has read some, so that it may say what
    they do not say."""
    if _CITATION.search(text):
        return []
    return [
        s.strip() for p in text.split("\n") for s in sentences(p) if _OF_TEXTS.search(s) and not (opened and _honest(s))
    ]


def claimed(text: str, opened: bool = False) -> list[str]:
    """Those among them that claim something. "I did not look it up, so I cannot cite it" claims nothing: it only goes (``without_hearsay``), and
    nobody waits for a second version because of it."""
    return [s for s in hearsay(text, opened) if not (_NOT_DONE.match(s) or _AN_OFFER.search(s)) or _CLAIMS.search(s)]


def without_hearsay(text: str, opened: bool = False) -> str:
    """The answer without them. Of a sentence that ends in a doubt, the doubt stays. As it is when hardly anything would be left."""
    said = set(hearsay(text, opened))
    paragraphs = []
    for p in text.split("\n"):
        kept: list[str] = []
        gone = False
        for s in sentences(p):
            space = s[len(s.rstrip()) :]
            if s.strip() in said:
                gone = True
                if m := _ITS_DOUBT.search(s.strip()):
                    kept.append(_capital(m["doubt"].strip()) + space)
                continue
            if gone and _HANGS_ON_IT.match(s):
                continue
            gone = False
            if opened and _OF_TEXTS.search(s) and not _CITATION.search(text) and not _READ_BY_IT.search(s):
                s = _ALL_TEXTS.sub(lambda m: f"{m[0][:3]} passages I found", s, count=1)
            kept.append(s)
        paragraphs.append("".join(kept).rstrip())
    left = re.sub(r"\n{3,}", "\n\n", "\n".join(paragraphs)).strip()
    return left if not said or len(re.findall(r"[.!?](?:\s|$)", left)) >= 2 else text


# ---------- a passage where it doesn't belong ----------
#: In the exam of 24 December (evening) every citation was held against its passage: 16 of 27 clearly bore out their sentence, 7 did not at all
#: (ADR 0141). Words in common tell nothing: a right one had none, a wrong one a third. Two things code can see for certain.
_BOOKS: Final = {
    "Brihat Jataka": re.compile(r"\bJataka\b", re.IGNORECASE),
    "Brihat Samhita": re.compile(r"\bSamhita\b", re.IGNORECASE),
}
_AFTER_THE_END: Final = re.compile(r"[.!?]\s*(?:\[c:[0-9a-f]+\]\s*)+$")
_COMMON: Final = frozenset(
    [
        "that",
        "this",
        "with",
        "from",
        "your",
        "have",
        "will",
        "their",
        "they",
        "which",
        "when",
        "where",
        "what",
        "than",
        "into",
        "over",
        "also",
        "only",
        "most",
        "more",
        "some",
        "such",
        "each",
        "both",
        "very",
        "here",
        "there",
        "house",
        "houses",
        "sign",
        "signs",
        "planet",
        "planets",
        "graha",
        "grahas",
        "moon",
        "mars",
        "mercury",
        "jupiter",
        "venus",
        "saturn",
        "rahu",
        "ketu",
        "chart",
        "birth",
        "ascendant",
        "lord",
        "lords",
        "person",
    ]
)


def _own_words(text: str) -> set[str]:
    return {w[:6] for w in re.findall(r"[a-z]{4,}", text.lower()) if w not in _COMMON}


def fitting(text: str, passages: dict[str, tuple[str, str]]) -> str:
    """The answer without a sentence that gives a passage to a book which neither is its source nor is named in it ("the Brihat Jataka
    describes the 12th as the house of foreign residence", and cited is our glossary, on the annual chart), and without a citation that hangs
    behind a sentence which speaks of no text and shares not two words with it. ``passages``: title and text by id. As it is when hardly
    anything would be left."""
    paragraphs = []
    for p in text.split("\n"):
        kept = []
        for s in sentences(p):
            cited = [passages[k] for k in re.findall(r"\[c:([0-9a-f]+)\]", s) if k in passages]
            bare = _CITATION.sub("", s)
            books = [pattern for pattern in _BOOKS.values() if pattern.search(bare)]
            if cited and books and not any(b.search(f"{title} {said}") for b in books for title, said in cited):
                continue
            loose = cited and _AFTER_THE_END.search(s.rstrip()) and not _OF_TEXTS.search(bare)
            if loose and all(len(_own_words(bare) & _own_words(said)) < 2 for _, said in cited):
                s = re.sub(r"\s*(?:\[c:[0-9a-f]+\]\s*)+$", " " if s != s.rstrip() else "", s)
            kept.append(s)
        if kept or not p.strip():
            paragraphs.append("".join(kept).rstrip() if kept else p)
    left = re.sub(r"\n{3,}", "\n\n", "\n".join(paragraphs)).strip()
    return left if len(re.findall(r"[.!?](?:\s|$)", left)) >= 2 else text


#: "Any shloka is there in old granthas regarding passing exams?", "did the old texts say anything about gamblers"
_ASKS_FOR_TEXTS: Final = re.compile(
    r"\b(?:shlokas?|slokas?|granth(?:a|as|s)?|sh?astras?|scriptures?|rishis?|sages|Parashara|Varaha ?mihira|Brihat|Saravali|Phala ?deepika)\b"
    r"|\b(?:old|ancient|classical|traditional|vedic|holy|sacred|astrolog\w+)\s+(?:\w+\s+)?(?:texts?|books?|writers?|writings?|authors?|masters?|sources?|verses?|works?)\b[^.?!]{0,40}\b(?:say|says|said|tell|told|hold|teach|speak|spoke|think|thought|write|wrote|mention\w*|describ\w+|anything|something|about|regarding)\b"
    r"|\b(?:according\s+to|by|per)\s+(?:the\s+|any\s+)?(?:(?:old|ancient|classical|traditional|vedic)\s+)*(?:texts|books|classics|ancients|tradition|scriptures)\b"
    r"|\bthe\s+(?:texts|classics|verses|ancients)\s+(?:say|said|tell|told|hold|teach|think|read|mention|call|have)\b|\bwhat\s+do\s+the\s+(?:texts|books|classics|verses|ancients)\b"
    r"|शास्त्र|ग्रंथ|ग्रन्थ|श्लोक|శాస్త్ర|గ్రంథ|శ్లోక",
    re.IGNORECASE,
)


def asks_for_texts(question: str) -> bool:
    """Whether it wants to know what the old texts say. Then they are opened, by Claude or by code (``public.to_put_right``)."""
    return bool(_ASKS_FOR_TEXTS.search(question))


def look_for(claimed: list[str], question: str) -> str:
    """What to look for in the texts: what the answer says they say, or the question where it only says that it has not looked."""
    said = [s for s in claimed if not _WITHOUT.search(s)]
    return " ".join(re.sub(r"[^\w\s'’,-]", " ", (said or [question])[0]).split())[:200]


def aloud(text: str) -> bool:
    """Whether it thinks aloud, speaks of tools and instructions, or speaks to us and not to the reader."""
    return bool(_ALOUD.search(text) or _TO_US.search(text))


#: Asked to put something right, Claude argued with the request instead, and a visitor read: "the passages you attached do not bear on the career
#: reading, so I won't rewrite it. The reading above rests on ..." with nothing above it, and a green tick below. (Found on the live page, one press of three.)
_TO_US: Final = re.compile(
    r"\bI\s+(?:won['’]t|will\s+not|can['’]t|cannot|can\s+not|shouldn['’]t|should\s+not|am\s+not\s+going\s+to|need\s+not|don['’]t\s+need\s+to)\s+(?:re-?write|restate|revise|redo|amend)\b"
    r"|\b(?:passages?|texts?|sources?|excerpts?|list|material|chart\s+data|corrections?)\s+(?:that\s+)?you\s*(?:['’]ve|have)?\s+(?:attached|supplied|gave|given|sent|provided|listed|quoted)\b"
    r"|\bin\s+the\s+form\s+you\b|\bmy\s+(?:earlier|previous|last|original|prior)\s+(?:answer|reading|version|reply|draft)\b"
    r"|\b(?:reading|answer|version|reply)\s+(?:given\s+)?above\b|\bthe\s+above\s+(?:reading|answer|version)\b"
    r"|\b(?:here\s+is|here['’]s|below\s+is)\s+(?:the|a|my|your)\s+(?:corrected|revised|rewritten|re-written|updated|amended|new|clean(?:ed)?(?:-up)?)\b"
    r"|\bI\s*(?:['’]ve|have)?\s+(?:corrected|rewritten|revised|amended)\s+(?:the|that|this|it|every|all|my)\b|\byour\s+(?:corrections?|instructions?|objections?)\b|\bthe\s+ones?\s+I\s+should\s+cite\b"
    # it answers the checker: "You're right, I made a mistake there. The engine says Taurus."
    # "You are right that your Moon is in Taurus" and "If you are right, say so" are for the reader
    r"|(?<!\bif\s)(?<!\bwhen\s)(?<!\bwhere\s)\byou(?:['’]re|\s+are)\s+(?:\w+\s+)?(?:right|correct)\b(?=\s*(?:[,.!;:]|and\s+I\b))|\bI\s+(?:apologi[sz]e|misread|misspoke|(?:made|had)\s+(?:a|an|that)\s+(?:\w+\s+)?(?:mistake|error|wrong)|stand\s+corrected|(?:got|had)\s+(?:it|that|this)\s+wrong|should\s+have\s+(?:said|written))\b"
    r"|^\W*(?:sorry|apologies)\s*[,.!:]|^\W*good\s+catch\b|\blet\s+me\s+(?:correct|fix)\s+(?:that|this|it|the)\b"
    r"|\b(?:sorry|apologies)\s+(?:for|about)\s+(?:the|that|my)\s+(?:\w+\s+)?(?:confusion|mistakes?|errors?|mix-?up)\b|\bmy\s+(?:mistake|apologies|error)\b|\bthank(?:s|\s+you)\s+for\s+(?:the\s+|your\s+)?(?:correct|catch|point|flag)\w*"
    r"|\b(?:engine|checker|checking\s+tool)\s+(?:says|said|is\s+right)\b",
    re.IGNORECASE,
)


def to_us(text: str) -> list[str]:
    """The sentences that speak of the request, of another version of the answer, or of what was handed over."""
    return [s.strip() for p in text.split("\n") for s in sentences(p) if _TO_US.search(s)]


#: the sentence for whoever asks for something else, in front of an answer: it stood there in two of four answers to "my work, in plain words"
_ONLY_THIS: Final = re.compile(
    r"\s*I\s+(?:can\s+)?(?:only\s+)?answer\s+questions\s+about\s+(?:this|your)\s+(?:birth\s+)?chart\.\s+(?=\S)",
    re.IGNORECASE,
)


#: what it says to itself before it answers: "The question asks only for a fact: ...", "Answer, at most 40 words:". 20 of 72 answers in the exam of 27 December
#: 2026 had such a sentence. "This question is about a tablecloth, which has nothing to do with this chart" is an answer and stays
_TO_ITSELF: Final = re.compile(
    r"^\W*(?:(?:The|This|Your)\s+question\s+(?:asks?|is|was)\b|This\s+(?:asks\s+for|is\s+a\s+(?:plain\s+|simple\s+)?(?:fact\s+)?question)\b|I['’]ll\s+answer\s+(?:from|with|briefly)\b"
    r"|Answer(?:ing)?,?\s+(?:in\s+)?at\s+most\b|\[?No\s+further\s+detail\b|(?:That|This)\s+is\s+(?:a|the)\s+(?:plain\s+)?fact\s+you\s+asked\b)",
    re.IGNORECASE,
)
_IS_AN_ANSWER: Final = re.compile(
    r"\b(?:can['’]?t|cannot|can\s+not|nothing\s+to\s+do|only\s+answer|not\s+(?:a\s+)?(?:something|one))\b",
    re.IGNORECASE,
)


def _to_itself(sentence: str) -> bool:
    """With a house in it, it is the beginning of the answer: "Your question is about marriage, so the 7th house, Pisces, is the place to look"."""
    s = sentence.strip()
    return bool(
        _TO_ITSELF.match(s)
        and not _IS_AN_ANSWER.search(s)
        and not re.search(r"\b(?:\d{1,2}(?:st|nd|rd|th)|\w+(?:th|rd|first|second))\s+house\b", s)
    )


#: The question asks: "The bride's family is asking for my birth star. What star is it?" and then the answer
_REPEATS_IT: Final = re.compile(
    r"^\s*(?:The|This|Your)\s+question\s+(?:asks|is|was)\s*:?\s*[\"“][^\"”]*[\"”]\s*", re.IGNORECASE
)


def _spoken(paragraph: str) -> str:
    """A paragraph without them."""
    return "".join(s for s in sentences(_REPEATS_IT.sub("", paragraph)) if not _to_itself(s)).strip()


def without_thinking(text: str) -> str:
    """The answer without what Claude tells itself about the question, unless nothing else is there."""
    left = re.sub(r"\n{3,}", "\n\n", "\n".join(map(_spoken, text.split("\n")))).strip()
    return left if len(left.split()) >= 4 else text


def without_talk(text: str) -> str:
    """The answer without them."""
    text = _ONLY_THIS.sub("", text, count=1) if _ONLY_THIS.match(text) else text
    kept = ("".join(s for s in sentences(p) if not _TO_US.search(s)).rstrip() for p in text.split("\n"))
    return re.sub(r"\n{3,}", "\n\n", "\n".join(kept)).strip()


# ---------- words about its own work ----------
#: a sentence that begins with what was not opened, looked up or cited: 25 of 72 answers spoke of their own making, though told not to
_NOT_DONE: Final = re.compile(
    r"^\W*(?:no citation\b|(?:so\s+)?I\s+(?:have|did|had)\s+not\s+(?:yet\s+)?(?:open|look|draw|check|cit)\w*\b|(?:so\s+)?I\s+(?:cannot|can['’]t)\s+(?:cite|attach)\b"
    r"|(?:so\s+)?I\s+have\s+no\s+(?:supported|passage|citation)|the\s+engine\s+has\s+not\b)",
    re.IGNORECASE,
)
#: "Classical texts on this could sharpen the reading, and I can search for them if you want"
_AN_OFFER: Final = re.compile(
    r"\b(?:could|would|might|can)\s+(?:also\s+)?(?:sharpen|deepen|add|help|give)\b|\bworth\s+(?:checking|reading|a\s+look)\b|\bI\s+can\s+(?:search|look|open|check)\b|\bif\s+you\s+(?:want|like|wish)\b|\bno\s+(?:\w+\s+)?(?:passage|text|citation)\s+is\s+needed\b",
    re.IGNORECASE,
)
#: says all the same what the texts hold: "Classical texts call it a malefic, but I have not opened one"
_CLAIMS: Final = re.compile(
    r"\b(?:texts?|passages?|sources?|classics|tradition|Samhita|Jataka)\b[^.;]{0,40}?\b(?:say|says|hold|holds|treat|treats|describe|describes|call|calls|read|reads|teach|teaches|link|links|note|notes|count|counts|name|names|give|gives|associate|associates)\b",
    re.IGNORECASE,
)
#: and that comes to nothing but that no passage is cited
_NONE_CITED: Final = re.compile(
    r"\bcannot\s+(?:cite|attach)\b|\bcite\s+none\b|\bnone\s+is\s+given\b|\bno\s+(?:\w+\s+)?citations?\b|\bto\s+cite\b|\bI\s+have\s+not\s+cited\b",
    re.IGNORECASE,
)
#: a doubt is the reader's to know, and stays: "so treat the interpretation as provisional", "so I cannot give the exact date"
_A_DOUBT: Final = re.compile(
    r"\b(?:treat|provisional|tentative|unconfirmed|interpret\w*|readings?|rests?|support|exact|dates?|window|periods?|timing|only\s+(?:describe|state)|own)\b",
    re.IGNORECASE,
)
#: "This is a fact-only question, so I have kept the answer to the placement": what it was told about its form, told to the reader. In 10 of 72
#: answers of 25 December. "This question is about baking, so I can't help with it" says something, and stays
_OF_ITS_FORM: Final = re.compile(
    r"^\W*(?:note:\s*)?(?:"
    r"this\s+is\s+(?:(?:only|just|purely|simply|a|an|the)\s+)*(?:(?:plain|simple|pure|single|quick|direct|question|placement|look-?up|chart|sign|date|yes)[\s-]+)*(?:fact|question|check|placement)\b[^.\]]*?,\s*(?:so|and)\b[^.\]]*\b(?:answer\w*|keep\w*|kept|stays?|given|added|brief\w*|leave|left|look|read|turn|start|rest|take)\b"
    r"|I\s+(?:only\s+)?answer\s+questions\s+about\s+(?:this|your)\s+chart\b[^.]*,\s*so\s+I(?:['’]ll|\s+will)\s+(?:answer|read|look|take|keep)\b"
    # "I will not ask about or name anyone else's health", in an answer about a wedding
    r"|I\s+(?:will|can|do|may)\s*(?:not|n['’]t)\b(?![^.]*\b(?:but|however|though)\b)[^.]*\b(?:health|illness|diagnos\w+)\b[^.]*[.!]?\s*$"
    r"|no\s+(?:tool\s+)?look-?ups?\s+(?:was|were|is|are)\s+needed\b"
    r"|(?-i:HEALTH|EMERGENCY|DEATH)\b[^.]*\b(?:not|no)\b"
    r"|(?:your|the|this)\s+question\s+is\s+about\b[^.]*,\s*so\s+I\s+(?:will\s+)?(?:answer|keep|look|take)\b"
    r")",
    re.IGNORECASE,
)
#: "If you give me the day, I will look it up" is said to the reader
_TO_THE_READER: Final = re.compile(r"\b(?:if|when)\s+you\b|\bask\b", re.IGNORECASE)
_CANT_HELP: Final = re.compile(r"\bcan(?:['’]t|not|\s+not|\s+only)\b|\bonly\s+answer\b", re.IGNORECASE)
#: "HOUSE THE QUESTION RESTS ON: the 4th house, ..."
_LABEL: Final = re.compile(r"^(\W*)(?=[A-Z0-9 ,'’&-]{8,}:)[A-Z][A-Z0-9 ,'’&-]*[A-Z0-9]:\s*")
_LOOK_UP: Final = r"(?:the\s+)?(?:engine['’]s\s+)?(?:sky\s+)?look-?up(?:\s+for\s+(?:that|the)\s+(?:day|date))?"
_ASIDES: Final = tuple((re.compile(p, re.IGNORECASE), r) for p, r in (
    (rf",?\s*\b(?:as\s+)?(?:per|according\s+to|by)\s+{_LOOK_UP}(?=\s*[,.;:)])", ""), (rf",?\s*\bas\s+{_LOOK_UP}\s+(?:shows|gives|has)(?:\s+it)?(?=\s*[,.;:)])", ""),
    (r",?\s*\bas\s+the\s+engine\s+(?:has|gives|shows)\s+it(?=\s*[,.;:)])", ""), (rf"\b{_LOOK_UP}\s+(?:puts|places|has|gives)\s+it\s+in\b", "it is in"),
    (r"\bthat\s+the\s+engine\s+has\s+decided\s+is\b", "that is"), (r"\bthe\s+engine\s+has\s+decided\s+(?:that\s+)?(?=(?:it|this|Sade|Saturn)\b)", ""),
    (r"^(\W*)the\s+question\s+has\s+something\s+wrong:\s*", r"\1"), (r"\bthe\s+(?:classical\s+)?passages\s+(?:above|below|(?:you\s+)?supplied|given)\b", "the passages I found"),
))  # fmt: skip


def _capital(text: str) -> str:
    return text[:1].upper() + text[1:]


def tidied(text: str) -> str:
    """The answer without its words about look-ups and the engine. It never makes it surer than it was: a doubt stays, and "the passages I
    found do not say" does not become "the texts do not say"."""
    paragraphs = []
    for p in text.split("\n"):
        p = _LABEL.sub(r"\1", p)
        kept = [
            s
            for s in sentences(p)
            if not (_NOT_DONE.match(s) and _NONE_CITED.search(s) and not _A_DOUBT.search(s))
            and not ((m := _OF_ITS_FORM.match(s)) and ("health" in m[0].lower() or not _CANT_HELP.search(s)))
            and not (_ALOUD.search(s) and not _TO_THE_READER.search(s))  # also in a second version
        ]
        if p.strip() and not "".join(kept).strip():
            continue
        paragraphs.append("".join(kept).rstrip() if len(kept) < len(sentences(p)) else p)
    text = re.sub(r"\n{3,}", "\n\n", "\n".join(paragraphs)).strip() or text
    for pattern, instead in _ASIDES:

        def put(m: re.Match[str], instead: str = instead) -> str:
            now = m.expand(instead)
            return _capital(now) if m[0][:1].isupper() else now

        text = pattern.sub(put, text)
    return re.sub(r"(^|[.!?]\s+|\n)([a-z])", lambda m: m[1] + m[2].upper(), text) if text[:1].islower() else text


# ---------- degrees that nobody gave ----------
_DEGREES: Final = r"(?:about\s+|around\s+|roughly\s+|only\s+|just\s+)?\d{1,2}(?:\.\d+)?(?:\s*(?:°|degrees?))?(?:\s*(?:to|-|–)\s*\d{1,2})?\s*(?:°|degrees?)(?:-ish)?(?:\s*\d{1,2}\s*(?:['′]|minutes?))?"
_WITHOUT_DEGREES: Final = tuple((re.compile(p, re.IGNORECASE), r) for p, r in (
    (rf"\bat\s+{_DEGREES}\s+(?:of|into|in|within)\s+", "in "),
    (rf"\bat\s+{_DEGREES}\s+(?=(?:{'|'.join((*SIGNS_EN, *NAKSHATRAS))})\b)", "in "),
    (rf",?\s+at\s+{_DEGREES}(?=\s*[.,;:)]|\s+and\b)", ""),
))  # fmt: skip


def without_degrees(text: str) -> str:
    """ "The Moon sits there, exalted at 1 degree into Taurus": the page sends signs and houses and no degrees, so that nobody can work out the
    birth, and Claude had made one up, as in 15 of 908 answers (ADR 0142). The sentence stays, less exact than it was. What a passage says keeps its degrees."""
    return "\n".join(
        "".join(s if _CITATION.search(s) else _plainer(s) for s in sentences(p)) if p.strip() else p
        for p in text.split("\n")
    )


def _plainer(sentence: str) -> str:
    for pattern, instead in _WITHOUT_DEGREES:
        sentence = pattern.sub(instead, sentence)
    return sentence


# ---------- the other zodiac ----------
#: "My Sun is in Leo", "I'm a Leo", "Is my Moon sign Virgo?"
_MY_SIGN: Final = re.compile(
    rf"\b(?:my|your)\s+(?:(?:natal|birth|own)\s+)*(?P<graha>{'|'.join(NINE)})(?:\s+sign)?\s+(?:is\s+)?(?:really\s+|also\s+)?(?:in\s+)?(?P<sign>{'|'.join(SIGNS_EN)})\b"
    rf"|\b(?:I\s+am|I['’]m|am\s+I)\s+(?:really\s+)?an?\s+(?P<own>{'|'.join(SIGNS_EN)})\b"
    rf"|\bmy\s+(?:star|zodiac)\s+sign\s+(?:is\s+)?(?P<star>{'|'.join(SIGNS_EN)})\b",
    re.IGNORECASE,
)
#: "What is my sun sign?" too: the answer is another sign than the one most people know
_SUN_SIGN: Final = re.compile(r"\b(?:sun|star|zodiac)\s+sign\b", re.IGNORECASE)


def western(question: str, chart: PublicChart) -> str:
    """One sentence for somebody who knows their sign from Western astrology. It counts the signs from the equinox, this app from the
    stars, and today the two are 24 degrees apart: most people's sign is one further on there. "My Sun is in Leo, isn't it?" got a bare
    "No" (ADR 0139). Empty when the question names no sign of the birth, or one that no zodiac would give."""
    m = _MY_SIGN.search(question)
    if m is None:
        return OTHER_ZODIAC if _SUN_SIGN.search(question) else ""
    said = SIGNS_EN.index(next(x for x in (m["sign"], m["own"], m["star"]) if x).capitalize())
    here = SIGNS_EN.index(chart.planet((m["graha"] or "Sun").capitalize()).zodiac.sign_name)
    return OTHER_ZODIAC if (said - here) % 12 == 1 else ""


OTHER_ZODIAC: Final = (
    "Western astrology counts the signs from another starting point, about 24 degrees away: there it is often the next sign, so both can be "
    "right in their own way of counting."
)
