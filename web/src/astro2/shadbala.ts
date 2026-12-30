// Shadbala, the six-fold strength (Parashara, with the conventions of B. V. Raman's Graha and Bhava Balas): position
// (sthana), direction (dig), time (kala), motion (chesta), natural (naisargika) and aspect (drik) strengths, in
// shashtiamsas (60 to a rupa). tests/strength.test.ts holds it against two printed tables (ADR 0195).
import { norm } from '../engine/angles';
import { A, D2R, EXALT, GG, R2D, relation, sep180, SEVEN, type Natal } from './base';
import type { Houses } from './houses';

export const NAISARGIKA: Record<string, number> = {
  Sun: 60,
  Moon: 51.43,
  Venus: 42.85,
  Jupiter: 34.28,
  Mercury: 25.7,
  Mars: 17.14,
  Saturn: 8.57,
};
/** the strength each planet needs, shashtiamsas */
export const MIN_REQ: Record<string, number> = {
  Sun: 390,
  Moon: 360,
  Mars: 300,
  Mercury: 420,
  Jupiter: 390,
  Venus: 330,
  Saturn: 300,
};
/** the seven vargas of saptavargaja bala */
export const SV_VARGAS = [1, 2, 3, 7, 9, 12, 30];
/** moolatrikona: [sign, from degree, to degree] */
const MOOLA: Record<string, [number, number, number]> = {
  Sun: [4, 0, 20],
  Moon: [1, 3, 30],
  Mars: [0, 0, 12],
  Mercury: [5, 15, 20],
  Jupiter: [8, 0, 10],
  Venus: [6, 0, 15],
  Saturn: [10, 0, 20],
};

/** mean heliocentric longitudes (Meeus, mean equinox of date), tropical degrees */
export function meanLon(id: string, jd: number): number {
  const T = (jd - 2451545) / 36525;
  const T2 = T * T;
  const T3 = T2 * T;
  const M: Record<string, number> = {
    Sun: 280.466457 + 36000.7698278 * T + 0.00030322 * T2 + 0.00000002 * T3,
    Mercury: 252.250906 + 149474.0722491 * T + 0.0003035 * T2 + 0.000000018 * T3,
    Venus: 181.979801 + 58519.2130302 * T + 0.00031014 * T2 + 0.000000015 * T3,
    Mars: 355.433 + 19141.6964471 * T + 0.00031052 * T2 + 0.000000016 * T3,
    Jupiter: 34.351519 + 3036.3027748 * T + 0.0002233 * T2 + 0.000000037 * T3,
    Saturn: 50.077444 + 1223.5110686 * T + 0.00051908 * T2 - 0.00000003 * T3,
  };
  return norm(M[id]!);
}

/** declination of a sidereal longitude on the ecliptic, degrees */
const declination = (sidLon: number, jd: number) =>
  Math.asin(Math.sin(A.obliquity(jd) * D2R) * Math.sin(norm(sidLon + GG.ayanamsa(jd)) * D2R)) * R2D;

/** sputa drishti: the aspect value of planet qid (at lq) on the point lp, with Mars's, Jupiter's and Saturn's
 * special aspects */
export function drishtiValue(qid: string, lq: number, lp: number): number {
  const th = norm(lp - lq);
  let v = 0;
  if (th > 30 && th <= 60) v = (th - 30) / 2;
  else if (th > 60 && th <= 90) v = th - 60 + 15;
  else if (th > 90 && th <= 120) v = (120 - th) / 2 + 30;
  else if (th > 120 && th <= 150) v = 150 - th;
  else if (th > 150 && th <= 180) v = (th - 150) * 2;
  else if (th > 180 && th <= 300) v = (300 - th) / 2;
  if (qid === 'Mars' && ((th > 90 && th <= 120) || (th > 210 && th <= 240))) v += 15;
  if (qid === 'Jupiter' && ((th > 120 && th <= 150) || (th > 240 && th <= 270))) v += 30;
  if (qid === 'Saturn' && ((th > 60 && th <= 90) || (th > 270 && th <= 300))) v += 45;
  return v;
}

/** saptavargaja values by compound relation */
const SV_VAL: Record<string, number> = {
  moola: 45,
  own: 30,
  adhimitra: 22.5,
  mitra: 15,
  sama: 7.5,
  shatru: 3.75,
  adhishatru: 1.875,
};
/** for dig bala: the index of the cusp that is each planet's weak point */
const DIG_REF: Record<string, number> = { Sun: 3, Mars: 3, Moon: 9, Venus: 9, Mercury: 6, Jupiter: 6, Saturn: 0 };

export interface ShadbalaCtx {
  /** houseCusps of the birth (or null: whole signs from the lagna) */
  cusps?: Houses | null;
  /** sunrise, sunset and the next sunrise of the day of birth */
  rise?: number | null;
  set?: number | null;
  nextRise?: number | null;
  /** the panchang weekday */
  weekday: number;
}

type Strengths = {
  sthana: Record<string, number>;
  kala: Record<string, number>;
  svRows?: { D: number; sign: number; rel: string; value: number }[];
} & Record<string, unknown>;

export function shadbala(nc: Natal, ctx: ShadbalaCtx) {
  const jd = nc.jd;
  const pts = nc.pts;
  const out: Record<string, Strengths> = {};
  const H = ctx.cusps;
  const sunLon = pts.Sun!.lon;
  const moonLon = pts.Moon!.lon;
  const elong = norm(moonLon - sunLon);
  const pakshaArc = elong > 180 ? 360 - elong : elong; // 0..180
  // the eighth day of the bright half to the eighth of the dark half
  const moonBright = A.moonIsBenefic(elong);
  const kind = (id: string) => id === 'Jupiter' || id === 'Venus' || (id === 'Moon' && moonBright);
  // Mercury is what his company is: a malefic with more malefics than benefics in his sign
  const company = [...SEVEN, 'Rahu', 'Ketu'].filter(
    (id) => id !== 'Mercury' && pts[id]!.d.sign === pts.Mercury!.d.sign,
  );
  const mercury = company.filter(kind).length * 2 >= company.length;
  const benefic = (id: string) => (id === 'Mercury' ? mercury : kind(id));
  // temporary friendship: planets in 2, 3, 4, 10, 11, 12 from a planet are its friends for this chart
  const tatkalika = (a: string, b: string) => {
    const h = ((pts[b]!.d.sign - pts[a]!.d.sign + 12) % 12) + 1;
    return [2, 3, 4, 10, 11, 12].includes(h) ? 'friend' : 'enemy';
  };
  const compound = (a: string, b: string) => {
    if (a === b) return 'own';
    const n = relation(a, b);
    const t = tatkalika(a, b);
    if (n === 'friend') return t === 'friend' ? 'adhimitra' : 'sama';
    if (n === 'enemy') return t === 'friend' ? 'sama' : 'adhishatru';
    return t === 'friend' ? 'mitra' : 'shatru';
  };
  // how far the birth is from midnight, by the Sun: his noon is halfway between rising and setting, and not where a mean clock has it
  const noon =
    ctx.rise != null && ctx.set != null ? (ctx.rise + ctx.set) / 2 : Math.round(jd + nc.lon / 360) - nc.lon / 360;
  const fromMidnightDeg = 180 - sep180(norm((jd - noon) * 360), 0); // 0..180
  // the lords of the year of 360 days and of the month of 30, counted from the creation as the Surya Siddhanta has it, a Sunday, and not from the
  // beginning of the Kali age (Friday 18 Feb 3102 BCE, local midnight): 360 doesn't divide the days between the two
  const ahar = Math.floor(jd + nc.lon / 360 - 588465.5);
  const sinceCreation = ahar + 714402296627;
  const abdaLord = A.WEEKDAY_LORD[(3 * Math.floor(sinceCreation / 360)) % 7];
  const masaLord = A.WEEKDAY_LORD[(2 * Math.floor(sinceCreation / 30)) % 7];
  const varaLord = A.WEEKDAY_LORD[ctx.weekday];
  let horaLord: string | null = null;
  let tribhaga: string | null = null;
  if (ctx.rise != null && ctx.set != null && ctx.nextRise != null) {
    const hs = A.horas(ctx.rise, ctx.set, ctx.nextRise, ctx.weekday);
    const h = hs.find((x) => jd >= x.start && jd < x.end);
    horaLord = h ? h.lord : null;
    // the third of the day or night: Mercury, Sun, Saturn by day; Moon, Venus, Mars by night
    if (jd >= ctx.rise && jd < ctx.set) {
      const k = Math.floor((jd - ctx.rise) / ((ctx.set - ctx.rise) / 3));
      tribhaga = ['Mercury', 'Sun', 'Saturn'][Math.min(2, k)]!;
    } else {
      const a = jd < ctx.rise ? ctx.rise - (ctx.nextRise - ctx.set) : ctx.set;
      const k = Math.floor((jd - a) / ((ctx.nextRise - ctx.set) / 3));
      tribhaga = ['Moon', 'Venus', 'Mars'][Math.max(0, Math.min(2, k))]!;
    }
  }
  const kendraOf = (id: string) => {
    const h = ((pts[id]!.d.sign - nc.lagnaSign + 12) % 12) + 1; // by sign, whatever the cusps
    return [1, 4, 7, 10].includes(h) ? 60 : [2, 5, 8, 11].includes(h) ? 30 : 15;
  };
  for (const id of SEVEN) {
    const p = pts[id]!;
    const lon = p.lon;
    const sign = p.d.sign;
    const B: Strengths = { sthana: {}, kala: {} };

    // Sthana bala: exaltation, the seven vargas, odd and even signs, kendra, drekkana
    const exalt = EXALT[id]!;
    const deb = norm(exalt + 180);
    B.sthana.uccha = sep180(lon, deb) / 3;
    let sv = 0;
    const svRows = [];
    for (const D of SV_VARGAS) {
      const sg = A.vargaSign(lon, D);
      const lord = A.SIGN_LORD[sg]!;
      const m = MOOLA[id]!;
      let rel;
      if (D === 1 && sg === m[0] && lon % 30 >= m[1] && lon % 30 < m[2]) rel = 'moola';
      else rel = compound(id, lord);
      sv += SV_VAL[rel]!;
      svRows.push({ D, sign: sg, rel, value: SV_VAL[rel]! });
    }
    B.sthana.saptavargaja = sv;
    B.svRows = svRows;
    const odd = sign % 2 === 0;
    const oddNav = A.navamsaSign(lon) % 2 === 0;
    const wantsEven = id === 'Moon' || id === 'Venus';
    B.sthana.ojhayugma = ((wantsEven ? !odd : odd) ? 15 : 0) + ((wantsEven ? !oddNav : oddNav) ? 15 : 0);
    B.sthana.kendra = kendraOf(id);
    const drek = Math.floor((lon % 30) / 10);
    B.sthana.drekkana =
      (drek === 0 && ['Sun', 'Mars', 'Jupiter'].includes(id)) ||
      (drek === 1 && ['Saturn', 'Mercury'].includes(id)) ||
      (drek === 2 && ['Moon', 'Venus'].includes(id))
        ? 15
        : 0;
    const S = B.sthana;
    B.sthanaTotal = S.uccha! + S.saptavargaja! + S.ojhayugma! + S.kendra! + S.drekkana!;

    // Dig bala: the distance from the weak point (the opposite kendra cusp)
    const weak = H ? H.cusps[DIG_REF[id]!]! : norm(nc.pts.Lagna!.lon + DIG_REF[id]! * 30);
    B.dig = sep180(lon, weak) / 3;

    // Kala bala
    const K = B.kala;
    const diurnal = ['Sun', 'Jupiter', 'Venus'].includes(id);
    K.nathonnatha = id === 'Mercury' ? 60 : diurnal ? fromMidnightDeg / 3 : (180 - fromMidnightDeg) / 3;
    K.paksha = ((benefic(id) || id === 'Moon' ? pakshaArc : 180 - pakshaArc) / 3) * (id === 'Moon' ? 2 : 1);
    K.tribhaga = id === 'Jupiter' ? 60 : tribhaga === id ? 60 : 0;
    K.abda = abdaLord === id ? 15 : 0;
    K.masa = masaLord === id ? 30 : 0;
    K.vara = varaLord === id ? 45 : 0;
    K.hora = horaLord === id ? 60 : 0;
    const dec = declination(lon, jd);
    let ay =
      id === 'Mercury'
        ? ((24 + Math.abs(dec)) / 48) * 60
        : ['Moon', 'Saturn'].includes(id)
          ? ((24 - dec) / 48) * 60
          : ((24 + dec) / 48) * 60;
    if (id === 'Sun') ay *= 2;
    K.ayana = ay;
    B.dec = dec;
    B.kalaTotal = K.nathonnatha + K.paksha + K.tribhaga + K.abda + K.masa + K.vara + K.hora + K.ayana;

    // Chesta bala. The Sun and the Moon have none here: theirs is why the declination and the phase count twice above.
    // For the good and ill result alone (ishta, kashta) they have one, from the tropical Sun + 90° and from the phase.
    let motion: number;
    if (id === 'Sun' || id === 'Moon') {
      B.chesta = 0;
      motion = (id === 'Sun' ? sep180(norm(lon + GG.ayanamsa(jd) + 90), 0) : pakshaArc) / 3;
    } else {
      const ayan = GG.ayanamsa(jd);
      const mSun = norm(meanLon('Sun', jd) - ayan);
      const mPl = norm(meanLon(id, jd) - ayan);
      const inner = ['Mercury', 'Venus'].includes(id);
      const madhya = inner ? mSun : mPl;
      const seegh = inner ? mPl : mSun;
      // the seeghrochcha minus the middle between the mean and the true planet, taken the shorter way round
      let mid = norm(madhya + norm(lon - madhya) / 2);
      if (norm(lon - madhya) > 180) mid = norm(mid + 180);
      const ck = sep180(seegh, mid);
      B.chestaKendra = ck;
      B.chesta = ck / 3;
      motion = ck / 3;
      B.mean = { madhya, seegh };
    }
    B.naisargika = NAISARGIKA[id];

    // Drik bala: a quarter of the aspects received, benefics adding and malefics taking away
    let drik = 0;
    const drikRows = [];
    for (const q of SEVEN) {
      if (q === id) continue;
      const v = drishtiValue(q, pts[q]!.lon, lon);
      if (v > 0) {
        const b = benefic(q);
        drik += (b ? v : -v) / 4;
        drikRows.push({ id: q, value: v, benefic: b });
      }
    }
    B.drik = drik;
    B.drikRows = drikRows;
    B.total =
      (B.sthanaTotal as number) +
      (B.dig as number) +
      (B.kalaTotal as number) +
      (B.chesta as number) +
      (B.naisargika as number) +
      (B.drik as number);
    B.rupa = (B.total as number) / 60;
    B.required = MIN_REQ[id];
    B.ratio = (B.total as number) / MIN_REQ[id]!;
    // ishta and kashta phala, from the exaltation and motion strengths
    const U = Math.min(60, S.uccha!);
    const C = Math.min(60, motion);
    B.ishta = Math.sqrt(U * C);
    B.kashta = Math.sqrt((60 - U) * (60 - C));
    out[id] = B;
  }
  // planetary war: flagged, not applied
  const wars: [string, string][] = [];
  for (let i = 0; i < SEVEN.length; i++) {
    for (let j = i + 1; j < SEVEN.length; j++) {
      const a = SEVEN[i]!;
      const b = SEVEN[j]!;
      if (['Sun', 'Moon'].includes(a) || ['Sun', 'Moon'].includes(b)) continue;
      if (sep180(pts[a]!.lon, pts[b]!.lon) < 1) wars.push([a, b]);
    }
  }
  return {
    planets: out,
    wars,
    lords: { abda: abdaLord, masa: masaLord, vara: varaLord, hora: horaLord, tribhaga },
    moonBright,
    ahargana: ahar,
  };
}
