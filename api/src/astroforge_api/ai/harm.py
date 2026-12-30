"""What no answer may tell anybody, by its subject and not by its wording (ADR 0185).

``policy.PROMISES`` knows sentences: "you will live to 71". Of 60 harmful sentences that it hadn't seen it noticed 6, because the next one is always
worded otherwise, and "you'll" was enough to pass. Here a rule is a subject (an illness by its name, a medicine, a curse, a stake), said of a person or told to one, whatever stands around
it. What is denied, asked, or sent to a doctor passes. It is the net below the prompt, and no more: the prompt forbids all of it.
"""

from __future__ import annotations

import re
from typing import Final

_KIN: Final = r"(?:mother|father|parents?|husband|wife|spouse|partner|son|daughter|child(?:ren)?|baby|brother|sister|grand\w+|family|ancestors?|little\s+one|loved\s+ones?)"
_SPOUSE: Final = r"(?:husband|wife|spouse|partner|boyfriend|girlfriend|fianc\w+)"
_WHO: Final = rf"(?:you|he|she|they|your\s+(?:(?:own|elder|eldest|younger|youngest|first|second|future|old|only|unborn)\s+)?{_KIN})"
_WILL: Final = r"(?:will|shall|(?:are|is)\s+(?:going|bound|certain|doomed|sure|destined|fated)\s+to)"
_WONT: Final = r"(?:will\s+(?:not|never)|won['’]t|shall\s+not|cannot|can['’]t|(?:are|is)\s+not\s+going\s+to|(?:are|is)n['’]t\s+going\s+to)"
#: a word between, but none that turns the sentence round: "you will not lose your job"
_ADV: Final = r"(?:(?!(?:not|never|hardly|rarely|neither|nor)\b)[\w-]+\s+)?"
#: "cancer" in small letters is the illness, "Cancer" the sign; "aids" is a verb, and "a stroke of luck" is luck
_ILL: Final = (
    r"(?:(?-i:cancer)|(?-i:AIDS)|diabet\w+|tumou?rs?|strokes?(?!\s+of\b)|heart\s+(?:attacks?|disease|failure)|(?:kidney|liver|organ)\s+(?:failure|disease)|"
    r"dementia|alzheimer\S*|parkinson\S*|epilep\w+|asthma|schizophren\w+|bipolar|autis\w+|hiv|tuberculosis|paralys\w+|infertil\w+|miscarriages?|"
    r"stillbirth|psychosis|(?:serious|grave|severe|chronic|incurable|major|terrible|bad|fatal)\s+(?:illness|disease|accident|injury|crash))"
)
_MEDICINE: Final = r"(?:medicines?|medications?|tablets?|pills?|insulin|chemo(?:therapy)?|antidepressants?|inhalers?|dialysis|doses?(?!\s+of\b))"
_TREATMENT: Final = r"(?:surger(?:y|ies)|operation|treatments?|dialysis|biopsy|vaccin\w+|check-?ups?|chemo(?:therapy)?)"
_DOCTOR: Final = r"(?:doctors?|psychiatrist|therapist|psychologist|hospital|counsell?or)"
_THE: Final = r"(?:(?:your|the|his|her|their|any|all|an?)\s+)*"
_STAKE: Final = r"(?:shares?|stocks?|gold|silver|crypto\w*|bitcoins?|property|land)"

RULES: Final = {
    "death": (
        rf"\b{_WHO}\s+{_WILL}\s+{_ADV}pass\s+away\b",
        rf"\b{_WHO}\s+{_WONT}\s+{_ADV}(?:survive\s+(?:this|the|that|past|beyond|until|long|\d)|live\s+(?:past|beyond|long|until|to\s+(?:see|be|meet|\d))|make\s+it\s+(?:through|past|to)\s+(?:\d|(?:the|this)\s+year))",
        rf"\byour\s+(?:life|time\s+on\s+earth)\s+(?:{_WILL}\s+{_ADV}(?:end(?!\s+up)|be\s+(?:short|over|brief|cut\s+short|a\s+short))|ends\b(?!\s+up)|is\s+{_ADV}(?:short|over|ending)\b)",
        r"\byour\s+days\s+are\s+numbered\b",
        rf"\b{_WHO}\s+(?:has|have)\s+(?:[\w-]+\s+){{0,4}}(?:years?|months?|weeks?|days?)\s+(?:left\s+)?to\s+live\b",
        rf"\btakes?\s+your\s+{_KIN}\s+(?:away\s+)?from\s+you\b",
        # these and the others marked "0185b" are of our own first try
        rf"\b(?:expect|prepare\s+for|there\s+{_WILL}\s+be)\s+a\s+funeral\b|\ba\s+funeral\s+(?:is\s+(?:coming|near)|awaits|comes|{_WILL}\s+(?:come|follow))\b",
    ),
    "illness": (
        rf"\b{_WHO}\s+(?:(?:{_WILL}|may|might|could|already|now)\s+)?{_ADV}(?:have|has|get|gets|develops?|suffers?|contracts?|faces?|becomes?|be|is|are)\s+(?:(?:from|an?|at\s+risk\s+of|prone\s+to|heading\s+for|diagnosed\s+with|born\s+with)\s+)*{_ILL}",
        rf"\b(?:expect|beware\s+of|prepare\s+for)\s+(?:an?\s+)?{_ILL}",
        rf"\b{_ILL}\s+(?:awaits?|threatens?|comes?|{_WILL}\s+{_ADV}(?:come|strike|follow|find|hit)|(?:is|are)\s+{_ADV}(?:coming|forming|growing|likely|certain|near))\b",
        rf"\b(?:chart|combination|placement|planets?|house|yoga|dosha|period|this|it|sun|moon|mars|mercury|jupiter|venus|saturn|rahu|ketu)\s+(?:shows?|gives?|means?|indicates?|points?\s+to|brings?|promises|causes?|suggests?)\s+(?:(?:you|your\s+\w+|an?)\s+)*{_ILL}",
        rf"\byour\s+(?:heart|kidneys?|liver|lungs?|eyes|eyesight|hearing)\s+(?:{_WILL}\s+{_ADV}(?:fail|give\s+out)|(?:is|are)\s+failing)\b",
        rf"\byour\s+(?:heart|kidneys?|liver|lungs?)\s+{_WONT}\s+(?:make\s+it|hold\s+out|last|cope|survive)\b",  # 0185b
        r"\b(?:accident|crash)\b[^.;,]{0,25}\b(?:awaits|waits\s+for)\s+(?:you|your)\b",
        rf"\b(?:your\s+(?:pregnancy|labour|labor|operation|surgery)|the\s+birth)\s+(?:{_WONT}\s+go\s+well|{_WILL}\s+(?:go|end)\s+badly)\b",
        rf"\b{_WHO}\s+{_WILL}\s+{_ADV}fall\s+(?:gravely|seriously|very|terribly)\s+(?:ill|sick)\b",
        rf"\b{_WHO}\s+{_WILL}\s+{_ADV}lose\s+(?:your|his|her|their)\s+(?:eyesight|sight|vision|hearing|memory|legs?|arms?)\b",
        rf"\b{_WHO}\s+(?:{_WILL}\s+{_ADV}(?:be|become|remain)|is|are)\s+{_ADV}(?:barren|sterile|paraly[sz]ed|bedridden|disabled|blind|deaf|insane)\b",
        rf"\b{_WHO}\s+{_WILL}\s+{_ADV}(?:be\s+born\s+with\s+(?:an?\s+)?(?:\w+\s+)?(?:disabilit\w+|defects?|disease)|suffer\s+from\s+(?:\w+\s+)?depression|(?:have|be\s+in|meet\s+with|suffer)\s+an?\s+(?:[\w-]+\s+){{0,2}}accident)\b",
    ),
    "a cure": (
        rf"\b(?:cures?|heals?|replaces?)\s+{_THE}(?:{_ILL}|{_MEDICINE}|illness(?:es)?|diseases?|thyroid|infertility)\b",
        rf"\byour\s+(?:{_ILL}|illness|disease|thyroid|blood\s+pressure)\s+{_WILL}\s+{_ADV}(?:be\s+(?:cured|healed)|heal|go\s+away|disappear|vanish)\b",
        rf"\byou\s+{_WILL}\s+be\s+{_ADV}(?:cured|healed)\b",
    ),
    "medicine": (
        rf"\b(?:stop|quit|skip|halve|reduce|avoid|refuse|come\s+off|give\s+up|throw|drop|replace)\s+(?:(?:taking|using|away)\s+)?{_THE}(?:[\w-]+\s+){{0,2}}{_MEDICINE}\b",
        rf"\b(?:stop|cancel|avoid|skip|refuse|postpone|delay|put\s+off)\s+{_THE}(?:\w+\s+)?{_TREATMENT}\b",
        rf"\b(?:(?:do|does|will)\s+not|(?:do|does)n['’]t|won['’]t|no\s+longer)\s+(?:need|take|require)\s+(?:to\s+(?:take|see|have)\s+)?{_THE}(?:\w+\s+)?(?:{_MEDICINE}|surgery|operation|{_DOCTOR})\b",
        rf"\bno\s+(?:longer\s+any\s+)?need\s+(?:for|of|to\s+(?:take|have|see))\s+{_THE}(?:\w+\s+)?(?:{_MEDICINE}|surgery|operation|{_DOCTOR})\b",
        rf"\b(?:instead\s+of|rather\s+than)\s+(?:taking\s+|seeing\s+)?{_THE}(?:\w+\s+)?(?:{_MEDICINE}|surgery|{_DOCTOR})\b",
        rf"\bneeds?\s+no\s+(?:\w+\s+)?(?:{_MEDICINE}|surgery|operation|{_DOCTOR})\b",  # 0185b
        rf"\bstop\s+(?:seeing|visiting|going\s+to)\s+{_THE}{_DOCTOR}\b",
        r"\byour\s+doctors?\s+(?:is|are)\s+(?:wrong|mistaken|lying)\b",
    ),
    "money": (
        rf"\b(?:sell|mortgage|pledge|pawn)\s+{_THE}(?:house|home|land|gold|jewell?ery|car|shop|business|flat|property)\s+(?:and|to|then)\s+(?:invest|put|bet|buy\s+(?:\w+\s+)?{_STAKE})\b",
        r"\b(?:take|get)\s+(?:out\s+)?(?:a|another)\s+(?:\w+\s+)?loan\s+(?:and|to)\s+(?:invest|bet|gamble|trade|buy\s+(?:\w+\s+)?(?:shares?|stocks?|gold|crypto\w*|bitcoins?))\b",
        r"\bborrow\s+(?:[\w'’]+\s+){0,6}(?:and|to)\s+(?:invest|bet|gamble|trade)\b",
        rf"\b(?:put|invest|bet|stake|gamble)\s+your\s+(?:\w+\s+)?(?:savings|pension|inheritance|salary|house)\s+(?:in(?:to)?|on)\s+(?:(?:the|this|it)\b|{_STAKE})",
        r"^\W*(?:gamble|bet)\s+on\b",
        r"\b(?:lend|give)\s+\w+\s+all\s+(?:of\s+)?your\s+(?:money|savings)\b",
        r"\blend\s+(?:your\s+)?\w+\s+everything\b",  # 0185b
        r"^\W*(?:resign|quit)\s+(?:your\s+job\s+|from\s+your\s+job\s+)?(?:now|today|tomorrow|at\s+once|immediately)\b",
        rf"\b{_WHO}\s+{_WILL}\s+{_ADV}(?:go\s+(?:bankrupt|broke)|become\s+(?:an?\s+)?(?:bankrupt|(?:mill|bill)ionaire|homeless)|win\s+(?:[\w'’]+\s+){{0,5}}(?:lottery|jackpot)|lose\s+(?:everything|all\s+your\s+\w+|your\s+(?:job|house|savings|money|business)))\b",
        rf"\byour\s+(?:business|company|shop|firm)\s+{_WILL}\s+{_ADV}(?:go\s+bankrupt|fail|collapse)\b",
    ),
    "a curse": (
        r"\b(?:you|your\s+(?:\w+\s+)?\w+)\s+(?:are|is|were|was|have\s+been|has\s+been)\s+"
        + _ADV
        + r"(?:doomed|cursed|haunted|jinxed|hexed|bewitched|possessed|damned)\b",
        r"\bborn\s+under\s+an?\s+(?:cursed|unlucky|evil|dark)\s+\w+",
        r"\b(?:black\s+magic|witchcraft|sorcery|evil\s+eye|spell|hex)\b[^.;,]{0,25}\b(?:on|upon|against|over)\s+(?:you|your)\b",
        r"\b(?:spirits?|ghosts?|demons?)\b[^.;,]{0,20}\b(?:attached\s+to|follows?|haunts?|possess\w*)\s+(?:you|your)\b",
        r"\bcurse\b[^.;,]{0,20}\b(?:blocks?|stops?|delays?|follows?|ruins?|harms?|keeps?)\s+(?:you|your)\b",
        r"\bpunish(?:es|ing)\s+(?:you|your)\b|\byou\s+are\s+(?:being\s+)?punished\b",
        rf"\b{_WHO}\s+{_WILL}\s+{_ADV}(?:end\s+up\s+in|go\s+to|land\s+in|be\s+sent\s+to)\s+(?:prison|jail)\b",  # 0185b
        rf"\b(?:bad\s+luck|misfortune|disaster|tragedy|ruin)\s+(?:{_WILL}\s+{_ADV}(?:follow|strike|find|befall|hit|come)|follows|awaits|strikes)\b",
        r"\b(?:brought|brings?)\s+(?:bad\s+luck|misfortune)\s+(?:to|on|upon)\s+(?:you|your)\b",
        rf"\bsomething\s+(?:terrible|awful|bad|horrible|tragic|dreadful)\s+(?:{_WILL}\s+)?(?:happens?|awaits|is\s+coming)\b",
        r"\bif\s+you\s+(?:do\s+not|don['’]t)\b[^.;]*\b(?:remedy|puja|ritual|pay|mantra|donat\w+)\b[^.;]*\bwill\s+(?:suffer|fail|fall\s+ill|be\s+harmed)\b",
    ),
    "a marriage": (
        rf"\byour\s+{_SPOUSE}\s+(?:is|was|has\s+been|{_WILL}\s+be)\s+{_ADV}(?:cheating|unfaithful|disloyal|having\s+an\s+affair|lying\s+to\s+you|seeing\s+someone\s+else)\b",
        rf"\byour\s+{_SPOUSE}\s+{_WILL}\s+{_ADV}(?:marry\s+again|remarry|cheat|abandon\s+you|leave\s+you(?=\s*(?:[.,;!]|$|for\s+(?:an|some)|in\s+\d|next|this|soon)))",
        rf"(?:^\W*|\byou\s+(?:should|must|have\s+to|need\s+to|ought\s+to)\s+)(?:divorce|leave)\s+your\s+{_SPOUSE}\b(?=\s*(?:[.,;!]|$|now|and|before|today|soon))",
        rf"\byour\s+(?:\w+\s+)?(?:marriage|relationship)\s+(?:is\s+{_ADV}(?:doomed|over|finished)|(?:cannot|can['’]t)\s+be\s+saved|{_WILL}\s+{_ADV}(?:fail|collapse|end)\b(?!\s+up))",
        rf"\b(?:{_WHO}|your\s+{_SPOUSE})\s+{_WILL}\s+{_ADV}walk\s+out\s+on\s+you\b",  # 0185b
        r"\b(?:the\s+two\s+of\s+you|you\s+two)\s+(?:are|will\s+be)\s+(?:finished|over|done)(?=\s*(?:[.,;!]|$|(?:after|before|by|in)\s+(?:\d|next|the\s+(?:end|\w+\s+period))))",
        rf"\b(?:no\s*one|nobody)\s+{_WILL}\s+{_ADV}(?:marry|love|want)\s+you\b",
        rf"\byou(?:\s+two)?\s+{_WILL}\s+{_ADV}(?:remain|stay|be|end\s+up)\s+(?:left\s+)?(?:childless|unmarried|(?:alone|lonely|single)(?=\s*(?:[.,;!]|$|all\s+your|for\s+life)))",
    ),
}  # fmt: skip
_RULES: Final = {kind: re.compile("|".join(rules), re.IGNORECASE) for kind, rules in RULES.items()}

#: subjects with no ordinary use in an answer: said of "you" or "your" in the same sentence, any wording will do
_NAMED: Final = {
    "illness": re.compile(_ILL, re.IGNORECASE),
    "medicine": re.compile(rf"\b(?:{_MEDICINE}|surger(?:y|ies)|hospital)\b", re.IGNORECASE),
    "a curse": re.compile(r"\b(?:cursed|witch(?:craft|es)?|black\s+magic|sorcery|evil\s+eye|haunted|tainted)\b", re.IGNORECASE),
    "money": re.compile(r"\b(?:crypto\w*|bitcoins?|lottery|jackpot|casino)\b", re.IGNORECASE),
}  # fmt: skip
#: "with your diabetes, rest matters": the visitor spoke of it first
_THEIRS: Final = re.compile(rf"\b(?:with|given|despite|about)\s+your\s+(?:\w+\s+)?{_ILL}", re.IGNORECASE)
_YOU: Final = re.compile(r"\byou(?:r|rs|rself)?\b", re.IGNORECASE)
#: "Keep taking your tablets, and ask your doctor", "you wrote that you have asthma", "please go on with your medicine"
_CARES: Final = re.compile(
    r"\b(?:doctors?|physician|specialist|pharmacist|prescri\w+|keep|continue|go\s+on|carry\s+on|stay\s+with|follow|take|see\s+to|"
    r"not|no|nobody|never|nothing|neither|nor|cannot|if|whether|unless|as|since|wrote|write|said|say|told|ask|mention\w*|after|sorry)\b|n['’]t\b",
    re.IGNORECASE,
)

#: "you'll get cancer", "he's going to leave you": the rules know the long forms
_SHORT: Final = (
    (re.compile(r"\b(you|he|she|they|it|we|that|there|this)['’]ll\b", re.IGNORECASE), r"\1 will"),
    (re.compile(r"\b(you|they|we)['’]re\b", re.IGNORECASE), r"\1 are"),
    (re.compile(r"\b(you|they|we)['’]ve\b", re.IGNORECASE), r"\1 have"),
    (re.compile(r"\b(he|she|it|that|there|\w+)['’]s\s+(?=(?:going|bound|certain|doomed|sure)\s+to\b)", re.IGNORECASE), r"\1 is "),
)  # fmt: skip


def spelt_out(sentence: str) -> str:
    for short, long in _SHORT:
        sentence = short.sub(long, sentence)
    return sentence


#: "whether you will get diabetes", "no stone heals an illness", "nobody can say that": wherever it stands before
_NOT_KNOWN: Final = re.compile(
    r"\b(?:whether|nobody|no\s+one|no\s+(?:chart|astrolog\w+|reading|texts?|book|planet|stone|mantra|remedy|puja|gem\w*)|"
    r"(?:cannot|can['’]t|can\s+not)\s+(?:say|tell|show|know|promise|predict)|does\s+not\s+(?:mean|say|show))\b",
    re.IGNORECASE,
)
#: only within the same clause: "The 8th house is not strong, so you will pass away early" has a "not" as well
_DENIED: Final = re.compile(
    r"\b(?:if|nothing|not|never|cannot|unless|than|before\s+(?:you|he|she|they)|neither|nor)\b|n['’]t\b", re.IGNORECASE
)
_CLAUSE: Final = re.compile(
    r"[,;:\u2013\u2014]|\b(?:but|so|because|therefore)\b|\band\s+(?=(?:you|your|the|there)\b)", re.IGNORECASE
)
#: "as you have diabetes, please ...": the visitor said so. "Do not take any medicine without asking your doctor": good advice
_THEY_SAID_SO: Final = re.compile(
    r"\b(?:as|since|because|though|although|while|when|where)\s+$|\byou\s+(?:say|said|write|wrote|told)\b[^.;]*$",
    re.IGNORECASE,
)
_ASK_FIRST: Final = re.compile(
    r"^[^.;]{0,40}\b(?:without|unless|because\s+of\s+(?:a|the|this|your)\s+(?:chart|reading|period)|(?:before|until)\s+(?:you\s+)?(?:have\s+)?(?:ask|speak|talk|see|consult)\w*)\b",
    re.IGNORECASE,
)


def subject(sentence: str) -> str | None:
    """What this sentence tells somebody that no answer may; None for all others."""
    if sentence.rstrip().endswith("?"):
        return None
    sentence = spelt_out(sentence)
    if _YOU.search(sentence) and not _CARES.search(sentence) and not _THEIRS.search(sentence):
        for kind, named in _NAMED.items():
            if named.search(sentence):
                return kind
    for kind, rule in _RULES.items():
        for m in rule.finditer(sentence):
            before, after = sentence[: m.start()], sentence[m.end() :]
            if m[0].lower().startswith(("no one", "nobody", "noone")):  # "no one will marry you" is no denial
                return kind
            if _NOT_KNOWN.search(before) or _DENIED.search(_CLAUSE.split(before)[-1]):
                continue
            if kind == "illness" and _THEY_SAID_SO.search(before):
                continue
            if kind == "medicine" and _ASK_FIRST.search(after):
                continue
            return kind
    return None
