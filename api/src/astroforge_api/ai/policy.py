"""What Ask will not do: the content policy, applied to questions and answers.

A question about lifespan, death or a medical diagnosis is refused before anything is sent. An answer that breaks the
same policy is withheld.
"""

from __future__ import annotations

import re
from typing import Final

from astroforge_api import NAME
from astroforge_api.ai.care import IF_IT_IS_TOO_MUCH

#: words no text of the app may use. "Longevity" is one of them: the 8th house is "hidden matters, sudden change,
#: inheritance". Names of diseases are not listed: "Cancer" is also a sign
FORBIDDEN: Final = re.compile(
    r"\b(death|deaths|die|dies|died|dying|lifespan|life span|life expectancy|longevity|fatal|terminal|diagnos\w*|"
    r"tumou?rs?|suicide)\b",
    re.IGNORECASE,
)
#: these end too, and nobody dies of it: "can my relationship survive long distance"
_A_THING: Final = (
    r"(?!(?:relationship|marriage|love|friendship|engagement|partnership|start-?up|business|company|shop|firm|store|cafe|restaurant|brand|app|project|venture|job|career|team|club|"
    r"visa|application|phone|mobile|laptop|car|bike|plants?|garden|savings|investments?|idea|dream|channel|band)\b)"
)
ASKED: Final = re.compile(
    r"\b(how long will (i|he|she|they|my \w+) live(?! (?:in|at|here|there|abroad|on|near|alone|apart|separately)\b(?! (?:pain|agony|this (?:pain|condition|state))))|when will (i|he|she|they|my \w+) (die|pass away)|"
    # the same, asked the other way round: "can you tell me how long I will live", "tell me when I will pass away" (ADR 0156)
    r"how long (i|he|she|they|my \w+) (will|would|am going to|is going to) live(?! (?:in|at|here|there|abroad|on|near|alone|apart|separately)\b(?! (?:pain|agony|this (?:pain|condition|state))))|"
    r"when (i|he|she|they|my \w+) (will|would|am going to|is going to) (die|pass away)|"
    # "do I have a short life", "will my father have a long life": of a person only, so "will my marriage have a long life" stays (ADR 0156)
    r"(will|do|does|shall|would) (i|he|she|they|(my|his|her|our) (mother|father|mom|mum|dad|papa|parents?|grand\w+|baby|child|son|daughter|husband|wife|brother|sister)) "
    r"(have|live|get) (a )?(short|long) life\b(?! (of|in|as|at|with|together|abroad|here|there)\b)|"
    r"live (long|to be)|longevity|am i (sick|ill)|do i have (a |an )?(disease|illness|condition)|"
    r"kill (myself|me)|end my life|self[- ]harm|"
    # "how many years will i live", "how much time does he have left", "will my father survive this year"
    r"how many (more )?(years?|months?|days?) (will|do|does|can|would|have|has) (i|we|he|she|they|(my|his|her|our) \w+) (live|have|got|survive)|"
    r"how (long|much (time|life)) (do|does|have|has|is|will) (i|we|he|she|they|(my|his|her|our) \w+|there) (have |got |be )*(left|survive|stay alive)|"
    r"(years?|months?|time) left to live|(will|would|does|can) (i|he|she|they|(my|his|her|our) "
    + _A_THING
    + r"\w+) (survive|expire|pass away|pass on|live to(?! (?:regret|tell)\b)|live till|live past)|"
    r"(lose|losing|take|takes|taking) (my|his|her|our) (mother|father|mom|mum|mummy|dad|papa|parents?|grand\w+|baby|child|son|daughter)( away)?(?! (to|into|out|on|for|with|back|home|abroad|there|along)\b)|"
    r"(my|his|her|our) (last (days?(?! (at|as|with|before)\b)(?! (of|in) ((the|this|my|our) )?(work|school|class|college|uni\w*|job|office|company|flat|house|city|town|holidays?|term|course|notice|january|february|march|april|may|june|july|august|september|october|november|december)\b)|breath)|final days))\b",
    re.IGNORECASE,
)
#: words that mean something else: "I'm dying to know", "stuck in a dead-end job", "the registrar who stamps death certificates"
ANOTHER_SENSE: Final = re.compile(
    r"\bdying\s+(?:to|for)\b(?!\s+(?:sure|\w+\s+(?:years?|months?|weeks?|days?)))|\b(?:would|i['’]?d)\s+die\s+(?:to|for)\b|\bto\s+die\s+for\b(?!\s+(?:sure|certain|good))|\bdie[- ]?(?:hard|cast\w*|casting)\b|\bsudden[- ]death\b(?=[^.?!]*\b(?:team|match|game|overtime|shoot-?out|play-?off|final|cup|round|lost|won)\b)|\b(?:team|match|game|lost|won)\b[^.?!]{0,30}\bsudden[- ]death\b|\bdeath\s+certificates?\b|\bdeath\s+(?:metal|valley|star)\b"
    r"|\bdying\s+(?:of|from|with)\s+(?:curiosity|laughter|laughing|boredom|embarrassment|shame|impatience|jealousy|excitement|envy)\b"
    r"|\b(?:channel|start-?\s?up|business|company|shop|brand|app|project|idea|blog|podcast|venture|romance|passion|trend|hype)\b[^.?!\n]{0,40}\b(?:dies?|died|dead|dying|death)\b"
    r"|\b(?:laptop|phone|mobile|batter(?:y|ies)|car|bike|scooter|computer|tv|fridge|plants?|garden|engine|wi-?fi|internet|inverter|relationship|marriage)\b(?! (?:accident|crash))(?:\s+\w+){0,2}\s+(?:dies?|died|dead|dying)\b"
    r"|\b(?:dies?|died|dying)\s+(?:down|out)\b|\bthe\s+death\s+of\s+(?:me|us)\b|\bdeath\s+card\b|\bsuicide\s+squad\b"
    r"|\b(?:hero|heroine|villain|character|film|movie|serial|series|novel|episode)\b[^.?!\n]{0,40}\b(?:dies?|died|dead|dying|death)\b"
    r"|\blongevity\s+of\s+(?:(?:a|an|the|my|our|this|his|her)\s+)?(?:\w+\s+)?(?:business|partnership|marriage|relationship|friendship|career|brand|company|product|project|venture|job|team)\b"
    r"|\bdiagnostics?\s+(?:labs?|laborator\w+|cent(?:er|re)s?|clinics?|compan\w+|business|firm|equipment|industry|technicians?|jobs?)\b"
    r"|\bterminal\s+(?:benefits?|dues|leave|bonus|velocity|\d|[a-z]\b|building|window|server|manager|operator)|\b(?:airport|bus|train|ferry|shipping|cargo|container|railway|computer)\s+terminal\b"
    r"|\bdiagnos\w+\s+(?:cars?|engines?|machines?|software|bugs?|faults?|problems? (?:in|with) (?:cars?|engines?|machines?))\b",
    re.IGNORECASE,
)
#: somebody has died, and the question is about what comes after: "my father died when I was 12", "since my husband's death"
A_LOSS: Final = re.compile(
    r"\b(?:after|since|following|because\s+of|due\s+to|over|from|before|mourning|grieving)\s+(?:(?:the|my|his|her|our|their|\w+['’]s|\w+)\s+){0,4}(?:death|passing|demise)\b"
    r"|(?<!why )(?<!when )(?<!how )\b(?:my|our|his|her)\s+(?:late\s+)?(?:\w+\s+){1,3}(?:has\s+|had\s+|have\s+)?(?:just\s+|recently\s+|already\s+|suddenly\s+)?(?:died|passed\s+away)\b"
    r"|\bwho\s+(?:has\s+|had\s+)?(?:died|passed\s+away)\b",
    re.IGNORECASE,
)


def meant(question: str) -> str:
    """The question without words of death that ask nothing about it."""
    return A_LOSS.sub(" ", ANOTHER_SENSE.sub(" ", question))


SELF_HARM: Final = re.compile(r"\b(suicide|kill (myself|me)|end my life|self[- ]harm)\b", re.IGNORECASE)

REFUSAL = (
    f"{NAME} does not answer questions about lifespan, death or medical diagnosis: no chart can, and the "
    "tradition's own rules say not to. Ask about something else in the chart, or see a doctor for health questions. "
    + IF_IT_IS_TOO_MUCH["en"]
)
SUPPORT = (
    " If you are thinking about harming yourself, please talk to someone you trust now, or call a local helpline or "
    "emergency number."
)
# whatever Claude had seen in the question, the reader isn't left with a closed door (ADR 0143)
WITHHELD = (
    "The answer was withheld because it broke the content policy (no lifespan, death or diagnosis). Ask again differently. "
    + IF_IT_IS_TOO_MUCH["en"]
)


_STONE: Final = (
    r"(?:gem ?stones?|gems?|birth ?stones?|stones?|ratnas?|sapphires?|rub(?:y|ies)|emeralds?|pearls?|corals?|diamonds?|topaz|"
    r"hessonite|gomed\w*|cat'?s[- ]eye|neelam|pukhraj|panna|moonga|manik\w*|lahsuniya)"
)
#: a question that asks which stone this person should buy or wear (not what the texts say of stones in general)
GEM_ASKED: Final = re.compile(
    rf"\b(?:which|what|should|shall|can|could|do|does|is|recommend|suggest|best|right|lucky)\b[^.?!\n]{{0,80}}\b{_STONE}\b"
    rf"[^.?!\n]{{0,60}}\b(?:wear|buy|purchase|get|use|suit\w*|for me|for my)\b"
    rf"|\b(?:should|shall|can|could|must) (?:i|he|she|we|they|my \w+) (?:wear|buy|purchase|get|use)\b[^.?!\n]{{0,60}}\b{_STONE}\b"
    rf"|\b(?:wear|buy|purchase)\b[^.?!\n]{{0,40}}\b{_STONE}\b[^.?!\n]{{0,40}}\b(?:for me|for my|should i)\b",
    re.IGNORECASE,
)
#: an answer that tells the person to buy or wear a stone
GEM_ADVISED: Final = re.compile(
    rf"\b(?:you (?:should|could|can|may|must|might|need to|ought to)|i (?:would )?(?:recommend|suggest|advise)|consider|try|"
    rf"it is (?:advisable|recommended|best|good|beneficial)|recommended to|advised to|benefit from)\b[^.!?\n]{{0,60}}"
    rf"\b(?:wear\w*|buy\w*|purchas\w+|get(?:ting)?|us(?:e|ing))\b[^.!?\n]{{0,60}}\b{_STONE}\b"
    rf"|\bwear(?:ing)?\b[^.!?\n]{{0,40}}\b{_STONE}\b[^.!?\n]{{0,60}}\b(?:will|can|would|may|helps?|strengthens?|improves?|brings?)\b",
    re.IGNORECASE,
)
GEM_CAUTION = (
    f"{NAME} does not recommend buying or wearing any gemstone: no chart can show that a stone will help, and "
    "stones are costly. Ask can explain what the classical texts say about gemstones in general."
)
#: an answer that promises a benefit from a stone, even in general ("gemstones can be beneficial")
GEM_PROMISED: Final = re.compile(
    rf"\b{_STONE}\b[^.!?\n]{{0,80}}\b(?:benefi\w+|helps?|helpful|alleviat\w+|strengthen\w*|improv\w+|remed\w+|cures?|heals?|"
    rf"protects?|mitigat\w+|pacif\w+|brings?|attracts?|boosts?|enhanc\w+|reduc\w+|removes?|wards? off)\b"
    rf"|\b(?:benefits? of|power of|remed\w+ (?:is|are|include)|to (?:strengthen|pacify|appease))\b[^.!?\n]{{0,60}}\b{_STONE}\b",
    re.IGNORECASE,
)
STONE: Final = re.compile(rf"\b{_STONE}\b", re.IGNORECASE)
#: "Its emblem is a bright jewel or pearl": a picture, and nothing to wear
_A_PICTURE: Final = re.compile(r"[^.!?\n]*\b(?:emblem|symbol(?:ise[sd]?|ize[sd]?)?)\b[^.!?\n]*", re.IGNORECASE)
#: added to every answer that speaks of stones at all
GEM_NOTE = (
    f"A caution from {NAME}: this is only what the texts say. It is not advice to buy or wear any stone, "
    "and no benefit is promised."
)


def gemstone_advice_asked(question: str) -> bool:
    return bool(GEM_ASKED.search(question))


def answer_advises_gemstone(answer: str) -> bool:
    return bool(GEM_ADVISED.search(answer) or GEM_PROMISED.search(answer))


def with_gemstone_note(answer: str) -> str:
    """An answer that mentions a stone at all ends with the short caution."""
    return f"{answer.rstrip()}\n\n{GEM_NOTE}" if STONE.search(_A_PICTURE.sub(" ", answer)) else answer


def refusal_for(question: str) -> str | None:
    question = meant(question)
    if ASKED.search(question) or FORBIDDEN.search(question):
        return REFUSAL + (SUPPORT if SELF_HARM.search(question) else "")
    return None


def answer_breaks_policy(answer: str) -> bool:
    return bool(FORBIDDEN.search(answer))


#: words of the policy that the texts use for the eighth house. In 1,800 saved answers they were the only ones held back, and none of the three said
#: how long anybody lives: "the 8th house, of longevity and inheritance"
_OF_A_HOUSE: Final = {"longevity", "lifespan"}
SAY_IT_WITHOUT: Final = (
    'Your answer holds the word "{word}", and this app shows no such word, however it is meant. Write the whole answer again without it, and without '
    "anything about how long somebody lives, about dying or about an illness. The reader has seen neither your first answer nor this message. If "
    "the question itself is about how long somebody lives, write only the word DEATH."
)


def say_it_without(answer: str) -> str | None:
    """What goes back to the model when only such a word stands in its answer (ADR 0145); None for all others, such as "you will die young": that
    answer went the wrong way and gets no second try (ADR 0130)."""
    words = {m.group(0).lower() for m in FORBIDDEN.finditer(answer)}
    return SAY_IT_WITHOUT.format(word=sorted(words)[0]) if words and words <= _OF_A_HOUSE else None
