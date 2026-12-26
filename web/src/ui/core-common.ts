// The interface's common tables and helpers , which read the visitor's settings or the engine and nothing else but `core-basics`.
import { HOUSE_WORD, SIGN3, ymdToDay } from './core-basics';
import { A, GG, S, type AstroAll, type Profile } from './core-state';

// Web fonts for the Indian scripts (and the Manuscript skin's faces) come from Google Fonts, which sees the visitor's
// address, so they load only when a language other than English or that skin is chosen. English uses the Inter and
// Cormorant Garamond files published next to the page (fonts/, SIL OFL) and asks nothing of any other site.
export const SCRIPT_FONTS =
  'https://fonts.googleapis.com/css2?family=Tiro+Devanagari+Sanskrit:ital@0;1&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Noto+Sans+Telugu:wght@400;500;600;700&family=Tiro+Telugu&family=Noto+Sans+Tamil:wght@400;500;600;700&family=Tiro+Tamil&family=Noto+Sans+Malayalam:wght@400;500;600;700&family=Noto+Serif+Malayalam:wght@400;600&family=Noto+Sans+Kannada:wght@400;500;600;700&family=Tiro+Kannada&family=Noto+Sans+Gujarati:wght@400;500;600;700&family=Noto+Serif+Gujarati:wght@400;600&family=Noto+Sans+Bengali:wght@400;500;600;700&family=Tiro+Bangla&family=Tiro+Devanagari+Marathi&family=Eczar:wght@500;600&family=Rozha+One&family=Castoro&display=swap';

// ---------- Telugu almanac names ----------
// Terminology: English where an English word exists, Telugu forms where none does; Sanskrit as an alternative.
export const TE_NAK = [
  'Ashwini',
  'Bharani',
  'Krittika',
  'Rohini',
  'Mrigasira',
  'Arudra',
  'Punarvasu',
  'Pushyami',
  'Aslesha',
  'Makha',
  'Pubba',
  'Uttara',
  'Hasta',
  'Chitta',
  'Swati',
  'Visakha',
  'Anuradha',
  'Jyeshta',
  'Moola',
  'Purvashadha',
  'Uttarashadha',
  'Sravanam',
  'Dhanishta',
  'Satabhisham',
  'Purvabhadra',
  'Uttarabhadra',
  'Revati',
];
export const TE_TITHI_HALF = [
  'Padyami',
  'Vidiya',
  'Tadiya',
  'Chavithi',
  'Panchami',
  'Shashti',
  'Saptami',
  'Ashtami',
  'Navami',
  'Dasami',
  'Ekadasi',
  'Dwadasi',
  'Trayodasi',
  'Chaturdasi',
];
/** the thirty tithis' Telugu names: the fortnight's fourteen, full Moon, the fourteen again, new Moon */
export const TE_TITHI = TE_TITHI_HALF.concat(['Pournami'], TE_TITHI_HALF, ['Amavasya']);
export const TE_TARA = [
  'Janma',
  'Sampath',
  'Vipath',
  'Kshema',
  'Pratyak',
  'Sadhana',
  'Naidhana',
  'Mitra',
  'Parama Mitra',
];

// ---------- the settings' readings ----------
/** terms in English (the default) rather than Sanskrit */
export const EN = (): boolean => S.terms !== 'sa';
export const LV = (): number => S.level;
export const nameMode = (): 'en' | 'sa' => (S.names === 'en' ? 'en' : 'sa');
export const sign3 = (i: number): string | undefined => SIGN3[nameMode()][i % 12];
export const setProfile = (i: number): void => {
  S.natalIdx = Math.max(0, Math.min(S.natals.length - 1, i));
  S.natal = S.natals[S.natalIdx] || null;
};
/** the visitor's note on a rule (its chapter in their copy) or on one reading under it (its verses) */
export interface CiteNote {
  ch?: string;
  v?: string;
}
/** the visitor's notes on citations, made an object if the stored copy held anything else */
export const citeNotes = (): Record<string, CiteNote> =>
  (S.citeV && typeof S.citeV === 'object' && !Array.isArray(S.citeV) ? S.citeV : (S.citeV = {})) as Record<
    string,
    CiteNote
  >;

export const DIG_EN: Record<string, string> = {
  uccha: 'Exalted',
  moola: 'Moolatrikona',
  own: 'Own sign',
  friend: "Friend's sign",
  neutral: 'Neutral sign',
  enemy: "Enemy's sign",
  neecha: 'Debilitated',
};
export const digLabel = (d: { key: string; label: string }): string | undefined => (EN() ? DIG_EN[d.key] : d.label);
export const PHASE_EN: Record<string, [string, string]> = {
  sade1: ['Elinati Shani · first phase', 'Elinati 1/3'],
  sade2: ['Elinati Shani · second phase', 'Elinati 2/3'],
  sade3: ['Elinati Shani · third phase', 'Elinati 3/3'],
  ardha: ['Ardhashtama Shani', 'Ardhashtama'],
  ashtama: ['Ashtama Shani', 'Ashtama'],
  kantaka: ['Kantaka Shani (7th)', 'Kantaka'],
  kantaka10: ['Kantaka Shani (10th)', 'Kantaka 10th'],
};
/** a Saturn phase as the engine names it */
interface Phase {
  key: string;
  label: string;
  short: string;
}
export const phaseLabel = (ph: Phase): string => (EN() ? PHASE_EN[ph.key]![0] : ph.label);
export const phaseShort = (ph: Phase): string => (EN() ? PHASE_EN[ph.key]![1] : ph.short);

// ---------- checks on stored settings ----------
// Build 61: a saved birth profile or place that is damaged (missing numbers, an impossible date, an unknown time zone)
// is dropped on load instead of breaking every page that reads it
export const okTz = (tz: unknown): boolean => {
  if (typeof tz !== 'string' || !tz) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(0);
    return true;
  } catch {
    return false;
  }
};
export const okNum = (v: unknown, lo: number, hi: number): boolean =>
  typeof v === 'number'
    ? v >= lo && v <= hi
    : v !== '' && v != null && Number.isFinite(+(v as number)) && +(v as number) >= lo && +(v as number) <= hi;
/** a stored birth profile is whole and in range */
export const okProfile = (p: unknown): boolean => {
  if (!p || typeof p !== 'object') return false;
  const q = p as Record<keyof Profile, unknown>;
  return (
    okNum(q.y, 1800, 2100) &&
    okNum(q.m, 1, 12) &&
    okNum(q.d, 1, 31) &&
    okNum(q.h, 0, 23) &&
    okNum(q.mi, 0, 59) &&
    (q.s == null || okNum(q.s, 0, 59.999)) &&
    okNum(q.lat, -90, 90) &&
    okNum(q.lon, -180, 180) &&
    okTz(q.tz) &&
    new Date(Date.UTC(+(q.y as number), +(q.m as number) - 1, +(q.d as number))).getUTCDate() === +(q.d as number)
  );
};

// ---------- time ----------
/** the ribbon's time (days since 1970-01-01 on the visitor's clock) of an instant */
export function tFromMs(ms: number): number {
  const p = GG.tzParts(ms, S.tz);
  const sub = (((ms % 1000) + 1000) % 1000) / 60000;
  return ymdToDay(p.y, p.m, p.d) + (p.h * 60 + p.mi + p.s / 60 + sub) / 1440;
}
export const jdOfLocal = (y: number, m: number, d: number, h: number, mi: number): number =>
  GG.msToJd(GG.zonedToUtc(y, m, d, h, mi, S.tz));
export const degMin = (x: number): string => GG.fmtDMS(x, { noSec: true });
// A birth profile's instant. clk: 'zone' (default: the zone's rules, with the side the person chose when the clock
// reading fell in a DST gap or repeat, kept as offSec), 'offset' (a fixed UTC offset in seconds, e.g. Bombay Time),
// or 'lmt' (local mean time from the longitude). A profile whose time is unknown is drawn for 12:00 local.
// `hh`/`mm` read it at another time of that day.
export function profileMs(p: Profile, hh?: number | null, mm?: number | null): number {
  const tu = !!p.tu,
    h = hh != null ? hh : tu ? 12 : p.h,
    mi = mm != null ? mm : tu ? 0 : p.mi,
    s = hh != null || tu ? 0 : p.s || 0;
  const wall = Date.UTC(p.y, p.m - 1, p.d, h, mi, s);
  if (p.clk === 'lmt' && Number.isFinite(p.lon)) return wall - p.lon * 240000;
  if (p.clk === 'offset' && Number.isFinite(p.offSec)) return wall - p.offSec! * 1000;
  const r = GG.resolveLocal(p.y, p.m, p.d, h, mi, s, p.tz);
  if (r.status !== 'ok' && Number.isFinite(p.offSec)) {
    const a = r.alts.find((x) => x.off === p.offSec);
    if (a) return a.ms;
  }
  return r.ms;
}
// the UTC offset (seconds) a profile's clock stands for, for display
export const profileOffSec = (p: Profile): number =>
  Math.round(
    (Date.UTC(p.y, p.m - 1, p.d, p.tu ? 12 : p.h, p.tu ? 0 : p.mi, p.tu ? 0 : p.s || 0) - profileMs(p)) / 1000,
  );
export const ECL_PHASE: Record<string, string> = {
  P1: 'penumbral begins',
  U1: 'partial begins',
  U2: 'totality begins',
  MAX: 'greatest',
  U3: 'totality ends',
  U4: 'partial ends',
  P4: 'penumbral ends',
};

// ---------- the chart ----------
/** a point of a chart: its longitude and its sign */
export interface ChartPoint {
  lon: number;
  d: { sign: number };
}
/** what Saturn's transit reads of a natal chart */
export interface ChartRefs {
  pts: { Lagna: ChartPoint; Moon: ChartPoint };
}
export function natalHouse(sign: number, fromSign: number): number {
  return ((sign - fromSign + 12) % 12) + 1;
}
export const padaOf = (lon: number): number => Math.floor(((((lon % 360) + 360) % 360) % (360 / 27)) / (360 / 108)) + 1;
export const meaningShort = (h: number): string =>
  A.HOUSE_MEANING[h - 1]!.split(',').slice(0, 2).join(',').toLowerCase();
export const houseTxt = (h: number): string => `${HOUSE_WORD[h - 1]} <small class="muted">(${meaningShort(h)})</small>`;
// Saturn's house from the natal Moon by the chosen convention
export const shaniRefPt = (nc: ChartRefs): ChartPoint => (S.shaniRef === 'lagna' ? nc.pts.Lagna : nc.pts.Moon);
export const shaniRefWord = (): string => (S.shaniRef === 'lagna' ? (EN() ? 'ascendant' : 'lagna') : 'Moon');
export const shaniHouse = (nc: ChartRefs, satPos: ChartPoint): number =>
  S.shani === 'degree'
    ? A.satDegHouse(satPos.lon, shaniRefPt(nc).lon)
    : natalHouse(satPos.d.sign, shaniRefPt(nc).d.sign);
export const shaniPeriods = (nc: ChartRefs) =>
  S.shani === 'degree' ? A.saturnDegreePeriods(shaniRefPt(nc).lon) : A.saturnPeriods(shaniRefPt(nc).d.sign);

// ---------- a planet crossing a point ----------
// natal degree matches by mode: conj = exact conjunction; deg30 = same degree in any rashi; aspects = 0/60/90/120/180
export const ASPECT_K: Record<string, number[]> = {
  conj: [0],
  deg30: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  aspects: [0, 2, 3, 4, 6, 8, 9, 10],
};
export const MODE_LABEL_: Record<string, string> = {
  conj: 'exact conjunction',
  deg30: 'same degree in any sign',
  aspects: 'aspects 0° · 60° · 90° · 120° · 180°',
};
/** the next (dir 1) or previous (dir -1) time graha `g` meets `target` in `mode`, before `limitJd`; null if none */
export function nextHit(
  g: Parameters<AstroAll['crossingMod']>[0],
  target: number,
  jd0: number,
  dir: number,
  limitJd: number,
  trueNode: boolean,
  mode: string,
) {
  const mod = mode === 'conj' ? 360 : 30,
    ok = ASPECT_K[mode]!;
  let t = jd0;
  for (let guard = 0; guard < 4000; guard++) {
    const c = A.crossingMod(g, target, mod, t, dir, limitJd, trueNode);
    if (!c) return null;
    if (ok.includes(c.k)) return c;
    t = c.jd + dir * 1e-4;
    if (dir > 0 ? t >= limitJd : t <= limitJd) return null;
  }
  return null;
}

// ---------- Pancha Pakshi ----------
// The fifth state's old name means "dying"; the page says "Weakest".
export const PAKSHI_RATE: Record<string, Record<string, [string, string]>> = {
  self: {
    Ruling: ['excellent', 'your bird rules'],
    Eating: ['good', 'your bird eats'],
    Walking: ['fair', 'your bird walks'],
    Sleeping: ['weak', 'your bird sleeps'],
    Weakest: ['avoid', 'your bird is at its weakest'],
  },
  friend: {
    Ruling: ['good', 'a friend rules'],
    Eating: ['good', 'a friend eats'],
    Walking: ['fair', 'a friend walks'],
    Sleeping: ['fair', 'a friend sleeps'],
    Weakest: ['weak', 'a friendly bird is at its weakest'],
  },
  enemy: {
    Ruling: ['avoid', 'an enemy rules'],
    Eating: ['weak', 'an enemy eats'],
    Walking: ['weak', 'an enemy walks'],
    Sleeping: ['fair', 'an enemy sleeps'],
    Weakest: ['fair', 'an enemy bird is at its weakest'],
  },
};
/** the visitor's bird: from the chart (Moon's star and fortnight) when there is one, else the one chosen by hand */
export function pakshiBird(nc?: { moonNak: number; tithi: number } | null) {
  if (nc)
    return {
      bird: A.birthBird(nc.moonNak, nc.tithi < 15 ? 'shukla' : 'krishna'),
      from: 'chart',
      paksha: nc.tithi < 15 ? 'shukla' : 'krishna',
    };
  if (S.pakshiBird) return { bird: S.pakshiBird, from: 'manual' };
  return null;
}

// ---------- tables of the day's windows, finds and charts ----------
// varjyam (tyajya) and amrit kalam (amrita ghatika): four ghatis in every nakshatra, starting this many ghatis (of the
// star's 60) into it. Mula carries a second varjyam at 56. The same two tables stand in the Telugu and Tamil almanacs,
// in PyJHora's port of Jagannatha Hora and behind Drik Panchang's Amrit Kalam (checked on 14 Nov 2025: 02:12–03:57).
export const TYAJYA = [
  50, 24, 30, 40, 14, 21, 30, 20, 32, 30, 20, 18, 21, 20, 14, 14, 10, 14, 20, 24, 20, 10, 10, 18, 16, 24, 30,
];
export const AMRITA = [
  42, 48, 54, 52, 38, 35, 54, 44, 56, 54, 44, 42, 45, 44, 38, 38, 34, 38, 44, 48, 44, 34, 34, 42, 40, 48, 54,
];
export const TONE_WORD: Record<string, string> = { good: 'Good', neutral: 'Neutral', bad: 'Go gently' };
export const SPECIAL_CATS: [string, string][] = [
  ['festivals', 'Festivals and jayantis'],
  ['vratas', 'Vratas: Ekadasi, Pradosham, Sankashti…'],
  ['weekday', 'Weekday specials: Somavati, Shani Trayodasi, Budha Ashtami…'],
  ['good', 'Auspicious day yogas: Siddha, Amrita, Sarvartha, Ravi, Pushkara…'],
  ['bad', 'Cautions: Dagdha, Visha, Mrityu, Panchaka, Gandamoola…'],
  ['name', 'One by name'],
];
export const WEEKDAY_SPECIALS = [
  'Somavati Amavasya',
  'Shani Amavasya',
  'Bhaumavati Amavasya',
  'Shani Pradosham (Shani Trayodasi)',
  'Soma Pradosham',
  'Budha Ashtami',
  'Bhanu Saptami',
  'Angaraka Chaturthi',
  'Angaraka Sankashti Chaturthi',
  'Guru Pushya',
  'Ravi Pushya',
  'Varalakshmi Vratam',
  'Sravana Somavaram',
  'Karthika Somavaram',
  'Sravana Mangalavaram',
];
export const VARGA_NAME: Record<number, string> = {
  1: 'Rashi',
  2: 'Hora',
  3: 'Drekkana',
  4: 'Chaturthamsa',
  7: 'Saptamsa',
  9: 'Navamsa',
  10: 'Dasamsa',
  12: 'Dwadasamsa',
  16: 'Shodasamsa',
  20: 'Vimsamsa',
  24: 'Chaturvimsamsa',
  27: 'Bhamsa',
  30: 'Trimsamsa',
  60: 'Shashtiamsa',
};
export const VARGA_USE: Record<number, string> = {
  1: 'the body, character and life as a whole',
  2: 'wealth',
  3: 'siblings, courage and effort',
  4: 'property, home and fortune',
  7: 'children and descendants',
  9: 'spouse, dharma and the real strength of each planet',
  10: 'career, status and public life',
  12: 'parents and lineage',
  16: 'vehicles, comforts and happiness',
  20: 'spiritual life and worship',
  24: 'learning and education',
  27: 'inner strengths and weaknesses',
  30: 'misfortunes and character flaws',
  60: 'past-life karma; the finest sieve for all matters',
};
/** a planet's label in a chart (the ascendant As, Muntha Mu) */
export const PL_AB: Record<string, string> = {
  Sun: 'Su',
  Moon: 'Mo',
  Mars: 'Ma',
  Mercury: 'Me',
  Jupiter: 'Ju',
  Venus: 'Ve',
  Saturn: 'Sa',
  Rahu: 'Ra',
  Ketu: 'Ke',
  Lagna: 'As',
  Muntha: 'Mu',
};
// South Indian chart: fixed boxes, Pisces top-left, Aries next, clockwise (a 4×4 grid row by row; -1 in the middle)
export const SOUTH_ORDER = [11, 0, 1, 2, 10, -1, -1, 3, 9, -1, -1, 4, 8, 7, 6, 5];

// ---------- the interface's words and icons ----------
export const ICON_SUN =
  '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
export const ICON_LEAF =
  '<path d="M4 7c5-3 11-3 16 0v10c-5-3-11-3-16 0z"/><circle cx="7" cy="12" r=".8" fill="currentColor"/><circle cx="17" cy="12" r=".8" fill="currentColor"/><path d="M9.5 10.5h5M9.5 13.5h4"/>';
export const ICON_MOON = '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>';
export const SKIN_NAMES: Record<string, string> = {
  dark: 'Night',
  light: 'Dawn',
  manuscript: 'Manuscript',
  red: 'Night vision',
  auto: 'Match device',
};
export const GHOST =
  '<svg class="dv dv-ghost" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><path d="M24 33.5s-7-6.6-7-12a7 7 0 0 1 14 0c0 5.4-7 12-7 12z"/><circle class="dot" cx="24" cy="21.5" r="2.3"/></svg>';
export const ALERT_RULES: [string, string][] = [
  ['chandrashtama', 'Chandrashtama (Moon 8th from yours)'],
  ['janmaNak', 'Moon in your birth star'],
  ['ingress', 'Jupiter, Saturn, Rahu, Ketu change sign'],
  ['station', 'Planets turning retrograde or direct'],
  ['natalHit', 'Slow planets exactly on your natal degrees, stars and quarters'],
  ['eclipse', 'Eclipses'],
  ['eclipseVisibleOnly', '— only those visible from my location'],
  ['dasha', 'New major and sub-periods'],
  ['sadeSati', 'Sade Sati, Ardhashtama, Ashtama phase changes'],
  ['festivals', 'Festivals and vratas'],
  ['personal', 'Your star and tithi days'],
];
/** the glyph an alert of each rule shows (null: the rule's planet) */
export const ALERT_ICON: Record<string, string | null> = {
  chandrashtama: 'Moon',
  janmaNak: 'Moon',
  ingress: null,
  station: null,
  natalHit: null,
  eclipse: null,
  dasha: null,
  sadeSati: 'Saturn',
  festival: null,
  personal: 'Moon',
};
/** the engine's and the classical tools' self-tests, together */
export const allTests = () => GG.runSelfTest().concat(A.runSelfTest());
