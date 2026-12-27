// A graha's standing in its sign (dignity), navamsa, gandanta, combustion, war, conjunction and sign aspects.
import { norm } from '../engine/angles';
import type { Graha } from '../engine/names';
import { PADA, signedSep } from './gg';
import { SIGN_LORD } from './lords';

/** deepest exaltation, absolute sidereal degrees */
export const EXALT: Record<string, number> = {
  Sun: 10,
  Moon: 33,
  Mars: 298,
  Mercury: 165,
  Jupiter: 95,
  Venus: 357,
  Saturn: 200,
};
/** own signs */
export const OWN: Record<string, number[]> = {
  Sun: [4],
  Moon: [3],
  Mars: [0, 7],
  Mercury: [2, 5],
  Jupiter: [8, 11],
  Venus: [1, 6],
  Saturn: [9, 10],
};
/** moolatrikona: [sign, from degree, to degree] */
export const MOOLA: Record<string, [number, number, number]> = {
  Sun: [4, 0, 20],
  Moon: [1, 3, 30],
  Mars: [0, 0, 12],
  Mercury: [5, 15, 20],
  Jupiter: [8, 0, 10],
  Venus: [6, 0, 15],
  Saturn: [10, 0, 20],
};
/** natural friends and enemies (the rest are neutral) */
const FRIENDS: Record<string, { friend: string[]; enemy: string[] }> = {
  Sun: { friend: ['Moon', 'Mars', 'Jupiter'], enemy: ['Venus', 'Saturn'] },
  Moon: { friend: ['Sun', 'Mercury'], enemy: [] },
  Mars: { friend: ['Sun', 'Moon', 'Jupiter'], enemy: ['Mercury'] },
  Mercury: { friend: ['Sun', 'Venus'], enemy: ['Moon'] },
  Jupiter: { friend: ['Sun', 'Moon', 'Mars'], enemy: ['Mercury', 'Venus'] },
  Venus: { friend: ['Mercury', 'Saturn'], enemy: ['Sun', 'Moon'] },
  Saturn: { friend: ['Mercury', 'Venus'], enemy: ['Sun', 'Moon', 'Mars'] },
};
type DignityKey = 'uccha' | 'moola' | 'own' | 'friend' | 'neutral' | 'enemy' | 'neecha';
const DIGNITY_LABEL: Record<DignityKey, string> = {
  uccha: 'Uccha',
  moola: 'Moolatrikona',
  own: 'Swakshetra',
  friend: 'Mitra rashi',
  neutral: 'Sama rashi',
  enemy: 'Shatru rashi',
  neecha: 'Neecha',
};
const DIGNITY_PLAIN: Record<DignityKey, string> = {
  uccha: 'exalted',
  moola: 'in its moolatrikona sign',
  own: 'in its own sign',
  friend: "in a friend's sign",
  neutral: 'in a neutral sign',
  enemy: "in an enemy's sign",
  neecha: 'debilitated',
};

/** the dignity of one of the seven planets at a longitude (null for the nodes); bySign for a sign alone (a varga, a sign entered),
 * where the Moon in Taurus and Mercury in Virgo stay exalted */
export function dignity(gid: string, lon: number, bySign = false) {
  const ex = EXALT[gid];
  if (!ex) return null;
  const l = norm(lon);
  const sign = Math.floor(l / 30);
  const deg = l - sign * 30;
  const exSign = Math.floor(ex / 30);
  const dbSign = (exSign + 6) % 12;
  // signed distance from exact exaltation
  const toExact = signedSep(l, ex);
  let key: DignityKey;
  // BPHS ch. 3 (ADR 0157): the Moon is exalted only in the first 3° of Taurus, Mercury in the first 15° of Virgo
  const exaltedPart = bySign ? 30 : gid === 'Moon' ? 3 : gid === 'Mercury' ? 15 : 30;
  if (sign === exSign && deg < exaltedPart) key = 'uccha';
  else if (sign === dbSign) key = 'neecha';
  else {
    const m = MOOLA[gid]!;
    if (sign === m[0] && deg >= m[1] && deg < m[2]) key = 'moola';
    else if (OWN[gid]!.includes(sign)) key = 'own';
    else {
      const lord = SIGN_LORD[sign]!;
      const f = FRIENDS[gid]!;
      key = lord === gid ? 'own' : f.friend.includes(lord) ? 'friend' : f.enemy.includes(lord) ? 'enemy' : 'neutral';
    }
  }
  return {
    key,
    label: DIGNITY_LABEL[key],
    plain: DIGNITY_PLAIN[key],
    toExact,
    exSign,
    dbSign,
    exDeg: ex % 30,
    signLord: SIGN_LORD[sign],
  };
}

/** the navamsa (D9) sign: nine parts of 3°20′ a sign, counted on from the sign's own start */
export const navamsaSign = (lon: number) => {
  const l = norm(lon);
  return (Math.floor(l / 30) * 9 + Math.floor((l % 30) / (10 / 3))) % 12;
};
/** in the same sign in the navamsa as in the birth chart */
export const isVargottama = (lon: number) => navamsaSign(lon) === Math.floor(norm(lon) / 30);

/** within a pada (3°20′) of a water–fire junction: Meena–Mesha (0°), Karka–Simha (120°), Vrischika–Dhanu (240°) */
export function gandanta(lon: number) {
  const l = norm(lon);
  for (const j of [0, 120, 240]) {
    // the distance from the junction (a remainder that may stay negative)
    const d = ((l - j + 180) % 360) - 180;
    if (Math.abs(d) < PADA) return { junction: j, offset: d };
  }
  return null;
}

/** combustion orbs from the Sun: [direct, retrograde] */
const COMBUST: Record<string, [number, number]> = {
  Moon: [12, 12],
  Mars: [17, 17],
  Mercury: [14, 12],
  Jupiter: [11, 11],
  Venus: [10, 8],
  Saturn: [15, 15],
};
export function combustion(gid: string, lon: number, sunLon: number, retro: boolean) {
  const c = COMBUST[gid];
  if (!c) return null;
  const d = Math.abs(signedSep(lon, sunLon));
  const limit = retro ? c[1] : c[0];
  return { dist: d, limit, combust: d < limit };
}

/** the planets that can be at war (graha yuddha) */
const YUDDHA_SET = ['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
/** special aspects, by house counted from the planet (every planet aspects the 7th) */
const DRISHTI: Record<string, number[]> = { Mars: [4, 8], Jupiter: [5, 9], Saturn: [3, 10] };
// Rahu and Ketu: traditions differ. "579" (5th, 7th, 9th, as Jupiter), "7" (7th only) or "none"; one setting drives
// both halves
let nodeDrishti = [5, 7, 9];
export function setNodeAspects(m: string) {
  nodeDrishti = m === '7' ? [7] : m === 'none' ? [] : [5, 7, 9];
}
/** the houses a graha aspects, counted from its own */
export const drishtiHouses = (id: string) =>
  id === 'Rahu' || id === 'Ketu' ? nodeDrishti : [7].concat(DRISHTI[id] || []);

/** the Moon counts as a benefic from the 8th tithi of the bright half to the 8th of the dark half (96°–264° from the
 * Sun) */
export const moonIsBenefic = (elong: number) => {
  const e = norm(elong);
  return e >= 96 && e <= 264;
};

export interface Placed {
  g: Graha;
  lon: number;
  d: { sign: number };
}

/** each graha's conjunctions (same sign), close conjunctions (within 3°), wars (within 1°) and sign aspects */
export function relations(pos: Placed[]) {
  type Rel = {
    yuti: string[];
    close: { id: string; sep: number }[];
    yuddha: string[];
    aspects: string[];
    aspectedBy: string[];
  };
  const out: Record<string, Rel> = {};
  for (const p of pos) out[p.g.id] = { yuti: [], close: [], yuddha: [], aspects: [], aspectedBy: [] };
  for (const a of pos) {
    for (const b of pos) {
      if (a === b) continue;
      // the two nodes are always opposite: no relation between them
      if (a.g.id === 'Rahu' && b.g.id === 'Ketu') continue;
      if (a.g.id === 'Ketu' && b.g.id === 'Rahu') continue;
      const ra = out[a.g.id]!;
      const sep = Math.abs(signedSep(a.lon, b.lon));
      if (a.d.sign === b.d.sign) ra.yuti.push(b.g.id);
      if (sep < 3) ra.close.push({ id: b.g.id, sep });
      if (sep < 1 && YUDDHA_SET.includes(a.g.id) && YUDDHA_SET.includes(b.g.id)) ra.yuddha.push(b.g.id);
      // sign-based Parashari drishti from a onto b (nodes per the node-aspect setting)
      const h = ((b.d.sign - a.d.sign + 12) % 12) + 1;
      if (drishtiHouses(a.g.id).includes(h)) {
        ra.aspects.push(b.g.id);
        out[b.g.id]!.aspectedBy.push(a.g.id);
      }
    }
  }
  return out;
}

/** a chart position ({g, d: {sign}}) or a plain {id, sign} row */
interface SignRow {
  g?: Graha;
  id?: string;
  d?: { sign: number };
  sign?: number;
}
/** the planets that cast sign aspects onto `sign`; the Lagna casts none */
export function aspectsOnSign(pos: SignRow[], sign: number) {
  const out: string[] = [];
  for (const p of pos) {
    const id = p.g ? p.g.id : p.id!;
    if (id === 'Lagna') continue;
    const h = ((sign - (p.d ? p.d.sign : p.sign!) + 12) % 12) + 1;
    if (drishtiHouses(id).includes(h)) out.push(id);
  }
  return out;
}

/** the houses (from the lagna) whose signs a planet rules */
export const housesOwned = (gid: string, lagnaSign: number) =>
  SIGN_LORD.map((l, sg) => (l === gid ? ((sg - lagnaSign + 12) % 12) + 1 : 0)).filter(Boolean);

export const HOUSE_MEANING = [
  'Self, body, vitality, character',
  'Wealth, speech, family, food',
  'Siblings, courage, effort, communication',
  'Home, mother, vehicles, education, comfort',
  'Children, intellect, romance, mantra, past merit',
  'Debts, disease, enemies, service, competition',
  'Spouse, partnerships, business, travel',
  'Hidden matters, sudden change, inheritance',
  'Fortune, father, guru, dharma, long journeys',
  'Career, status, karma, authority',
  'Gains, income, elder siblings, fulfilment',
  'Losses, expenses, foreign lands, sleep, liberation',
];
