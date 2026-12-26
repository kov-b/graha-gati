// Tajika Varshaphal, the annual chart: the solar return, the Muntha, the five-fold strength (panchavargeeya bala),
// the year's lord (Varshesha), the sahams, Mudda dasha and the Tajika aspects and yogas.
import { norm } from '../engine/angles';
import { A, EXALT, GG, graha, GRAHAS, NAK, relation, sep180, SEVEN, type Natal, type Pt, type Relation } from './base';
import { sunAlt } from './eclipse-local';
import { bhavaOf, houseCusps, type Houses } from './houses';
import { HADDA, MUNTHA_PHALA, SAHAMS } from './tajika-tables';

export { HADDA, MUNTHA_PHALA, SAHAMS };

/** the trirashi lords by the ascendant's element (fire, earth, air, water), by day and by night */
export const TRI_LORD = { day: ['Sun', 'Venus', 'Saturn', 'Mars'], night: ['Jupiter', 'Moon', 'Mercury', 'Mars'] };

export const haddaLord = (lon: number) => {
  const l = norm(lon);
  const s = Math.floor(l / 30);
  const d = l - s * 30;
  return HADDA[s]!.find((h) => d < h[0])![1];
};
const drekkanaLord = (lon: number) => {
  const l = norm(lon);
  const s = Math.floor(l / 30);
  const k = Math.floor((l - s * 30) / 10);
  return A.SIGN_LORD[(s + 4 * k) % 12];
};
/** the strength from each source by relation: own, friend, neutral, enemy */
const PV_VAL = {
  kshetra: [30, 22.5, 15, 7.5],
  hadda: [15, 11.25, 7.5, 3.75],
  drekkana: [10, 7.5, 5, 2.5],
  navamsa: [5, 3.75, 2.5, 1.25],
};
const relIdx = (r: Relation) => ({ own: 0, friend: 1, neutral: 2, enemy: 3 })[r];

/** panchavargeeya bala: from the lords of the sign, hadda, drekkana and navamsa, and exaltation; in rupas of 4 */
export function panchavargeeya(id: string, lon: number) {
  const sign = Math.floor(norm(lon) / 30);
  const k = relation(id, A.SIGN_LORD[sign]);
  const h = relation(id, haddaLord(lon));
  const d = relation(id, drekkanaLord(lon));
  const n = relation(id, A.SIGN_LORD[A.navamsaSign(lon)]);
  const uccha = sep180(lon, norm(EXALT[id]! + 180)) / 9;
  const parts = {
    kshetra: PV_VAL.kshetra[relIdx(k)]!,
    uccha,
    hadda: PV_VAL.hadda[relIdx(h)]!,
    drekkana: PV_VAL.drekkana[relIdx(d)]!,
    navamsa: PV_VAL.navamsa[relIdx(n)]!,
  };
  const total = parts.kshetra + parts.uccha + parts.hadda + parts.drekkana + parts.navamsa;
  const rupa = total / 4;
  return {
    parts,
    rels: {
      kshetra: k,
      hadda: h,
      drekkana: d,
      navamsa: n,
      haddaLord: haddaLord(lon),
      drekkanaLord: drekkanaLord(lon),
      navamsaLord: A.SIGN_LORD[A.navamsaSign(lon)],
    },
    total,
    rupa,
    grade: rupa < 5 ? 'weak' : rupa < 10 ? 'ordinary' : rupa < 15 ? 'powerful' : 'very strong',
  };
}

/** the orbs (deeptamsa), and the planets from fastest to slowest */
export const DEEPTAMSA: Record<string, number> = {
  Sun: 15,
  Moon: 12,
  Mars: 8,
  Mercury: 7,
  Jupiter: 9,
  Venus: 7,
  Saturn: 9,
};
const SPEED_ORDER = ['Moon', 'Mercury', 'Venus', 'Sun', 'Mars', 'Jupiter', 'Saturn'];
/** the Tajika aspects by house: [name, friendly or inimical] */
const TAJIKA_ASPECT: Record<number, [string, string]> = {
  1: ['conjunction', 'inimical'],
  3: ['sextile · 3rd', 'friendly'],
  11: ['sextile · 11th', 'friendly'],
  5: ['trine · 5th', 'friendly'],
  9: ['trine · 9th', 'friendly'],
  4: ['square · 4th', 'inimical'],
  10: ['square · 10th', 'inimical'],
  7: ['opposition', 'inimical'],
};
export function tajikaAspect(signA: number, signB: number) {
  const h = ((signB - signA + 12) % 12) + 1;
  const a = TAJIKA_ASPECT[h];
  return a ? { house: h, name: a[0], kind: a[1] } : null;
}
/** Ithasala (applying) or Ishrafa (separating) between two planets: degrees within the sign, against the mean orb */
export function tajikaYoga(a: string, la: number, b: string, lb: number) {
  const asp = tajikaAspect(Math.floor(norm(la) / 30), Math.floor(norm(lb) / 30));
  if (!asp) return null;
  const fastA = SPEED_ORDER.indexOf(a) < SPEED_ORDER.indexOf(b);
  const fast = fastA ? a : b;
  const slow = fastA ? b : a;
  const df = (fastA ? la : lb) % 30;
  const ds = (fastA ? lb : la) % 30;
  const orb = (DEEPTAMSA[a]! + DEEPTAMSA[b]!) / 2;
  const diff = ds - df;
  let yoga = null;
  if (Math.abs(diff) <= 1) yoga = 'Purna Ithasala';
  else if (diff > 0 && diff <= orb) yoga = 'Ithasala';
  else if (diff < 0 && -diff <= orb) yoga = 'Ishrafa';
  return { aspect: asp, fast, slow, diff, orb, yoga };
}

/** the moment the Sun returns to its natal longitude in the given year of life */
export function solarReturn(natalSunLon: number, birthJd: number, age: number): number | null {
  const approx = birthJd + age * 365.2422;
  const c = A.crossing(graha('Sun'), natalSunLon, approx - 6, +1, approx + 6, false);
  return c ? c.jd : null;
}

/** the sahams (Arabic parts): A − B + C, a sign more when C is not between B and A; by night most are reversed */
export function sahams(pts: Record<string, Pt>, H: Houses | null | undefined, isDay: boolean) {
  const val: Record<string, number> = {};
  const out = [];
  const ascLord = A.SIGN_LORD[Math.floor(pts.Lagna!.lon / 30)]!;
  const lordOf = (lon: number) => pts[A.SIGN_LORD[Math.floor(lon / 30)]!]!.lon;
  const resolve = (k: string): number | undefined => {
    if (k[0] === '@') return val[k.slice(1)];
    if (k === 'Asc') return pts.Lagna!.lon;
    if (k === 'AscLord') return pts[ascLord]!.lon;
    if (k === 'LordSun') return lordOf(pts.Sun!.lon);
    if (k === 'LordMoon') return lordOf(pts.Moon!.lon);
    if (k === 'Cancer15') return 105;
    const cm = /^Cusp(\d+)$/.exec(k);
    if (cm) return H!.cusps[+cm[1]! - 1];
    const lm = /^Lord(\d+)$/.exec(k);
    if (lm) return lordOf(H!.cusps[+lm[1]! - 1]!);
    return pts[k]!.lon;
  };
  for (const [key, name, en, f, rev] of SAHAMS) {
    let [a, b, c] = f;
    if (rev === 'ks') {
      if (!isDay) {
        a = 'Saturn';
        b = 'Moon';
        c = 'LordMoon';
      }
    } else if (rev && !isDay) [a, b] = [b, a];
    if (key === 'samartha' && ascLord === 'Mars') {
      a = isDay ? 'Jupiter' : 'Mars';
      b = isDay ? 'Mars' : 'Jupiter';
    }
    const A_ = resolve(a);
    const B_ = resolve(b);
    const C_ = resolve(c);
    if (A_ == null || B_ == null || C_ == null) continue;
    let s = norm(A_ - B_ + C_);
    // add a sign when the third point does not lie between the subtrahend and the minuend
    const inArc = norm(C_ - B_) <= norm(A_ - B_);
    if (!inArc) s = norm(s + 30);
    val[key] = s;
    out.push({
      key,
      name,
      en,
      lon: s,
      sign: Math.floor(s / 30),
      house: H ? bhavaOf(s, H) : ((Math.floor(s / 30) - Math.floor(pts.Lagna!.lon / 30) + 12) % 12) + 1,
      lord: A.SIGN_LORD[Math.floor(s / 30)],
      formula: `${a} − ${b} + ${c}`.replace(/@/g, '') + (inArc ? '' : ' + 30°'),
    });
  }
  return out;
}

/** Mudda dasha: Vimshottari compressed into the year jd0..jd1, from the star of (janma nakshatra + completed years) */
export function muddaDasha(nc: Natal, age: number, jd0: number, jd1: number) {
  const Y = jd1 - jd0;
  const l = norm(nc.pts.Moon!.lon);
  const nak = Math.floor(l / NAK);
  const frac = (l - nak * NAK) / NAK;
  const i0 = (nak + age) % 9;
  const lord0 = A.DASHA_SEQ[i0]!;
  let t = jd0 - ((frac * A.DASHA_YEARS[lord0]!) / 120) * Y;
  const md = [];
  for (let k = 0; k < 10; k++) {
    const lord = A.DASHA_SEQ[(i0 + k) % 9]!;
    const len = (A.DASHA_YEARS[lord]! / 120) * Y;
    if (t + len > jd0 && t < jd1) {
      md.push({
        lord,
        start: Math.max(t, jd0),
        end: Math.min(t + len, jd1),
        full: t,
        fullEnd: t + len,
        first: k === 0,
      });
    }
    t += len;
  }
  return { md, lord0, yearLen: Y };
}

/** the annual chart for the given completed age at a place: houses in `system` (Sripati by default) */
export function varshaphal(nc: Natal, age: number, lat: number, lon: number, trueNode?: boolean, system?: string) {
  const jd = solarReturn(nc.pts.Sun!.lon, nc.jd, age);
  if (jd == null) return null;
  const jdNext = solarReturn(nc.pts.Sun!.lon, nc.jd, age + 1) || jd + 365.2422;
  const pts: Record<string, Pt> = {};
  for (const g of GRAHAS) {
    const r = GG.lonSpeed(g, jd, trueNode);
    pts[g.id] = { id: g.id, lon: r.lon, speed: r.speed, d: GG.describe(r.lon), retro: r.speed < 0 && !g.node };
  }
  const asc = A.ascendant(jd, lat, lon);
  pts.Lagna = { id: 'Lagna', lon: asc, speed: 0, d: GG.describe(asc) };
  const H = houseCusps(jd, lat, lon, system || 'sripati');
  const lagnaSign = pts.Lagna.d.sign;
  const isDay = sunAlt(jd, lat, lon) > -0.8333;
  // the Muntha: one sign a year from the natal ascendant
  const munthaLon = norm(nc.pts.Lagna!.lon + age * 30);
  const munthaSign = Math.floor(munthaLon / 30);
  const muntha = {
    lon: munthaLon,
    sign: munthaSign,
    lord: A.SIGN_LORD[munthaSign]!,
    house: ((munthaSign - lagnaSign + 12) % 12) + 1,
    phala: MUNTHA_PHALA[(munthaSign - lagnaSign + 12) % 12],
    withPlanets: GRAHAS.filter((g) => pts[g.id]!.d.sign === munthaSign).map((g) => g.id),
    aspectedBy: GRAHAS.filter(
      (g) => !g.node && tajikaAspect(pts[g.id]!.d.sign, munthaSign) && pts[g.id]!.d.sign !== munthaSign,
    ).map((g) => ({ id: g.id, asp: tajikaAspect(pts[g.id]!.d.sign, munthaSign) })),
  };
  const triGroup = lagnaSign % 4;
  const triLord = TRI_LORD[isDay ? 'day' : 'night'][triGroup]!;
  const dinaRatri = A.SIGN_LORD[isDay ? pts.Sun!.d.sign : pts.Moon!.d.sign]!;
  // the five office-bearers, one of whom becomes the year's lord
  const roles: Record<string, string[]> = {};
  const addRole = (id: string, r: string) => (roles[id] ??= []).push(r);
  addRole(muntha.lord, 'Muntha lord');
  addRole(A.SIGN_LORD[nc.lagnaSign]!, 'birth ascendant lord');
  addRole(A.SIGN_LORD[lagnaSign]!, 'year ascendant lord');
  addRole(triLord, 'trirashi lord');
  addRole(dinaRatri, isDay ? "lord of the Sun's sign (day)" : "lord of the Moon's sign (night)");
  const pv: Record<string, ReturnType<typeof panchavargeeya>> = {};
  for (const id of SEVEN) pv[id] = panchavargeeya(id, pts[id]!.lon);
  const candidates = Object.keys(roles).map((id) => ({
    id,
    roles: roles[id]!,
    bala: pv[id]!,
    aspect: tajikaAspect(pts[id]!.d.sign, lagnaSign),
  }));
  candidates.sort((a, b) => b.bala.rupa - a.bala.rupa);
  // the year's lord: the strongest office-bearer that aspects the year's ascendant
  let varshesha: string;
  let why: string;
  const aspecting = candidates.filter((c) => c.aspect);
  if (aspecting.length) {
    let pick = aspecting[0]!;
    if (pick.id === 'Moon' && aspecting.length > 1 && aspecting[1]!.bala.rupa >= 10 && pick.bala.rupa < 15) {
      pick = aspecting[1]!;
      why = `the Moon, though strongest, is passed over as too mild unless extraordinarily strong; ${pick.id} is the strongest other office-bearer aspecting the year ascendant`;
    } else {
      why = `${pick.id} holds ${pick.roles.length} of the five offices, aspects the year ascendant (${pick.aspect!.name}) and has the highest five-fold strength (${pick.bala.rupa.toFixed(2)} rupas) among the aspecting office-bearers`;
    }
    varshesha = pick.id;
  } else {
    varshesha = dinaRatri;
    why = `no office-bearer aspects the year ascendant, so the ${isDay ? "lord of the Sun's sign" : "lord of the Moon's sign"} takes the year by the tie-break rule`;
  }
  const sah = sahams(pts, H, isDay);
  const mudda = muddaDasha(nc, age, jd, jdNext);
  // Tajika yogas between the lagna lord, the year lord, the Muntha lord and the Moon
  const pairs = [];
  const keyIds = Array.from(new Set([A.SIGN_LORD[lagnaSign]!, varshesha, muntha.lord, 'Moon']));
  for (let i = 0; i < keyIds.length; i++) {
    for (let j = i + 1; j < keyIds.length; j++) {
      const a = keyIds[i]!;
      const b = keyIds[j]!;
      const y = tajikaYoga(a, pts[a]!.lon, b, pts[b]!.lon);
      if (y) pairs.push({ a, b, y });
    }
  }
  return {
    jd,
    jdNext,
    age,
    pts,
    H,
    lagnaSign,
    isDay,
    muntha,
    triLord,
    dinaRatri,
    roles,
    candidates,
    varshesha,
    why,
    pv,
    sahams: sah,
    mudda,
    pairs,
    lagnaLord: A.SIGN_LORD[lagnaSign],
  };
}
