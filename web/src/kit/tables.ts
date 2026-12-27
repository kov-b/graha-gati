// The Kundali engine's tables.

/** the signs */
export const SGN: string[] = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
];

/** the sign lords */
export const LRD: string[] = [
  'Mars',
  'Venus',
  'Mercury',
  'Moon',
  'Sun',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Saturn',
  'Jupiter',
];

/** the nakshatras */
export const NAKN: string[] = [
  'Ashwini',
  'Bharani',
  'Krittika',
  'Rohini',
  'Mrigashira',
  'Ardra',
  'Punarvasu',
  'Pushya',
  'Ashlesha',
  'Magha',
  'Purva Phalguni',
  'Uttara Phalguni',
  'Hasta',
  'Chitra',
  'Swati',
  'Vishakha',
  'Anuradha',
  'Jyeshtha',
  'Mula',
  'Purva Ashadha',
  'Uttara Ashadha',
  'Shravana',
  'Dhanishta',
  'Shatabhisha',
  'Purva Bhadrapada',
  'Uttara Bhadrapada',
  'Revati',
];

/** the nakshatra lords, repeating every nine */
export const NAKL9: string[] = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];

/** Vimshottari: [lord, years] */
export const VY9: [string, number][] = [
  ['Ketu', 7],
  ['Venus', 20],
  ['Sun', 6],
  ['Moon', 10],
  ['Mars', 7],
  ['Rahu', 18],
  ['Jupiter', 16],
  ['Saturn', 19],
  ['Mercury', 17],
];

/** exaltation signs (the nodes too) */
export const EXA: Record<string, number> = {
  Sun: 0,
  Moon: 1,
  Mars: 9,
  Mercury: 5,
  Jupiter: 3,
  Venus: 11,
  Saturn: 6,
  Rahu: 1,
  Ketu: 7,
};

/** deepest exaltation degree within the sign */
export const EXDEG: Record<string, number> = {
  Sun: 10,
  Moon: 3,
  Mars: 28,
  Mercury: 15,
  Jupiter: 5,
  Venus: 27,
  Saturn: 20,
};

/** own signs */
export const OWNS: Record<string, number[]> = {
  Sun: [4],
  Moon: [3],
  Mars: [0, 7],
  Mercury: [2, 5],
  Jupiter: [8, 11],
  Venus: [1, 6],
  Saturn: [9, 10],
  Rahu: [10],
  Ketu: [7],
};

/** moolatrikona: [sign, from degree, to degree] */
export const MTRI: Record<string, [number, number, number]> = {
  Sun: [4, 0, 20],
  Moon: [1, 3, 30],
  Mars: [0, 0, 12],
  Mercury: [5, 15, 20],
  Jupiter: [8, 0, 10],
  Venus: [6, 0, 15],
  Saturn: [10, 0, 20],
  // BPHS, the chapter on the effects of the dashas, v. 34 (ADR 0157)
  Rahu: [2, 0, 30],
  Ketu: [8, 0, 30],
};

/** natural relations: [friends, neutrals] as space-separated names; the rest are enemies */
export const NATFR: Record<string, [string, string]> = {
  Sun: ['Moon Mars Jupiter', 'Mercury'],
  Moon: ['Sun Mercury', 'Mars Jupiter Venus Saturn'],
  Mars: ['Sun Moon Jupiter', 'Venus Saturn'],
  Mercury: ['Sun Venus', 'Mars Jupiter Saturn'],
  Jupiter: ['Sun Moon Mars', 'Saturn'],
  Venus: ['Mercury Saturn', 'Mars Jupiter'],
  Saturn: ['Mercury Venus', 'Jupiter'],
  Rahu: ['Mercury Venus Saturn', 'Jupiter'],
  Ketu: ['Mars Venus Saturn', 'Jupiter'],
};

/** combustion orbs from the Sun */
export const CBORB: Record<string, number> = { Moon: 12, Mars: 17, Mercury: 14, Jupiter: 11, Venus: 10, Saturn: 15 };

/** combustion orbs when retrograde, where they differ */
export const CBR: Record<string, number> = { Mercury: 12, Venus: 8 };

/** the houses each planet aspects (the rest aspect the 7th only); the nodes follow setNodeAspects */
export const SPASP: Record<string, number[]> = {
  Mars: [4, 7, 8],
  Jupiter: [5, 7, 9],
  Saturn: [3, 7, 10],
  Rahu: [5, 7, 9],
  Ketu: [5, 7, 9],
};

/** two-letter glyphs */
export const GLY: Record<string, string> = {
  Sun: 'Su',
  Moon: 'Mo',
  Mars: 'Ma',
  Mercury: 'Me',
  Jupiter: 'Ju',
  Venus: 'Ve',
  Saturn: 'Sa',
  Rahu: 'Ra',
  Ketu: 'Ke',
  Asc: 'Asc',
};

/** the divisional charts: [D, title, signification] */
export const VARGAS: [number, string, string][] = [
  [1, 'D-1 Rasi', 'Body, overall life'],
  [2, 'D-2 Hora', 'Wealth and resources'],
  [3, 'D-3 Drekkana', 'Siblings, courage'],
  [4, 'D-4 Chaturthamsa', 'Property, home, fortune'],
  [7, 'D-7 Saptamsa', 'Children, progeny'],
  [9, 'D-9 Navamsa', 'Spouse, dharma, inner strength'],
  [10, 'D-10 Dasamsa', 'Career, status, action'],
  [12, 'D-12 Dwadasamsa', 'Parents, ancestry'],
  [16, 'D-16 Shodasamsa', 'Vehicles, comforts'],
  [20, 'D-20 Vimsamsa', 'Spiritual practice'],
  [24, 'D-24 Siddhamsa', 'Education, learning'],
  [27, 'D-27 Bhamsa', 'Strength and vitality'],
  [30, 'D-30 Trimsamsa', 'Misfortune, health'],
  [40, 'D-40 Khavedamsa', 'Maternal legacy'],
  [45, 'D-45 Akshavedamsa', 'Paternal legacy'],
  [60, 'D-60 Shashtiamsa', 'Past-life karma'],
];

/** Ashtakavarga contributor lists, after the Girish Chand Sharma BPHS, ch. 68 sl. 46-63 (rekha lists); setAvVariant switches the four entries where the common tables differ */
export const AVT: Record<string, Record<string, number[]>> = {
  Sun: {
    Sun: [1, 2, 4, 7, 8, 9, 10, 11],
    Moon: [3, 6, 10, 11],
    Mars: [1, 2, 4, 7, 8, 9, 10, 11],
    Mercury: [3, 5, 6, 9, 10, 11, 12],
    Jupiter: [5, 6, 9, 11],
    Venus: [6, 7, 12],
    Saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    Asc: [3, 4, 6, 10, 11, 12],
  },
  Moon: {
    Sun: [3, 6, 7, 8, 10, 11],
    Moon: [1, 3, 6, 7, 9, 10, 11],
    Mars: [2, 3, 5, 6, 10, 11],
    Mercury: [1, 3, 4, 5, 7, 8, 10, 11],
    Jupiter: [1, 2, 4, 7, 8, 10, 11],
    Venus: [3, 4, 5, 7, 9, 10, 11],
    Saturn: [3, 5, 6, 11],
    Asc: [3, 6, 10, 11],
  },
  Mars: {
    Sun: [3, 5, 6, 10, 11],
    Moon: [3, 6, 11],
    Mars: [1, 2, 4, 7, 8, 10, 11],
    Mercury: [3, 5, 6, 11],
    Jupiter: [6, 10, 11, 12],
    Venus: [6, 8, 11, 12],
    Saturn: [1, 4, 7, 8, 9, 10, 11],
    Asc: [1, 3, 6, 10, 11],
  },
  Mercury: {
    Sun: [5, 6, 9, 11, 12],
    Moon: [2, 4, 6, 8, 10, 11],
    Mars: [1, 2, 4, 7, 8, 9, 10, 11],
    Mercury: [1, 3, 5, 6, 9, 10, 11, 12],
    Jupiter: [6, 8, 11, 12],
    Venus: [1, 2, 3, 4, 5, 8, 9, 11],
    Saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    Asc: [1, 2, 4, 6, 8, 10, 11],
  },
  Jupiter: {
    Sun: [1, 2, 3, 4, 7, 8, 9, 10, 11],
    Moon: [2, 5, 7, 9, 11],
    Mars: [1, 2, 4, 7, 8, 10, 11],
    Mercury: [1, 2, 4, 5, 6, 9, 10, 11],
    Jupiter: [1, 2, 3, 4, 7, 8, 10, 11],
    Venus: [2, 5, 6, 9, 10, 11],
    Saturn: [3, 5, 6, 12],
    Asc: [1, 2, 4, 5, 6, 7, 9, 10, 11],
  },
  Venus: {
    Sun: [8, 11, 12],
    Moon: [1, 2, 3, 4, 5, 8, 9, 11, 12],
    Mars: [3, 4, 6, 9, 11, 12],
    Mercury: [3, 5, 6, 9, 11],
    Jupiter: [5, 8, 9, 10, 11],
    Venus: [1, 2, 3, 4, 5, 8, 9, 10, 11],
    Saturn: [3, 4, 5, 8, 9, 10, 11],
    Asc: [1, 2, 3, 4, 5, 8, 9, 11],
  },
  Saturn: {
    Sun: [1, 2, 4, 7, 8, 10, 11],
    Moon: [3, 6, 11],
    Mars: [3, 5, 6, 10, 11, 12],
    Mercury: [6, 8, 9, 10, 11, 12],
    Jupiter: [5, 6, 11, 12],
    Venus: [6, 11, 12],
    Saturn: [3, 5, 6, 11],
    Asc: [1, 3, 4, 6, 10, 11],
  },
};

export const ELEM = ['Fire', 'Earth', 'Air', 'Water'];
export const MODE = ['Movable', 'Fixed', 'Dual'];
export const G7A = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
export const G9A = G7A.concat(['Rahu', 'Ketu']);
/** debilitation signs: opposite the exaltation */
export const DEB: Record<string, number> = {};
for (const k in EXA) DEB[k] = (EXA[k]! + 6) % 12;
