// Yogini dasha, Chara dasha (Jaimini, K. N. Rao's reckoning) and the chara karakas.
import { norm } from '../engine/angles';
import { A, EXALT, NAK, SEVEN, type Natal, type Pt } from './base';

// ---------- Yogini dasha: eight yoginis of 1..8 years, a 36-year cycle ----------

/** [yogini, lord, years] */
export const YOGINIS: [string, string, number][] = [
  ['Mangala', 'Moon', 1],
  ['Pingala', 'Sun', 2],
  ['Dhanya', 'Jupiter', 3],
  ['Bhramari', 'Mars', 4],
  ['Bhadrika', 'Mercury', 5],
  ['Ulka', 'Saturn', 6],
  ['Siddha', 'Venus', 7],
  ['Sankata', 'Rahu', 8],
];
export const YOGINI_TONE: Record<string, string> = {
  Mangala: 'good',
  Pingala: 'mixed',
  Dhanya: 'good',
  Bhramari: 'mixed',
  Bhadrika: 'good',
  Ulka: 'bad',
  Siddha: 'good',
  Sankata: 'bad',
};
const yoginiAt0 = (i: number) => YOGINIS[i % 8]!;

interface YPeriod {
  name: string;
  lord: string;
  years: number;
  start: number;
  end: number;
}

/** three 36-year cycles from the birth; the first yogini from the Moon's nakshatra (+ 3, counted from 1), begun
 * before the birth by the part of the star the Moon had crossed */
export function yogini(moonLon: number, birthJd: number, yearLen?: number) {
  const Y = yearLen || A.YEAR.solar;
  const l = norm(moonLon);
  const nak = Math.floor(l / NAK);
  const frac = (l - nak * NAK) / NAK;
  let num = (nak + 4) % 8;
  if (num === 0) num = 8;
  const i0 = num - 1;
  const first = YOGINIS[i0]!;
  let t = birthJd - frac * first[2] * Y;
  const md: (YPeriod & { tone: string | undefined })[] = [];
  for (let k = 0; k < 24; k++) {
    const [name, lord, years] = yoginiAt0(i0 + k);
    md.push({ name, lord, years, start: t, end: t + years * Y, tone: YOGINI_TONE[name] });
    t += years * Y;
  }
  return { md, birthJd, balanceYears: (1 - frac) * first[2], yearLen: Y, first: first[0] };
}

/** a yogini period divided among the eight from its own, in proportion to their years */
export function yoginiSub<L>(period: YPeriod, level: L) {
  const out: (YPeriod & { level: L; tone: string | undefined })[] = [];
  const len = period.end - period.start;
  const i = YOGINIS.findIndex((y) => y[0] === period.name);
  let t = period.start;
  for (let k = 0; k < 8; k++) {
    const [name, lord, years] = yoginiAt0(i + k);
    const l = (len * years) / 36;
    out.push({ name, lord, years, start: t, end: t + l, level, tone: YOGINI_TONE[name] });
    t += l;
  }
  return out;
}

/** the three levels running at jd */
export function yoginiAt(v: { md: YPeriod[] }, jd: number) {
  const md = v.md.find((p) => jd >= p.start && jd < p.end);
  if (!md) return null;
  const within = <P extends YPeriod>(ps: P[]) => ps.find((p) => jd >= p.start && jd < p.end) || ps[ps.length - 1]!;
  const ads = yoginiSub(md, 'AD');
  const ad = within(ads);
  const pds = yoginiSub(ad, 'PD');
  const pd = within(pds);
  return { md, ad, pd, ads, pds };
}

// ---------- Chara dasha ----------

/** the signs counted forward (savya: Aries, Taurus, Gemini, Libra, Scorpio, Sagittarius); the rest backward */
export const SAVYA = [true, true, true, false, false, false, true, true, true, false, false, false];
/** a sign's lords: Scorpio and Aquarius have two */
export const CHARA_LORDS = (sg: number) =>
  sg === 7 ? ['Mars', 'Ketu'] : sg === 10 ? ['Saturn', 'Rahu'] : [A.SIGN_LORD[sg]!];

/** the count from a sign to where its lord sits (in the sign's direction), 12 when it is in the sign */
const countTo = (sign: number, lordSign: number) => {
  const d = SAVYA[sign] ? (lordSign - sign + 12) % 12 : (sign - lordSign + 12) % 12;
  return d === 0 ? 12 : d;
};

/** a sign's years: the count to its lord (the stronger lord, for a sign with two), ±1 for the lord exalted or
 * debilitated */
function charaYears(sign: number, signs: Record<string, number>, pts: Record<string, Pt>) {
  const lords = CHARA_LORDS(sign);
  let lord = lords[0]!;
  let note = '';
  if (lords.length === 2) {
    const inSign = lords.filter((l) => signs[l] === sign);
    if (inSign.length === 2) return { years: 12, lord: lords.join(' & '), note: 'both lords in the sign' };
    if (inSign.length === 1) {
      lord = lords.find((l) => signs[l] !== sign)!;
      note = `${inSign[0]} sits in the sign, so ${lord} counts`;
    } else {
      // the stronger: more planets with it, then exalted, then the longer count
      const strength = (l: string) => {
        const conj = Object.keys(signs).filter((k) => k !== l && k !== 'Lagna' && signs[k] === signs[l]).length;
        const ex = EXALT[l] != null && Math.floor(EXALT[l] / 30) === signs[l] ? 1 : 0;
        return [conj, ex];
      };
      const [s0, s1] = [strength(lords[0]!), strength(lords[1]!)] as [number[], number[]];
      const yrs = (l: string) => countTo(sign, signs[l]!);
      if (s0[0] !== s1[0]) lord = s0[0]! > s1[0]! ? lords[0]! : lords[1]!;
      else if (s0[1] !== s1[1]) lord = s0[1]! > s1[1]! ? lords[0]! : lords[1]!;
      else lord = yrs(lords[0]!) >= yrs(lords[1]!) ? lords[0]! : lords[1]!;
      note = `the stronger of ${lords.join(' and ')}`;
    }
  }
  let years = countTo(sign, signs[lord]!);
  const dg = EXALT[lord] != null ? A.dignity(lord, pts[lord]!.lon) : null;
  if (dg && dg.key === 'uccha' && years < 12) {
    years += 1;
    note += (note ? ' · ' : '') + `${lord} exalted, +1`;
  }
  if (dg && dg.key === 'neecha') {
    years -= 1;
    note += (note ? ' · ' : '') + `${lord} debilitated, −1`;
  }
  return { years, lord, note };
}

interface CPeriod {
  sign: number;
  start: number;
  end: number;
}

/** the twelve signs from the lagna in its direction, then a second cycle giving each the complement to twelve */
export function charaDasha(nc: Natal, yearLen?: number) {
  const Y = yearLen || A.YEAR.solar;
  const lag = nc.lagnaSign;
  const dir = SAVYA[lag] ? 1 : -1;
  const order = Array.from({ length: 12 }, (_, i) => (((lag + dir * i) % 12) + 12) % 12);
  const md: (CPeriod & { years: number; lord: string; note: string; cycle: number })[] = [];
  let t = nc.jd;
  for (const sg of order) {
    const r = charaYears(sg, nc.signs, nc.pts);
    md.push({ sign: sg, years: r.years, lord: r.lord, note: r.note, start: t, end: t + r.years * Y, cycle: 1 });
    t += r.years * Y;
  }
  for (const p of md.slice()) {
    const y = Math.max(0, 12 - p.years);
    if (y > 0) {
      md.push({
        sign: p.sign,
        years: y,
        lord: p.lord,
        note: 'second cycle: 12 − first',
        start: t,
        end: t + y * Y,
        cycle: 2,
      });
      t += y * Y;
    }
  }
  return { md, order, dir, yearLen: Y, lagnaSign: lag };
}

/** a sign's period in twelve equal antardashas, from the next sign in its direction */
export function charaSub(period: CPeriod) {
  const dir = SAVYA[period.sign] ? 1 : -1;
  const len = (period.end - period.start) / 12;
  const out = [];
  for (let k = 1; k <= 12; k++) {
    const sg = (((period.sign + dir * k) % 12) + 12) % 12;
    out.push({
      sign: sg,
      start: period.start + (k - 1) * len,
      end: period.start + k * len,
      level: 'AD',
      lord: CHARA_LORDS(sg).join('/'),
    });
  }
  return out;
}

export function charaAt(v: { md: CPeriod[] }, jd: number) {
  const md = v.md.find((p) => jd >= p.start && jd < p.end);
  if (!md) return null;
  const ads = charaSub(md);
  const ad = ads.find((p) => jd >= p.start && jd < p.end) || ads[ads.length - 1];
  return { md, ad, ads };
}

/** [key, name, signification] */
export const KARAKAS = [
  ['AK', 'Atmakaraka', 'self, soul'],
  ['AmK', 'Amatyakaraka', 'career, counsel'],
  ['BK', 'Bhratrikaraka', 'siblings, guru'],
  ['MK', 'Matrikaraka', 'mother, home'],
  ['PK', 'Putrakaraka', 'children, intellect'],
  ['GK', 'Gnatikaraka', 'kin, rivals, illness'],
  ['DK', 'Darakaraka', 'spouse, partners'],
];
/** the seven planets by degree within their signs, highest first: Atmakaraka to Darakaraka */
export function charaKarakas(pts: Record<string, { lon: number }>) {
  const rows = SEVEN.map((id) => ({ id, deg: pts[id]!.lon % 30 })).sort((a, b) => b.deg - a.deg);
  return rows.map((r, i) => ({ id: r.id, deg: r.deg, key: KARAKAS[i]![0], name: KARAKAS[i]![1], en: KARAKAS[i]![2] }));
}
