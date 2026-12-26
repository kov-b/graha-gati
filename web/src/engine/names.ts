// The names and the nine grahas.

export const SIGNS_SA = [
  'Mesha',
  'Vrishabha',
  'Mithuna',
  'Karka',
  'Simha',
  'Kanya',
  'Tula',
  'Vrischika',
  'Dhanu',
  'Makara',
  'Kumbha',
  'Meena',
];
export const SIGNS_EN = [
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
export const NAKS = [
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
/** one nakshatra and one pada, in degrees */
export const NAK = 40 / 3;
export const PADA = 10 / 3;

export interface Graha {
  id: string;
  /** Sanskrit name and two-letter abbreviation */
  sa: string;
  ab: string;
  /** the ephemeris series it is read from (the nodes read MeanNode or TrueNode) */
  series?: string;
  node?: boolean;
  /** Ketu: Rahu's series, 180° away */
  ketu?: boolean;
  /** step in days for change searches */
  scan: number;
  /** below this |speed| (degrees a day) the graha counts as stationary */
  still?: number;
  /** step in days for station searches; 0: it never stations */
  stStep: number;
  /** its place in GRAHAS */
  idx: number;
}

const TABLE: Omit<Graha, 'idx'>[] = [
  { id: 'Sun', sa: 'Surya', ab: 'Su', series: 'Sun', scan: 0.25, stStep: 0 },
  { id: 'Moon', sa: 'Chandra', ab: 'Mo', series: 'Moon', scan: 1 / 24, stStep: 0 },
  { id: 'Mars', sa: 'Mangala', ab: 'Ma', series: 'Mars', scan: 0.25, still: 0.05, stStep: 1 },
  { id: 'Mercury', sa: 'Budha', ab: 'Me', series: 'Mercury', scan: 0.25, still: 0.1, stStep: 0.5 },
  { id: 'Jupiter', sa: 'Guru', ab: 'Ju', series: 'Jupiter', scan: 1, still: 0.008, stStep: 2 },
  { id: 'Venus', sa: 'Shukra', ab: 'Ve', series: 'Venus', scan: 0.25, still: 0.1, stStep: 0.5 },
  { id: 'Saturn', sa: 'Shani', ab: 'Sa', series: 'Saturn', scan: 1, still: 0.0034, stStep: 2 },
  { id: 'Rahu', sa: 'Rahu', ab: 'Ra', node: true, scan: 1, still: 0.005, stStep: 0 },
  { id: 'Ketu', sa: 'Ketu', ab: 'Ke', node: true, ketu: true, scan: 1, still: 0.005, stStep: 0 },
];

export const GRAHAS: Graha[] = TABLE.map((g, idx) => ({ ...g, idx }));
export const BY_ID: Record<string, Graha> = Object.fromEntries(GRAHAS.map((g) => [g.id, g]));

/** a graha the engine knows (the self-test and the searches name them) */
export function graha(id: string): Graha {
  const g = BY_ID[id];
  if (!g) throw new Error(`no graha ${id}`);
  return g;
}
