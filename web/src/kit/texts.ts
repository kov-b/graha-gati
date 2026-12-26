// The Kundali reading's texts: paraphrases of the Brihat Parashara Hora
// Shastra (Girish Chand Sharma edition, chapter numbers as in that edition where given); the translation itself is never
// reproduced. Deliberately absent: lifespan, longevity and maraka reckonings.

/** the 32 Nabhasa yogas (BPHS, the Nabhasa yoga chapter) and the seven sankhya yogas: their results */
export const NABHASA_EFFECT: Record<string, string> = {
  Rajju:
    'Always on the move: travel, changes of place and work, a striking appearance, a restless and sometimes sharp temper.',
  Musala: 'Honoured and steady: learning, wealth, a large family, pride in position and a settled course of life.',
  Nala: 'Clever and resourceful, gathers money and helps kin, but with an uneven build or health and a life of mixed fortune.',
  Mala: 'A garland of comforts: good food, clothes and vehicles, lasting happiness and more than one close attachment.',
  Sarpa:
    'A serpent path: hardship, dependence on others for support, crooked dealings and an unhappy disposition to be worked against.',
  Gada: 'Earns by steady effort, performs rites and charities, learned in scripture and music, well provided for.',
  Sakata:
    'A cart: fortunes rise and fall; health and money fluctuate, a livelihood tied to transport or carrying, friction at home.',
  Vihaga:
    'A bird: a wanderer, messenger or speaker for others, fond of debate, living by movement rather than settled work.',
  Sringataka:
    'A peak: happiness and wealth, a combative streak, favour from authority, a marriage that comes later in life.',
  Hala: 'The plough: a living from land, agriculture or hard physical work, food earned with effort, service to others.',
  Vajra: 'The thunderbolt: happy at the beginning and the end of life, brave and good-looking, a hard middle stretch.',
  Yava: 'The barley grain: the middle of life is the happy part; vows kept, charity given, wealth held, firm opinions.',
  Kamala: 'The lotus: virtue, fame and rank, a pure character and many good qualities; the mark of a leader.',
  Vapi: 'The well: wealth gathered and stored rather than displayed, steady comforts, lasting resources.',
  Yupa: 'The sacrificial post: a spiritual bent, rites and observances, generosity, a mind turned to austerity.',
  Shara:
    'The arrow: hunting, weapons, security or custodial work; a hard, direct nature that must guard against cruelty.',
  Shakti: 'The spear: slow to begin, obstinate and resistant, poor in early years but steadfast in conflict.',
  Danda: 'The staff: cut off from kin and from wealth, works under others, disliked unless benefics soften it.',
  Nauka: 'The boat: gains through water, ships or trade across it; fame, but a tendency to hoard and to covet.',
  Kuta: 'The fort: secretive, cunning, at home in forests, forts or prisons; a keeper of what is hidden.',
  Chhatra:
    'The umbrella: shelters and protects others, kind and wise, happy in early and late life, favoured by authority.',
  Chapa: 'The bow: guards forts or borders, hunts, keeps secrets; happy in the middle of life.',
  'Ardha Chandra': 'The half moon: a commander or officer, handsome and strong, favoured by rulers, gold and gems.',
  Chakra: 'The wheel: an emperor among people, honoured by the learned; command over a wide circle.',
  Samudra: 'The ocean: many gems, enjoyments and lasting wealth, a firm mind and the love of the people.',
  Gola: 'One sign: poor in means and learning, unsettled and wandering, careless of appearance.',
  Yuga: 'Two signs: unorthodox, short of means and of kin, indifferent to social approval.',
  Sula: 'Three signs: sharp, lazy, prone to injuries and to going without.',
  Kedara: 'Four signs: a cultivator or provider, truthful, useful to many, changeable in mood.',
  Pasa: 'Five signs: talkative, skilled at earning, many dependants and servants.',
  Damini: 'Six signs: charitable and learned, wealthy, a protector of others, well known.',
  Vallaki: 'Seven signs: musical, skilled, happy and a leader; wealth and good birth.',
};

/** the lord of each house (1..12) in each of the twelve houses: its results (BPHS ch. 26, Sharma edition), paraphrased */
export const BHAVA_LORD: Record<number, string[]> = {
  1: [
    'A sound body and a self-made life; energetic, intelligent, with more than one strong attachment in life.',
    'Gains and learning; a happy, well-regarded person of good qualities and religious feeling.',
    'Courageous as a lion, honoured, intelligent and cheerful; the siblings matter; more than one close bond.',
    'Comfort from parents, several siblings, an attractive and pleasure-loving nature, virtue at home.',
    'Children bring moderate happiness and some anxiety; a person of honour, quick to anger, close to those in power.',
    'Health and rivals need attention when a malefic joins the lord; a benefic there turns the house to service, debt cleared and victory.',
    'Life turns on the partnership. A benefic lord here makes a traveller or a seeker; a malefic one strains the partner and the marriage.',
    'Learned in hidden matters but of uneven health; a temper, a taste for risk, and attractions that should be watched.',
    'Fortunate and well liked, devout, skilful and eloquent; happiness through partner, children and wealth.',
    "Comfort from the father, honour from authority, fame, and wealth earned by one's own effort.",
    'Gains and good qualities, fame among people, several attachments; the eleventh gives what the first asks for.',
    'Physical ease is scarce; money goes on unwise things, anger flares; better if the lord is strong or in its own sign, when foreign lands and solitude suit.',
  ],
  2: [
    'Children and wealth, but a hard-hearted streak, friction with the family and work done for others.',
    'Wealth and pride; more than one marriage or a childless stretch; the second house doubled.',
    'Brave, wise and virtuous but miserly and pleasure-seeking; money through siblings and effort.',
    'Every kind of wealth, especially with Jupiter there, when the standing is princely.',
    'Wealth, and children who are themselves bent on earning.',
    'Money through rivals or service; with a benefic gains, with a malefic losses through enemies and debts.',
    "Money tied to the partner; a healer or one drawn to others' partners; a malefic aspect spoils the partner's conduct.",
    'Land and property in plenty but little marital ease and small help from the elder brother.',
    'Wealthy and diligent, sickly in childhood, later happy and given to pilgrimage.',
    'Honour, learning, many attachments and wealth, but little joy from the father.',
    'All kinds of gains, constant diligence, honour and fame.',
    'Adventurous but short of money, eyeing what belongs to others, little happiness from the eldest child.',
  ],
  3: [
    "Wealth by one's own hands, courage, intelligence without much formal learning; a habit of serving others.",
    "Heavy build, little courage, an eye on others' wealth; laziness and a want of joy.",
    'Happiness through siblings, wealth and children; cheerful and content.',
    'Happy and wealthy, intelligent; the partner is difficult.',
    'Children, and virtue in the partner; energy well spent on the young.',
    "Estranged from siblings; gains nonetheless; friction with the mother's brother.",
    'Serves those in power; childhood unhappy, later years content.',
    "A hard road: serving others, struggling for a place, a thief's temptations to resist.",
    'Little happiness from the father; fortune through the partner; enjoyments.',
    'Every comfort and self-earned wealth; a weakness for unworthy company.',
    'Gains through trade, intelligent though not scholarly, adventurous.',
    'Money spent on poor ends, a harsh father, fortune through the partner.',
  ],
  4: [
    'Learned and virtuous; land, vehicles and houses; comfort from the father.',
    'Enjoyments and every kind of wealth, family honour, a bold and crafty mind.',
    'Brave, generous and virtuous, with servants and self-earned wealth.',
    "A minister's standing: all kinds of wealth, skill, virtue, honour, learning and a happy home.",
    'Happy and liked by all, devout and honourable, wealth earned by oneself.',
    'Little joy from the mother; angry, cunning, independent and ill-disposed.',
    'High learning; gives up the inheritance; quiet in assemblies.',
    'An unsettled home and little from the father; comforts come late.',
    'Dear to all, devout, virtuous and honoured; every kind of happiness.',
    'Honours from authority, a knowledge of transformations (alchemy), great contentment, mastery of the senses.',
    'A hidden ailment to watch; generous, virtuous, charitable and helpful.',
    'No settled home and few comforts; vices, folly and indolence to overcome.',
  ],
  5: [
    "Scholarly and blessed with children, but miserly and crooked about others' wealth.",
    'Many children and much wealth; supports the family; honoured, famous, devoted to the partner.',
    'Attached to the siblings, a carrier of tales, miserly and self-interested.',
    'Happiness through the mother, wealth and intelligence; a ruler, minister or teacher.',
    'Children if the lord is benefic, difficulty over them if malefic; virtuous, dear to friends.',
    'Strain around children or estrangement from them; an adopted child.',
    'Honourable and religious, happiness through children, helpful to others.',
    'Little joy from children, chest and breathing complaints, anger and unhappiness.',
    'Children who rise to office; an author of works; fame.',
    'A royal yoga: rank, varied pleasures and fame.',
    'Learned and popular, an author, skilful, many children and much wealth.',
    "Little happiness from one's own children; an adopted or fostered child.",
  ],
  6: [
    'Sickly yet famous, at odds with own people; wealthy, honoured, daring and virtuous.',
    'Daring and famous in the family; life abroad; earns by speech and skill; eyes to be cared for.',
    'Angry and lacking courage, at odds with siblings; servants disobey.',
    'Little joy from the mother; intelligent, jealous, a carrier of tales; wealthy all the same.',
    'Fortunes fluctuate; enmity with children and friends; kind and content in spite of it.',
    'Enmity with kinsmen, friendship with strangers; middling happiness and wealth.',
    'Marital happiness suffers; famous, virtuous, honoured, daring and wealthy.',
    "Sickly and hostile, covets others' wealth and partners; impurity to be resisted.",
    'Trades in timber and stone; professional fortunes rise and fall.',
    'Well known, distant from the father, happy abroad, an orator.',
    'Gains through rivals, virtuous and daring; moderate happiness from children.',
    'Spends on vices, hostile to the learned, cruel to living beings unless benefics intervene.',
  ],
  7: [
    "Drawn to others' partners; clever but wanting courage; restless.",
    'More than one attachment; wealth through the partner; slow to act.',
    'Anxiety over children, daughters more than sons; a marriage that tests patience.',
    'The partner goes their own way; truthful, intelligent, religious; teeth to be looked after.',
    'Honourable and virtuous, ever cheerful, every kind of wealth.',
    'A partner who is unwell or opposed; anger and little happiness.',
    'Happiness through the partner; courageous, skilful and intelligent.',
    'Marital happiness suffers; the partner is unwell or ill-disposed.',
    'Many attachments; well disposed to the partner; many undertakings.',
    'The partner is headstrong; religion, wealth and children.',
    'Gains through the partner; fewer sons, more daughters.',
    'Poverty and miserliness; the partner spends; a living from cloth and clothes.',
  ],
  8: [
    'A life of sudden turns; at odds with the pious unless the lord is strong.',
    'Little vigour and little wealth; what is lost is not regained.',
    'Little joy from siblings; indolence, service, want of strength.',
    "Loss of the mother's support, of house and land; a betrayer of friends to be watched.",
    'Slow-witted, few children, yet wealthy and enduring.',
    'Wins over rivals; illness to guard against; fear from water and reptiles.',
    'More than one marriage; with a malefic, obstacles in trade.',
    'Steady and resilient; if malefic, a cunning and a tendency to be blamed.',
    "Unorthodox and questioning; strain with father and teachers; the partner's conduct is faulted.",
    'No happiness from the father; a carrier of tales; livelihood uncertain unless benefics aspect.',
    'Poor in youth, happy later; with a malefic, health suffers.',
    'Losses and spending on poor causes, worse with a malefic; needs benefic support.',
  ],
  9: [
    'Fortunate and honoured by authority; virtuous, charming, learned and respected.',
    'Scholarly, dear to all, wealthy and pleasure-loving; blessed with partner and children.',
    'Happiness through siblings, wealth, virtue and charm.',
    "Houses, vehicles and the mother's love; every kind of wealth; devoted to the father.",
    'Children and fortune; devoted to elders, bold, charitable and learned.',
    "Little prosperity, little joy from the mother, trouble from rivals and the mother's relatives.",
    'Happiness after marriage; virtuous and famous.',
    'Fortune withheld; little help from the elder brother.',
    'Abundant fortune, virtue and charm; happiness through siblings and wealth.',
    'A ruler or a minister or a commander; virtuous, dear to all.',
    'Daily gains; devotion to elders, virtue and good works.',
    'Fortune leaks away, spent on good acts; hospitality that impoverishes.',
  ],
  10: [
    'Scholarly, famous, a poet; sickly in childhood, happy after, wealth growing daily.',
    'Wealthy and virtuous, honoured by authority, charitable; happiness from the father.',
    'Happiness through siblings and servants; brave, virtuous, eloquent and truthful.',
    'Devoted to the mother; vehicles, land and houses; virtuous and wealthy.',
    'All kinds of learning, ever cheerful, wealthy, blessed with children.',
    'No help from the father; skilful but poor; troubled by rivals.',
    'Happiness through the partner; intelligent, virtuous, eloquent, truthful and religious.',
    'Work without reward for long stretches; a critic of others.',
    'A ruler or their equal; wealthy, virtuous, devout, dear to all.',
    'Skilful in every task, brave, truthful, devoted to elders.',
    'Happiness from children and wealth; virtuous, truthful, ever cheerful.',
    'Money spent through authority or abroad; worry through work; little joy from children.',
  ],
  11: [
    'A pure and generous nature; wealthy and happy, fair-minded, a poet and speaker.',
    'Every kind of wealth and accomplishment; charitable, religious and happy.',
    'Skilful in all work; wealth and happiness through siblings.',
    "Gains from the mother's side; pilgrimages; happiness from house and land.",
    'Children who are educated and virtuous; religious and happy.',
    'Illness and cruelty to guard against; life in foreign places; trouble from rivals.',
    "Gains through the partner's people; generous, virtuous, pleasure-loving; obedient children.",
    'Gains arrive by setbacks and reversals; endurance needed.',
    'Fortunate, skilful and truthful; honoured by authority; affluent.',
    'Honoured by authority, virtuous and religious, intelligent, truthful, master of the senses.',
    'Gains in every venture; learning and happiness grow daily.',
    'Ever charitable, pleasure-loving, several attachments, ties with foreigners.',
  ],
  12: [
    'A spendthrift; wealth and learning come hard.',
    'Spends on good causes; religious, sweet-spoken, virtuous and happy.',
    'Little joy from siblings; a dislike of others; concerned with own comfort.',
    'Little joy from the mother; spends on houses and land; wealth declines.',
    'Children and learning cost effort; spends on children; pilgrimages.',
    'Enmity within own people; anger, misdeeds and misery to be resisted.',
    'Spends on the partner; little marital happiness; strength and learning modest.',
    'Always gaining, affable in speech, of good qualities.',
    'Disrespects elders, opposes friends, self-interested.',
    'Expenses through authority; moderate happiness from the father.',
    'Losses; brought up by others; occasional gains through others.',
    'Heavy spending, little bodily ease, spite and anger to be governed.',
  ],
};

/** functional malefics and benefics and the yoga-giver by ascendant sign (BPHS ch. 34, Sharma edition) */
export const YOGAKARAKA: Record<number, { mal: string[]; ben: string[]; yoga: string; note: string }> = {
  0: {
    mal: ['Saturn', 'Mercury', 'Venus'],
    ben: ['Jupiter', 'Sun'],
    yoga: 'Sun and Jupiter together',
    note: 'Mars, the ascendant lord, is neutral-to-good; Saturn does not spoil despite owning the 10th and 11th.',
  },
  1: {
    mal: ['Jupiter', 'Venus', 'Moon'],
    ben: ['Saturn', 'Sun'],
    yoga: 'Saturn alone (lord of the 9th and 10th) is the yogakaraka; Saturn with the Sun confirms it',
    note: 'Mercury is middling.',
  },
  2: {
    mal: ['Mars', 'Jupiter', 'Sun'],
    ben: ['Venus'],
    yoga: 'Venus with Saturn (lords of the 5th and 9th)',
    note: 'Saturn is neutral, the Moon middling.',
  },
  3: {
    mal: ['Venus', 'Mercury'],
    ben: ['Mars', 'Jupiter'],
    yoga: 'Mars (lord of the 5th and 10th) is the yogakaraka; Mars with Jupiter is the yoga',
    note: 'Saturn is middling.',
  },
  4: {
    mal: ['Mercury', 'Venus', 'Saturn'],
    ben: ['Mars', 'Jupiter', 'Sun'],
    yoga: 'Mars (lord of the 4th and 9th) with Jupiter, or with the Sun',
    note: '',
  },
  5: {
    mal: ['Mars', 'Jupiter', 'Moon'],
    ben: ['Venus', 'Mercury'],
    yoga: 'Venus with Mercury',
    note: 'Saturn is middling.',
  },
  6: {
    mal: ['Jupiter', 'Sun', 'Mars'],
    ben: ['Saturn', 'Mercury'],
    yoga: 'Saturn (lord of the 4th and 5th) with Mercury; the Moon with Mercury also helps',
    note: '',
  },
  7: {
    mal: ['Mercury', 'Venus', 'Saturn'],
    ben: ['Jupiter', 'Moon', 'Sun'],
    yoga: 'Sun and Moon together (lords of the 10th and 9th)',
    note: '',
  },
  8: {
    mal: ['Venus'],
    ben: ['Sun', 'Mars'],
    yoga: 'Sun with Mercury (lords of the 9th and 10th)',
    note: 'Saturn is middling.',
  },
  9: {
    mal: ['Mars', 'Jupiter', 'Moon'],
    ben: ['Venus', 'Mercury'],
    yoga: 'Venus (lord of the 5th and 10th) is the yogakaraka',
    note: 'Saturn is neutral, the Sun middling.',
  },
  10: {
    mal: ['Jupiter', 'Moon', 'Mars'],
    ben: ['Venus', 'Mercury'],
    yoga: 'Venus (lord of the 4th and 9th) alone gives the yoga',
    note: 'Saturn is neutral.',
  },
  11: {
    mal: ['Saturn', 'Venus', 'Sun', 'Mercury'],
    ben: ['Mars', 'Moon'],
    yoga: 'Mars with Jupiter',
    note: 'Jupiter as ascendant lord is neutral-to-good.',
  },
};

/** Karakamsa (BPHS ch. 35, Sharma edition): the Atmakaraka's navamsa sign */
export const KARAKAMSA_SIGN: string[] = [
  'trouble from small creatures and pests; a restless start',
  'comfort and gains through cattle and quadrupeds',
  'skin complaints and weight to watch; a talker',
  'wariness of water; a deep emotional life',
  'fear of dogs and wild animals; leadership',
  'skin, fire and weight to watch; service and detail',
  "trade and dealings; a merchant's eye",
  'trouble from reptiles and water; hidden strength',
  'falls from heights or vehicles to guard against; teaching',
  'gains from water products, birds and fish; discipline',
  'building of tanks, gardens and public works',
  "the seeker's sign: a turn toward release",
];

/** Karakamsa: the planets in it */
export const KARAKAMSA_PLANET: Record<string, string> = {
  Sun: 'service to the state or to authority; politics and administration',
  Moon: 'learning, comfort and enjoyment; with Venus, luxury and the arts',
  Mars: 'metals, weapons, fire and machines; engineering and the armed services',
  Mercury: 'trade, crafts, weaving and the arts; law and writing',
  Jupiter: 'scripture, rites and philosophy; a teacher or priest',
  Venus: 'statecraft and pleasure; a passionate, artistic official',
  Saturn: 'the family trade carried on and made famous',
  Rahu: 'medicine, chemistry and unconventional trades; archery',
  Ketu: 'large animals and vehicles; if with Jupiter or in the 12th from the Karakamsa, the road to release',
};

/** period results by placement, [well placed, badly placed] (BPHS ch. 49 and 59, Sharma edition), paraphrased */
export const DASHA_PHALA: Record<string, [string, string]> = {
  Sun: [
    'favour from authority, gains through government and superiors, fame, vigour and clear purpose',
    'friction with authority and the father, a heated temper, quarrels, loss through officials, wandering',
  ],
  Moon: [
    "comfort and popularity, gains from women and the public, land and vehicles, a contented mind, the mother's blessing",
    'unrest of mind, losses at sea or abroad, trouble to the mother, low spirits, separations',
  ],
  Mars: [
    "courage rewarded: land, brothers' help, victory over rivals, gains through metals, fire and technical work",
    'rash mistakes, quarrels with brothers, losses by fire, theft and hasty action',
  ],
  Mercury: [
    "learning, trade and writing prosper; friendships, gains through skill and speech, children's progress",
    'nervous strain, losses in trade, quarrels through words, deceit by associates',
  ],
  Jupiter: [
    'wealth, children, honour and learning; pilgrimages, teachers, the favour of the great, marriage and rites',
    'loss of position, trouble to children and teachers, litigation, a hollow reputation',
  ],
  Venus: [
    'marriage and pleasures, vehicles, ornaments and comforts, gains through women and the arts, popularity',
    'trouble through the partner or lovers, strain in intimate life, loss through indulgence',
  ],
  Saturn: [
    'authority won by service, gains from labour, land and old sources, discipline that pays, steady rise',
    'delay and obstruction, grief, weariness, servants and elders trouble, loss of position',
  ],
  Rahu: [
    'sudden rise, foreign gains and travel, unconventional success, power through outsiders',
    'fear and hidden worries, deception, snakes and thieves, loss through foreigners and scandal',
  ],
  Ketu: [
    'spiritual insight, hidden knowledge, release from bonds, gains through detachment',
    'restlessness, separation, loss of wealth, wandering and confusion',
  ],
};

/** Lajjitadi avasthas: the English */
export const LAJJITADI_EN: Record<string, string> = {
  Lajjita: 'ashamed',
  Garvita: 'proud',
  Kshudhita: 'hungry',
  Trushita: 'thirsty',
  Mudita: 'delighted',
  Kshobhita: 'agitated',
};

/** Lajjitadi avasthas: their results */
export const LAJJITADI_EFFECT: Record<string, string> = {
  Lajjita: 'the house it rules suffers: worry over children, loss of face, a wavering mind',
  Garvita: 'confidence and success; gains, position and comforts through what the planet signifies',
  Kshudhita: 'the planet cannot feed its houses: strain, debts, quarrels, want in that department',
  Trushita: 'thirst unslaked: trouble through partners or bad company, losses, a restless want',
  Mudita: 'the planet gives freely: happiness, learning, friends, the favour of the well-placed',
  Kshobhita: 'disturbance: money troubles, harsh words, friction with authority in the matters it rules',
};

/** Sayanadi avasthas */
export const SAYANADI: string[] = [
  'Shayana',
  'Upavesana',
  'Netrapani',
  'Prakasana',
  'Gamana',
  'Agamana',
  'Sabha',
  'Agama',
  'Bhojana',
  'Nrityalipsa',
  'Kautuka',
  'Nidra',
];

/** Sayanadi avasthas: the English */
export const SAYANADI_EN: string[] = [
  'lying down',
  'sitting',
  'hand on the eye',
  'shining',
  'going',
  'coming',
  'in assembly',
  'arriving',
  'eating',
  'eager to dance',
  'delighted',
  'asleep',
];

/** Sayanadi avasthas: good, mixed or hard */
export const SAYANADI_TONE: Record<string, string> = {
  Shayana: 'hard',
  Upavesana: 'hard',
  Netrapani: 'hard',
  Prakasana: 'good',
  Gamana: 'mixed',
  Agamana: 'mixed',
  Sabha: 'good',
  Agama: 'mixed',
  Bhojana: 'mixed',
  Nrityalipsa: 'good',
  Kautuka: 'good',
  Nidra: 'hard',
};
