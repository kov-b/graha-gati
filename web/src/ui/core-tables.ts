// The interface's tables and chart helpers: the settings groups, experience
// levels, page intros, find tables, birth-chart sections, dasha levels, sources and glossary (its data in
// words/gloss.json), and the moment, chart-point and link helpers built on them.
import { DAY, NATAL_ORDER, dayToYMD, esc, zglyph } from './core-basics';
import { LV, WEEKDAY_SPECIALS, degMin } from './core-common';
import { A, GG, S } from './core-state';
import { T, padaName, rashiPrimary, tr } from './core-words';
import GLOSSARY from './words/gloss.json';

// ---------- the ribbon's range: 1 January 1900 to the last minute of 31 December 2100 ----------
export const T_MIN = Date.UTC(1900, 0, 1) / DAY;
export const T_MAX = Date.UTC(2100, 11, 31) / DAY + 1439 / 1440;

// ---------- calendar helpers ----------
export const clampT = (T: number): number => Math.min(T_MAX, Math.max(T_MIN, T));
export const dayOf = (T: number): number => Math.floor(T + 1e-9);
/** a moment of the ribbon (days since 1970-01-01 on the visitor's clock) */
export interface Instant {
  ms: number;
  jd: number;
  dayNum: number;
  y: number;
  m: number;
  d: number;
  wd: number;
  h: number;
  mi: number;
}
export function instant(T: number): Instant {
  const dayNum = dayOf(T);
  let minF = Math.round((T - dayNum) * 1440 * 1e5) / 1e5;
  if (minF < 0) minF = 0;
  if (minF > 1439.9999) minF = 1439.9999;
  const [y, m, d, wd] = dayToYMD(dayNum);
  const h = Math.floor(minF / 60),
    mi = Math.floor(minF % 60);
  const ms = GG.zonedToUtc(y, m, d, h, mi, S.tz) + (minF - Math.floor(minF)) * 60000;
  return { ms, jd: GG.msToJd(ms), dayNum, y, m, d, wd, h, mi };
}

// ---------- formatting ----------
export const posText = (lon: number): string => {
  const d = GG.describe(lon);
  return `${rashiPrimary(d.sign)} ${degMin(d.deg)}`;
};
/** where a change goes: the pada, with the sign when the sign changes too */
export function changeTarget(e: { to: number; signCh?: boolean }): string {
  const p = e.to;
  return e.signCh ? `${rashiPrimary(Math.floor(p / 9))} · ${padaName(p)}` : padaName(p);
}
export const signHTML = (i: number, txt?: string | null): string =>
  `<span class="zg">${zglyph(i)}<span>${txt == null ? rashiPrimary(i) : txt}</span></span>`;

/** a choice that stands on the page itself, beside what it changes. It is the same setting as in Settings */
const pick = (
  key: string,
  label: string,
  options: readonly (readonly [string, string])[],
  now: string,
  cls = '',
): string =>
  `<select class="sel sm${cls}" data-set="${key}" aria-label="${esc(tr(label))}">${options.map(([value, name]) => `<option value="${value}"${value === now ? ' selected' : ''}>${esc(tr(name))}</option>`).join('')}</select>`;
/** the style of the charts, chosen beside a chart: the same setting as in Settings */
export const stylePick = (): string =>
  pick(
    'chartStyle',
    'Chart style',
    [
      ['south', 'South Indian'],
      ['north', 'North Indian'],
      ['east', 'East Indian'],
    ],
    S.chartStyle || 'south',
  );
/** how deep the pages go. A press opens the other two right there, and nobody is sent to Settings for it (the owner's wish, 31 December 2026) */
export const levelPick = (): string =>
  pick(
    'level',
    'Experience level',
    [
      ['1', 'Beginner'],
      ['2', 'Intermediate'],
      ['3', 'Advanced'],
    ],
    String(S.level),
    ' lvl-pick',
  );
// every other page opens with a plain title, the way a product page does
export const INTROS: Record<string, [string, (pl?: string | null, nm?: string | null) => string]> = {
  panchang: [
    'Almanac.',
    (pl) => `The Moon, the festivals, and the good and bad hours of the day${pl ? ` for ${pl}` : ''}.`,
  ],
  month: ['Month.', () => 'The Moon day by day, and which days suit what.'],
  events: ['Events.', () => "Festivals, eclipses and the sky's big moments ahead."],
  find: ['Find.', () => 'Search the sky for the moment you need.'],
  natal: ['My day.', () => "Today's planets over your birth chart (transits)."],
  kundali: [
    'Birth chart.',
    (_pl, nm) => `${nm ? `${nm}'s` : 'Your'} birth chart (kundali), read the classical Indian way.`,
  ],
};
export const PLAY_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5v14l12-7z"/></svg>';
export const PAUSE_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';

// ---------- find ----------
// Build 63: one set of activity rules. Where B. V. Raman's Muhurtha gives an event its stars, lunar days and weekdays
// (the Muhurta section's table, muhurta.js), Good days and Find use those same lists; the three activities that table does
// not cover keep the app's general lists. Built on first use, after both tables exist.
export interface ActivityRule {
  label: string;
  naks: number[];
  tithis: number[];
  wds: number[];
  strict: boolean;
}
export const MUHURTA_OWN: Record<string, ActivityRule> = {
  general: {
    label: 'Any auspicious work',
    naks: [0, 3, 4, 6, 7, 11, 12, 13, 14, 16, 20, 21, 22, 25, 26],
    tithis: [2, 3, 5, 7, 10, 11, 13, 15],
    wds: [1, 3, 4, 5],
    strict: false,
  },
  property: {
    label: 'Buying land or a house',
    naks: [3, 4, 6, 7, 9, 11, 12, 13, 14, 16, 20, 21, 22, 23, 25, 26],
    tithis: [2, 3, 5, 7, 10, 11, 13, 15],
    wds: [1, 3, 4, 5],
    strict: false,
  },
  business: {
    label: 'Opening a business or shop',
    naks: [0, 3, 4, 6, 7, 11, 12, 13, 14, 16, 20, 25, 26],
    tithis: [1, 2, 3, 5, 7, 10, 11, 13, 15],
    wds: [1, 3, 4, 5],
    strict: false,
  },
};
// [key here, the Muhurta section's event, flags the day score uses]
export const MUHURTA_FROM_MEV: [string, string, { strict: boolean; chaturmasya?: boolean; panchaka?: boolean }][] = [
  ['marriage', 'marriage', { strict: true, chaturmasya: true }],
  ['griha', 'griha', { strict: true, chaturmasya: true, panchaka: true }],
  ['travel', 'travel', { strict: false, panchaka: true }],
  ['vehicle', 'vehicle', { strict: false, panchaka: true }],
  ['education', 'vidyarambha', { strict: false }],
  ['naming', 'namakarana', { strict: false }],
];
export const FIND_TYPES_FN = (): [string, string | undefined][] => [
  ['muhurta', 'Good days for an activity (muhurta)'],
  ['special', 'Festivals, vratas and day yogas'],
  ['enter-sign', T('enterSign')],
  ['enter-nak', T('enterNak')],
  ['station', T('station')],
  ['pair', 'Two planets meet (conjunction or aspect)'],
  ['combust', 'Combustion (moudhyam) begins or ends'],
  ['moon-nak', T('moonNak')],
  ['tithi', T('tithi')],
  ['nitya-yoga', `${T('yoga')} (Vyatipata, Vaidhriti, Siddhi…)`],
  ['bhadra', 'Bhadra (Vishti karana) periods'],
  ['sankranti', T('sankrantiFind')],
  ['eclipse', 'Eclipses'],
  ['yoga-day', 'Guru Pushya / Ravi Pushya'],
  ['natal-moon', T('natalMoon')],
  ['natal-starday', 'My star birthday (birth star in my birth month)'],
  ['natal-ch8', 'Chandrashtama days (Moon 8th from my Moon)'],
  ['natal-cross', 'Transit over my natal degree'],
];
/** every special day Find can look for by name, in alphabetical order */
export const SPECIAL_NAMES = (): string[] => {
  const names = new Set(
    A.OBSERVANCES.map((o) => o[2] as string).concat(
      [
        'Vaikuntha Ekadasi (Mukkoti)',
        'Ekadasi',
        'Pradosham',
        'Sankashtahara Chaturthi',
        'Krishna Janmashtami (Smarta)', // when the traditions differ (decision N1)
        'Amavasya',
        'Pournami',
        'Bhogi',
        'Makara Sankranti (Pongal) · Uttarayana begins',
        'Adhika masa',
      ],
      WEEKDAY_SPECIALS,
      [
        'Amrita Siddhi',
        'Sarvartha Siddhi',
        'Siddha yoga',
        'Tripushkara yoga',
        'Dwipushkara yoga',
        'Ravi yoga',
        'Dagdha tithi',
        'Hutashana yoga',
        'Visha yoga',
        'Krakacha yoga',
        'Mrityu yoga',
        'Yamaghanta yoga',
        'Gandamoola star',
        'Panchaka',
        'Vyatipata yoga',
        'Vaidhriti yoga',
        'Bhadra (Vishti karana)',
      ],
    ),
  );
  return Array.from(names).sort((a, b) => a.localeCompare(b));
};
/** a select field of the find form */
export const sel = (
  id: string,
  label: string,
  opts: readonly (readonly [string | number, string])[],
  val: unknown,
): string =>
  `<div class="field"><label for="f-${id}">${label}</label><select id="f-${id}" data-f="${id}">${opts.map(([v, l]) => `<option value="${v}"${String(v) === String(val) ? ' selected' : ''}>${l}</option>`).join('')}</select></div>`;
// quick searches: one tap fills the form and runs it
export const FIND_QUICK = (): [string, Record<string, string | number>][] => [
  ['Next Ekadasi', { type: 'special', special: 'name', specialName: 'Ekadasi', dir: 'fwd' }],
  ['Next full Moon', { type: 'special', special: 'name', specialName: 'Pournami', dir: 'fwd' }],
  ['Next new Moon', { type: 'special', special: 'name', specialName: 'Amavasya', dir: 'fwd' }],
  ['Pradosham', { type: 'special', special: 'name', specialName: 'Pradosham', dir: 'fwd' }],
  ['Festivals ahead', { type: 'special', special: 'festivals', dir: 'fwd' }],
  ['Eclipses, next two years', { type: 'eclipse', yfrom: new Date().getFullYear(), yto: new Date().getFullYear() + 2 }],
  ['Mercury retrograde', { type: 'station', graha: 'Mercury', kind: 'R', dir: 'fwd' }],
  ['Jupiter changes sign', { type: 'enter-sign', graha: 'Jupiter', sign: 'any', dir: 'fwd' }],
  ['Saturn changes sign', { type: 'enter-sign', graha: 'Saturn', sign: 'any', dir: 'fwd' }],
  ['Next sankranti', { type: 'sankranti', sign: 'any', dir: 'fwd' }],
  ['Guru Pushya', { type: 'yoga-day', yogaDay: 'guru', dir: 'fwd' }],
  ['Marriage dates', { type: 'muhurta', act: 'marriage', mwin: 180 }],
];

// ---------- birth chart tab: sections, sidebar, builders ----------
// the transit half's own reading of your chart: only what moves with the sky. The birth chart itself (its picture, planets,
// strength, divisions, periods and the year chart) lives in the Kundali half (Build 39).
/** [id, title, what it shows, the level it opens at] */
export const NATAL_SECTIONS = (): [string, string, string, number][] => [
  ['nHero', tr('Today'), "Your chart under today's sky", 1],
  ['nPower', tr('Transit power'), 'When the slow planets press on your chart', 1],
  ['nWeek', tr('Week ahead'), 'Seven days, each scored', 1],
  ['nNotes', tr('Notes'), "The astrologer's checks for this moment", 1],
  ['nAhead', tr('Ahead'), 'The transit calendar', 1],
  ['nAlerts', tr('Alerts'), 'Reminders and calendar export', 1],
  ['nGochara', tr('Gochara'), 'Transit results from your Moon', 2],
  ['nHouses', tr('Houses'), 'Transits and aspects by house', 2],
  ['nLords', tr('Period lords'), 'Where the running lords travel', 2],
  ['nShani', tr('Saturn'), 'By sign, degree or star', 2],
  ['nAV', tr('Transit points'), 'Ashtakavarga strength of each transit', 2],
  ['nSudarshana', tr('Sudarshana'), 'Transits on the three wheels', 2],
  ['nSBC', tr('Sarvatobhadra'), 'Vedhas on your points', 2],
  ['nKota', tr('Kota chakra'), 'The fort and its besiegers', 2],
  ['natalCross', tr('Crossings'), 'Transits over natal degrees', 2],
  ['nVarga', tr('Vargas'), 'Transits in the divisional signs', 3],
];
/** the birth-chart section shown: the chosen one if the level opens it, 'all', or the first */
export function natalSection(): string {
  const L = LV(),
    secs = NATAL_SECTIONS().filter((x) => x[3] <= L);
  if (S.natalSec === 'all') return 'all';
  return secs.some((x) => x[0] === S.natalSec) ? S.natalSec! : 'nHero';
}
/** [key, abbreviation, name] of the five dasha levels */
export const DASHA_LEVELS = (): [string, string | undefined, string | undefined][] => [
  ['MD', T('mdAb'), T('md')],
  ['AD', T('adAb'), T('ad')],
  ['PD', T('pdAb'), T('pd')],
  ['SD', T('sdAb'), T('sd')],
  ['PrD', T('prAb'), T('pr')],
];
/** a period of a dasha (a Julian-day span) */
type Period = Parameters<(typeof A)['subPeriods']>[0];
// running chain of period indexes: [mdIdx, adIdx, pdIdx, sdIdx, prIdx]
export function dashaChain(nc: { dasha: { md: Period[] } }, jd: number, depth: number): number[] {
  const chain: number[] = [];
  let list = nc.dasha.md;
  for (let d = 0; d <= depth; d++) {
    const i = list.findIndex((p) => jd >= p.start && jd < p.end);
    if (i < 0) break;
    chain.push(i);
    const per = list[i]!;
    if (d < depth) list = A.subPeriods(per, DASHA_LEVELS()[d + 1]![0]);
  }
  return chain;
}

// ---------- chart renderers (South, North, East Indian) over a generic point list ----------
/** a point to draw: a graha (or the ascendant) at a longitude; tr marks a transit overlay (italic) */
export interface ChartInput {
  id: string;
  lon: number;
  retro: boolean;
  tr: boolean;
}
/** a point in its sign's cell: its degree in the varga's sign */
export interface Cell {
  id: string;
  deg: number | null;
  retro: boolean;
  tr: boolean;
}
// points: [{id, lon, retro, tr}]; tr marks a transit overlay (italic). Returns per-sign cells for the varga D.
export function buildCells(points: readonly ChartInput[], D: number): Cell[][] {
  const cells = Array.from({ length: 12 }, (): Cell[] => []);
  for (const p of points) {
    const vl = D === 1 ? p.lon : A.vargaLon(p.lon, D);
    cells[A.vargaSign(p.lon, D)]!.push({
      id: p.id,
      deg: vl == null ? null : Math.floor(((vl % 30) + 30) % 30),
      retro: !!p.retro,
      tr: !!p.tr,
    });
  }
  return cells;
}
/** the sky's positions as the engine gives them */
interface SkyPositions {
  pos: { g: { id: string; node?: boolean }; lon: number; speed: number }[];
}
export const natalPoints = (
  nc: { pts: Record<string, { lon: number; retro?: boolean }> },
  P: SkyPositions,
  showTr: boolean,
): ChartInput[] =>
  NATAL_ORDER.map((id) => ({ id, lon: nc.pts[id]!.lon, retro: !!nc.pts[id]!.retro, tr: false })).concat(
    showTr ? P.pos.map((p) => ({ id: p.g.id, lon: p.lon, retro: p.speed < 0 && !p.g.node, tr: true })) : [],
  );
export const skyPoints = (P: SkyPositions, ascLon: number | null | undefined): ChartInput[] =>
  (ascLon == null ? [] : [{ id: 'Lagna', lon: ascLon, retro: false, tr: false }]).concat(
    P.pos.map((p) => ({ id: p.g.id, lon: p.lon, retro: p.speed < 0 && !p.g.node, tr: false })),
  );

// ---------- experience level ----------
export const LEVEL_INFO: ({ name: string; blurb: string } | null)[] = [
  null,
  {
    name: 'Beginner',
    blurb:
      'Where each planet is, in which sign and star, when it moves next, the sky drawn as a chart, sunrise, Rahu kalam, choghadiya, Gowri panchangam, the five birds, the lunar day, today by Moon sign, eclipses as seen from your place, the festivals and special days of the almanac, and personal alerts you can send to your calendar. Plain words, short explanations.',
  },
  {
    name: 'Intermediate',
    blurb:
      'The next level adds how strong each planet is, the full almanac, regional hours and more of the birth chart, with the Sanskrit terms.',
  },
  {
    name: 'Advanced',
    blurb:
      'Opens everything: star and sub lords, aspects, planetary war, vargottama, divisional charts D1–D60, bhava chalit with Sripati or Placidus cusps, Shadbala, ashtakavarga points with kakshya, murthi of sign entries, sub-sub periods, natal degree hits with degree and aspect matching, and the calculation options.',
  },
];

// ---------- settings ----------
/** a setting's row: its key, label, choices [value (a string, number or switch), label], an optional hint and the level it shows from */
export interface OptRow {
  key: string;
  label: string;
  opts: [string | number | boolean, string][];
  hint?: string;
  lvl?: number;
}
/** one setting: its name, its choices side by side, and what they mean below */
export const settingRow = (o: OptRow): string => {
  const wide = o.opts.length > 5,
    at = o.lvl ? ` data-lvl="${o.lvl}"` : '';
  const choices = o.opts
    .map(([value, name]) => `<button type="button" data-set="${o.key}" data-val="${String(value)}">${name}</button>`)
    .join('');
  return `<div class="set-row${wide ? ' set-wide' : ''}"${at}><span>${o.label}</span><div class="seg sm${wide ? ' seg-wrap' : ''}" role="group" aria-label="${o.label}">${choices}</div></div>${o.hint ? `<p class="hint"${at}>${o.hint}</p>` : ''}`;
};
/** The languages that can be chosen. The other eight stay in words/ and come back when they are named here (ADR 0175) */
export const SHOWN_LANGUAGES: string[] = ['en'];
export const languageRow: OptRow = {
  key: 'lang',
  label: 'Language',
  opts: [
    ['en', 'English'],
    ['hi', 'हिन्दी'],
    ['te', 'తెలుగు'],
    ['ta', 'தமிழ்'],
    ['kn', 'ಕನ್ನಡ'],
    ['ml', 'മലയാളം'],
    ['mr', 'मराठी'],
    ['gu', 'ગુજરાતી'],
    ['bn', 'বাংলা'],
  ],
  hint: "Names, labels and titles switch to the language's own script and almanac words (Tamil, Malayalam and Bengali use their own star names; Gujarati its sud and vad halves); the longer explanations stay in English. The Almanac adds that region's calendar first under Calendars. Numbers stay in the Latin digits panchangs print.",
};
export const OPT_GROUPS: Record<string, OptRow[]> = {
  setDisplay: [
    ...(SHOWN_LANGUAGES.length > 1 ? [languageRow] : []),
    {
      key: 'level',
      label: 'Experience level',
      opts: [
        [1, 'Beginner'],
        [2, 'Intermediate'],
        [3, 'Advanced'],
      ],
      hint: 'Beginner shows the essentials in plain words. Intermediate adds dignities, the full almanac, month view, search and the birth-chart basics. Advanced opens everything: star and sub lords, aspects, ashtakavarga, dasha detail, natal hits and calculation options.',
    },
    {
      key: 'terms',
      label: 'Terminology',
      opts: [
        ['en', 'English'],
        ['sa', 'Sanskrit'],
      ],
      hint: 'English words wherever they exist (Ascendant, Exalted, Lunar day), the names of the almanacs where they do not (Pushyami, Elinati Shani, Rahu kalam). Sanskrit uses the classical terms.',
    },
    {
      key: 'names',
      label: 'Sign names',
      opts: [
        ['sa', 'Sanskrit'],
        ['en', 'English'],
        ['both', 'Both'],
      ],
    },
    {
      key: 'deg',
      label: 'Degrees',
      opts: [
        ['dms', 'D°M′S″'],
        ['dec', 'Decimal'],
      ],
      lvl: 2,
    },
    {
      key: 'density',
      label: 'Planet rows',
      opts: [
        ['detailed', 'Detailed'],
        ['compact', 'Compact'],
      ],
      hint: 'Detailed rows carry the dignity, combustion, conjunction and natal tags.',
      lvl: 2,
    },
    {
      key: 'explain',
      label: 'Explanations',
      opts: [
        [true, 'Show'],
        [false, 'Hide'],
      ],
      hint: 'Adds a short plain-language line under each section.',
    },
    {
      key: 'strip',
      label: 'Sky strip',
      opts: [
        [true, 'Show'],
        [false, 'Hide'],
      ],
      lvl: 2,
    },
    {
      key: 'theme',
      label: 'Skin',
      opts: [
        ['dark', 'Night'],
        ['light', 'Dawn'],
        ['manuscript', 'Manuscript'],
        ['red', 'Night vision'],
        ['auto', 'Match device'],
      ],
      hint: 'Night: indigo sky with conch-white text and gold. Dawn: pale sky with indigo ink. Manuscript: palm-leaf ground, lampblack ink, vermilion and orpiment accents. Night vision turns everything red so your eyes stay adapted to the dark while you look up.',
    },
    {
      key: 'motion',
      label: 'Motion',
      opts: [
        ['auto', 'Match device'],
        ['full', 'Full'],
        ['reduced', 'Reduced'],
      ],
      hint: "Rows and charts glide in as they scroll into view, and the skin change cross-fades. Reduced turns every movement off; Match device follows your phone or computer's reduce-motion setting.",
    },
    {
      key: 'clock',
      label: 'Clock',
      opts: [
        ['24', '24-hour'],
        ['12', '12-hour'],
      ],
    },
    {
      key: 'textSize',
      label: 'Text size',
      opts: [
        ['std', 'Standard'],
        ['large', 'Large'],
        ['xl', 'Larger'],
      ],
      hint: 'Scales the whole page, header and timeline included, for easier reading.',
    },
    {
      key: 'chartStyle',
      label: 'Chart style',
      opts: [
        ['south', 'South Indian'],
        ['north', 'North Indian'],
        ['east', 'East Indian'],
      ],
      hint: 'South Indian: signs in fixed boxes, Aries second from the top left. North Indian: houses fixed, the ascendant always in the top diamond, sign numbers written in. East Indian (Bengal, Odisha): signs fixed, Aries at the top centre, corner boxes split.',
    },
  ],
  setCalc: [
    {
      key: 'ayan',
      label: 'Ayanamsa',
      opts: [
        ['lahiri', 'Lahiri'],
        ['drik', 'Lahiri as Drik'],
        ['truecitra', 'True Chitra'],
        ['kp', 'KP'],
        ['raman', 'Raman'],
        ['yukteshwar', 'Yukteshwar'],
        ['bhasin', 'Bhasin'],
      ],
      hint: 'Lahiri (Chitrapaksha) is the Indian government standard. Lahiri as Drik is the value Drik Panchang uses: 23″ ahead of standard Lahiri and without nutation, which moves its sankranti moments about 6 to 9 minutes later. True Chitrapaksha holds the star Spica at exactly 180°, about 1′ behind Lahiri today. Krishnamurti (KP) sits about 6′ behind it, Raman about 1°27′ behind, Yukteshwar 14′ ahead, Bhasin 13′ behind; every sign, star and quarter here shifts by exactly that amount. The page reloads at the same moment.',
      lvl: 2,
    },
    {
      key: 'node',
      label: 'Rahu & Ketu',
      opts: [
        ['mean', 'Mean node'],
        ['true', 'True node'],
      ],
      hint: 'The mean node moves backward at a steady rate. The true node wobbles around it.',
      lvl: 3,
    },
    {
      key: 'nodeAsp',
      label: 'Rahu & Ketu aspects',
      opts: [
        ['579', '5th, 7th, 9th'],
        ['7', '7th only'],
        ['none', 'None'],
      ],
      hint: 'Traditions differ on whether the nodes cast aspects. Many give them the 5th, 7th and 9th, like Jupiter; some the 7th only; others none. The choice applies on every screen and in Astro AI.',
      lvl: 2,
    },
    {
      key: 'sunrise',
      label: 'Sunrise',
      opts: [
        ['limb', 'Upper limb + refraction'],
        ['center', "Sun's centre, no refraction"],
      ],
      hint: 'Most almanacs and panchang sites use the upper limb with refraction; some traditional panchangs use the centre of the disc.',
      lvl: 3,
    },
    {
      key: 'region',
      label: 'Regional profile',
      opts: [
        ['', 'Not set'],
        ['north', 'North India'],
        ['telugu', 'Telugu · Kannada'],
        ['tamil', 'Tamil'],
        ['kerala', 'Kerala'],
        ['bengal', 'Bengal'],
      ],
      hint: 'Sets the regional defaults in one step: North India uses purnimanta months, the North Indian chart and Ashtakoota matching; Telugu and Kannada amanta months and the South Indian chart; Tamil and Kerala amanta months, the South Indian chart and the ten poruthams; Bengal amanta months, the East Indian chart and Ashtakoota. Each setting can still be changed on its own. All dates are Drik (astronomical); temple almanacs in the Vakya tradition can differ by a day.',
      lvl: 2,
    },
    {
      key: 'masa',
      label: 'Lunar month',
      opts: [
        ['amanta', 'Amanta'],
        ['purnimanta', 'Purnimanta'],
      ],
      hint: 'Amanta months end at Amavasya (south and west India); purnimanta months end at Purnima (north India).',
      lvl: 2,
    },
    {
      key: 'dashaYear',
      label: 'Dasha year',
      opts: [
        ['solar', '365.25 days'],
        ['savana', '360 days'],
      ],
      lvl: 3,
    },
    {
      key: 'shaniRef',
      label: 'Sade Sati counted from',
      lvl: 2,
      opts: [
        ['moon', 'Moon'],
        ['lagna', 'Ascendant'],
      ],
      hint: "The texts count Saturn's Sade Sati, Ardhashtama and Ashtama from the natal Moon; some astrologers also read them from the ascendant.",
    },
    {
      key: 'shani',
      label: 'Saturn periods',
      lvl: 3,
      opts: [
        ['rashi', 'By sign'],
        ['degree', 'By degree'],
        ['nakshatra', 'By star'],
      ],
      hint: "By degree uses 30° houses centred on the Moon's exact degree, so Sade Sati is Saturn within 45° of the Moon. By star lists Saturn's passage through each nakshatra with its tara from your birth star.",
    },
    {
      key: 'houseSys',
      label: 'House cusps (bhava)',
      lvl: 3,
      opts: [
        ['sripati', 'Sripati'],
        ['placidus', 'Placidus (KP)'],
        ['equal', 'Equal'],
      ],
      hint: 'How the bhava chalit chart, dig bala and the sahams place their cusps. Sripati trisects the quadrants (the Indian default); Placidus is the KP convention; equal takes 30° from the ascendant degree.',
    },
    {
      key: 'varshaPlace',
      label: 'Year chart cast for',
      lvl: 2,
      opts: [
        ['birth', 'Birth place'],
        ['current', 'My location'],
      ],
      hint: 'The Tajika year chart is cast where the person is at the solar return. Birth place is the common software default; pick My location to use the place set in the header.',
    },
    {
      key: 'karakas',
      label: 'Chara karakas',
      lvl: 2,
      opts: [
        ['8', 'Eight, with Rahu'],
        ['7', 'Seven, no nodes'],
      ],
      hint: "Which planets compete to be the Atmakaraka and the other Jaimini karakas. BPHS gives both counts. Eight: Sun to Saturn and Rahu, Rahu's degree counted from the end of its sign because it moves backward, so a Rahu early in a sign can be the Atmakaraka. Seven: Sun to Saturn, no node, and the Matrikaraka and Putrakaraka as one karaka. Ketu is never a chara karaka. Changes the Atmakaraka, the Karakamsa and the karaka table.",
    },
    {
      key: 'avLists',
      label: 'Ashtakavarga lists',
      lvl: 3,
      opts: [
        ['bphs', 'BPHS (Sharma)'],
        ['common', 'Brihat Jataka'],
      ],
      hint: "Four contributor entries differ between the Brihat Parashara Hora Shastra (Girish Chand Sharma edition, ch. 68) and the Brihat Jataka (ch. 9), whose tables most programs use: in the Moon's table the 9th from the Moon is the Moon's own point (not Mars's) and Jupiter gives the 2nd (not the 12th); in Venus's table Mars gives the 4th (not the 5th). Totals are unchanged; a few signs shift by one point. Applies to both halves of the app.",
    },
    {
      key: 'crossMode',
      label: 'Natal hits',
      lvl: 3,
      opts: [
        ['conj', 'Exact conjunction'],
        ['deg30', 'Same degree, any rashi'],
        ['aspects', 'Aspects'],
      ],
      hint: 'What counts as a transit hitting a natal degree, in the day log, the detail panel and the Natal tab.',
    },
  ],
};

// ---------- glossary ----------
export const GLOSS_EN: Record<string, string> = GLOSSARY.GLOSS_EN;
/** [key, title, Sanskrit, explanation] */
export const GLOSS = GLOSSARY.GLOSS as [string, string, string, string][];
// ---------- glossary in Telugu and Hindi (Build 63) ----------
// [title, explanation] for every GLOSS entry, translated from the English text in app.js; every number, degree and count
// was checked against the English by script. The English original stays one tap away under each entry.
// (JSON types its pairs as string arrays)
export const GLOSS_L10N = GLOSSARY.GLOSS_L10N as unknown as Record<string, Record<string, [string, string]>>;

// ---------- Build 52: where each reading comes from ----------
// One registry for every rule the readings rest on: the text, the chapter as numbered in the edition the app was
// built from, and what is still missing. No verse number appears unless it has been read in the book: the registry
// holds none yet, and each one is filled from a copy of the text (yours, through the popover, kept until you close this tab
// and copied out with "Copy my notes" so it can be built into the app). Readings are paraphrased, never quoted.
/** a book: title, author, edition, short name and how its chapters are numbered */
export interface Book {
  t: string;
  a: string;
  ed: string;
  s: string;
  num?: string;
}
export const SRC_BOOKS: Record<string, Book> = {
  BPHS: {
    t: 'Brihat Parashara Hora Shastra',
    a: 'attributed to Parashara; the text in its present form is medieval',
    ed: "Girish Chand Sharma's English translation (Sagar Publications)",
    s: 'BPHS',
    num: 'Chapter numbers follow the Sharma edition. Other translations number some chapters differently, so check the chapter in your own copy.',
  },
  BJ: {
    t: 'Brihat Jataka',
    a: 'Varahamihira, 6th century',
    ed: "N. Chidambaram Iyer's translation (1885), out of copyright",
    s: 'Brihat Jataka',
  },
  BS: { t: 'Brihat Samhita', a: 'Varahamihira, 6th century', ed: '', s: 'Brihat Samhita' },
  PD: { t: 'Phaladeepika', a: 'Mantreswara, medieval south India', ed: '', s: 'Phaladeepika' },
  JUS: { t: 'Jaimini Upadesa Sutras', a: 'Jaimini', ed: '', s: 'Jaimini Sutras' },
  SS: {
    t: 'Surya Siddhanta',
    a: 'the classical astronomical canon',
    ed: "Ebenezer Burgess's translation (1860), out of copyright",
    s: 'Surya Siddhanta',
  },
};
export const citeKey = (key: string, sub?: string | number | null): string =>
  sub == null || sub === '' ? key : `${key}|${sub}`;
