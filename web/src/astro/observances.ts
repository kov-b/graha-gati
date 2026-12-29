// Festivals and observances (amanta months; the tithi at sunrise unless the rule says otherwise), and the day context
// they are read from: the tithi and nakshatra at the key moments of a local day.
import { GG, graha, NAK, SIGNS_SA } from './gg';
import { moonrise } from './moon';
import { lunarMonth, MONTH_NAMES, karanaIdx, tithiIdx, tithiInfo, yogaIdx } from './panchanga';
import FROM_THE_EDITION from './rashtriya-panchang.json';
import { findIdxChange } from './search';
import { sunEvent } from './sun';

/**
 * [month 0..11 Chaitra..Phalguna, tithi 0..29, name, note, kind, rule, special nakshatra, special text]. The rule is
 * when the tithi must prevail: rise (at sunrise; a tithi that starts and ends between two sunrises counts on the day
 * it starts), noon (madhyahna), aparahna (afternoon), pradosha (dusk), nishita (midnight), arunodaya (pre-dawn),
 * sunset, noonFirst (the first noon), moonrise and holika (below). The rules for Holi, Karva Chauth, Sankashti
 * Chaturthi and Krishna Janmashtami are Graha Gati's own (decision N1,
 * docs/decisions.md):
 * - moonrise: the evening's moonrise, between sunset and the next sunrise (moon.ts). When two evenings' moonrises fall
 *   in the tithi, the first; when none does, the evening the tithi holds at sunset. Without a place, dusk stands in.
 * - Holi is Pratipada at sunrise: when the Purnima still holds the morning after Holika Dahan, Holi waits a day.
 * - Krishna Janmashtami: Smarta at midnight, Vaishnava at sunrise; both shown, labelled, when they differ.
 * - aparahnaCover (Bhai Duj): the day whose afternoon (0.6 to 0.8 of daylight) the tithi covers most.
 * - Onam: Thiruvonam (Shravana) at sunrise with the Sun in Simha (Chingam), the first such sunrise.
 * - Holika Dahan's note gives the time Bhadra ends when it covers the dusk and ends before sunrise.
 */
type Observance = [number, number, string, string, string, string?, number?, string?];
const JANMASHTAMI = 'Krishna Janmashtami';
const SMARTA = 'Krishna Janmashtami (Smarta)';
const VAISHNAVA = 'Krishna Janmashtami (Vaishnava)';
const BOTH = 'Smarta and Vaishnava keep the same day';
export const OBSERVANCES: Observance[] = [
  [0, 0, 'Ugadi', 'Telugu new year · Chaitra Navaratri begins', 'festival'],
  [0, 8, 'Sri Rama Navami', 'Navami at midday', 'festival', 'noon', 6, 'Punarvasu today: the full Rama Navami yoga'],
  [0, 14, 'Chaitra Pournami', 'Hanuman Jayanti in the north', 'festival'],
  [
    1,
    2,
    'Akshaya Tritiya',
    'the most prized muhurta of the year',
    'festival',
    'noon',
    3,
    'with Rohini today: its strongest form',
  ],
  [1, 13, 'Narasimha Jayanti', 'Chaturdasi at sunset', 'festival', 'sunset'],
  [1, 14, 'Buddha Pournami', 'Vaishakha Pournami', 'festival'],
  [1, 24, 'Hanuman Jayanti (Telugu)', 'Vaishakha Bahula Dasami', 'festival'],
  [1, 29, 'Shani Jayanti', 'Vaishakha Amavasya (amanta)', 'festival'],
  [3, 1, 'Jagannath Ratha Yatra', '', 'festival'],
  [3, 10, 'Toli Ekadasi (Devashayani)', 'Chaturmasya begins', 'vrata'],
  [3, 14, 'Guru Purnima (Vyasa Pournami)', '', 'festival'],
  [4, 4, 'Naga Panchami', '', 'festival'],
  [4, 14, 'Raksha Bandhan (Sravana Pournami)', 'Upakarma · Jandhyala Pournami', 'festival'],
  [
    4,
    22,
    'Krishna Janmashtami',
    'Ashtami at midnight',
    'festival',
    'nishita',
    3,
    'Rohini at midnight: the Jayanti yoga',
  ],
  [4, 22, VAISHNAVA, 'Ashtami at sunrise (udaya)', 'festival', 'rise', 3, 'Rohini at sunrise'],
  [5, 3, 'Vinayaka Chavithi', 'Chavithi at midday', 'festival', 'noon'],
  [5, 4, 'Rishi Panchami', 'Panchami at midday', 'vrata', 'noon'],
  [5, 13, 'Anantha Chaturdasi', 'Anantha Padmanabha vratam', 'vrata'],
  [5, 14, 'Bhadrapada Pournami', 'Mahalaya (pitru) paksha begins', 'note'],
  [5, 17, 'Undralla Taddi', 'Bhadrapada Bahula Tadiya', 'vrata'],
  [5, 29, 'Mahalaya Amavasya', 'Sarva pitru Amavasya · Amavasya in the afternoon', 'festival', 'aparahna'],
  [6, 0, 'Devi Navaratri begins', 'Sharad Navaratri', 'festival'],
  [6, 7, 'Durgashtami', '', 'festival'],
  [6, 8, 'Maharnavami', 'Navami at midday', 'festival', 'noonFirst'],
  [
    6,
    9,
    'Vijaya Dasami (Dasara)',
    'Dasami in the afternoon',
    'festival',
    'aparahna',
    21,
    'with Sravana today: the Sravana yoga',
  ],
  [6, 14, 'Sharad Pournami (Kojagari)', 'Pournami at midnight', 'festival', 'nishita'],
  [6, 17, 'Atla Taddi', 'Aswayuja Bahula Tadiya', 'vrata'],
  [6, 18, 'Karva Chauth (north)', 'Chaturthi at moonrise', 'vrata', 'moonrise'],
  [6, 27, 'Dhana Trayodasi (Dhanteras)', 'Trayodasi at dusk', 'festival', 'pradosha'],
  [6, 28, 'Naraka Chaturdasi', 'Chaturdasi before dawn', 'festival', 'arunodaya'],
  [6, 29, 'Deepavali', 'Lakshmi puja: Amavasya at dusk', 'festival', 'pradosha'],
  [7, 0, 'Bali Padyami', 'Govardhana puja', 'festival'],
  [7, 1, 'Bhai Duj (Yama Dvitiya)', 'Bhagini Hasta Bhojanam · Dwitiya over the afternoon', 'festival', 'aparahnaCover'],
  [7, 3, 'Nagula Chavithi', '', 'festival'],
  [
    7,
    5,
    'Chhath Puja',
    'Shashthi at sunset: the evening arghya; the morning arghya at the next sunrise',
    'festival',
    'sunset',
  ],
  [7, 10, 'Uttana Ekadasi (Prabodhini)', 'Chaturmasya ends', 'vrata'],
  [7, 11, 'Ksheerabdi Dwadasi', 'Tulasi vivaham at dusk', 'vrata', 'pradosha'],
  [7, 14, 'Karthika Pournami', 'Karthika deepam at dusk', 'festival', 'pradosha'],
  [8, 5, 'Subrahmanya Shashti', '', 'festival'],
  [8, 10, 'Gita Jayanti', 'Mokshada Ekadasi', 'vrata'],
  [8, 14, 'Datta Jayanti', 'Pournami at dusk', 'festival', 'pradosha'],
  [10, 4, 'Vasanta Panchami', 'Sri Panchami', 'festival'],
  [10, 6, 'Ratha Saptami', 'Surya Jayanti · bath at sunrise', 'festival'],
  [10, 7, 'Bhishma Ashtami', '', 'vrata'],
  [10, 10, 'Bhishma Ekadasi', '', 'vrata'],
  [10, 14, 'Magha Pournami', '', 'festival'],
  [10, 28, 'Maha Shivaratri', 'Chaturdasi at midnight (amanta Magha)', 'festival', 'nishita'],
  [11, 14, 'Holika Dahan', 'Holi eve: Pournami at dusk', 'festival', 'holika'],
  [11, 15, 'Holi (Rangwali)', 'Pratipada at sunrise, after Holika Dahan', 'festival'],
];

const SANKRANTI_NAME: Record<number, string> = {
  0: 'Mesha Sankranti (Vishu · Puthandu)',
  3: 'Karkataka Sankranti · Dakshinayana begins',
  9: 'Makara Sankranti (Pongal) · Uttarayana begins',
};

/**
 * Holika Dahan moves to the next evening, in Pratipada, when the Purnima's first dusk lies wholly under Bhadra (the
 * Vishti half of the Purnima) that runs past midnight and the Purnima still fills three and a half yamas of the next
 * day: the Dharmasindhu's rule (its 'growing Pratipada' condition is not applied, as Drik does not), and how Drik
 * Panchang dated Holika Dahan in 2023 (7 Mar) and 2026 (3 Mar). set: the sunset of the day with Purnima at dusk;
 * nextRise: the sunrise after it.
 */
function holikaMoves(set: number, nextRise: number): boolean {
  const P = tithiInfo(set + 0.02);
  if (!P || P.idx !== 14 || P.start == null || P.end == null) return false;
  const nextSet = set + 1;
  const mid = (set + nextRise) / 2;
  const bhadraEnd = P.start + (P.end - P.start) / 2;
  if (!(P.start <= set + 0.02 && bhadraEnd > mid)) return false;
  if (!(P.end > nextRise && P.end < nextSet)) return false;
  if (P.end - nextRise < 0.875 * (nextSet - nextRise)) return false;
  return true;
}

/** what dayContext gives, as observances reads it */
export interface ObservanceCtx {
  wd: number;
  rise: number;
  set: number;
  nextRise: number;
  /** the tithi at each key moment, and a day before (prev_) and after (next_) it */
  tithiAt: Record<string, number>;
  nakAt?: Record<string, number>;
  tithisInDay?: Set<number>;
  masa: number | null;
  masaNext: number | null;
  adhika: boolean;
  adhikaNext: boolean;
  sunSign: number;
  sunSignAtSet?: number | null;
  sankrantiToday: boolean;
  sankrantiTonight?: number | null;
  bhogi: boolean;
  /** the place, for the rules that need more than the Sun (moonrise); none without one */
  lat?: number | null;
  lon?: number | null;
  /** the zone, for times a festival note gives (Holika Dahan's Bhadra) */
  tz?: string;
  at?: Record<string, number>;
}

const IN_INDIA = /^Asia\/(?:Kolkata|Calcutta)$/;
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']; // prettier-ignore

/** what has been seen in an edition of India's official calendar, with the page */
interface OfficialDay {
  festival: string;
  date: string;
  edition: string;
  page: string;
  printed_as: string;
  /** the day by our own rule, where that is another one */
  ours?: string;
  /** the region it is printed for */
  where?: string;
  /** a shorter name than our festival's */
  called?: string;
}
const OFFICIAL: { days: OfficialDay[] } = FROM_THE_EDITION;
const spelled = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return `${d} ${MONTH[m - 1]} ${y}`;
};

/** the festivals that India's official calendar has on another day than our rule, each with its day (ADR 0169) */
function officially(ctx: ObservanceCtx) {
  if (!ctx.tz || !IN_INDIA.test(ctx.tz)) return [];
  const today = GG.tzParts(GG.jdToMs(ctx.rise), ctx.tz);
  return OFFICIAL.days.map((day) => {
    const [y, m, d] = day.date.split('-').map(Number) as [number, number, number];
    const away = Math.round((Date.UTC(today.y, today.m - 1, today.d) - Date.UTC(y, m - 1, d)) / 86400000);
    return { ...day, away, on: `${d} ${MONTH[m - 1]}` };
  });
}

/** For a calendar in India: whether the festivals of a year were held against the official one. */
export function comparedWithTheOfficial(year: number, tz: string): string {
  if (!IN_INDIA.test(tz)) return '';
  const dates = OFFICIAL.days.map((day) => day.date).sort();
  if (!dates.some((date) => date.startsWith(`${year}-`)))
    return `Festival dates are computed here. For ${year} they have not been compared with India’s official calendar, the Rashtriya Panchang.`;
  const others = OFFICIAL.days.filter((day) => day.ours).map((day) => day.called ?? day.festival);
  const same = dates.length - others.length;
  const both = `The other ${others.length} stand on both days: ${others.slice(0, -1).join(', ')} and ${others.at(-1)}.`;
  return `Festival dates are computed here. ${dates.length} of them, from ${spelled(dates[0]!)} to ${spelled(dates.at(-1)!)}, have been compared with India’s official calendar, the Rashtriya Panchang: ${same} fall on the same day.${others.length > 1 ? ` ${both}` : ''}`;
}

/** the day's festivals, vratas and notes, the weightiest first */
export function observances(ctx: ObservanceCtx) {
  const out: { name: string; note: string; kind: string; weight: number }[] = [];
  const add = (name: string, note?: string, kind?: string, weight?: number) =>
    out.push({ name, note: note || '', kind: kind || 'festival', weight: weight || 1 });
  const wd = ctx.wd;
  const T = ctx.tithiAt;
  const NK = ctx.nakAt || {};
  const rise = T.rise!;
  type Resolved = { t: number; nak: number | undefined; wrapped: boolean; moved?: boolean };
  // the tithi `want` under a rule, on this day: what was found, or null
  const resolve = (want: number, rule?: string): Resolved | null => {
    if (!rule || rule === 'rise') {
      if (rise === want) return { t: want, nak: NK.rise, wrapped: false };
      if (ctx.tithisInDay && ctx.tithisInDay.has(want) && T.nextRise !== want) {
        return { t: want, nak: NK.noon != null ? NK.noon : NK.rise, wrapped: want < rise };
      }
      return null;
    }
    if (rule === 'moonrise') return atMoonrise(want);
    if (rule === 'aparahnaCover') return mostCovered(want);
    // two sunsets: the second, as Drik keeps it
    if (rule === 'sunset')
      return T.sunset === want && T.next_sunset !== want ? { t: want, nak: NK.sunset, wrapped: false } : null;
    if (rule === 'noonFirst')
      return T.noon === want && T.prev_noon !== want ? { t: want, nak: NK.noon, wrapped: false } : null;
    if (rule === 'holika') {
      if (T.pradosha === 14)
        return holikaMoves(ctx.set, ctx.nextRise) ? null : { t: 14, nak: NK.pradosha, wrapped: false };
      return T.prev_pradosha === 14 && holikaMoves(ctx.set - 1, ctx.rise)
        ? { t: 14, nak: NK.rise, wrapped: false, moved: true }
        : null;
    }
    const t = T[rule];
    if (t === want) return { t, nak: NK[rule], wrapped: t < rise };
    // the tithi touches that moment on no day at all: take the day it occurs
    if (
      T['prev_' + rule] !== want &&
      T['next_' + rule] !== want &&
      ctx.tithisInDay &&
      ctx.tithisInDay.has(want) &&
      (rise === want || T.nextRise !== want)
    ) {
      return { t: want, nak: NK.noon != null ? NK.noon : NK.rise, wrapped: want < rise };
    }
    return null;
  };
  // this evening's moonrise (shift 0), or a day before or after: sunset to the next sunrise
  const eveningMoonrise = (shift: number) =>
    ctx.lat == null || ctx.lon == null ? null : moonrise(ctx.set + shift, ctx.nextRise + shift, ctx.lat, ctx.lon);
  function atMoonrise(want: number): Resolved | null {
    const near = new Set([T.prev_rise, T.rise, T.nextRise, ...(ctx.tithisInDay ?? [])]);
    if (!near.has(want) && !near.has((want + 29) % 30)) return null;
    if (ctx.lat == null) return resolve(want, 'pradosha'); // no place: dusk stands in
    const here = eveningMoonrise(0);
    if (here == null) return resolve(want, 'pradosha');
    if (tithiIdx(here) === want) {
      const before = eveningMoonrise(-1);
      if (before != null && tithiIdx(before) === want) return null; // two evenings: the first keeps it
      return { t: want, nak: undefined, wrapped: want < rise };
    }
    // no evening's moonrise falls in the tithi: the evening it holds at sunset
    const before = eveningMoonrise(-1);
    const after = eveningMoonrise(1);
    if ([before, after].some((m) => m != null && tithiIdx(m) === want)) return null;
    return T.sunset === want && T.prev_sunset !== want ? { t: want, nak: undefined, wrapped: want < rise } : null;
  }
  // the day whose afternoon (aparahna, 0.6 to 0.8 of daylight) the tithi covers most; yesterday's and tomorrow's
  // afternoons are today's a day earlier and later
  function mostCovered(want: number): Resolved | null {
    const day = ctx.set - ctx.rise;
    const lo = ctx.rise + 0.6 * day;
    const hi = ctx.rise + 0.8 * day;
    const here = coverage(want, lo, hi);
    const before = coverage(want, lo - 1, hi - 1);
    const after = coverage(want, lo + 1, hi + 1);
    if (here === 0) return before === 0 && after === 0 ? resolve(want, 'rise') : null;
    return here > before && here >= after ? { t: want, nak: NK.aparahna, wrapped: false } : null;
  }
  // a tithi found after midnight's wrap belongs to the next lunar month's reckoning
  const monthOk = (o: Observance, r: Resolved) => {
    const m = r.wrapped ? ctx.masaNext : ctx.masa;
    const ad = r.wrapped ? ctx.adhikaNext : ctx.adhika;
    return m === o[0] && !ad;
  };
  for (const o of OBSERVANCES) {
    const r = resolve(o[1], o[5]);
    if (!r || !monthOk(o, r)) continue;
    const special = o[6] != null && r.nak === o[6];
    const note = r.moved
      ? 'Holi eve moved to this dusk: Bhadra held all of last night, and the Pournami fills three and a half yamas today (Dharmasindhu)'
      : special
        ? o[7]
        : o[3];
    add(o[2], (o[5] === 'holika' && !r.moved && bhadraNote(ctx)) || note, o[4], special ? 3 : 2);
  }
  if (onam(ctx)) add('Onam (Thiruvonam)', 'Thiruvonam (Shravana) at sunrise in Chingam', 'festival', 2);
  if (ctx.adhika) add('Adhika masa', 'an extra lunar month: annual festivals wait for the nija month', 'note', 1);
  const e = resolve(10, 'rise');
  const e2 = resolve(25, 'rise');
  if (e && ctx.sunSign === 8)
    add('Vaikuntha Ekadasi (Mukkoti)', 'Shukla Ekadasi with the Sun in Dhanus', 'festival', 3);
  if (e || e2) add('Ekadasi', 'fasting day', 'vrata', 1);
  if (T.pradosha === 12 || T.pradosha === 27) {
    add(
      wd === 6 ? 'Shani Pradosham (Shani Trayodasi)' : wd === 1 ? 'Soma Pradosham' : 'Pradosham',
      'Trayodasi at dusk',
      'vrata',
      wd === 6 || wd === 1 ? 2 : 1,
    );
  }
  if (atMoonrise(18)) {
    add(
      wd === 2 ? 'Angaraka Sankashti Chaturthi' : 'Sankashtahara Chaturthi',
      'Bahula Chavithi at moonrise',
      'vrata',
      wd === 2 ? 2 : 1,
    );
  }
  if (rise === 29) {
    const named = wd === 1 || wd === 6 || wd === 2;
    add(
      wd === 1 ? 'Somavati Amavasya' : wd === 6 ? 'Shani Amavasya' : wd === 2 ? 'Bhaumavati Amavasya' : 'Amavasya',
      'new Moon at sunrise',
      named ? 'festival' : 'tithi',
      named ? 2 : 1,
    );
  }
  if (rise === 14) add('Pournami', 'full Moon at sunrise', 'tithi', 1);
  if (wd === 3 && (rise === 7 || rise === 22)) add('Budha Ashtami', 'Ashtami on a Wednesday', 'vrata', 2);
  if (wd === 0 && (rise === 6 || rise === 21)) add('Bhanu Saptami', 'Saptami on a Sunday', 'vrata', 2);
  if (wd === 2 && rise === 3) add('Angaraka Chaturthi', 'Shukla Chavithi on a Tuesday', 'vrata', 2);
  if (ctx.masa === 4 && !ctx.adhika) {
    if (wd === 1) add('Sravana Somavaram', 'Monday of Sravana', 'vrata', 1);
    if (wd === 2) add('Sravana Mangalavaram', 'Mangala Gauri vratam', 'vrata', 1);
    if (wd === 5) {
      // the last Friday before Sravana Pournami ends: a week later the tithi is already in the dark half
      const v = rise >= 8 && rise <= 14 && tithiIdx(ctx.rise + 7) >= 15;
      add(
        v ? 'Varalakshmi Vratam' : 'Sravana Sukravaram',
        v ? 'the last Friday before Sravana Pournami ends' : 'Friday of Sravana',
        'vrata',
        v ? 3 : 1,
      );
    }
  }
  if (ctx.masa === 7 && !ctx.adhika && wd === 1) add('Karthika Somavaram', 'Monday of Karthika', 'vrata', 1);
  const sk = ctx.sunSignAtSet != null ? ctx.sunSignAtSet : ctx.sunSign;
  if (ctx.sankrantiToday) {
    add(
      SANKRANTI_NAME[sk] || `${SIGNS_SA[sk]} Sankranti`,
      "the Sun's entry into a new sign (before sunset it counts today, after sunset the next day)",
      'festival',
      sk === 9 ? 3 : 1,
    );
  }
  if (ctx.bhogi) add('Bhogi', 'the day before Makara Sankranti', 'festival', 2);
  if (ctx.sankrantiTonight != null) {
    add(
      `${SIGNS_SA[ctx.sankrantiTonight]} Sankranti tonight`,
      'the Sun enters the sign after sunset, before midnight; the day of observance is tomorrow',
      'note',
      1,
    );
  }
  for (const day of officially(ctx)) {
    if (!day.ours) continue; // on the same day by both
    const mine = out.find((o) => o.name === day.festival);
    const place = day.where ? ` in ${day.where}` : '';
    if (mine && day.away && Math.abs(day.away) < 4)
      mine.note = `the classical rule: India’s official calendar has ${day.on}${place} · ${mine.note}`;
    if (day.away === 0)
      add(
        `${day.called ?? day.festival} (Rashtriya Panchang)`,
        `${place ? `${place.trim()}, ` : ''}by India’s official calendar, ${day.edition}; the classical rule gives another day`,
        'festival',
        3,
      );
  }
  const kept = janmashtami(out);
  kept.sort((a, b) => b.weight - a.weight);
  return kept;
}

/** how long, in days, the tithi `want` is current between lo and hi */
function coverage(want: number, lo: number, hi: number): number {
  let total = 0;
  let t = lo;
  while (t < hi) {
    const info = tithiInfo(t + 1e-7);
    const end = info?.end == null ? hi : Math.min(info.end, hi);
    if (info?.idx === want) total += end - t;
    t = end > t ? end : hi;
  }
  return total;
}

const SHRAVANA = 21;
const SIMHA = 4;
const moonNak = (jd: number) => Math.floor(GG.lon(graha('Moon'), jd) / NAK);
const sunSign = (jd: number) => Math.floor(GG.lon(graha('Sun'), jd) / 30);
/** Thiruvonam at sunrise in Chingam, the first such sunrise of the month */
function onam(ctx: ObservanceCtx): boolean {
  if (ctx.nakAt?.rise !== SHRAVANA || ctx.sunSign !== SIMHA) return false;
  return ![1, 26, 27, 28, 29].some((k) => moonNak(ctx.rise - k) === SHRAVANA && sunSign(ctx.rise - k) === SIMHA);
}

/** Holika Dahan's note when Bhadra covers its dusk and ends before the next sunrise: the time it ends */
function bhadraNote(ctx: ObservanceCtx): string | null {
  const dusk = ctx.at?.pradosha;
  if (dusk == null || !ctx.tz) return null;
  const p = tithiInfo(dusk);
  if (!p || p.idx !== 14 || p.start == null || p.end == null) return null;
  const bhadraEnd = p.start + (p.end - p.start) / 2;
  if (!(dusk < bhadraEnd && bhadraEnd < ctx.nextRise)) return null;
  const when = GG.tzParts(Math.round(GG.jdToMs(bhadraEnd) / 60000) * 60000, ctx.tz);
  const hh = String(when.h).padStart(2, '0');
  const mm = String(when.mi).padStart(2, '0');
  return `Holi eve: Pournami at dusk; Bhadra covers it, so the fire waits until ${hh}:${mm}`;
}

type Kept = { name: string; note: string; kind: string; weight: number };
/** both traditions on one day: one entry that says so; on different days, each labelled (decision N1) */
function janmashtami(out: Kept[]): Kept[] {
  const smarta = out.find((o) => o.name === JANMASHTAMI);
  const vaishnava = out.find((o) => o.name === VAISHNAVA);
  if (smarta && vaishnava) {
    const both = { ...smarta, note: `${smarta.note} · ${BOTH}`, weight: Math.max(smarta.weight, vaishnava.weight) };
    return out.filter((o) => o !== vaishnava).map((o) => (o === smarta ? both : o));
  }
  if (smarta) return out.map((o) => (o === smarta ? { ...o, name: SMARTA } : o));
  return out;
}

/**
 * The context observances read for the local date y-m-d in zone tz: sunrise, sunset and the next sunrise at lat/lon
 * (h0 the horizon, default the upper limb; without a place, or where the Sun does not rise and set, 06:00 and 18:00
 * local stand in), the tithi and nakshatra at the key moments, the tithis that begin before the next sunrise, the
 * lunar months, and the Sun's sign changes.
 */
export function dayContext(
  y: number,
  m: number,
  d: number,
  tz: string,
  lat?: number | null,
  lon?: number | null,
  h0?: number | null,
) {
  const local = (hh: number, mi: number) => GG.msToJd(GG.zonedToUtc(y, m, d, hh, mi, tz));
  const noonJd = local(12, 0);
  const alt = h0 == null ? -0.8333 : h0;
  let rise: number | null = null;
  let set: number | null = null;
  let nextRise: number | null = null;
  let approx = true;
  if (lat != null && lon != null && isFinite(lat) && isFinite(lon)) {
    rise = sunEvent(noonJd, lat, lon, 'rise', alt);
    set = sunEvent(noonJd, lat, lon, 'set', alt);
    nextRise = sunEvent(noonJd + 1, lat, lon, 'rise', alt);
    approx = !(rise != null && set != null && nextRise != null && set > rise && nextRise > set);
  }
  if (approx) {
    rise = local(6, 0);
    set = local(18, 0);
    nextRise = rise + 1;
  }
  const r = rise!;
  const s = set!;
  const nr = nextRise!;
  const dayLen = s - r;
  const at: Record<string, number> = {
    rise: r,
    noon: r + dayLen / 2,
    aparahna: r + dayLen * 0.7,
    sunset: s,
    pradosha: s + 1.5 / 24,
    nishita: (s + nr) / 2,
    arunodaya: r - 1.6 / 24,
  };
  const tithiAt: Record<string, number> = {};
  const nakAt: Record<string, number> = {};
  for (const k in at) {
    const jd = at[k]!;
    tithiAt[k] = tithiIdx(jd);
    nakAt[k] = Math.floor(GG.lon(graha('Moon'), jd) / NAK);
    tithiAt['prev_' + k] = tithiIdx(jd - 1);
    tithiAt['next_' + k] = tithiIdx(jd + 1);
  }
  tithiAt.nextRise = tithiIdx(nr);
  // the tithis that begin before the next sunrise (four at most)
  const tithisInDay = new Set([tithiAt.rise!]);
  let t = r;
  for (let g = 0; g < 4; g++) {
    const c = findIdxChange(tithiIdx, t, +1, 1 / 24, nr);
    if (!c || c.jd >= nr) break;
    tithisInDay.add(c.to);
    t = c.jd + 1e-5;
  }
  const lm = lunarMonth(r);
  const lmN = lm && nr < lm.end ? lm : lunarMonth(nr);
  const mIdx = (x: { name: string } | null) => (x ? MONTH_NAMES.indexOf(x.name.replace('Adhika ', '')) : null);
  const sunAt = (jd: number) => Math.floor(GG.lon(graha('Sun'), jd) / 30);
  const sunSignSet = sunAt(s);
  const sunSignPrevSet = sunAt(s - 1);
  const sunSignNextSet = sunAt(s + 1);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const moonLon = GG.lon(graha('Moon'), r);
  return {
    y,
    m,
    d,
    wd,
    rise: r,
    set: s,
    nextRise: nr,
    approx,
    at,
    tithiAt,
    nakAt,
    tithisInDay,
    tithi: tithiAt.rise!,
    nak: nakAt.rise!,
    moonLon,
    sunNak: Math.floor(GG.lon(graha('Sun'), r) / NAK),
    yoga: yogaIdx(r),
    karana: karanaIdx(r),
    masa: mIdx(lm),
    masaNext: mIdx(lmN),
    adhika: !!(lm && lm.adhika),
    adhikaNext: !!(lmN && lmN.adhika),
    masaName: lm ? lm.name : '—',
    sunSign: sunAt(r),
    sunSignAtSet: sunSignSet,
    sankrantiToday: sunSignSet !== sunSignPrevSet,
    // the Sun changes sign after this sunset but before midnight: the calendar date Drik Panchang lists, kept by the
    // regional rule tomorrow
    sankrantiTonight: sunSignNextSet !== sunSignSet && sunAt(local(23, 59)) !== sunSignSet ? sunSignNextSet : null,
    bhogi: sunSignNextSet === 9 && sunSignSet === 8,
    lat: approx ? null : lat,
    lon: approx ? null : lon,
    tz,
  };
}
