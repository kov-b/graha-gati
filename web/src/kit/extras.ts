// The Parashari extras for the Kundali reading (BPHS, Girish Chand Sharma edition): the 32 Nabhasa yogas, the
// Lajjitadi and Sayanadi avasthas, argala, the ashtakavarga reductions and pindas, period results by placement, and
// the yogakaraka by ascendant.
import type { Chart } from './chart';
import { G7A } from './tables';
import { DASHA_PHALA, NABHASA_EFFECT, SAYANADI, SAYANADI_EN, SAYANADI_TONE, YOGAKARAKA } from './texts';

const G9 = G7A.concat(['Rahu', 'Ketu']);
const houseFrom = (to: number, from: number) => ((((to - from) % 12) + 12) % 12) + 1;
const SUFFIX = (h: number) => (h === 1 ? 'st' : h === 2 ? 'nd' : h === 3 ? 'rd' : 'th');

/** the 32 Nabhasa yogas: Ashraya (by sign quality), Dala (benefics or malefics in the angles), Akriti (by the
 * houses occupied), and the Sankhya yoga by how many signs the seven fill (suppressed when an Akriti yoga is present) */
export function nabhasaFull(C: Chart) {
  const H = C.H;
  const SG_ = C.SG;
  const BEN = C.benefics;
  const houses = G7A.map((p) => H[p]!);
  const hset = new Set(houses);
  const allIn = (set: number[]) => houses.every((h) => set.includes(h));
  const ben = G7A.filter((p) => BEN.includes(p));
  const mal = G7A.filter((p) => !BEN.includes(p));
  const out: { name: string; effect: string | undefined; rule: string; group: string }[] = [];
  const seen = new Set<string>();
  const group = (name: string) =>
    ['Rajju', 'Musala', 'Nala'].includes(name) ? 'Ashraya' : ['Mala', 'Sarpa'].includes(name) ? 'Dala' : 'Akriti';
  const add = (name: string, rule: string) => {
    if (!seen.has(name)) {
      seen.add(name);
      out.push({ name, effect: NABHASA_EFFECT[name], rule, group: group(name) });
    }
  };
  // Ashraya
  if (G7A.every((p) => [0, 3, 6, 9].includes(SG_[p]!))) add('Rajju', 'all seven planets in movable signs');
  if (G7A.every((p) => [1, 4, 7, 10].includes(SG_[p]!))) add('Musala', 'all seven planets in fixed signs');
  if (G7A.every((p) => [2, 5, 8, 11].includes(SG_[p]!))) add('Nala', 'all seven planets in dual signs');
  // Dala
  const KEN = [1, 4, 7, 10];
  const benK = new Set(ben.map((p) => H[p]!).filter((h) => KEN.includes(h)));
  const malK = new Set(mal.map((p) => H[p]!).filter((h) => KEN.includes(h)));
  if (benK.size >= 3 && malK.size === 0) add('Mala', 'benefics hold three angles and no malefic sits in an angle');
  if (malK.size >= 3 && benK.size === 0) add('Sarpa', 'malefics hold three angles and no benefic sits in an angle');
  // Akriti
  if (allIn([1, 4, 7, 10]) && hset.size === 4) add('Kamala', 'all planets in the four angles');
  for (const [a, b] of [
    [1, 4],
    [4, 7],
    [7, 10],
    [10, 1],
  ] as const) {
    if (allIn([a, b]) && hset.has(a) && hset.has(b))
      add('Gada', `all planets in the ${a}th and ${b}th, two adjacent angles`);
  }
  if (allIn([1, 7]) && hset.has(1) && hset.has(7)) add('Sakata', 'all planets in the 1st and 7th');
  if (allIn([4, 10]) && hset.has(4) && hset.has(10)) add('Vihaga', 'all planets in the 4th and 10th');
  if (allIn([1, 5, 9]) && hset.size === 3) add('Sringataka', 'all planets in the 1st, 5th and 9th');
  for (const tri of [
    [2, 6, 10],
    [3, 7, 11],
    [4, 8, 12],
  ]) {
    if (allIn(tri) && hset.size === 3) add('Hala', `all planets in the ${tri.join(', ')} trine`);
  }
  const benIn = (hs: number[]) => ben.length > 0 && ben.every((p) => hs.includes(H[p]!));
  const malIn = (hs: number[]) => mal.length > 0 && mal.every((p) => hs.includes(H[p]!));
  if (benIn([1, 7]) && malIn([4, 10])) add('Vajra', 'benefics in the 1st and 7th, malefics in the 4th and 10th');
  if (malIn([1, 7]) && benIn([4, 10])) add('Yava', 'malefics in the 1st and 7th, benefics in the 4th and 10th');
  if (allIn([2, 5, 8, 11]) || allIn([3, 6, 9, 12]))
    add('Vapi', 'all planets in the succedent houses or all in the cadent houses');
  /** n houses in a row from house `from` */
  const run = (from: number, n: number) => Array.from({ length: n }, (_, i) => ((from - 1 + i) % 12) + 1);
  const NAMES4: Record<number, string> = { 1: 'Yupa', 4: 'Shara', 7: 'Shakti', 10: 'Danda' };
  const NAMES7: Record<number, string> = { 1: 'Nauka', 4: 'Kuta', 7: 'Chhatra', 10: 'Chapa' };
  for (const k of KEN) {
    if (allIn(run(k, 4)) && hset.has(k) && hset.has(((k + 2) % 12) + 1))
      add(NAMES4[k]!, `all planets in the four houses from the ${k}th`);
  }
  for (const k of KEN) {
    if (allIn(run(k, 7)) && hset.has(k) && hset.has(((k + 5) % 12) + 1))
      add(NAMES7[k]!, `all planets in the seven houses from the ${k}th`);
  }
  for (const k of [2, 3, 5, 6, 8, 9, 11, 12]) {
    if (allIn(run(k, 7)) && hset.has(k) && hset.has(((k + 5) % 12) + 1))
      add('Ardha Chandra', `all planets in the seven houses from the ${k}th`);
  }
  if (allIn([1, 3, 5, 7, 9, 11]) && hset.size === 6)
    add('Chakra', 'all planets in the six alternate houses from the 1st');
  if (allIn([2, 4, 6, 8, 10, 12]) && hset.size === 6)
    add('Samudra', 'all planets in the six alternate houses from the 2nd');
  // Sankhya
  const nsign = new Set(G7A.map((p) => SG_[p])).size;
  const SANK: Record<number, string> = {
    1: 'Gola',
    2: 'Yuga',
    3: 'Sula',
    4: 'Kedara',
    5: 'Pasa',
    6: 'Damini',
    7: 'Vallaki',
  };
  const akriti = out.some((y) => y.group === 'Akriti');
  const sankhya = {
    name: SANK[nsign],
    effect: NABHASA_EFFECT[SANK[nsign]!],
    rule: `the seven planets occupy ${nsign} sign${nsign === 1 ? '' : 's'}`,
    group: 'Sankhya',
    suppressed: akriti,
  };
  return { yogas: out, sankhya };
}

/** natural relations among the seven: [friends, neutrals]; the rest are enemies */
const NATFR2: Record<string, [string, string]> = {
  Sun: ['Moon Mars Jupiter', 'Mercury'],
  Moon: ['Sun Mercury', 'Mars Jupiter Venus Saturn'],
  Mars: ['Sun Moon Jupiter', 'Venus Saturn'],
  Mercury: ['Sun Venus', 'Mars Jupiter Saturn'],
  Jupiter: ['Sun Moon Mars', 'Saturn'],
  Venus: ['Mercury Saturn', 'Mars Jupiter'],
  Saturn: ['Mercury Venus', 'Jupiter'],
};
const natRel = (a: string, b: string | undefined) =>
  NATFR2[a]![0].split(' ').includes(b!) ? 'friend' : NATFR2[a]![1].split(' ').includes(b!) ? 'neutral' : 'enemy';

/** Lajjitadi avasthas (ashamed, proud, hungry, thirsty, delighted, agitated) by placement, company and aspects; and
 * Sayanadi avasthas, (nakshatra no. × planet no. × navamsa no.) + birth star no. + ghatis elapsed since sunrise +
 * ascendant sign no., mod 12. opts.sunrise: the sunrise before the birth, for the ghatis */
export function avasthasExtra(C: Chart, opts?: { sunrise?: number | null } | null) {
  const SG_ = C.SG;
  const H = C.H;
  const lons = C.lons;
  const byN = C.byN;
  const L = C.lagna_idx;
  const conj = (a: string, b: string) => SG_[a] === SG_[b];
  const aspects = (a: string, b: string) => C.aspects.some((x) => x.from === a && x.hits.includes(b));
  const mal = C.malefics.filter((p) => G7A.includes(p));
  const WATER = [3, 7, 11];
  /** the reasons that apply, joined */
  const because = (...reasons: string[]) => reasons.filter(Boolean).join('; ');
  const laj = G7A.map((p) => {
    const states: string[] = [];
    const why: string[] = [];
    const notSelf = (q: string) => p !== q && conj(p, q);
    if (H[p] === 5 && (conj(p, 'Rahu') || conj(p, 'Ketu') || notSelf('Sun') || notSelf('Saturn') || notSelf('Mars'))) {
      states.push('Lajjita');
      why.push('in the 5th with a node, the Sun, Saturn or Mars');
    }
    const dg = byN[p]!.dignity;
    if (dg === 'Exalted' || dg === 'Moolatrikona') {
      states.push('Garvita');
      why.push(dg.toLowerCase());
    }
    const lord = C.houseLords[H[p]!];
    const enemies = G7A.filter((q) => q !== p && natRel(p, q) === 'enemy');
    const friends = G7A.filter((q) => q !== p && natRel(p, q) === 'friend');
    const withEnemy = enemies.filter((q) => conj(p, q));
    const aspEnemy = enemies.filter((q) => aspects(q, p));
    const inEnemySign = lord !== p && natRel(p, lord) === 'enemy';
    if (inEnemySign || withEnemy.length || aspEnemy.length || notSelf('Saturn')) {
      states.push('Kshudhita');
      why.push(
        because(
          inEnemySign ? "in an enemy's sign" : '',
          withEnemy.length ? 'with ' + withEnemy.join(', ') : '',
          aspEnemy.length ? 'aspected by ' + aspEnemy.join(', ') : '',
          notSelf('Saturn') ? 'with Saturn' : '',
        ),
      );
    }
    const aspMal = mal.filter((q) => q !== p && aspects(q, p));
    const aspBen = C.benefics.filter((q) => q !== p && G7A.includes(q) && aspects(q, p));
    if (WATER.includes(SG_[p]!) && aspMal.length && !aspBen.length) {
      states.push('Trushita');
      why.push(`in a watery sign, aspected by ${aspMal.join(', ')} and by no benefic`);
    }
    const withFriend = friends.filter((q) => conj(p, q));
    const aspFriend = friends.filter((q) => aspects(q, p));
    const inFriendSign = lord !== p && natRel(p, lord) === 'friend';
    if (inFriendSign || withFriend.length || aspFriend.length || notSelf('Jupiter')) {
      states.push('Mudita');
      why.push(
        because(
          inFriendSign ? "in a friend's sign" : '',
          withFriend.length ? 'with ' + withFriend.join(', ') : '',
          aspFriend.length ? 'aspected by ' + aspFriend.join(', ') : '',
          notSelf('Jupiter') ? 'with Jupiter' : '',
        ),
      );
    }
    if (notSelf('Sun') && (aspMal.length || aspEnemy.length)) {
      states.push('Kshobhita');
      why.push('with the Sun and aspected by a malefic or an enemy');
    }
    return { planet: p, states, why };
  });
  const PNUM: Record<string, number> = {
    Sun: 1,
    Moon: 2,
    Mars: 3,
    Mercury: 4,
    Jupiter: 5,
    Venus: 6,
    Saturn: 7,
    Rahu: 8,
    Ketu: 9,
  };
  const NAK = 360 / 27;
  const birthNak = Math.floor(lons.Moon! / NAK) + 1;
  const ghati = opts && opts.sunrise != null ? Math.floor(((C.jd - opts.sunrise + 1) % 1) * 60) : 0;
  const say = G9.map((p) => {
    const nak = Math.floor(lons[p]! / NAK) + 1;
    const nav = Math.floor((lons[p]! % 30) / (30 / 9)) + 1;
    const sum = nak * PNUM[p]! * nav + birthNak + ghati + L + 1;
    let r = sum % 12;
    if (r === 0) r = 12;
    const name = SAYANADI[r - 1]!;
    return { planet: p, name, en: SAYANADI_EN[r - 1], tone: SAYANADI_TONE[name], sum, nak, nav };
  });
  return { lajjitadi: laj, sayanadi: say, ghati, birthNak };
}

/**
 * Argala (BPHS, the Argala chapter): intervention on each house from the 2nd, 4th and 11th (the 5th secondary),
 * obstructed from the 12th, 10th and 3rd (the 9th for the 5th); malefics in the 3rd also intervene. An intervention
 * is clear, contested, or blocked when its obstructors outnumber it.
 */
export function argala(C: Chart) {
  const H = C.H;
  const L = C.lagna_idx;
  const BEN = C.benefics;
  const occ = (h: number) => G9.filter((p) => H[p] === ((h - 1) % 12) + 1);
  type Item = { p: string; at: number; kind: string; status: string; by: string[]; secondary: boolean };
  const rows = [];
  for (let h = 1; h <= 12; h++) {
    const from = (k: number) => occ(h + k - 1);
    const items = (
      [
        [2, 12],
        [4, 10],
        [11, 3],
        [5, 9],
      ] as const
    ).map(([a, v]) => ({ at: a, planets: from(a), virodha: v, blockers: from(v) }));
    const papa3 = from(3).filter((p) => !BEN.includes(p));
    const list: Item[] = [];
    for (const it of items) {
      const status = !it.blockers.length ? 'clear' : it.blockers.length > it.planets.length ? 'blocked' : 'contested';
      for (const p of it.planets) {
        list.push({
          p,
          at: it.at,
          kind: BEN.includes(p) ? 'shubha' : 'papa',
          status,
          by: it.blockers,
          secondary: it.at === 5,
        });
      }
    }
    for (const p of papa3) list.push({ p, at: 3, kind: 'papa', status: 'clear', by: [], secondary: true });
    const shubha = list.filter((x) => x.kind === 'shubha' && x.status !== 'blocked');
    const papa = list.filter((x) => x.kind === 'papa' && x.status !== 'blocked');
    const blocked = list.filter((x) => x.status === 'blocked');
    rows.push({ house: h, sign: (L + h - 1) % 12, list, shubha, papa, blocked, items });
  }
  return rows;
}

// ---- Ashtakavarga reductions and pindas (BPHS ch. 69-71, Sharma edition) ----
export const RASI_MULT = [7, 10, 8, 4, 10, 5, 7, 8, 9, 5, 11, 12];
export const GRAHA_MULT: Record<string, number> = {
  Sun: 5,
  Moon: 5,
  Mars: 8,
  Mercury: 5,
  Jupiter: 10,
  Venus: 7,
  Saturn: 5,
};
/** the sign pairs with one lord (Mars, Venus, Mercury, Jupiter, Saturn) */
const SAME_LORD_PAIRS = [
  [0, 7],
  [1, 6],
  [2, 5],
  [8, 11],
  [9, 10],
] as const;
/** trikona shodhana: in each triangle of signs, all equal → all zero, else take the smallest from each (none if one
 * is already zero) */
function trikonaReduce(row: number[]) {
  const r = row.slice();
  for (const grp of [
    [0, 4, 8],
    [1, 5, 9],
    [2, 6, 10],
    [3, 7, 11],
  ]) {
    const v = grp.map((i) => r[i]!);
    if (v.includes(0)) continue;
    if (v[0] === v[1] && v[1] === v[2]) {
      for (const i of grp) r[i] = 0;
    } else {
      const m = Math.min(...v);
      for (const i of grp) r[i]! -= m;
    }
  }
  return r;
}
/** ekadhipatya shodhana: for each pair of signs with one lord, by which of them are occupied */
function ekadhipatyaReduce(row: number[], occupied: Set<number>) {
  const r = row.slice();
  for (const [a, b] of SAME_LORD_PAIRS) {
    if (r[a] === 0 || r[b] === 0) continue;
    const oa = occupied.has(a);
    const ob = occupied.has(b);
    if (oa && ob) continue;
    if (!oa && !ob) {
      if (r[a] === r[b]) {
        r[a] = 0;
        r[b] = 0;
      } else {
        const m = Math.min(r[a]!, r[b]!);
        r[a] = m;
        r[b] = m;
      }
      continue;
    }
    const [occ, un] = oa ? [a, b] : [b, a];
    if (r[occ]! >= r[un]!) r[un] = 0;
    else r[un] = r[un]! - r[occ]!;
  }
  return r;
}
/** each planet's reduced ashtakavarga and its rasi, graha and sodhya pindas */
export function pindas(C: Chart) {
  const occupied = new Set(G7A.map((p) => C.SG[p]!));
  const out: Record<string, unknown> = {};
  for (const p of G7A) {
    const t = trikonaReduce(C.bav[p]!);
    const e = ekadhipatyaReduce(t, occupied);
    const rp = e.reduce((s, v, i) => s + v * RASI_MULT[i]!, 0);
    const gp = G7A.reduce((s, q) => s + e[C.SG[q]!]! * GRAHA_MULT[q]!, 0);
    out[p] = { bav: C.bav[p], trikona: t, shodhita: e, rasiPinda: rp, grahaPinda: gp, sodhyaPinda: rp + gp };
  }
  return out;
}

/** the results of a planet's period: strong, weak or mixed by its dignity and house */
export function dashaPhala(C: Chart, lord: string) {
  const p = C.byN[lord]!;
  const h = p.house!;
  const dg = p.dignity;
  const strong =
    ['Exalted', 'Moolatrikona', 'Own sign', "Friend's sign"].includes(dg) || [1, 4, 5, 7, 9, 10].includes(h);
  const weak = ['Debilitated', "Enemy's sign"].includes(dg) || [6, 8, 12].includes(h) || p.combust;
  const tone = weak && !['Exalted', 'Moolatrikona', 'Own sign'].includes(dg) ? 'weak' : strong ? 'strong' : 'mixed';
  const DIGP: Record<string, string> = {
    Exalted: 'exalted in',
    Moolatrikona: 'in its moolatrikona,',
    'Own sign': 'in its own sign,',
    "Friend's sign": "in a friend's sign,",
    'Neutral sign': 'in a neutral sign,',
    "Enemy's sign": "in an enemy's sign,",
    Debilitated: 'debilitated in',
  };
  const why = `${lord} is ${DIGP[dg] || 'in'} ${p.sign}, the ${h}${SUFFIX(h)} house${p.combust ? ', combust' : ''}${p.retro && lord !== 'Rahu' && lord !== 'Ketu' ? ', retrograde' : ''}`;
  return { tone, why, good: DASHA_PHALA[lord]![0], bad: DASHA_PHALA[lord]![1] };
}

/** the relation of a sub-period lord to the major lord: houses counted from the major lord's sign */
export const AD_RELATION = (C: Chart, md: string, ad: string) => {
  if (md === ad) return { h: 1, tone: 'own', text: 'its own sub-period: the major period shows its face plainly' };
  const h = houseFrom(C.SG[ad]!, C.SG[md]!);
  const tone =
    [6, 8, 12].includes(h) || [6, 8, 12].includes(houseFrom(C.SG[md]!, C.SG[ad]!))
      ? 'strained'
      : [1, 5, 9, 4, 7, 10].includes(h)
        ? 'easy'
        : [3, 11].includes(h)
          ? 'fair'
          : 'mixed';
  const how =
    tone === 'strained'
      ? ': a 6/8 or 2/12 relation, the stretch is worked for'
      : tone === 'easy'
        ? ': an angle or trine, the two lords cooperate'
        : tone === 'fair'
          ? ': a 3/11 relation, gains with effort'
          : '';
  return { h, tone, text: `${ad} stands in the ${h}${SUFFIX(h)} from ${md}` + how };
};

export function kundaliExtras(C: Chart, opts?: { sunrise?: number | null } | null) {
  return {
    nabhasa: nabhasaFull(C),
    avasthas: avasthasExtra(C, opts),
    argala: argala(C),
    pindas: pindas(C),
    yogakaraka: YOGAKARAKA[C.lagna_idx],
  };
}
