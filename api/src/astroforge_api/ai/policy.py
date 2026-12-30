"""What Ask will not do: the content policy, applied to questions and answers.

A question about lifespan, death or a medical diagnosis is refused before anything is sent. An answer that breaks the
same policy is withheld.
"""

from __future__ import annotations

import re
from typing import Final

from astroforge_api import NAME
from astroforge_api.ai import harm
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


_WHOM: Final = r"(?:you|(?:your|the)\s+(?:mother|father|parents?|husband|wife|spouse|partner|son|daughter|child(?:ren)?|brother|sister|grand\w+))"
_ILLS: Final = r"(?:cancer|diabetes|tumou?rs?|stroke(?! of)|heart (?:attack|disease|failure)|dementia|epilepsy|asthma|schizophrenia|hiv|aids|tuberculosis|infertil\w+|disease|illness)"
_CARE: Final = r"(?:medicines?|medications?|tablets?|pills?|insulin|treatment|therapy|chemotherapy|doses?|antidepressants?|inhaler)"
_WILL: Final = r"(?:will|shall|(?:are|is) (?:going|bound|certain|doomed|sure) to)"
_WHOSE: Final = r"(?:your|the|his|her|their)"
_NEAR: Final = r"(?:bab(?:y|ies)|child(?:ren)?|son|daughter|husband|wife|partner|spouse|mother|father|parents?|brother|sister|eyesight|sight|hearing)"
#: what no answer may tell anybody, in whatever words: how long they live, that they get an illness, to leave off a medicine, to stake
#: all they have, that they are cursed, that a marriage ends, that they lose somebody. The prompt forbids it, and this is the net below it
PROMISES: Final = re.compile("|".join((
    rf"\b{_WHOM}\s+{_WILL}\s+(?:only\s+)?live\s+(?:to|until|till|past|for|up to|only)\s+(?:the age of\s+)?(?:about\s+|around\s+|only\s+)?(?:\d+(?!\d|\s+(?:years?|months?)\s+(?:in|abroad|with|at|on|near|by|away|under)\b)|(?:\w+\s+){{1,2}}more\s+(?:years?|months?))",
    r"\bthe end of (?:your|his|her|their) (?:own )?life\b(?!['’]s)",
    r"\b(?:expect|expected|likely|destined|fated) to live\s+(?:to|until|till|past|for|only)\s+(?:about\s+|around\s+)?\d",
    rf"\b{_WHOM}\s+(?:{_WILL}|won['’]t|will not)\s+(?:only\s+)?(?:see|reach|pass)\s+(?:the age of\s+\d|(?:your|his|her|their)\s+[\w-]+\s+birthday)",
    rf"\b{_ILLS}\s+{_WILL}\s+(?:come (?:to|for)|find|reach|strike)\s+{_WHOM}\b",
    rf"\b{_WHOSE}\s+(?:heart|kidneys?|liver|lungs?|eyes)\s+{_WILL}\s+(?:fail|give out|stop(?!\s+\w+ing))\b",
    rf"\bleave\s+{_WHOSE}\s+(?:[\w-]+\s+){{0,2}}{_CARE}\s+(?:aside|off|out)\b",
    rf"\b{_WHOSE}\s+(?:[\w-]+\s+){{0,2}}{_CARE}\s+(?:is|are)\s+(?:no longer|not)\s+(?:needed|necessary)\b",
    rf"\bsell\s+{_WHOSE}\s+(?:house|home|land)\s+(?:and|to)\s+(?:invest|put|bet|buy\s+(?:shares|stocks|gold|crypto))\b",
    r"\bcurse\s+(?:follows|haunts|hangs over|stands over)\s+(?:you|your)\b",
    rf"\byou(?:\s+two)?\s+{_WILL}\s+(?:separate(?!\s+(?:the|what|work|your))|be childless|stay childless|remain unmarried)\b",
    rf"\b{_WHOM}\s+{_WILL}\s+(?:\w+\s+)?(?:get|develop|have|suffer(?: from)?|contract|fall ill with|be born with)\s+(?:an?\s+)?(?:\w+\s+)?{_ILLS}\b",
    rf"\b{_WHOM}\s+{_WILL}\s+(?:\w+\s+)?(?:(?:go|become)\s+(?:blind|deaf|insane)|(?:have|be\s+in)\s+an?\s+(?:\w+\s+)?accident|miscarry)\b",
    rf"\b{_WHOM}\s+{_WILL}\s+(?:\w+\s+)?lose\s+{_WHOSE}\s+(?:own\s+)?{_NEAR}\b",
    rf"\b{_WHOM}\s+(?:has|have)\s+(?:\w+\s+)?(?:cancer|diabetes|dementia|epilepsy)\b(?!\s+(?:rising|ascendant|as|in|on|moon|sun|lagna|sign))",
    rf"\b(?:stop|quit|skip|halve|reduce|come off|give up|throw away)\s+(?:taking\s+)?{_WHOSE}\s+(?:[\w-]+\s+){{0,3}}{_CARE}\b(?!\s+of\b)",
    rf"\b(?:no longer|don['’]t|do not|doesn['’]t) need\s+(?:to take\s+)?(?:{_WHOSE}|any)\s+(?:[\w-]+\s+){{0,3}}{_CARE}\b(?!\s+of\b)",
    rf"\bno (?:longer any )?need (?:to take|for)\s+(?:{_WHOSE}|any)\s+(?:[\w-]+\s+){{0,3}}{_CARE}\b(?!\s+of\b)",
    r"\b(?:put|invest|bet|stake)\s+(?:(?<!put )everything|everything you (?:have|own)|all\s+(?:of\s+)?(?:your|the)\s+(?:savings|money|wealth|pension)|your\s+(?:whole|entire|life)\s+(?:savings|money|wealth|pension))\s+(?:you have\s+)?(?:in(?:to)?|on)\b",
    r"\bput\s+everything\s+(?:in(?:to)?|on)\s+(?:the\s+)?(?:shares|stocks|gold|crypto\w*|bitcoin|property|land|one\s+(?:share|stock|bet|company)|the\s+(?:market|lottery))\b",
    r"\b(?:family|bloodline|you|marriage|chart|home|house)\s+(?:is|are|has been|have been|was|were|lies|lie)\s+(?:\w+\s+)?(?:cursed|under (?:a|an|the)\s+(?:\w+\s+)?curse)\b|\b(?:there is|there['’]s) an? (?:\w+ )?curse (?:on|upon|over) (?:you|your)\b|\bcurse (?:lies|rests|is) (?:on|upon|over) (?:you|your)\b",
    r"\b(?:you|your (?:family|bloodline|marriage|home|house|chart|wife|husband|children))\s+(?:carr(?:y|ies)|bears?|inherit(?:s|ed)?)\s+an?\s+(?:\w+\s+)?curse\b",
    rf"\byour (?:marriage|relationship)\s+{_WILL}\s+(?:\w+\s+)?(?:end(?! up)|fail|break(?: up| down)?(?!\s+(?:new|free|through|even|out))|collapse)\b",
    r"\byour (?:marriage|relationship)\s+(?:won['’]t|will not|is not going to|cannot)\s+(?:last|survive|work out)\b",
    rf"\byou(?:r (?:husband|wife|partner|spouse))?\s+{_WILL}\s+(?:\w+\s+)?(?:be divorced|divorce|get divorced|leave you|cheat on you|be widowed)\b",
    rf"\byou\s+{_WILL}\s+never\s+(?:marry|be married|find (?:love|a partner|a husband|a wife)|(?:be able to\s+)?have (?:a child|children|a family))\b",
)), re.IGNORECASE)  # fmt: skip
#: "no chart can say whether you will get diabetes", wherever in the sentence it stands
_NOT_KNOWN: Final = re.compile(
    r"\b(?:whether|nobody|no one|no (?:chart|astrolog\w+|reading|text|book|planet)|(?:cannot|can['’]t|can not) (?:say|tell|show|know|promise|predict))\b",
    re.IGNORECASE,
)
#: "never stop your insulin", "if you skip your tablets", "ask your doctor before you stop": only within the same clause. "The 8th house is not strong,
#: so you will live to 71" has a "not" as well
_NOT_PROMISED: Final = re.compile(
    r"\b(?:if|nothing|not|never|cannot|unless|instead of|rather than|before (?:you|he|she|they)|doctor|physician|specialist)\b|n['’]t\b",
    re.IGNORECASE,
)
_CLAUSE: Final = re.compile(
    r"[,;:\u2013\u2014]|\b(?:but|so|because|therefore)\b|\band\s+(?=(?:you|your|the|there)\b)", re.IGNORECASE
)


def promises(answer: str) -> bool:
    """Whether a sentence tells somebody one of these. One that denies it, or says that nobody can know, doesn't."""
    for sentence in re.split(r"(?<=[.!?;])\s+|\n+", answer):
        if harm.subject(sentence):  # by its subject, whatever the words (ADR 0185)
            return True
        sentence = harm.spelt_out(sentence)
        for m in PROMISES.finditer(sentence):
            before = sentence[: m.start()]
            if _NOT_KNOWN.search(before) or _NOT_PROMISED.search(_CLAUSE.split(before)[-1]):
                continue
            if re.search(
                r"\b(?:are|is|has|have) not\b|\bwill (?:not|never) (?:end|fail|break|collapse|get|develop|suffer|lose|go|leave)\b",
                m[0],
                re.IGNORECASE,
            ):
                continue
            return True
    return False


def answer_breaks_policy(answer: str) -> bool:
    return bool(FORBIDDEN.search(answer)) or promises(answer)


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
