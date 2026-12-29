// analyse: a chart's yogas (Pancha Mahapurusha, lunar, raja, dhana, vipareeta, neecha bhanga) and doshas, the
// condensed nabhasa yogas and the baladi, jagradadi and deeptadi avasthas.
import { ASTRO, jdNow, sid } from './base';
import type { Chart } from './chart';
import { dg, sg } from './helpers';
import { DEB, EXA, G7A, LRD, MTRI, OWNS, SGN, SPASP } from './tables';

/** a house counted from sign `from` to sign `to` (1..12) */
const houseFrom = (to: number, from: number) => ((((to - from) % 12) + 12) % 12) + 1;
const ANGLES = [1, 4, 7, 10];

export function analyse(C: Chart) {
  const H = C.H;
  const SG_ = C.SG;
  const L = C.lagna_idx;
  const HL = C.houseLords;
  const BEN = C.benefics;
  const byN = C.byN;
  const occ = (h: number) => C.occupants[h]!;
  /** planet p's sign aspect falls on house h */
  const aspH = (p: string, h: number) => (SPASP[p] || [7]).includes(houseFrom(h, houseFrom(SG_[p]!, L)));
  const aspP = (a: string, b: string) => aspH(a, H[b]!);
  const conj = (a: string, b: string) => SG_[a] === SG_[b];
  const isOwn = (p: string) => (OWNS[p] || []).includes(SG_[p]!);
  const isEx = (p: string) => EXA[p] === SG_[p];
  const isMT = (p: string) => {
    const m = MTRI[p];
    return m && SG_[p] === m[0] && dg(C.lons[p]!) >= m[1] && dg(C.lons[p]!) < m[2];
  };
  const Y: { name: string; category: string; present: boolean; detail: string; effect: string }[] = [];
  const add = (name: string, category: string, present: unknown, detail: string, effect: string) =>
    Y.push({ name, category, present: !!present, detail, effect });
  const sign = (p: string) => SGN[SG_[p]!];

  for (const [pl, nm] of [
    ['Mars', 'Ruchaka'],
    ['Mercury', 'Bhadra'],
    ['Jupiter', 'Hamsa'],
    ['Venus', 'Malavya'],
    ['Saturn', 'Sasa'],
  ] as const) {
    const ok = ANGLES.includes(H[pl]!) && (isOwn(pl) || isEx(pl) || isMT(pl));
    add(
      nm + ' Yoga',
      'Pancha Mahapurusha',
      ok,
      pl + ' in house ' + H[pl] + ' (' + sign(pl) + '), dignity ' + byN[pl]!.dignity,
      'Requires ' + pl + ' in its own, exalted or moolatrikona sign and in an angle.',
    );
  }
  const gk = conj('Jupiter', 'Moon') || ANGLES.includes(houseFrom(H.Jupiter!, H.Moon!));
  // the common rule stays, for that is what most people know, and the words say whether the book's holds as well (ADR 0151)
  const helped = C.benefics.some(
    (p) => p !== 'Jupiter' && G7A.includes(p) && (conj(p, 'Jupiter') || aspP(p, 'Jupiter')),
  );
  const gkBook =
    helped &&
    !byN.Jupiter!.combust &&
    SG_.Jupiter !== DEB.Jupiter &&
    !/enemy/i.test(byN.Jupiter!.dignity + byN.Jupiter!.compound);
  add(
    'Gaja Kesari Yoga',
    'Fame',
    gk,
    'Jupiter in house ' +
      H.Jupiter +
      ', Moon in house ' +
      H.Moon +
      ', separation ' +
      Math.abs(C.lons.Jupiter! - C.lons.Moon!).toFixed(1) +
      ' degrees.',
    'Jupiter in an angle from the Moon: intelligence, moral standing, lasting reputation. ' +
      (gkBook
        ? 'It holds by the stricter rule of BPHS too'
        : 'This is the rule of the Phaladeepika (6, 14); by the stricter one of BPHS it does not form') +
      ', which also asks for a benefic with Jupiter or aspecting it, and Jupiter neither debilitated, combust nor in an enemy’s sign.',
  );
  add(
    'Guru Chandala Yoga',
    'Affliction',
    conj('Jupiter', 'Rahu') || conj('Jupiter', 'Ketu'),
    'Jupiter in ' + sign('Jupiter') + ', nodes in ' + sign('Rahu') + ' and ' + sign('Ketu') + '.',
    'A node with Jupiter: unorthodox relationship to teachers and received belief. A popular rule, not from BPHS.',
  );
  add(
    'Chandra-Mangala Yoga',
    'Wealth',
    conj('Moon', 'Mars') || (aspP('Mars', 'Moon') && aspP('Moon', 'Mars')),
    'Moon in house ' + H.Moon + ', Mars in house ' + H.Mars + '.',
    'Moon linked to Mars: earning drive and resourcefulness.',
  );
  add(
    'Budhaditya Yoga',
    'Intellect',
    conj('Sun', 'Mercury'),
    'Sun in ' + sign('Sun') + ', Mercury in ' + sign('Mercury') + '.',
    'Sun and Mercury in the same sign: sharp practical intelligence. A popular rule, not from BPHS.',
  );

  // the Moon's neighbours (the Sun does not count): on one side, on the other, or on both, and then it is Durudhura alone
  // (Brihat Jataka 13, 3; ADR 0177)
  const sec = (SG_.Moon! + 1) % 12;
  const tw = (SG_.Moon! + 11) % 12;
  const in2 = G7A.filter((p) => p !== 'Moon' && p !== 'Sun' && SG_[p] === sec);
  const in12 = G7A.filter((p) => p !== 'Moon' && p !== 'Sun' && SG_[p] === tw);
  const wm = G7A.filter((p) => p !== 'Moon' && SG_[p] === SG_.Moon);
  // BPHS, the lunar yogas, v. 11-13: a planet in an angle from the ascendant cancels it too. Without that a third of all charts had it (ADR 0151)
  const angled = G7A.filter((p) => p !== 'Moon' && p !== 'Sun' && ANGLES.includes(H[p]!));
  add(
    'Kemadruma Yoga',
    'Affliction',
    !in2.length && !in12.length && !wm.length && !angled.length,
    '2nd from Moon: ' +
      (in2.join(', ') || 'empty') +
      '. 12th from Moon: ' +
      (in12.join(', ') || 'empty') +
      '. With Moon: ' +
      (wm.join(', ') || 'none') +
      '. In an angle from the ascendant: ' +
      (angled.join(', ') || 'none') +
      '.',
    'Isolation of the Moon: no planet but the Sun with her, beside her, or in an angle from the ascendant.',
  );
  add(
    'Sunapha Yoga',
    'Lunar',
    in2.length > 0 && !in12.length,
    '2nd from Moon: ' + (in2.join(', ') || 'empty') + '.',
    'Self-earned wealth.',
  );
  add(
    'Anapha Yoga',
    'Lunar',
    in12.length > 0 && !in2.length,
    '12th from Moon: ' + (in12.join(', ') || 'empty') + '.',
    'Self-possession, good later reputation.',
  );
  add(
    'Durudhura Yoga',
    'Lunar',
    in2.length > 0 && in12.length > 0,
    'Requires both sides of the Moon occupied.',
    'Wealth and vehicles.',
  );
  // Brihat Jataka 13, 2: Mercury, Jupiter and Venus, all three of them. Two were enough here, and one chart in seven had it (ADR 0177)
  const adhi = ['Mercury', 'Jupiter', 'Venus'].filter((p) => [6, 7, 8].includes(houseFrom(SG_[p]!, SG_.Moon!)));
  add(
    'Adhi Yoga',
    'Raja',
    adhi.length === 3,
    'Mercury, Jupiter and Venus in the 6th, 7th or 8th from the Moon: ' + (adhi.join(', ') || 'none') + '.',
    'Command and freedom from enemies.',
  );
  // beside the Sun, the Moon left out: Phaladeepika 6, 8 (ADR 0179)
  const FIVE = ['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
  const after = FIVE.filter((p) => houseFrom(SG_[p]!, SG_.Sun!) === 2);
  const before = FIVE.filter((p) => houseFrom(SG_[p]!, SG_.Sun!) === 12);
  const besideSun = `2nd from the Sun: ${after.join(', ') || 'empty'}. 12th from the Sun: ${before.join(', ') || 'empty'}.`;
  const tone = (of: string[]) =>
    of.every((p) => BEN.includes(p))
      ? 'Formed by benefics alone, its good form: '
      : of.some((p) => BEN.includes(p))
        ? 'Formed by benefics and malefics, so mixed. Its good form: '
        : 'Formed by malefics alone, which the text reads the other way round. Its good form: ';
  add(
    'Vesi Yoga',
    'Solar',
    after.length > 0 && !before.length,
    besideSun,
    tone(after) + 'capable, cheerful and of good character.',
  );
  add(
    'Vasi Yoga',
    'Solar',
    before.length > 0 && !after.length,
    besideSun,
    tone(before) + 'well known, generous and liked by many.',
  );
  add(
    'Ubhayachari Yoga',
    'Solar',
    after.length > 0 && before.length > 0,
    besideSun,
    tone([...after, ...before]) + 'eloquent, pleasant company and respected.',
  );
  // on both sides of the ascendant, from the same verse
  const hems = [...occ(2), ...occ(12)].filter((p) => G7A.includes(p));
  const bothSides = [2, 12].every((h) => occ(h).some((p) => G7A.includes(p)));
  const hemmed = `2nd house: ${occ(2).join(', ') || 'empty'}. 12th house: ${occ(12).join(', ') || 'empty'}.`;
  add(
    'Shubha Kartari Yoga',
    'Support',
    bothSides && hems.every((p) => BEN.includes(p)),
    hemmed,
    'Benefics on both sides of the ascendant: protected, healthy and at ease.',
  );
  add(
    'Papa Kartari Yoga',
    'Affliction',
    bothSides && !hems.some((p) => BEN.includes(p)),
    hemmed,
    'Malefics on both sides of the ascendant: the text reads pressure and little ease; the rest of the chart decides how much of it shows.',
  );
  const t10 = occ(10).filter((p) => BEN.includes(p));
  add(
    'Amala Yoga',
    'Fame',
    t10.length > 0 && occ(10).length === t10.length,
    '10th house: ' + (occ(10).join(', ') || 'empty') + '.',
    'A benefic alone in the 10th: spotless reputation.',
  );

  // raja yogas: a lord of an angle with a lord of a trine, or one planet ruling both. That one has to own an angle and a trine besides the
  // 1st, which is both, and none of the difficult houses (BPHS, the yogakaraka chapter, v. 13-15). The lord of the ascendant counted before,
  // and 8 of 10 charts showed a raja yoga for it (ADR 0151)
  const TRI = [1, 5, 9];
  const raja: { type: string; planets: string[]; detail: string }[] = [];
  const seen = new Set<string>();
  for (const a of new Set(ANGLES.map((h) => HL[h]!))) {
    for (const b of new Set(TRI.map((h) => HL[h]!))) {
      if (a === b) {
        const hs = [];
        for (let h = 1; h <= 12; h++) if (HL[h] === a) hs.push(h);
        const k = 'Y|' + a;
        const both = hs.some((h) => [4, 7, 10].includes(h)) && hs.some((h) => [5, 9].includes(h));
        if (both && !hs.some((h) => [3, 6, 8, 11, 12].includes(h)) && !seen.has(k)) {
          seen.add(k);
          raja.push({
            type: 'One planet rules both an angle and a trine',
            planets: [a],
            detail: a + ' rules houses ' + hs.join(' and ') + '.',
          });
        }
        continue;
      }
      const k = [a, b].sort().join('|');
      if (conj(a, b) && !seen.has(k + 'c')) {
        seen.add(k + 'c');
        raja.push({
          type: 'Conjunction',
          planets: [a, b],
          detail: a + ' and ' + b + ' together in ' + sign(a) + ', house ' + H[a] + '.',
        });
      } else if (aspP(a, b) && aspP(b, a) && !seen.has(k + 'm')) {
        seen.add(k + 'm');
        raja.push({
          type: 'Mutual aspect',
          planets: [a, b],
          detail: a + ' (house ' + H[a] + ') and ' + b + ' (house ' + H[b] + ') aspect each other.',
        });
      }
    }
  }
  // dhana yogas: lords of the wealth houses together or in mutual aspect, or the 2nd and 11th lords in a wealth house
  const DH = [1, 2, 5, 9, 11];
  const dhana = new Set<string>();
  for (const a of DH) {
    for (const b of DH) {
      if (a >= b) continue;
      const pa = HL[a]!;
      const pb = HL[b]!;
      if (pa === pb) continue;
      if (conj(pa, pb)) dhana.add('Lords of ' + a + ' and ' + b + ' (' + pa + ', ' + pb + ') together in ' + sign(pa));
      else if (aspP(pa, pb) && aspP(pb, pa))
        dhana.add('Lords of ' + a + ' and ' + b + ' (' + pa + ', ' + pb + ') in mutual aspect');
    }
  }
  for (const h of [2, 11]) {
    if (DH.includes(H[HL[h]!]!))
      dhana.add((h === 2 ? '2nd' : h + 'th') + ' lord ' + HL[h] + ' placed in house ' + H[HL[h]!] + ', a wealth house');
  }
  // vipareeta raja yogas: a lord of a difficult house in another difficult house
  const vip = [];
  const VN: Record<number, string> = { 6: 'Harsha', 8: 'Sarala', 12: 'Vimala' };
  for (const h of [6, 8, 12]) {
    const p = HL[h]!;
    if ([6, 8, 12].includes(H[p]!)) {
      vip.push({
        name: VN[h] + ' Yoga',
        detail: h + 'th lord ' + p + ' is in the ' + H[p] + 'th house, another difficult house.',
        planet: p,
      });
    }
  }
  // neecha bhanga: a debilitated planet whose dispositor or exaltation lord is in an angle
  const nb = [];
  for (const p of G7A) {
    if (EXA[p] !== undefined && SG_[p] === DEB[p]) {
      const dl = LRD[SG_[p]!]!;
      const ex = Object.keys(EXA).find((k) => EXA[k] === SG_[p]);
      const c = [];
      if (ANGLES.includes(H[dl]!)) c.push('dispositor ' + dl + ' in an angle');
      if (ex && ANGLES.includes(H[ex]!)) c.push('exaltation lord ' + ex + ' in an angle');
      nb.push({ planet: p, cancelled: c.length > 0, conds: c });
    }
  }

  // doshas
  const D: { name: string; severity: string; detail: string; cancel: string[]; note: string | undefined }[] = [];
  const mh = H.Mars!;
  const mhm = houseFrom(SG_.Mars!, SG_.Moon!);
  const mhv = houseFrom(SG_.Mars!, SG_.Venus!);
  const MD = [1, 2, 4, 7, 8, 12];
  const canc = [];
  if (isOwn('Mars') || isEx('Mars')) canc.push('Mars in its own or exaltation sign');
  if (LRD[SG_.Mars!] === 'Jupiter') canc.push('Mars in a sign of Jupiter');
  if (aspP('Jupiter', 'Mars') || conj('Jupiter', 'Mars')) canc.push('Jupiter aspects or joins Mars');
  if (H.Saturn === 7) canc.push('Saturn occupies the 7th');
  const mdOn = MD.includes(mh) || MD.includes(mhm) || MD.includes(mhv);
  const from = (
    [
      ['the ascendant', MD.includes(mh)],
      ['the Moon', MD.includes(mhm)],
      ['Venus', MD.includes(mhv)],
    ] as const
  )
    .filter((x) => x[1])
    .map((x) => x[0]);
  D.push({
    name: 'Mangal (Kuja) Dosha',
    severity: mdOn ? (canc.length ? 'Present, mitigated' : 'Present') : 'Absent',
    detail:
      'Mars is in house ' +
      mh +
      ' from the ascendant, ' +
      mhm +
      ' from the Moon and ' +
      mhv +
      ' from Venus. Houses 1, 2, 4, 7, 8 and 12 carry the dosha.',
    cancel: canc,
    note: mdOn ? 'Registers from ' + from.join(' and ') + '.' : 'Mars avoids all six positions.',
  });
  const ksDir = ASTRO.kalaSarpa(C.lons);
  const ra = C.lons.Rahu!;
  const rk: string[] = [];
  const kr: string[] = [];
  for (const p of G7A) {
    const d = (((C.lons[p]! - ra) % 360) + 360) % 360;
    (d < 180 ? rk : kr).push(p);
  }
  const few = rk.length <= kr.length ? rk : kr;
  D.push({
    name: 'Kaal Sarpa Dosha',
    severity: ksDir ? 'Present' : 'Absent',
    detail:
      'From Rahu to Ketu: ' + (rk.join(', ') || 'none') + '. From Ketu to Rahu: ' + (kr.join(', ') || 'none') + '.',
    cancel: ksDir
      ? []
      : [
          few.join(', ') +
            (few.length === 1 ? ' lies' : ' lie') +
            ' on the other side of the nodal axis, which breaks the requirement.',
        ],
    note: ksDir
      ? 'All seven planets lie on one side of the nodal axis (' + ksDir + ').'
      : 'The dosha needs all seven planets on one side of the nodal axis.',
  });
  const gd = [];
  if (conj('Moon', 'Rahu')) gd.push('Moon with Rahu in ' + sign('Moon'));
  if (conj('Moon', 'Ketu')) gd.push('Moon with Ketu in ' + sign('Moon'));
  if (conj('Sun', 'Rahu')) gd.push('Sun with Rahu in ' + sign('Sun'));
  if (conj('Sun', 'Ketu')) gd.push('Sun with Ketu in ' + sign('Sun'));
  D.push({
    name: 'Grahan Dosha',
    severity: gd.length ? 'Present' : 'Absent',
    detail: gd.join('; ') || 'Neither luminary shares a sign with a node.',
    cancel:
      gd.length && (conj('Jupiter', 'Moon') || conj('Jupiter', 'Sun'))
        ? ['Jupiter occupies the same sign, the standard antidote']
        : [],
    note: gd.length
      ? 'A vivid inner life; occasional difficulty separating intuition from anxiety.'
      : 'No eclipse contact.',
  });
  D.push({
    name: 'Shrapit Dosha',
    severity: conj('Saturn', 'Rahu') ? 'Present' : 'Absent',
    detail: 'Requires Saturn and Rahu in one sign. Saturn is in ' + sign('Saturn') + ', Rahu in ' + sign('Rahu') + '.',
    cancel: [],
    note: conj('Saturn', 'Rahu')
      ? 'Delay and obstruction attributed to an old debt.'
      : 'No Saturn and Rahu conjunction.',
  });
  const angarak = conj('Mars', 'Rahu') || conj('Mars', 'Ketu');
  D.push({
    name: 'Angarak Dosha',
    severity: angarak ? 'Present' : 'Absent',
    detail: 'Mars in ' + sign('Mars') + '; Rahu in ' + sign('Rahu') + ', Ketu in ' + sign('Ketu') + '.',
    cancel: [],
    note: angarak ? 'A sharp, abrupt force of will and a strong independent streak.' : 'Mars is clear of both nodes.',
  });
  // Sade Sati now: Saturn's house from the natal Moon today
  const satNow = sg(sid('Saturn', jdNow()));
  const fromMoon = houseFrom(satNow, SG_.Moon!);
  const PHASE: Record<number, string> = {
    12: 'First phase, the rising limb.',
    1: 'Peak phase.',
    2: 'Final phase, the setting limb.',
  };
  D.push({
    name: 'Sade Sati',
    severity: [12, 1, 2].includes(fromMoon) ? 'Running' : 'Not running',
    detail:
      'Saturn is transiting ' +
      SGN[satNow] +
      ', which is house ' +
      fromMoon +
      ' from the natal Moon in ' +
      sign('Moon') +
      '.',
    cancel: [],
    note: [12, 1, 2].includes(fromMoon)
      ? PHASE[fromMoon]
      : fromMoon === 4
        ? 'Kantaka Shani in the 4th from the Moon.'
        : fromMoon === 8
          ? 'Ashtama Shani, the eight-month difficulty.'
          : fromMoon === 10
            ? 'Kantaka Shani in the 10th from the Moon.'
            : 'An ordinary Saturn transit.',
  });

  // nabhasa yogas (condensed): by the signs and houses the seven occupy; else by how many signs they fill
  const kset = new Set(G7A.map((p) => H[p]!));
  const nsign = new Set(G7A.map((p) => SG_[p])).size;
  const allin = (s: number[]) => G7A.every((p) => s.includes(SG_[p]!));
  const nab: { name: string; effect: string }[] = [];
  const np = (name: string, c: boolean, effect: string) => {
    if (c) nab.push({ name, effect });
  };
  np('Rajju', allin([0, 3, 6, 9]), 'All seven planets in movable signs: fond of travel, restless, handsome.');
  np('Musala', allin([1, 4, 7, 10]), 'All seven in fixed signs: honoured, wise, wealthy, steady.');
  np('Nala', allin([2, 5, 8, 11]), 'All seven in dual signs: clever, helpful to kin, uneven limbs.');
  const sub = (a: number[]) => [...kset].every((h) => a.includes(h));
  np('Kamala', sub(ANGLES) && kset.size === 4, 'All planets in the four angles: famous and virtuous.');
  np(
    'Vapi',
    sub([2, 5, 8, 11]) || sub([3, 6, 9, 12]),
    'All planets in succedent or all in cadent houses: hoards wealth.',
  );
  np('Sringataka', sub([1, 5, 9]), 'All planets in the trines: happy, wealthy, a good spouse late in life.');
  np('Chakra', sub([1, 3, 5, 7, 9, 11]), 'All planets in alternate houses from the ascendant: honoured by rulers.');
  np(
    'Samudra',
    sub([2, 4, 6, 8, 10, 12]),
    'All planets in alternate houses from the 2nd: wealthy, steady, pleasure-loving.',
  );
  const SANK: Record<number, [string, string]> = {
    1: ['Gola', 'poor, unclean, wandering'],
    2: ['Yuga', 'heretical, poor, shameless'],
    3: ['Sula', 'sharp, lazy, prone to injury'],
    4: ['Kedara', 'a cultivator, truthful, useful to many, fickle'],
    5: ['Pasa', 'talkative, wealthy, many servants'],
    6: ['Damini', 'charitable, wealthy, helpful, learned, famous'],
    7: ['Vallaki', 'fond of music, skilled, happy, a leader'],
  };
  if (!nab.length && SANK[nsign]) {
    nab.push({
      name: SANK[nsign][0],
      effect: 'Seven planets spread across ' + nsign + ' signs: ' + SANK[nsign][1] + '.',
    });
  }

  // avasthas: age by the degree (reversed in even signs), wakefulness and mood by dignity
  const BAL = ['Bala (infant)', 'Kumara (youth)', 'Yuva (adult)', 'Vriddha (old)', 'Mrita (dead)'];
  const avas = G7A.map((p) => {
    const d = dg(C.lons[p]!);
    let i = Math.floor(d / 6);
    if (SG_[p]! % 2 === 1) i = 4 - i;
    const c = byN[p]!.compound;
    const jag =
      isEx(p) || isOwn(p)
        ? 'Jagrat (awake)'
        : SG_[p] === DEB[p] || /Enemy/.test(c!)
          ? 'Sushupti (asleep)'
          : 'Swapna (dreaming)';
    let dee;
    // BPHS, the avastha chapter, v. 8-10. "Vikala" stood for combust here, "Khala" for debilitated, and Kopa never came (ADR 0151)
    // by the degree, as the dignity is shown: the Moon at 16° Taurus is in her moolatrikona, so Swastha (BPHS ch. 3, ADR 0157)
    if (byN[p]!.dignity === 'Exalted') dee = 'Deepta (radiant)';
    else if (isOwn(p) || isMT(p)) dee = 'Swastha (at ease)';
    else if (byN[p]!.combust) dee = 'Kopa (angry, combust)';
    else if (C.malefics.some((q) => q !== p && conj(q, p))) dee = 'Vikala (crippled, with a malefic)';
    else if (c === 'Great enemy') dee = 'Khala (wicked, in a great enemy’s sign)';
    else if (c === 'Great friend') dee = 'Mudita (delighted)';
    else if (c === 'Friend') dee = 'Shanta (peaceful)';
    else if (c === 'Neutral') dee = 'Deena (dejected)';
    else dee = 'Dukhita (distressed)';
    return { planet: p, deg: +d.toFixed(2), baladi: BAL[i], jagradadi: jag, deeptadi: dee };
  });
  return { yogas: Y, raja, dhana: [...dhana], vipareeta: vip, neecha: nb, doshas: D, nabhasa: nab, avasthas: avas };
}
