// buildChart: the full birth chart the Kundali pages read. Positions, dignities and relations, vargas, aspects and
// conjunctions, ashtakavarga, Vimshottari to three levels, a condensed Shadbala, the panchanga of the birth, Jaimini
// karakas and arudhas.
import { ascendant, ASTRO, ayanamsa, RAD, sid, sind, spd, sripati, sunriseJD } from './base';
import { dg, dms, dSign, nakOf, ordn, sg } from './helpers';
import {
  AVT,
  CBORB,
  CBR,
  DEB,
  ELEM,
  EXA,
  EXDEG,
  G7A,
  G9A,
  LRD,
  MODE,
  MTRI,
  NAKL9,
  NAKN,
  NATFR,
  OWNS,
  SGN,
  SPASP,
  VARGAS,
  VY9,
} from './tables';

/** natural relation of a to b: 'Friend' | 'Neutral' | 'Enemy' */
export function natural(a: string, b: string) {
  const f = NATFR[a]!;
  if (f[0].split(' ').includes(b)) return 'Friend';
  if (f[1].split(' ').includes(b)) return 'Neutral';
  return 'Enemy';
}
/** natural and temporal relations combined */
const COMBO: Record<string, string> = {
  'Friend|Friend': 'Great friend',
  'Friend|Enemy': 'Neutral',
  'Neutral|Friend': 'Friend',
  'Neutral|Enemy': 'Enemy',
  'Enemy|Friend': 'Neutral',
  'Enemy|Enemy': 'Great enemy',
};
/** the separation of two longitudes, 0..180 */
const apart = (a: number, b: number) => Math.abs(((((a - b + 180) % 360) + 360) % 360) - 180);
/** a house counted from sign `from` to sign `to` */
const houseFrom = (to: number, from: number) => ((((to - from) % 12) + 12) % 12) + 1;

const TITH = [
  'Pratipada',
  'Dwitiya',
  'Tritiya',
  'Chaturthi',
  'Panchami',
  'Shashthi',
  'Saptami',
  'Ashtami',
  'Navami',
  'Dashami',
  'Ekadashi',
  'Dwadashi',
  'Trayodashi',
  'Chaturdashi',
  'Purnima',
];
const YOGN = [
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
  'Variyana',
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
const KARN = ['Bava', 'Balava', 'Kaulava', 'Taitila', 'Gara', 'Vanija', 'Vishti'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WDL: Record<string, string> = {
  Sunday: 'Sun',
  Monday: 'Moon',
  Tuesday: 'Mars',
  Wednesday: 'Mercury',
  Thursday: 'Jupiter',
  Friday: 'Venus',
  Saturday: 'Saturn',
};
const CKN = [
  'Atmakaraka',
  'Amatyakaraka',
  'Bhratrikaraka',
  'Matrikaraka',
  'Pitrikaraka',
  'Putrakaraka',
  'Gnatikaraka',
  'Darakaraka',
];

// Shadbala, condensed but complete six-fold
const REQ: Record<string, number> = {
  Sun: 390,
  Moon: 360,
  Mars: 300,
  Mercury: 420,
  Jupiter: 390,
  Venus: 330,
  Saturn: 300,
};
const NAIS: Record<string, number> = {
  Sun: 60,
  Moon: 51.43,
  Venus: 42.85,
  Jupiter: 34.28,
  Mercury: 25.7,
  Mars: 17.14,
  Saturn: 8.57,
};
/** the house where each planet has its directional strength */
const DIGB: Record<string, number> = { Sun: 10, Mars: 10, Jupiter: 1, Mercury: 1, Moon: 4, Venus: 4, Saturn: 7 };
/** mean daily motions, degrees */
const MEANSP: Record<string, number> = { Mars: 0.524, Mercury: 1.383, Jupiter: 0.0831, Venus: 1.2, Saturn: 0.0335 };
const VAL: Record<string, number> = {
  Moolatrikona: 45,
  'Own sign': 30,
  'Great friend': 22.5,
  Friend: 15,
  Neutral: 7.5,
  Enemy: 3.75,
  'Great enemy': 1.875,
  Exalted: 30,
  Debilitated: 1.875,
};

export function buildChart(jdut: number, lat: number, lon: number, tzmin: number, label?: unknown) {
  const lons: Record<string, number> = {};
  const spds: Record<string, number> = {};
  for (const p of G9A) {
    lons[p] = sid(p, jdut);
    spds[p] = p === 'Rahu' || p === 'Ketu' ? spd('Rahu', jdut) : spd(p, jdut);
  }
  const A = ascendant(jdut, lat, lon);
  const asc = A.asc;
  const L = sg(asc);
  const cusps = sripati(jdut, lat, lon);
  const SG_: Record<string, number> = {};
  const H: Record<string, number> = {};
  for (const p of G9A) {
    SG_[p] = sg(lons[p]!);
    H[p] = houseFrom(SG_[p], L);
  }
  const sunL = lons.Sun!;

  // relations: natural, temporal (from the chart) and compound, among the seven
  const temporal = (a: string, b: string) =>
    [2, 3, 4, 10, 11, 12].includes(houseFrom(SG_[b]!, SG_[a]!)) ? 'Friend' : 'Enemy';
  const rel: Record<string, Record<string, { natural: string; temporal: string; compound: string | undefined }>> = {};
  for (const a of G7A) {
    rel[a] = {};
    for (const b of G7A) {
      if (a === b) continue;
      const n = natural(a, b);
      const t = temporal(a, b);
      rel[a][b] = { natural: n, temporal: t, compound: COMBO[n + '|' + t] };
    }
  }
  /** bySign for a sign alone (the vargas, taken at mid-sign), where the Moon in Taurus and Mercury in Virgo stay exalted */
  function dignity(p: string, l: number, bySign = false) {
    const s = sg(l);
    const d = dg(l);
    // BPHS ch. 3 (ADR 0157): the Moon is exalted in the first 3° of Taurus, the rest is her moolatrikona; Mercury is exalted in the first 15°
    // of Virgo, moolatrikona in the next 5° and in his own sign in the last 10°. The whole sign was taken as exaltation
    if (!bySign && p === 'Moon' && s === 1 && d >= 3) return 'Moolatrikona';
    if (!bySign && p === 'Mercury' && s === 5 && d >= 15) return d < 20 ? 'Moolatrikona' : 'Own sign';
    if (EXA[p] !== undefined) {
      if (s === EXA[p]) return 'Exalted';
      if (s === DEB[p]) return 'Debilitated';
    }
    if (MTRI[p]) {
      const [ms, a, b] = MTRI[p];
      if (s === ms && d >= a && d < b) return 'Moolatrikona';
    }
    if ((OWNS[p] || []).includes(s) || LRD[s] === p) return 'Own sign';
    const n = natural(p, LRD[s]!);
    return n === 'Friend' ? "Friend's sign" : n === 'Neutral' ? 'Neutral sign' : "Enemy's sign";
  }
  function compound(p: string) {
    const l = LRD[SG_[p]!]!;
    if (l === p) return 'Own sign';
    if (rel[p] && rel[p][l]) return rel[p][l].compound;
    return natural(p, l);
  }
  const planets = G9A.map((p) => {
    const l = lons[p]!;
    const s = sg(l);
    const d = dg(l);
    const nk = nakOf(l);
    // the nodes always move backward
    const retro = spds[p]! < 0 || p === 'Rahu' || p === 'Ketu';
    let sep = 0;
    let cb = false;
    if (p !== 'Sun' && p !== 'Rahu' && p !== 'Ketu') {
      sep = apart(l, sunL);
      const orb = retro && CBR[p] ? CBR[p] : CBORB[p]!;
      cb = sep < orb;
    }
    return {
      name: p,
      lon: +l.toFixed(4),
      sign: SGN[s],
      sign_idx: s,
      deg: +d.toFixed(4),
      dms: dms(d),
      house: H[p],
      lord: LRD[s],
      nak: NAKN[nk.n],
      nak_idx: nk.n,
      pada: nk.p,
      nak_lord: NAKL9[nk.n % 9],
      nak_pct: +(nk.f * 100).toFixed(1),
      retro,
      speed: +spds[p]!.toFixed(5),
      dignity: dignity(p, l),
      compound: G7A.includes(p) ? compound(p) : 'Not applicable',
      combust: cb,
      sun_sep: +sep.toFixed(2),
      element: ELEM[s % 4],
      mode: MODE[s % 3],
    };
  });
  const byN: Record<string, (typeof planets)[number]> = {};
  planets.forEach((p) => (byN[p.name] = p));
  const nkA = nakOf(asc);
  const ascRec = {
    name: 'Ascendant',
    lon: +asc.toFixed(4),
    sign: SGN[L],
    sign_idx: L,
    deg: +dg(asc).toFixed(4),
    dms: dms(dg(asc)),
    house: 1,
    lord: LRD[L],
    nak: NAKN[nkA.n],
    nak_idx: nkA.n,
    pada: nkA.p,
    nak_lord: NAKL9[nkA.n % 9],
    nak_pct: +(nkA.f * 100).toFixed(1),
    retro: false,
    speed: 0,
    dignity: 'Not applicable',
    compound: 'Not applicable',
    combust: false,
    sun_sep: 0,
    element: ELEM[L % 4],
    mode: MODE[L % 3],
  };
  const houseLords: Record<number, string | undefined> = {};
  const occupants: Record<number, string[]> = {};
  for (let h = 1; h <= 12; h++) {
    const s = (L + h - 1) % 12;
    houseLords[h] = LRD[s];
    occupants[h] = G9A.filter((p) => SG_[p] === s);
  }

  // benefics: Jupiter, Venus, an uncombust Mercury, and a bright Moon
  const mdist = (((lons.Moon! - sunL) % 360) + 360) % 360;
  const BEN = ['Jupiter', 'Venus']
    .concat(byN.Mercury!.combust ? [] : ['Mercury'])
    .concat(ASTRO.moonIsBenefic(mdist) ? ['Moon'] : []);
  const MAL = G9A.filter((p) => !BEN.includes(p));

  // vargas: each graha's sign and house from the varga ascendant, and its dignity there (taken at mid-sign)
  const vargas: Record<string, unknown> = {};
  for (const [n, title, sig] of VARGAS) {
    const va = dSign(asc, n);
    const pos: Record<string, { sign: number; house: number; dignity: string }> = {};
    for (const p of G9A) {
      const vs = dSign(lons[p]!, n);
      pos[p] = { sign: vs, house: houseFrom(vs, va), dignity: dignity(p, vs * 30 + 15, true) };
    }
    vargas[title] = { n, title, signif: sig, asc: va, asc_sign: SGN[va], pos };
  }
  const vargottama = G9A.filter((p) => SG_[p] === dSign(lons[p]!, 9));

  // sign aspects, and conjunctions
  const aspects = [];
  for (const p of G9A) {
    const fs = SG_[p]!;
    for (const a of SPASP[p] || [7]) {
      const ts = (fs + a - 1) % 12;
      aspects.push({
        from: p,
        aspect: ordn(a),
        to_sign: SGN[ts],
        to_house: houseFrom(ts, L),
        hits: G9A.filter((x) => SG_[x] === ts && x !== p),
      });
    }
  }
  const conj = [];
  for (let i = 0; i < G9A.length; i++) {
    for (let j = i + 1; j < G9A.length; j++) {
      const a = G9A[i]!;
      const b = G9A[j]!;
      if (SG_[a] === SG_[b]) {
        conj.push({ a, b, sign: SGN[SG_[a]!], orb: +Math.abs(lons[a]! - lons[b]!).toFixed(2), house: H[a] });
      }
    }
  }

  // ashtakavarga: each planet's points by sign, which contributor gave them (prastara), and their sum
  const pos: Record<string, number> = {};
  for (const p of G7A) pos[p] = SG_[p]!;
  pos.Asc = L;
  const bav: Record<string, number[]> = {};
  const prastara: Record<string, Record<string, number[]>> = {};
  for (const pl in AVT) {
    const row = new Array<number>(12).fill(0);
    const det: Record<string, number[]> = {};
    for (const c in AVT[pl]) {
      const marks = new Array<number>(12).fill(0);
      for (const h of AVT[pl]![c]!) {
        const s = (pos[c]! + h - 1) % 12;
        row[s]!++;
        marks[s] = 1;
      }
      det[c] = marks;
    }
    bav[pl] = row;
    prastara[pl] = det;
  }
  const sav = [];
  for (let i = 0; i < 12; i++) sav.push(G7A.reduce((a, p) => a + bav[p]![i]!, 0));

  // Vimshottari to three levels, in years of 365.2425 days, from the Moon's nakshatra
  const mn = nakOf(lons.Moon!);
  const lordI = mn.n % 9;
  const bal = VY9[lordI]![1] * (1 - mn.f);
  const YL = 365.2425;
  type Praty = { lord: string; sj: number; ej: number };
  const dashas: { lord: string; years: number; sj: number; ej: number; antars: (Praty & { praty: Praty[] })[] }[] = [];
  let cur = jdut - VY9[lordI]![1] * mn.f * YL;
  const vy = (i: number) => VY9[i % 9]!;
  const vyIndex = (lord: string) => VY9.findIndex((x) => x[0] === lord);
  for (let k = 0; k < 10; k++) {
    const [nm, yr] = vy(lordI + k);
    const st = cur;
    const en = cur + yr * YL;
    const ai = vyIndex(nm);
    const antars = [];
    let ac = st;
    for (let j = 0; j < 9; j++) {
      const [an, ay] = vy(ai + j);
      const al = ((yr * ay) / 120) * YL;
      const pi = vyIndex(an);
      const praty = [];
      let pc = ac;
      for (let q = 0; q < 9; q++) {
        const [pn, py] = vy(pi + q);
        const pl = (al * py) / 120;
        praty.push({ lord: pn, sj: pc, ej: pc + pl });
        pc += pl;
      }
      antars.push({ lord: an, sj: ac, ej: ac + al, praty });
      ac += al;
    }
    dashas.push({ lord: nm, years: yr, sj: st, ej: en, antars });
    cur = en;
  }
  const sunrise = sunriseJD(jdut, lat, lon);

  // Shadbala
  const sb: Record<string, Record<string, number>> = {};
  const hh = ((jdut + 0.5 + tzmin / 1440) % 1) * 24;
  const dayPortion = 60 * (1 - Math.abs(hh - 12) / 12);
  const pakBen = ((mdist <= 180 ? mdist : 360 - mdist) / 180) * 60;
  for (const p of G7A) {
    const lp = lons[p]!;
    // uccha: the distance from the debilitation point
    let d = Math.abs(lp - (EXDEG[p] !== undefined ? (EXA[p]! * 30 + EXDEG[p]) % 360 : 0));
    if (d > 180) d = 360 - d;
    const uch = (180 - d) / 3;
    let sv = 0;
    for (const v of [1, 2, 3, 7, 9, 12, 30]) {
      const lo = LRD[dSign(lp, v)]!;
      const key = lo === p ? 'Own sign' : rel[p] && rel[p][lo] ? rel[p][lo].compound : 'Neutral';
      sv += VAL[key!] || 7.5;
    }
    const oddPref = ['Sun', 'Mars', 'Jupiter', 'Mercury', 'Saturn'].includes(p);
    const oj = ((SG_[p]! % 2 === 0) === oddPref ? 15 : 0) + ((dSign(lp, 9) % 2 === 0) === oddPref ? 15 : 0);
    const kd = [1, 4, 7, 10].includes(H[p]!) ? 60 : [2, 5, 8, 11].includes(H[p]!) ? 30 : 15;
    const part = Math.floor(dg(lp) / 10);
    const dk =
      (part === 0 && ['Sun', 'Mars', 'Jupiter'].includes(p)) ||
      (part === 1 && ['Mercury', 'Saturn'].includes(p)) ||
      (part === 2 && ['Moon', 'Venus'].includes(p))
        ? 15
        : 0;
    const sth = uch + sv + oj + kd + dk;
    // dig: the distance from the cusp of the house of strength
    const tgt = [asc, (asc + 270) % 360, (asc + 180) % 360, (asc + 90) % 360][[1, 4, 7, 10].indexOf(DIGB[p]!)]!;
    let dd = Math.abs(lp - tgt);
    if (dd > 180) dd = 360 - dd;
    const digb = (180 - dd) / 3;
    // kala: day and night, paksha, ayana, tribhaga, and the fixed year and month shares
    const nat = p === 'Mercury' ? 60 : ['Sun', 'Jupiter', 'Venus'].includes(p) ? dayPortion : 60 - dayPortion;
    const isBen = ['Jupiter', 'Venus', 'Moon'].includes(p) || (p === 'Mercury' && !byN.Mercury!.combust);
    const pak = isBen ? pakBen : 60 - pakBen;
    const l2 = lp + ayanamsa(jdut);
    const decl = Math.asin(sind(23.4392911) * sind(l2)) * RAD;
    const north = ['Sun', 'Mars', 'Jupiter', 'Venus', 'Mercury'].includes(p);
    const ay_ = Math.max(0, Math.min(120, ((23.4392911 + decl * (north ? 1 : -1)) / 47) * 120));
    // tribhaga: the third of the 12 hours from sunrise (Mercury, Sun, Saturn); after them, the night's lords
    const sset = sunriseJD(jdut, lat, lon);
    const tri =
      jdut >= sset && jdut < sset + 0.5
        ? p === ['Mercury', 'Sun', 'Saturn'][Math.min(2, Math.floor((jdut - sset) / (0.5 / 3)))]
          ? 60
          : 0
        : ['Moon', 'Venus', 'Mars'].includes(p)
          ? 60
          : 0;
    const kal = nat + pak + tri + ay_ + (p === 'Saturn' ? 15 : 0) + (p === 'Mercury' ? 30 : 0);
    // cheshta: from the speed against the mean motion; retrograde is strongest
    let ch = 0;
    if (p !== 'Sun' && p !== 'Moon') {
      const s_ = spds[p]!;
      if (s_ < 0) ch = 60;
      else {
        const r = s_ / MEANSP[p]!;
        ch = r > 1.5 ? 15 : r > 1 ? 30 : r > 0.5 ? 40 : 45;
      }
    }
    // drik: a quarter of the aspect values received, benefics adding and malefics taking away
    let dr = 0;
    for (const o of G7A) {
      if (o === p) continue;
      const dd2 = (((lp - lons[o]!) % 360) + 360) % 360;
      let v = 0;
      if (dd2 >= 30 && dd2 < 60) v = (dd2 - 30) / 2;
      else if (dd2 < 90) v = dd2 - 60 + 15;
      else if (dd2 < 120) v = (120 - dd2) / 2 + 30;
      else if (dd2 < 150) v = (dd2 - 120) / 2 + 30;
      else if (dd2 < 180) v = (dd2 - 150) * 2;
      else if (dd2 < 300) v = (300 - dd2) / 2;
      dr += ((['Jupiter', 'Venus', 'Moon', 'Mercury'].includes(o) ? 1 : -1) * v) / 4;
    }
    const tot = sth + digb + kal + ch + NAIS[p]! + dr;
    sb[p] = {
      sthana: +sth.toFixed(2),
      dig: +digb.toFixed(2),
      kala: +kal.toFixed(2),
      cheshta: +ch.toFixed(2),
      naisargika: NAIS[p]!,
      drik: +dr.toFixed(2),
      total: +tot.toFixed(2),
      rupas: +(tot / 60).toFixed(2),
      required: REQ[p]!,
      pct: +((tot / REQ[p]!) * 100).toFixed(1),
    };
  }
  const rank = Object.keys(sb).sort((a, b) => sb[b]!.total! - sb[a]!.total!);
  rank.forEach((k, i) => (sb[k]!.rank = i + 1));

  // the panchanga of the birth
  const elongDeg = (((lons.Moon! - sunL) % 360) + 360) % 360;
  const tn = Math.floor(elongDeg / 12) + 1;
  const ki = Math.floor(elongDeg / 6);
  const karana = ki === 0 ? 'Kimstughna' : ki >= 57 ? ['Shakuni', 'Chatushpada', 'Naga'][ki - 57] : KARN[(ki - 1) % 7];
  // the vara runs sunrise to sunrise
  let vrise = sunrise;
  if (jdut < vrise) vrise = sunriseJD(jdut - 1, lat, lon);
  const wd = WEEKDAYS[(((Math.floor(vrise + tzmin / 1440 + 0.5) + 1) % 7) + 7) % 7]!;
  const panchanga = {
    tithi: (tn <= 15 ? 'Shukla ' : 'Krishna ') + (tn === 30 ? 'Amavasya' : TITH[(tn <= 15 ? tn - 1 : tn - 16) % 15]),
    tithi_num: tn,
    paksha: tn <= 15 ? 'Shukla' : 'Krishna',
    vara: wd,
    vara_lord: WDL[wd],
    nakshatra: NAKN[mn.n],
    nak_pada: mn.p,
    yoga: YOGN[Math.floor(((((lons.Sun! + lons.Moon!) % 360) + 360) % 360) / (360 / 27))],
    karana,
    moon_phase: +(mdist / 3.6).toFixed(1),
  };

  // Jaimini: the eight chara karakas (Rahu counted backward), the karakamsa and the arudhas
  const ck: [string, number][] = G7A.map((p) => [p, dg(lons[p]!)]);
  ck.push(['Rahu', 30 - dg(lons.Rahu!)]);
  ck.sort((a, b) => b[1] - a[1]);
  const chara = ck.map((x, i) => ({ karaka: CKN[i], planet: x[0], deg: +x[1].toFixed(3) }));
  const AK = chara[0]!.planet;
  const karakamsa = SGN[dSign(lons[AK]!, 9)];
  function arudha(h: number) {
    const hs = (L + h - 1) % 12;
    const ls = SG_[LRD[hs]!]!;
    const dist = houseFrom(ls, hs);
    let a = (ls + dist - 1) % 12;
    // never the house itself nor the 7th from it: the 10th from there instead
    if (a === hs || (((a - hs) % 12) + 12) % 12 === 6) a = (a + 9) % 12;
    return a;
  }
  const arudhas = [];
  for (let h = 1; h <= 12; h++) {
    const a = arudha(h);
    arudhas.push({
      pada: h === 1 ? 'A1 (Arudha Lagna)' : h === 12 ? 'A12 (Upapada)' : 'A' + h,
      house: h,
      sign: SGN[a],
      from_lagna: houseFrom(a, L),
    });
  }
  return {
    jd: jdut,
    lat,
    lon,
    tzmin,
    label,
    asc: ascRec,
    lagna: SGN[L],
    lagna_idx: L,
    cusps,
    planets,
    byN,
    houseLords,
    occupants,
    rel,
    vargas,
    vargottama,
    aspects,
    conj,
    bav,
    sav,
    prastara,
    dashas,
    balance: { lord: VY9[lordI]![0], years: bal },
    shadbala: sb,
    panchanga,
    chara,
    AK,
    karakamsa,
    arudhas,
    benefics: BEN,
    malefics: MAL,
    sunrise,
    SG: SG_,
    H,
    lons,
  };
}

export type Chart = ReturnType<typeof buildChart>;
