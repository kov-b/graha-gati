// The panchanga's limbs from the Sun and the Moon: tithi, yoga, karana and nakshatra, each with its start and end,
// and the amanta lunar month.
import { norm } from '../engine/angles';
import { GG, graha, NAK, NAKS, PADA } from './gg';
import { findIdxChange } from './search';

export const TITHI_NAMES = [
  'Pratipada',
  'Dvitiya',
  'Tritiya',
  'Chaturthi',
  'Panchami',
  'Shashthi',
  'Saptami',
  'Ashtami',
  'Navami',
  'Dashami',
  'Ekadashi',
  'Dvadashi',
  'Trayodashi',
  'Chaturdashi',
  'Purnima',
  'Pratipada',
  'Dvitiya',
  'Tritiya',
  'Chaturthi',
  'Panchami',
  'Shashthi',
  'Saptami',
  'Ashtami',
  'Navami',
  'Dashami',
  'Ekadashi',
  'Dvadashi',
  'Trayodashi',
  'Chaturdashi',
  'Amavasya',
];
export const YOGA_NAMES = [
  'Vishkambha',
  'Priti',
  'Ayushman',
  'Saubhagya',
  'Shobhana',
  'Atiganda',
  'Sukarma',
  'Dhriti',
  'Shula',
  'Ganda',
  'Vriddhi',
  'Dhruva',
  'Vyaghata',
  'Harshana',
  'Vajra',
  'Siddhi',
  'Vyatipata',
  'Variyan',
  'Parigha',
  'Shiva',
  'Siddha',
  'Sadhya',
  'Shubha',
  'Shukla',
  'Brahma',
  'Indra',
  'Vaidhriti',
];
/** the seven movable karanas, which repeat through the month */
const KARANA_MOV = ['Bava', 'Balava', 'Kaulava', 'Taitila', 'Garaja', 'Vanija', 'Vishti'];
/** the months, by the sign of the sankranti in them, Mesha..Meena */
export const MONTH_NAMES = [
  'Chaitra',
  'Vaishakha',
  'Jyeshtha',
  'Ashadha',
  'Shravana',
  'Bhadrapada',
  'Ashwina',
  'Kartika',
  'Margashirsha',
  'Pausha',
  'Magha',
  'Phalguna',
];

const sunMoon = (jd: number) => ({ s: GG.lon(graha('Sun'), jd), m: GG.lon(graha('Moon'), jd) });
/** the Moon's distance ahead of the Sun, degrees */
export const elong = (jd: number) => {
  const x = sunMoon(jd);
  return norm(x.m - x.s);
};
/** 0..29 */
export const tithiIdx = (jd: number) => Math.floor(elong(jd) / 12);
/** 0..59 */
export const karanaIdx = (jd: number) => Math.floor(elong(jd) / 6);
/** 0..26 */
export const yogaIdx = (jd: number) => {
  const x = sunMoon(jd);
  return Math.floor(norm(x.m + x.s) / NAK);
};

/** the karana of half-tithi k: four fixed ones at the month's turn, the seven movable ones between */
export function karanaName(k: number): string {
  if (k === 0) return 'Kimstughna';
  if (k === 57) return 'Shakuni';
  if (k === 58) return 'Chatushpada';
  if (k === 59) return 'Naga';
  return KARANA_MOV[(k - 1) % 7]!;
}
export const tithiName = (t: number) => TITHI_NAMES[t];
export const paksha = (t: number) => (t < 15 ? 'Shukla' : 'Krishna');
/** 1..15 within the paksha */
export const tithiNum = (t: number) => (t < 15 ? t + 1 : t - 14);

/** the start and end of the value of fn now, searched `days` either side in steps of `step` */
function span(fn: (jd: number) => number, jd: number, step: number, days: number) {
  const next = findIdxChange(fn, jd, +1, step, jd + days);
  const prev = findIdxChange(fn, jd, -1, step, jd - days);
  return { start: prev ? prev.jd : null, end: next ? next.jd : null };
}

export function tithiInfo(jd: number) {
  const t = tithiIdx(jd);
  const { start, end } = span(tithiIdx, jd, 1 / 24, 3);
  return {
    idx: t,
    name: tithiName(t),
    paksha: paksha(t),
    num: tithiNum(t),
    start,
    end,
    frac: (elong(jd) - t * 12) / 12,
  };
}
export function yogaInfo(jd: number) {
  const y = yogaIdx(jd);
  const { start, end } = span(yogaIdx, jd, 1 / 24, 3);
  return { idx: y, name: YOGA_NAMES[y], start, end };
}
export function karanaInfo(jd: number) {
  const k = karanaIdx(jd);
  const { start, end } = span(karanaIdx, jd, 1 / 48, 2);
  return { idx: k, name: karanaName(k), start, end };
}
export function nakInfo(jd: number) {
  const g = graha('Moon');
  const l = GG.lon(g, jd);
  const n = Math.floor(l / NAK);
  const next = GG.findChange(g, jd, +1, 'nak', jd + 2, false);
  const prev = GG.findChange(g, jd, -1, 'nak', jd - 2, false);
  return {
    idx: n,
    name: NAKS[n],
    pada: Math.floor((l % NAK) / PADA) + 1,
    start: prev ? prev.jd : null,
    end: next ? next.jd : null,
    frac: (l - n * NAK) / NAK,
  };
}

/** The amanta lunar month around jd, new Moon to new Moon: named after the sankranti that falls in it; adhika (extra)
 * when none does, kshaya (a month skipped) when two do. */
export function lunarMonth(jd: number) {
  // the new Moons before and after: the tithi changing from Amavasya (29) to Pratipada (0)
  let prev = jd;
  let guard = 0;
  while (guard++ < 40) {
    const c = findIdxChange(tithiIdx, prev, -1, 1 / 12, prev - 32);
    if (!c) return null;
    prev = c.jd - 1e-6;
    if (c.from === 29 && c.to === 0) {
      prev = c.jd;
      break;
    }
  }
  let next = jd;
  guard = 0;
  while (guard++ < 40) {
    const c = findIdxChange(tithiIdx, next, +1, 1 / 12, next + 32);
    if (!c) return null;
    next = c.jd + 1e-6;
    if (c.from === 29 && c.to === 0) {
      next = c.jd;
      break;
    }
  }
  const s0 = Math.floor(GG.lon(graha('Sun'), prev) / 30);
  const s1 = Math.floor(GG.lon(graha('Sun'), next) / 30);
  if (s0 === s1) return { name: `Adhika ${MONTH_NAMES[(s0 + 1) % 12]}`, adhika: true, start: prev, end: next };
  return { name: MONTH_NAMES[s1]!, adhika: false, start: prev, end: next, kshaya: (s1 - s0 + 12) % 12 === 2 };
}
