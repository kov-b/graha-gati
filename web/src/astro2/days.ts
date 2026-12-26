// Sudarshana chakra, Pancha Pakshi and Gowri panchangam.
import { BIRD_REL, GOWRI, GOWRI_NAMES, PP, type PakshiHalf } from './day-tables';
import type { Natal } from './base';
import { solarReturn } from './tajika';

export { BIRD_REL, GOWRI, GOWRI_NAMES, PP };

/**
 * Sudarshana chakra: the year's house is the completed age + 1, counted from the lagna, the Moon and the Sun alike;
 * the month's and the day's houses move on one sign per twelfth of the year (from the solar returns) and of the month.
 */
export function sudarshana(nc: Natal, jd: number) {
  let age = Math.floor((jd - nc.jd) / 365.2422);
  const sunLon = nc.pts.Sun!.lon;
  let y0 = solarReturn(sunLon, nc.jd, age);
  let y1 = solarReturn(sunLon, nc.jd, age + 1);
  if (y0 != null && jd < y0) {
    age -= 1;
    y1 = y0;
    y0 = solarReturn(sunLon, nc.jd, age);
  } else if (y1 != null && jd >= y1) {
    age += 1;
    y0 = y1;
    y1 = solarReturn(sunLon, nc.jd, age + 1);
  }
  if (y0 == null) y0 = nc.jd + age * 365.2422;
  if (y1 == null) y1 = y0 + 365.2422;
  const yearHouse = (age % 12) + 1;
  const monthLen = (y1 - y0) / 12;
  const monthIdx = Math.min(11, Math.floor((jd - y0) / monthLen));
  const monthHouse = ((yearHouse - 1 + monthIdx) % 12) + 1;
  const dayLen = monthLen / 12;
  const dayIdx = Math.min(11, Math.floor((jd - y0 - monthIdx * monthLen) / dayLen));
  const dayHouse = ((monthHouse - 1 + dayIdx) % 12) + 1;
  const refs: Record<string, number> = { lagna: nc.lagnaSign, moon: nc.moonSign, sun: nc.pts.Sun!.d.sign };
  const rings: Record<string, { ref: number; yearSign: number; monthSign: number; daySign: number }> = {};
  for (const k in refs) {
    const s = (h: number) => (refs[k]! + h - 1) % 12;
    rings[k] = { ref: refs[k]!, yearSign: s(yearHouse), monthSign: s(monthHouse), daySign: s(dayHouse) };
  }
  return {
    age,
    y0,
    y1,
    yearHouse,
    monthIdx,
    monthHouse,
    dayIdx,
    dayHouse,
    rings,
    monthStart: y0 + monthIdx * monthLen,
    monthEnd: y0 + (monthIdx + 1) * monthLen,
  };
}

export const BIRDS = ['Vulture', 'Owl', 'Crow', 'Cock', 'Peacock'];
export const BIRD_TA: Record<string, string> = {
  Vulture: 'Valluru',
  Owl: 'Aandhai',
  Crow: 'Kaakam',
  Cock: 'Kozhi',
  Peacock: 'Mayil',
};
// the fifth state's old name means "dying"; here it is named for what it means
export const ACTS = ['Ruling', 'Eating', 'Walking', 'Sleeping', 'Weakest'];
export const ACT_TA: Record<string, string> = {
  Ruling: 'Arasu',
  Eating: 'Oon',
  Walking: 'Nadai',
  Sleeping: 'Thuyil',
  Weakest: 'Melivu',
};
export const ACT_RANK: Record<string, number> = { Ruling: 5, Eating: 4, Walking: 3, Sleeping: 2, Weakest: 1 };
/** the nakshatra's group (0..4) for the birth bird */
const birdGroup = (nak: number) => (nak <= 4 ? 0 : nak <= 10 ? 1 : nak <= 15 ? 2 : nak <= 20 ? 3 : 4);
const BIRD_BY_GROUP: Record<string, string[]> = {
  shukla: ['Vulture', 'Owl', 'Crow', 'Cock', 'Peacock'],
  krishna: ['Peacock', 'Cock', 'Crow', 'Owl', 'Vulture'],
};
const pakshaKey = (paksha: string | undefined) => (paksha === 'Krishna' || paksha === 'krishna' ? 'krishna' : 'shukla');

/** the birth bird, from the birth star and paksha */
export function birthBird(nak: number, paksha?: string) {
  return BIRD_BY_GROUP[pakshaKey(paksha)]![birdGroup(nak)];
}

/** the 50 parts of a day and night: in each of the five yamas, each bird's activity, stretched to the real yama
 * (rise, set, nextRise as Julian days; weekday 0..6, the panchang weekday; paksha at sunrise) */
export function panchapakshi(rise: number, set: number, nextRise: number, weekday: number, paksha?: string) {
  const P = PP[pakshaKey(paksha)]!;
  const out = [];
  for (const half of ['day', 'night']) {
    const T = P[half]!;
    const a = half === 'day' ? rise : set;
    const b = half === 'day' ? set : nextRise;
    const yama = (b - a) / 5;
    const scale = yama / (144 / 1440);
    for (let y = 0; y < 5; y++) {
      let t = a + y * yama;
      for (let i = 0; i < 5; i++) {
        const ai = (T.start[weekday]! + y + i) % 5;
        const act = T.acts[ai]!;
        const len = (T.mins[ai]! * scale) / 1440;
        out.push({
          start: t,
          end: t + len,
          bird: T.birds[i],
          act,
          yama: y + 1,
          night: half === 'night',
          rank: ACT_RANK[act],
        });
        t += len;
      }
    }
  }
  return out;
}

/** the bird of the day (and of the night): the one eating in the first yama, which the almanacs crown as the day's
 * ruling bird */
export function pakshiRulers(weekday: number, paksha?: string) {
  const P = PP[pakshaKey(paksha)]!;
  const pick = (T: PakshiHalf | undefined) => T!.birds[(T!.acts.indexOf('Eating') - T!.start[weekday]! + 5) % 5];
  return { day: pick(P.day), night: pick(P.night) };
}

/** Gowri panchangam: eight day and eight night parts by weekday */
export function gowri(rise: number, set: number, nextRise: number, weekday: number) {
  const out: { key: string; name: string; kind: string; use: string; start: number; end: number; night: boolean }[] =
    [];
  const d = (set - rise) / 8;
  const n = (nextRise - set) / 8;
  const part = (k: string, start: number, end: number, night: boolean) => {
    const [name, kind, use] = GOWRI_NAMES[k]!;
    out.push({ key: k, name, kind, use, start, end, night });
  };
  GOWRI.day![weekday]!.forEach((k, i) => part(k, rise + i * d, rise + (i + 1) * d, false));
  GOWRI.night![weekday]!.forEach((k, i) => part(k, set + i * n, set + (i + 1) * n, true));
  return out;
}
