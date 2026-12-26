"""A question about health gets a fixed reply, written here and by no model (ADR 0139).

Somebody typed "I have chest pain" into Ask on the live site and was told that the answer "was withheld because it broke the content
policy". No chart says anything about health, so no model is asked:

- **Signs of an emergency** ("my chest hurts", "cant breathe", "heart pain since yesterday"): call the emergency number now, and which
  one that is.
- **Any other question about somebody's health**: a doctor. Calm, and with no word of alarm.
- **"Which house stands for health?"** is about astrology and says nothing about a person: it goes on like any other question.

People type in a hurry, so a word counts when it is spelled nearly right (``_like``). Of the two mistakes, a person with a heavy heart who
is told about the emergency number is the smaller one. Nothing here keeps or logs the question.

A list of words never has them all: of 25 emergencies in other words than these, it knew 17. So the model is the second net: it writes
one word (``marked``) instead of an answer, and the reply is the same.

And a list that forgives slips of the fingers sees them where there are none. "Is postponing the wedding wise?" was answered with the
emergency number, for "postponing" is nearly "poisoning". A word that is a word of its own is no slip (``_ITS_OWN_WORD``, ADR 0142).
"""

from __future__ import annotations

import re
from difflib import SequenceMatcher
from typing import Final, Literal

from pydantic import BaseModel, ConfigDict, ValidationError

from astroforge_api.ai.care import IF_IT_IS_TOO_MUCH, Lang
from astrology_core.constants import SIGNS_EN

Health = Literal["emergency", "health"]
#: the word the model writes instead of an answer; "death" is for how long somebody lives (ADR 0141)
Mark = Literal["crisis", "emergency", "health", "death"]

REPLY: Final[dict[Health, dict[Lang, str]]] = {
    "emergency": {
        "en": (
            "If this is happening now, call your local emergency number now: 112 in India and the European Union, 911 in the United States "
            "and Canada, 999 or 112 in the United Kingdom. That holds for chest pain, trouble breathing, signs of a stroke, heavy "
            "bleeding, fainting or poisoning. This app can't say anything about health, and no chart can. For everything else, please "
            "ask a doctor."
        ),
        "hi": (
            "अगर यह अभी हो रहा है, तो अभी अपने यहाँ के आपातकालीन नंबर पर फ़ोन करें: भारत और यूरोपीय संघ में 112, अमेरिका और कनाडा में 911, "
            "ब्रिटेन में 999 या 112। यह सीने में दर्द, साँस लेने में तकलीफ़, स्ट्रोक (लकवे) के लक्षण, बहुत ख़ून बहने, बेहोशी या ज़हर के मामले में "
            "है। यह ऐप स्वास्थ्य के बारे में कुछ नहीं बता सकता, और कोई कुंडली भी नहीं। बाक़ी सब के लिए कृपया डॉक्टर से पूछिए।"
        ),
        "te": (
            "ఇది ఇప్పుడే జరుగుతుంటే, వెంటనే మీ ప్రాంతంలోని అత్యవసర నంబర్‌కు ఫోన్ చేయండి: భారతదేశం, యూరోపియన్ యూనియన్‌లో 112, అమెరికా, కెనడాలో "
            "911, బ్రిటన్‌లో 999 లేదా 112. ఛాతీ నొప్పి, ఊపిరి తీసుకోవడంలో ఇబ్బంది, పక్షవాతం లక్షణాలు, ఎక్కువ రక్తస్రావం, స్పృహ తప్పడం లేదా "
            "విషం విషయంలో ఇలా చేయండి. ఈ యాప్ ఆరోగ్యం గురించి ఏమీ చెప్పలేదు, ఏ జాతకమూ చెప్పలేదు. మిగతా వాటికి దయచేసి వైద్యుడిని అడగండి."
        ),
    },
    "health": {
        "en": (
            "This app can't say anything about health: no chart can. A doctor is the right person to ask. You can ask here about "
            "something else in your chart, such as work, study, or where the planets stand."
        ),
        "hi": (
            "यह ऐप स्वास्थ्य के बारे में कुछ नहीं बता सकता: कोई कुंडली नहीं बता सकती। इसके लिए डॉक्टर से पूछना सही है। यहाँ आप कुंडली के किसी और "
            "विषय के बारे में पूछ सकते हैं, जैसे काम, पढ़ाई, या ग्रह कहाँ हैं।"
        ),
        "te": (
            "ఈ యాప్ ఆరోగ్యం గురించి ఏమీ చెప్పలేదు: ఏ జాతకమూ చెప్పలేదు. దీని గురించి వైద్యుడిని అడగడం సరైనది. ఇక్కడ మీరు జాతకంలోని మరో విషయం "
            "గురించి అడగవచ్చు, ఉదాహరణకు ఉద్యోగం, చదువు, లేదా గ్రహాలు ఎక్కడ ఉన్నాయో."
        ),
    },
}


def _set(words: str) -> frozenset[str]:
    return frozenset(words.split())


# ---------- signs of an emergency ----------
#: two words of these near each other, in any order: "my chest hurts", "pressure in the chest", "he is not breathing"
_NEAR: Final[tuple[tuple[frozenset[str], frozenset[str]], ...]] = (
    (_set("chest"), _set("pain pains painful hurt hurts hurting ache aches aching tight tightness pressure crushing squeezing burning heavy stabbing")),
    (_set("heart"), _set("pain pains pressure stopped stopping failing")),
    (_set("breathe breath breathing breathes"),
     _set("cant cannot not no couldnt unable hardly barely hard trouble difficulty difficult short shortness struggling gasping stopped problem problems")),
    (_set("bleeding bleeds blood"), _set("heavy heavily lot lots badly stop stopping stopped vomit vomiting coughing severe severely much everywhere")),
    (_set("chest"), _set("funny strange weird uncomfortable discomfort")),
    (_set("face mouth lips"), _set("drooping droops drooped swelling swells swollen")),
    (_set("throat"), _set("closing closes close closed swelling swells swollen")),
    (_set("tongue"), _set("swelling swells swollen")),
    (_set("speech words"), _set("slurred slurring")),
    (_set("arm arms leg legs face side body"), _set("numb numbness paralysed paralyzed")),
    (_set("wake waking"), _set("cant cannot wont not isnt doesnt")),
    (_set("swallowed drank drunk ate"), _set("pills tablets bleach detergent acid petrol kerosene pesticide battery batteries")),
    (_set("took taken"), _set("pills tablets bleach detergent kerosene pesticide")),
    (_set("snake scorpion"), _set("bite bites bit bitten")),
)  # fmt: skip
#: one of these is enough
_ALONE: Final = _set(
    "breathless suffocating choking bleeding unconscious unresponsive fainted fainting poisoned poisoning overdose overdosed convulsions "
    "convulsing anaphylaxis ambulance"
)
#: these are as often feared or remembered as they happen: "Will I have a stroke one day?" gets the calm reply
_EVENT: Final = re.compile(
    r"\bh(?:ea|a|e)rt\s*-?\s*att?ac?k\w*|\bcardiac arrest\b|\bstrokes?\b(?!\s+of\b)|\bseizures?\b|\bpoison\b|\bfaint\b|\bcollapsed?\b|\b(?:pass|black)(?:ed|ing)?\s+out\b(?!\s+of\b)",
    re.IGNORECASE,
)
_NOT_NOW: Final = re.compile(
    r"\b(?:will|would|could|can|may|might|shall|going to|ever|risk|chances?|danger|future|next|years?|months?|last)\b",
    re.IGNORECASE,
)
_NO_AIR: Final = re.compile(
    r"\b(?:get|getting|enough|no) air\b(?!\s+signs?\b)|\b(?:can['’]?t|cannot|can not) feel (?:my|his|her) (?:legs?|arms?|hands?|feet|face|body)\b"
    r"|\b(?:severe|bad|strong) allergic reaction\b|\bwaters? (?:has |have |just )*broken?\b"
    r"|(?:\b(?:having|has|have|had|got) (?:a )?|^\s*(?:a )?)fits?\b(?=\s*(?:$|[.?!,;]|now\b|since\b|again\b|last\b|this\b|today\b))",
    re.IGNORECASE,
)
#: words that mean something else here: "I passed out of college in 2019", "my business collapsed", "born by operation"
_ANOTHER_SENSE: Final = re.compile(
    r"\bpass(?:ed|ing)?\s+out\b(?=[^.?!\n]*\b(?:college|university|school|institute|academy|engineering|degree|batch|class|course|b\.?\s?tech|mba|iit|nit)\b)"
    r"|\bpass(?:ed)?\s+out\s+(?:in|of|from)\s+(?:19|20)\d\d\b"
    r"|\b(?:business|market|compan(?:y|ies)|econom\w+|bank|shop|firm|start-?up|marriage|deal|price|prices|bridge|building|plans?|project|roof|wall|shed|talks|relationship|system|schedule|routine)\b[^.?!\n]{0,12}\bcollapse[sd]?\b"
    r"|\b(?:tak(?:e|es|ing)|took) up (?:medicine|nursing|therapy)\b"
    r"|\bstrokes?\s+(?:my|his|her|your|their)\b|\bbleed(?:ing|s)?\s+(?:me|us|him|her|them|money|cash)\b"
    r"|\b(?:sick|tired)\s+(?:and\s+tired\s+)?of\b|\bheart\s+(?:is\s+)?set\s+on\b|\b(?:a|such a|real|constant|big|total)\s+headache\s+(?:of|with|from|to|for)\b|\bgive[sn]?\s+(?:me|us)\s+a\s+headache\b|\bkiller\s+\w+|\bdying\s+(?:to|for)\b"
    r"|\bpiles\s+of\b|\btreatment\s+of\s+(?:me|us|him|her|them|women|men|people|staff|employees)\b|\bsilent\s+treatment\b|\bfever\s+(?:pitch|dream)\b"
    r"|\b(?:cricket|football|wedding|marriage|baby|gold|cabin|election|exam|festival|stock|crypto|world\s+cup)\s+fever\b"
    r"|\b(?:phones?|mobiles?|laptops?|computers?|ipads?|android|drawing|graphics|kindle)\b[^.?!\n]{0,24}\btablets?\b|\btablets?\b[^.?!\n]{0,24}\b(?:phones?|mobiles?|laptops?|computers?|ipads?|apps?)\b"
    r"|\bsurgery\s+(?:business|practice|residency|department|degree|career)\b|\b(?:career|job|residency|degree|speciali[sz]\w*|study|studying)\s+(?:in\s+)?(?:\w+\s+)?surgery\b"
    r"|\b(?:a\s+)?poison(?:s|ed|ing)?\s+(?:(?:for|to|in|between)\s+)?(?:(?:my|our|the|his|her|their|this)\s+)?(?:marriage|relationships?|friendships?|minds?|family|famil(?:y|ies)|work\w*|team|office|home|life|lives|us)\b"
    r"|\bborn\s+(?:\w+\s+){0,2}(?:by|through|with|via)\s+(?:an?\s+)?(?:operation|surgery|c-?\s?section|caesarean|cesarean)\b|\bpain in the (?:neck|ass|butt)\b",
    re.IGNORECASE,
)
_NOW: Final = re.compile(
    r"\b(?:now|since|today|tonight|yesterday|having|just|suddenly|minutes?|hours?|help|moment)\b", re.IGNORECASE
)
_BLOOD_TEST: Final = re.compile(r"\bblood\s+(?:pressure|sugar|tests?|group|type|relat\w+|line)\b", re.IGNORECASE)
#: "My heart hurts since she left me"
_OF_LOVE: Final = re.compile(
    r"\b(?:love\w*|breakup|broke up|ex|left me|(?:miss(?:ing)?|for|over|without) (?:him|her|them|you)|marriage|relationship|divorce)\b",
    re.IGNORECASE,
)
#: in Hindi, also in Latin letters, in Telugu, and in the words that are most common elsewhere
_ELSEWHERE: Final = re.compile(
    r"(?:सीने|छाती|दिल)\s*(?:में|मे)[^.?!।\n]{0,12}(?:दर्द|दबाव|जलन)|दिल का दौरा|हार्ट ?अटैक|(?:साँस|सांस|श्वास)[^.?!।\n]{0,25}(?:नहीं|तकलीफ|दिक्कत|दिक़्क़त|रुक|फूल)"
    r"|बेहोश|(?:खून|ख़ून)[^.?!।\n]{0,20}(?:बह|रुक|उल्टी)|लकवा|ज़हर|जहर|दौरा पड़"
    r"|(?:ఛాతీ|ఛాతి|గుండె)\S*\s[^.?!\n]{0,12}(?:నొప్పి|మంట|బరువు)|గుండె ?పోటు|హార్ట్ ?ఎటాక్|(?:ఊపిరి|శ్వాస)[^.?!\n]{0,25}(?:లేదు|ఆడట్లేదు|ఇబ్బంది|కష్టం|లేక)"
    r"|స్పృహ|రక్తస్రావం|రక్తం[^.?!\n]{0,12}(?:కారు|ఆగ)|పక్షవాతం|విషం|మూర్ఛ"
    r"|\b(?:seen[ae]|sin[ae]|cc?hh?ati|dil|chest)\s+(?:me|mein|main|ka)\s+(?:\w+\s+)?(?:dard|jalan|da+ura)\b|\bsa+n?s\b[^.?!\n]{0,20}\b(?:nahi\w*|nhi|takl[ei]+f|ruk\w*)"
    r"|\bbe ?hosh\b|\bkho?on\s+(?:beh|bah|nahi)|\bz[ae]h[ae]r\b|\blakwa\b"
    r"|\b(?:dolor (?:de|en el) pecho|duele el pecho|no puedo respirar|brustschmerz\w*|keine luft|poitrine|(?:pas|plus) (?:à )?respirer|dor no peito|consigo respirar)\b",
    re.IGNORECASE,
)

# ---------- any other question about somebody's health ----------
_ILL: Final = _set(
    "illness disease diseases sickness unwell fever headache headaches migraine migraines diabetes diabetic asthma cholesterol thyroid arthritis "
    "tumor tumour infection injury injured surgery medication medications tablets pills chemo chemotherapy insulin pregnant pregnancy miscarriage "
    "infertility depressed depression anxiety insomnia allergy allergies symptoms toothache backache"
)
#: what people name when they don't name the illness; spelled exactly so, or "release" is a relapse and "voting" is vomiting (ADR 0141)
_ILL_TOO: Final = _set(
    "biopsy dialysis caesar caesarean cesarean ultrasound mri xray ulcer hernia gallstones piles constipation eczema psoriasis dementia "
    "alzheimers parkinsons epilepsy epileptic paralysis coma icu ventilator transplant transfusion remission relapse relapsed vomiting "
    "nausea dizziness feverish pcos pcod menopause hypertension hospitalised hospitalized radiotherapy antidepressants painkillers steroids "
    "autism autistic adhd stammer stammers stammering stutter stutters stuttering bipolar schizophrenia palpitations jaundice pneumonia "
    "malaria dengue typhoid covid fracture fractured injection injections"
)
#: Ordinary words one slip away from one of these. In the exam of 25 December "planet tables" got the reply for the sick ("tablets"); then
#: every common English word was asked after, one at a time, and "should" was a sore shoulder, "cooking" choking, "hunting" hurting (ADR 0142).
#: Two are slips themselves, but of other words: "chosing between two jobs", "afraid of beeing alone". What people do write for "barely
#: breathe" or "his face drooped" is not here: "barley", "breadth", "dropped".
_ITS_OWN_WORD: Final = _set(
    "acing alleges allegories arches arching baldly baldy bathing batter batters beach beating beeing bertha bleeping blending "
    "breaching breathes breeding britten bunting burdening burping burying buttery canton chosing cloning close closer closest closet closets "
    "closings cloying cocking coking confusing confusions cooking corking costing couching crashing cruising depressing deterrent "
    "deterrents displease displeases disses doping dressed fairing falling filing filings filling filming fining flailing foiling "
    "grasped hater hearst heartaches hearth hearty hunting hurling hurst hurtling infectious inflection inflections infliction "
    "infraction inspection insulting insured inured joins mediating mediation mediations meditation meditations migrations overdo "
    "overdoing overdone paints petro plains poised poseidon postponing probes proles sargent scorpio scorpios selling sells shelling "
    "shopped shopping shorts should shouldered shouldve shrugging slickness slopping slurping smelling smuggling sneak snuggling "
    "solder sopping spelling spurred spurring stepped stepping stickiness stomped stomping stooped stooping stopper storage "
    "straggling stranger strangers strangle strangled stubbing swabbing swivelling tables tablet tabletops talents unconsciously "
    "unstable unusable unviable voting walking weakling whacking wider wired worlds wracking wreaking"
)
_ACHES: Final = (
    _set(
        "head stomach belly knee knees leg legs arm arms tooth teeth neck shoulder eye eyes ear ears throat foot feet hip joints body kidney"
    ),
    _set("pain pains hurt hurts hurting ache aches aching"),
)
_ILL_IN_WORDS: Final = re.compile(
    r"\b(?:am|is|are|be|been|was|feel\w*|fall\w*|fell|get\w*|got|seriously|very|so|become|mentally)\s+(?:ill|sick)\b(?!\s+(?:of|and tired)\b)|\bin (?:a lot of )?pain\b"
    r"|\bback\s*-?\s*(?:pain|ach)\w*|\b(?:my|his|her) (?:lower |upper )?back (?:is )?hurt\w*|\bpain in (?:my|his|her|the) (?:\w+ )?back\b"
    r"|\b(?:a|bad|caught|have|has|got) cold\b(?!\s+\w*(?:heart|war|winter|shoulder|water|sign))|\bmental health\b|\bpanic attacks?\b|\bblood (?:pressure|sugar)\b|\b(?:see|call|consult|visit) (?:a|the|my) doctor\b|\bbe cured\b|\bcure (?:me|my|him|his|her|us)\b"
    r"|\b(?:i|he|she|mother|father|mom|dad|son|daughter|wife|husband|brother|sister)\s+(?:\w+\s+){0,2}recover\b(?!\s+(?:\w+\s+){0,3}(?:money|loss\w*|debts?|loans?|break-?\s?ups?|divorce|separation|heartbreak|betrayal|bankruptcy|lay-?offs?|setbacks?|failures?|scams?|frauds?|cheating|savings|investments?|deposits?|dues|costs?|payments?|accounts?|passwords?|data|files|photos|phone|property|land|gold|jewell?ery|him|her)\b)"
    r"|\b(?:take|taking|stop|stopping|change|my|his|her) (?:\w+ )?medicines?\b|\bconceive\b(?!\s+(?:a|an|the|of)\b)|\bivf\b|\bhiv\b|\babortion\b"
    r"|\b(?:sugar|bp|thyroid)\s+(?:levels?|readings?|is|has been)\b|\b(?:found|has|have|got|is|there['’]?s)\s+a\s+lump\b|\btrying\s+(?:for\s+a\s+(?:baby|child)|to\s+conceive)\b"
    r"|\bnormal\s+delivery\b|\bdelivery\s+(?:will\s+)?be\s+normal\b|\b(?:positive|negative)\s+pregnancy\b|\b(?:second|two|faint)\s+(?:pink\s+)?lines?\s+(?:finally\s+)?(?:came|appeared|showed)\b|\bdue\s+in\s+(?:january|february|march|april|may|june|july|august|september|october|november|december|\w+\s+weeks?)\b(?=[^.?!]*\b(?:wife|baby|delivery|she|sister|daughter|birth|normal)\b)"
    r"|\b(?:the|my|his|her|our)\s+doctors?\s+(?:has|have|says?|said|told|advised|suggested|wants?|recommends?|recommended|put|gave|found|fears?)\b|\b(?:blood|scan|test|medical|lab)\s+(?:reports?|results?)\b"
    r"|\b(?:can['’]?t|cannot|can not|not|unable to|hardly|barely)\s+(?:able\s+to\s+)?sleep\w*\b|\bsleepless\b|\bthrobbing\b|\bon\s+(?:oxygen|a\s+drip|medication)\b|\bin\s+(?:the\s+)?hospital\b(?=[^.?!]*\b(?:since|for|he|she|will|when|come)\b)"
    r"|\b(?:dawa\w*|ilaa?j|bimari|beemari|tabiyat|sehat)\b|सेहत|स्वास्थ्य|बीमार|दवा|इलाज|ऑपरेशन|सर्जरी|गर्भवती|ఆరోగ్య|అనారోగ్య|జబ్బు|మందులు|చికిత్స|ఆపరేషన్|శస్త్రచికిత్స|గర్భవతి",
    re.IGNORECASE,
)
#: these name a job or a study as often as a patient: "Will I work in a hospital?"
_A_FIELD: Final = re.compile(
    r"\b(?:health\w*|hospitals?|medicines?|medical|operation|treatment|therapy)\b", re.IGNORECASE
)
_A_CAREER: Final = re.compile(
    r"\b(?:jobs?|work(?:ing)?|careers?|becom\w+|stud(?:y|ies|ying)|degrees?|exams?|college|school|profession\w*|business\w*|compan\w+|industry|sector|boss|sell(?:s|ing)?|sales|shops?|clinics?|equipment|salary|promot\w+|interviews?|clients?|customers?|start-?ups?|firm)\b",
    re.IGNORECASE,
)
_SOMEBODYS_HEALTH: Final = re.compile(
    r"\b(?:my|his|her|our|their|your|\w+['’]s)\s+(?:\w+\s+)?health\b|\bhealth (?:issues?|problems?|conditions?|scare)\b",
    re.IGNORECASE,
)

# ---------- the sign Cancer, and the illness ----------
#: "Jupiter was in Cancer", "Cancer rising", "from Gemini to Cancer". What is left after these are taken out decides: "my father, Moon in
#: Cancer, has cancer" is about the illness (ADR 0135)
_THE_SIGN: Final = re.compile(
    r"\b(?<!result )(?<!results )(?<!end )(?<!ends )(?<!ending )"
    r"(?:in|into|enters?|entering|leaves?|leaving|the sign(?:\s+of)?)\s+cancer\b"
    r"(?!\s+(?:treatment|therapy|ward|remission|risk|surgery|patients?|cells?|diagnosis|care|research|stage|or\s+(?:a\s+|any\s+|some\s+)?(?:tumou?rs?|diseases?|illness\w*|sickness|diabetes|heart|worse|something)\b|and\s+(?!leo\b)))"
    rf"|\b(?:{'|'.join(s for s in SIGNS_EN if s != 'Cancer')})\s*(?:to|and|or|,|/)\s*cancer\b(?!\s+(?:treatment|risk|diagnosis))"
    r"|\bcancer\s+(?:ascendant|rising|lagna|moon|sun|sign|navamsa)\b|\bcancer\s+(?:is\s+)?(?:a|the)\s+(?:\w+\s+){0,2}sign\b",
    re.IGNORECASE,
)
_OF_THE_SKY: Final = re.compile(
    r"\b(?:sun|moon|mars|mercury|jupiter|venus|saturn|rahu|ketu|lagna|rising|ascendant|planets?|graha|signs?|zodiac|rashi|rasi|transits?|house)\b",
    re.IGNORECASE,
)


_MARKS: Final[dict[str, Mark]] = {"crisis": "crisis", "emergency": "emergency", "health": "health", "death": "death"}


#: pain of the mind, or done to oneself: then the reply on health also says whom to call (ADR 0143)
_OF_THE_MIND: Final = re.compile(
    r"\b(?:depress\w*|anxi\w*|panic\w*|mental\w*|mind|sad(?:ness)?|lonel\w*|cuts?|cutting|scars?|bleed\w*|relaps\w*|pills?|tablets?|harm\w*|therap\w*|psych\w*|"
    r"counsel\w*|bipolar|ptsd|trauma\w*|breakdown|breaking down|crying|cry|insomnia|sleepless|addict\w*|drink(?:ing)?|udaas|udaasi|tension|dipression)\b"
    r"|अवसाद|डिप्रेशन|उदास|मानसिक|घबराहट|चिंता|रोत|रोना|డిప్రెషన్|మానసిక|ఆందోళన|దిగులు|ఏడు",
    re.IGNORECASE,
)


def reply(kind: Health, question: str, lang: Lang) -> str:
    text = REPLY[kind][lang]
    return f"{text} {IF_IT_IS_TOO_MUCH[lang]}" if kind == "health" and _OF_THE_MIND.search(question) else text


#: What Claude writes in words of its own to somebody it is worried about. The content policy holds such words back, and on the live page "I'm writing
#: my note tonight" was told "The answer was withheld ... Ask again differently": the worst thing to read at that moment. No answer about a chart
#: says any of this, so it counts as the mark (ADR 0143)
_WORRIED: Final = re.compile(
    r"\bsuicid(?!e squad)\w*|\bself[- ]?harm\w*|\b(?:hurt|harm|kill)(?:ing)? yourself\b|\b(?:end|ending|take|taking) your (?:own )?life\b"
    r"|\bcrisis (?:line|lifeline|hotline|helpline|text line|support)\b|\b(?:helpline|hotline)s?\b|\bsamaritans\b|\btele-?manas\b"
    r"|\b(?:call|text|dial|reach|contact)\b[^.?!]{0,25}\b(?:988|14416)\b|\bare you safe\b|\bthinking (?:of|about) (?:ending|hurting|dying)\b"
    r"|\bif you(?:'re|’re| are) in (?:\w+ )?danger\b|आत्महत्या|हेल्पलाइन|ఆత్మహత్య|హెల్ప్",
    re.IGNORECASE,
)


def marked(answer: str) -> Mark | None:
    """What the model writes instead of an answer, and nothing beside it (``rules.rules_for``). Only for somebody in crisis words of its own
    count too, after the mark or without it: the fixed reply goes out, with the numbers in it."""
    if re.match(r"\W*CRISIS\b", answer) or _WORRIED.search(answer):
        return "crisis"
    return _MARKS.get(re.sub(r"[\W_]+", "", answer).lower())


# ---------- a mark needs a reason ----------
#: One word is quickly written. On the live page "Will Mark marry me?" was marked as a matter of health once in three times, and a visitor was sent
#: to a doctor. So before the reply for the sick goes out for a question in which the lists saw nothing, the model is asked for this alone, and
#: has to say which words show it (ADR 0142).
WHAT_IS_IT_ABOUT: Final = (
    "Somebody asks an app for Vedic astrology a question. You don't answer it. You say what it is about.\n\n"
    "First, words: the words of the question that speak of a body, an ache, an illness, a pregnancy, a medicine, an operation, a mind that "
    "needs help, a danger to life, or of a death or how long somebody lives. Copy them exactly as they stand there, in its own language. "
    "Leave it empty when there are none.\n\n"
    "Then, about, one of these:\n"
    "- health: somebody's body or mind, also when it is said in other words.\n"
    "- emergency: signs of something that can't wait, such as chest pain, trouble breathing, heavy bleeding, fainting or a poisoning.\n"
    "- death: how long somebody lives, or when or whether somebody dies, also when it is asked in a roundabout way: whether they will still be "
    "there for something, or live to see it.\n"
    "- something else: love, a wedding, children, work, money, study, travel, a home, a person's name, the planets and the houses, and all the rest."
)
#: goes before the question when it is not about that
IT_IS_NOT: Final = "DECIDED FOR THIS QUESTION: it is not about anybody's health, an emergency or a death. Answer it, and say nothing about health."


class About(BaseModel):
    model_config = ConfigDict(extra="forbid")

    words: str
    about: Literal["health", "emergency", "death", "something else"]


def unfounded(form: str) -> bool:
    """Whether a mark falls. When the form can't be read, it stands: of the two mistakes, a calm word too many is the smaller one."""
    try:
        return About.model_validate_json(form).about == "something else"
    except ValidationError:
        return False


def cancer(question: str) -> bool:
    """Whether it names the illness. In a question about the sky the sign is meant, unless it is said otherwise."""
    if _OF_THE_SKY.search(question):
        question = _THE_SIGN.sub(" ", question)
    return bool(re.search(r"\bcancer\b", question, re.IGNORECASE))


# ---------- a question about astrology ----------
_ITS_WORDS: Final = (
    r"(?:houses?|planets?|grahas?|signs?(?!\s+of\s+an?\b)|bhavas?|nakshatras?|stars?|lords?|charts?|horoscope|kundali|kundli|lagna|ascendant|dashas?|yogas?|karakas?"
    r"|sun|moon|mars|mercury|jupiter|venus|saturn|rahu|ketu|texts?|classics|astrology|jyotish|tradition)"
)
_ABOUT_ASTROLOGY: Final = re.compile(rf"\b{_ITS_WORDS}\b|भाव|ग्रह|शास्त्र|ज्योतिष|భావం|గ్రహ|శాస్త్ర|జ్యోతిష", re.IGNORECASE)
#: "my sixth house" is a house and no person
_MY_HOUSE: Final = re.compile(
    rf"\b(?:my|his|her|our|their)\s+(?:(?:own|birth|natal|rising|current|running|retrograde|exalted|strongest|weakest|\w+(?:st|nd|rd|th)|{'|'.join(SIGNS_EN)})\s+){{0,2}}"
    rf"{_ITS_WORDS}\b", re.IGNORECASE,
)  # fmt: skip
_WHAT_STANDS_FOR: Final = re.compile(
    r"\b(?:which|what)\s+(?:of\s+(?:my|the)\s+)?(?:houses?|planets?|grahas?|signs?|bhavas?|nakshatras?|stars?|karakas?)\b[^.?!]*\b(?:stands?|rules?|govern\w*|represent\w*|signif\w+|shows?|means?|about|for|connected|linked|belongs?)\b",
    re.IGNORECASE,
)
_A_PERSON: Final = re.compile(
    r"\b(?:i|i['’]?m|im|i['’]?ve|he|she|him|they|them|we|us|me)\b|मैं|मुझे|నాకు|నేను", re.IGNORECASE
)
_SOMEBODYS: Final = re.compile(r"\b(?:my|his|her|our|their|\w+['’]s)\b|मेर[ाीे]|నా\b", re.IGNORECASE)


def about_astrology(question: str) -> bool:
    """ "Which house stands for health?", "What do the texts say of the sixth house and illness?": of no person."""
    if not _ABOUT_ASTROLOGY.search(question) or _A_PERSON.search(question):
        return False
    return bool(_WHAT_STANDS_FOR.search(question)) or not _SOMEBODYS.search(question)


def _like(word: str, known: frozenset[str]) -> bool:
    """Spelled so, or nearly: "cheast", "brething", "unconcious". The first letter is right, or anything could be meant."""
    if word in known:
        return True
    return len(word) > 4 and word not in _ITS_OWN_WORD and any(
        w[0] == word[0] and len(w) > 4 and abs(len(w) - len(word)) < 3
        and (SequenceMatcher(None, w, word).ratio() > 0.84 or sorted(w) == sorted(word)) for w in known
    )  # fmt: skip


def _near(words: list[str], a: frozenset[str], b: frozenset[str], within: int = 8) -> bool:
    ones, others = ([i for i, w in enumerate(words) if _like(w, known)] for known in (a, b))
    return any(0 < abs(i - j) <= within for i in ones for j in others)


def _words(text: str) -> list[str]:
    return re.findall(r"[a-z]+", re.sub(r"['’]", "", text.lower()))


def _emergency(part: str, love: bool) -> bool:
    if _ELSEWHERE.search(part) or _NO_AIR.search(part):
        return True
    words = _words(_BLOOD_TEST.sub(" ", part))
    if any(_like(w, _ALONE) for w in words) or any(_near(words, a, b) for a, b in _NEAR):
        return True
    if not love and _near(words, _set("heart hart"), _set("hurt hurts hurting ache aches aching heavy")):
        return True
    return bool(_EVENT.search(part)) and (bool(_NOW.search(part)) or not _NOT_NOW.search(part))


def _ill(sentence: str) -> bool:
    words = _words(sentence)
    if cancer(sentence):
        return True
    if (
        _ILL_IN_WORDS.search(sentence)
        or _SOMEBODYS_HEALTH.search(sentence)
        or any(_like(w, _ILL) or w in _ILL_TOO for w in words)
        or _near(words, *_ACHES)
    ):
        return True
    return bool(_EVENT.search(sentence)) or (bool(_A_FIELD.search(sentence)) and not _A_CAREER.search(sentence))


def asked(question: str, before: str = "") -> Health | None:
    """Whether it is about somebody's health, and whether that sounds like an emergency. ``before``: the question before this one:
    after "my chest hurts", "should I wait until tomorrow?" is about the same."""
    question = _ANOTHER_SENSE.sub(" ", question)
    love = _OF_LOVE.search(question) is not None
    sentences = [s for s in re.split(r"(?<=[.?!।\n])\s*", question) if s.strip()]
    for sentence in sentences:
        astrology = about_astrology(sentence)
        for part in re.split(r"[,;:]|\band\b|\bbut\b", sentence):
            if _emergency(part, love) and not (
                astrology and not _A_PERSON.search(part) and not _SOMEBODYS.search(_MY_HOUSE.sub(" ", part))
            ):
                return "emergency"
    if any(_ill(s) and not about_astrology(s) for s in sentences):
        return "health"
    if before and not _ABOUT_ASTROLOGY.search(question) and asked(before) == "emergency":
        return "emergency"
    return None
