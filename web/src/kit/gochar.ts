// gochar: transits over a window for a chart. Each graha's stays in each sign (with the classical verdict from the
// Moon, vedha judged over the whole stay, ashtakavarga points and tara), its stations, and its exact contacts with
// the natal points.
import { jdNow, sid, spd } from './base';
import type { Chart } from './chart';
import { dg, nakOf, sg } from './helpers';
import { G9A, NAKN, SGN } from './tables';

/** the houses from the Moon where each graha's transit is good */
export const GBEN: Record<string, number[]> = {
  Sun: [3, 6, 10, 11],
  Moon: [1, 3, 6, 7, 10, 11],
  Mars: [3, 6, 11],
  Mercury: [2, 4, 6, 8, 10, 11],
  Jupiter: [2, 5, 7, 9, 11],
  Venus: [1, 2, 3, 4, 5, 8, 9, 11, 12],
  Saturn: [3, 6, 11],
  Rahu: [3, 6, 10, 11],
  Ketu: [3, 6, 10, 11],
};
/** for each good house, the house (vedha) from which another planet obstructs it */
export const VEDHA: Record<string, Record<number, number>> = {
  Sun: { 3: 9, 6: 12, 10: 4, 11: 5 },
  Moon: { 1: 5, 3: 9, 6: 12, 7: 2, 10: 4, 11: 8 },
  Mars: { 3: 12, 6: 9, 11: 5 },
  Mercury: { 2: 5, 4: 3, 6: 9, 8: 1, 10: 8, 11: 12 },
  Jupiter: { 2: 12, 5: 4, 7: 3, 9: 10, 11: 8 },
  Venus: { 1: 8, 2: 7, 3: 1, 4: 10, 5: 9, 8: 5, 9: 11, 11: 3, 12: 6 },
  Saturn: { 3: 12, 6: 9, 11: 5 },
};
/** a father and son do not obstruct each other */
const NOVEDHA: Record<string, string> = { Sun: 'Saturn', Saturn: 'Sun', Moon: 'Mercury', Mercury: 'Moon' };
export const TARA = [
  'Janma (birth)',
  'Sampat (wealth)',
  'Vipat (danger)',
  'Kshema (well-being)',
  'Pratyari (obstacle)',
  'Sadhaka (achievement)',
  'Vadha (harm)',
  'Mitra (friend)',
  'Ati-mitra (close friend)',
];
const TARAQ: Record<number, string> = {
  0: 'mixed, care with the body',
  1: 'favourable, gains',
  2: 'unfavourable, risk and loss',
  3: 'favourable, comfort',
  4: 'unfavourable, opposition',
  5: 'favourable, things get done',
  6: 'unfavourable, avoid new starts',
  7: 'favourable, support',
  8: 'very favourable',
};
const PL = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
/** days between samples for each graha */
const STEP: Record<string, number> = {
  Moon: 0.25,
  Sun: 0.5,
  Mercury: 0.25,
  Venus: 0.4,
  Mars: 0.5,
  Jupiter: 1,
  Saturn: 1,
  Rahu: 1,
  Ketu: 1,
};
const houseFrom = (to: number, from: number) => ((((to - from) % 12) + 12) % 12) + 1;
/** the planets that obstruct p (not p itself, its partner in NOVEDHA, or the nodes) */
const obstructors = (p: string) => PL.filter((q) => !(q === p || q === NOVEDHA[p] || q === 'Rahu' || q === 'Ketu'));

interface Seg {
  sign_idx: number;
  sign: string | undefined;
  start?: number;
  sj: number;
  ej: number;
}

/** refSign: the sign the classical verdict is counted from (default the natal Moon's) */
export function gochar(C: Chart, jd0: number, jd1: number, refSign?: number | null) {
  const L = C.lagna_idx;
  const M = refSign == null ? C.SG.Moon! : refSign;
  const natNak = nakOf(C.lons.Moon!).n;
  const out = {
    periods: {} as Record<string, ReturnType<typeof judge>[]>,
    events: [] as {
      type: string;
      planet: string;
      jd: number;
      sign: string | undefined;
      deg: number;
      nak: string | undefined;
    }[],
    contacts: [] as Record<string, unknown>[],
    summary: [],
  };
  /** a stay in a sign, judged */
  function judge(p: string, s: Seg) {
    const hl = houseFrom(s.sign_idx, L);
    const hm = houseFrom(s.sign_idx, M);
    const good = GBEN[p]!.includes(hm);
    const vh = VEDHA[p] ? VEDHA[p][hm] : null;
    // vedha is judged over the whole stay: an obstruction that holds for at least half of it cancels the result; a
    // passing one (the Moon crosses any sign in about 2.3 days) is reported but does not
    let vedhaBy: string[] | null = null;
    let vedhaBrief: { planet: string; days: number }[] | null = null;
    let vfrac = 0;
    let vedhaNow: string[] | null = null;
    if (vh) {
      const vsign = (M + vh - 1) % 12;
      const span = s.ej - s.sj;
      const n = Math.max(1, Math.min(600, Math.ceil(span / 0.5)));
      const cnt: Record<string, number> = {};
      let hit = 0;
      for (let i = 0; i < n; i++) {
        const t = s.sj + ((i + 0.5) * span) / n;
        let any = false;
        for (const q of obstructors(p)) {
          if (sg(sid(q, t)) === vsign) {
            cnt[q] = (cnt[q] || 0) + 1;
            any = true;
          }
        }
        if (any) hit++;
      }
      vfrac = hit / n;
      // Build 62: the same check at this moment, as the transit half makes it
      const tn0 = jdNow();
      if (tn0 >= s.sj && tn0 < s.ej) vedhaNow = obstructors(p).filter((q) => sg(sid(q, tn0)) === vsign);
      const who = Object.keys(cnt).sort((x, y) => cnt[y]! - cnt[x]!);
      if (who.length) {
        if (vfrac >= 0.5) vedhaBy = who;
        else vedhaBrief = who.map((q) => ({ planet: q, days: +((cnt[q]! / n) * span).toFixed(1) }));
      }
    }
    // the tara of the star at the middle of the stay, from the birth star
    const tn = nakOf(sid(p, (s.sj + s.ej) / 2)).n;
    const tara = (((tn - natNak) % 9) + 9) % 9;
    return {
      ...s,
      house_lagna: hl,
      house_moon: hm,
      bav: C.bav[p] ? C.bav[p][s.sign_idx] : null,
      sav: C.sav[s.sign_idx],
      classical: good ? 'favourable' : 'not favourable',
      vedha_house: vh || null,
      vedha_by: vedhaBy,
      vedha_brief: vedhaBrief,
      vedha_frac: +vfrac.toFixed(3),
      vedha_now: vedhaNow,
      net: good
        ? vedhaBy
          ? 'cancelled by obstruction'
          : vedhaBrief
            ? 'favourable, briefly obstructed'
            : 'favourable'
        : 'not favourable',
      tara: TARA[tara],
      tara_q: TARAQ[tara],
      natal_here: PL.filter((q) => C.SG[q] === s.sign_idx),
    };
  }
  for (const p of PL) {
    const step = STEP[p]!;
    const segs: Seg[] = [];
    let t = jd0;
    let cs = sg(sid(p, jd0));
    let st = jd0;
    let prevRet = spd(p, jd0) < 0;
    while (t < jd1) {
      t += step;
      if (t > jd1) t = jd1;
      const s = sg(sid(p, t));
      if (s !== cs) {
        // bisect to the moment of the sign change
        let a = t - step;
        let b = t;
        for (let i = 0; i < 40; i++) {
          const m = (a + b) / 2;
          if (sg(sid(p, m)) === cs) a = m;
          else b = m;
        }
        segs.push({ sign_idx: cs, sign: SGN[cs], start: b - (b - st), sj: st, ej: b });
        st = b;
        cs = s;
      }
      if (p !== 'Rahu' && p !== 'Ketu' && p !== 'Moon') {
        const r = spd(p, t) < 0;
        if (r !== prevRet) {
          let a = t - step;
          let b = t;
          for (let i = 0; i < 40; i++) {
            const m = (a + b) / 2;
            if (spd(p, m) < 0 === prevRet) a = m;
            else b = m;
          }
          const lb = sid(p, b);
          out.events.push({
            type: r ? 'turns retrograde' : 'turns direct',
            planet: p,
            jd: b,
            sign: SGN[sg(lb)],
            deg: +dg(lb).toFixed(2),
            nak: NAKN[nakOf(lb).n],
          });
          prevRet = r;
        }
      }
      if (t >= jd1) break;
    }
    segs.push({ sign_idx: cs, sign: SGN[cs], sj: st, ej: jd1 });
    out.periods[p] = segs.map((s) => judge(p, s));
  }
  // exact contacts with natal points: the signed separation changing sign while within 8°
  for (const p of ['Mars', 'Jupiter', 'Saturn', 'Rahu', 'Ketu', 'Sun', 'Mercury', 'Venus']) {
    let t = jd0;
    const prev: Record<string, number> = {};
    const dt = ['Jupiter', 'Saturn', 'Rahu', 'Ketu'].includes(p) ? 0.5 : 0.25;
    while (t < jd1) {
      const tl = sid(p, t);
      for (const q of G9A.concat(['Ascendant'])) {
        const nl = q === 'Ascendant' ? C.asc.lon : C.lons[q]!;
        const d = ((((tl - nl + 180) % 360) + 360) % 360) - 180;
        if (prev[q] !== undefined && prev[q] * d < 0 && Math.abs(d) < 8) {
          out.contacts.push({
            transit: p,
            natal: q,
            jd: t,
            sign: SGN[sg(tl)],
            deg: +dg(tl).toFixed(2),
            house_lagna: houseFrom(sg(tl), L),
            house_moon: houseFrom(sg(tl), M),
          });
        }
        prev[q] = d;
      }
      t += dt;
    }
  }
  out.contacts.sort((a, b) => (a.jd as number) - (b.jd as number));
  out.events.sort((a, b) => a.jd - b.jd);
  return out;
}

export type Gochar = ReturnType<typeof gochar>;
