"""Reading texts carried over from Graha Gati (``astro-1.js``).

These are the app's own paraphrases, written for it with the classical chapter cited; no translation is
quoted. Each table names its source so reports can cite it.
"""

from __future__ import annotations

from types import MappingProxyType
from typing import Final

HOUSE_MEANING_SOURCE: Final = "House significations as summarised in Graha Gati (common Parashari usage)"
HOUSE_MEANING: Final = (
    "Self, body, vitality, character",
    "Wealth, speech, family, food",
    "Siblings, courage, effort, communication",
    "Home, mother, vehicles, education, comfort",
    "Children, intellect, romance, mantra, past merit",
    "Debts, disease, enemies, service, competition",
    "Spouse, partnerships, business, travel",
    "Hidden matters, sudden change, inheritance",  # not "longevity"
    "Fortune, father, guru, dharma, long journeys",
    "Career, status, karma, authority",
    "Gains, income, elder siblings, fulfilment",
    "Losses, expenses, foreign lands, sleep, liberation",
)

GOCHARA_PHALA_SOURCE: Final = (
    "Brihat Samhita ch. 104 and Phaladeepika ch. 26, paraphrased in Graha Gati; "
    "the nodes are taken like the Sun there (3, 6, 10 and 11 favourable)"
)
#: Classical gochara results by house (1..12) counted from the natal Moon.
GOCHARA_PHALA: Final = MappingProxyType(
    {
        "Sun": (
            "fatigue, loss of wealth, illness, wearisome travel",
            "loss of wealth and comfort, deceit, strain",
            "new position, gains, health, victory over rivals",
            "illness, obstacles at home, distress in love",
            "mental agitation, illness, enmity",
            "freedom from illness and enemies, joy",
            "tiring travel, discomfort, humiliation",
            "fear, quarrels, illness, loss",
            "danger, humiliation, separation, want",
            "success in undertakings, honour, authority",
            "new position, honour, wealth, good health",
            "sorrow, loss of wealth, heat and haste, quarrels",
        ),
        "Moon": (
            "good food, comfort, clothes, cheer",
            "loss of wealth and respect, obstacles",
            "success, money, joy, new clothes",
            "loss of confidence, fear, unease",
            "illness, sorrow, disappointment",
            "wealth, health, defeat of enemies, comfort",
            "honour, wealth, good food, vehicles",
            "fear, illness, distress — Chandrashtama",
            "mental trouble, obstacles, ill health",
            "success, position, authority",
            "gains, wealth, friends, joy",
            "expenses, accidents, loss",
        ),
        "Mars": (
            "mental strain, haste, mishaps, travel",
            "quarrels, loss of wealth, fear of enemies and fire",
            "gains, position, success, courage",
            "restlessness, heat and haste, bad company",
            "illness, quarrels with children, enmity",
            "victory, wealth, end of enmity, health",
            "quarrels with spouse, strain, discomfort",
            "illness, loss of wealth, heat and haste",
            "humiliation, weakness, loss, obstacles",
            "hard toil, loss of position, wrong acts",
            "gains, wealth, land, authority",
            "expenses, quarrels, ailments, loss",
        ),
        "Mercury": (
            "loss of wealth, harsh words, restraint, quarrels",
            "gains, honour, learning",
            "fear of enemies, quarrels, trouble from authority",
            "prosperity, gain of wealth, happiness",
            "quarrels with spouse and children, unrest",
            "fame, gains, victory",
            "dullness, quarrels, obstacles",
            "gains, success, happiness",
            "obstacles in work, ill health",
            "gains, victory, position",
            "wealth, happiness, friends",
            "humiliation, loss, low spirits",
        ),
        "Jupiter": (
            "loss of position, quarrels, expenses, travel",
            "wealth, happiness, family joy, defeat of enemies",
            "loss of position, separation from friends, obstacles",
            "sorrow through relatives, humiliation",
            "children, wealth, servants, favours, honour",
            "trouble from enemies, illness, sorrow",
            "happiness through spouse, travel, comforts, good food",
            "illness, restraint, sorrow, wearisome travel",
            "prosperity, fortune, children, authority",
            "loss of position and wealth, obstacles in work",
            "gains, honour, new position, comforts",
            "sorrow, expenses, loss of wealth",
        ),
        "Venus": (
            "comforts, enjoyment, perfumes, new clothes",
            "wealth, children, family happiness",
            "prosperity, honour, wealth, defeat of enemies",
            "friends, comforts, gain of vehicles",
            "birth of children, gains, honour, good food",
            "illness, humiliation, danger from enemies",
            "trouble to spouse, quarrels, disgrace",
            "gain of wealth and house, comforts",
            "wealth, clothes, friends, dharma",
            "quarrels, humiliation, obstacles",
            "wealth, comforts, gains, friends",
            "acquisition of wealth, clothes, comforts",
        ),
        "Saturn": (
            "illness, loss of wealth, travel, separation — Sade Sati, middle",
            "loss of comforts, want, quarrels — Sade Sati, end",
            "wealth, servants, position, health, victory",
            "separation from kin, loss of comforts, illness — Ardhashtama",
            "sorrow through children, quarrels, loss of wealth",
            "freedom from illness and enemies, gains",
            "travel, trouble to spouse, obstacles, want — Kantaka",
            "loss of wealth, illness, obstacles, fear — Ashtama",
            "loss of fortune, humiliation, sorrow, obstacles to dharma",
            "loss of position, obstacles in work, wrong acts — Kantaka",
            "gains, wealth, position, comforts, victory",
            "expenses, loss, wandering, illness — Sade Sati, start",
        ),
        "Rahu": (
            "ill health, mental agitation, confusion",
            "financial loss, harsh speech, family unrest",
            "gains, courage, success over rivals",
            "domestic trouble, loss of comforts",
            "anxiety over children, wrong judgement",
            "victory over enemies, health, relief from debt",
            "discord with spouse, unsettled travel",
            "danger, illness, sudden losses",
            "obstacles to fortune, dishonour, doubt",
            "gains, a new direction at work",
            "gains, sudden profits, fulfilment",
            "expenses, hidden enemies, restless sleep",
        ),
        "Ketu": (
            "ill health, confusion, restlessness",
            "loss of wealth, speech troubles",
            "gains, courage, spiritual growth",
            "unrest at home, worry over mother",
            "worry over children, doubt",
            "victory, health, freedom from debt",
            "trouble to spouse, travel, separation",
            "danger, sudden loss, abrupt endings",
            "obstacles to fortune, pilgrimage",
            "gains, with some detachment from career",
            "gains, fulfilment of wishes",
            "expenses, detachment, withdrawal and rest",
        ),
    }
)

#: Graha Gati's content policy, carried into every report
CONTENT_POLICY: Final = (
    "No predictions of death, lifespan or longevity.",
    "No diagnosis of disease and no medical, legal or financial advice.",
    "No fear and no selling: doshas are shown with their classical cancellations; no remedy is presented as a cure.",
    "Classical rules are paraphrased with their chapter cited; copyrighted translations are not quoted.",
)
