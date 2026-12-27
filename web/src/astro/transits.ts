// Transits read against a birth chart: tarabala and chandrabala, Saturn's periods (Sade Sati and the rest), gochara
// with vedha, murthi, latta, the retrograde loop, and the key events ahead.
import { norm } from '../engine/angles';
import type { Graha } from '../engine/names';
import { GG, graha, NAK, PADA, signedSep } from './gg';
import { subPeriods, type Period } from './dasha';
import { eclipses } from './eclipses';
import { crossing, findIdxChange } from './search';

/** the nine taras: the birth star's count to the day's star, in cycles of nine */
export const TARA = ['Janma', 'Sampat', 'Vipat', 'Kshema', 'Pratyari', 'Sadhaka', 'Vadha', 'Mitra', 'Ati-mitra'];
const TARA_GOOD = [false, true, false, true, false, true, false, true, true];
export function tarabala(janmaNak: number, moonNak: number) {
  const count = ((moonNak - janmaNak + 27) % 27) + 1; // 1..27
  const idx = (count - 1) % 9;
  const cycle = ['Janma', 'Anujanma', 'Trijanma'][Math.floor((count - 1) / 9)];
  return { count, name: TARA[idx], good: TARA_GOOD[idx], cycle };
}

/** the Moon's house from the natal Moon: good in 1, 3, 6, 7, 10, 11; bad in 4, 8, 12 */
const CHANDRA_GOOD = [1, 3, 6, 7, 10, 11];
const CHANDRA_BAD = [4, 8, 12];
export function chandrabala(natalMoonSign: number, moonSign: number) {
  const h = ((moonSign - natalMoonSign + 12) % 12) + 1;
  return { house: h, good: CHANDRA_GOOD.includes(h), bad: CHANDRA_BAD.includes(h) };
}

/** Saturn's named phases by its house from the natal Moon */
export function saturnPhase(house: number) {
  if (house === 12) return { key: 'sade1', label: 'Sade Sati · first phase', short: 'Sade Sati 1/3' };
  if (house === 1) return { key: 'sade2', label: 'Sade Sati · second phase', short: 'Sade Sati 2/3' };
  if (house === 2) return { key: 'sade3', label: 'Sade Sati · third phase', short: 'Sade Sati 3/3' };
  if (house === 4) return { key: 'ardha', label: 'Ardhashtama Shani', short: 'Ardhashtama' };
  if (house === 8) return { key: 'ashtama', label: 'Ashtama Shani', short: 'Ashtama' };
  if (house === 7) return { key: 'kantaka', label: 'Kantaka Shani (7th)', short: 'Kantaka' };
  if (house === 10) return { key: 'kantaka10', label: 'Kantaka Shani (10th)', short: 'Kantaka 10th' };
  return null;
}

/** every change of `kind` by Saturn over the whole ephemeris (at most `most`), once: the caller keeps the list */
function saturnChanges(kind: 'sign' | 'nak', most: number) {
  const g = graha('Saturn');
  const out = [];
  let t = GG.range.jdMin;
  for (let guard = 0; guard < most; guard++) {
    const e = GG.findChange(g, t, +1, kind, GG.range.jdMax, false);
    if (!e) break;
    out.push(e);
    t = e.jd + 1e-4;
  }
  return out;
}
// computed once, with the ayanamsa of that moment
let signEvents: ReturnType<typeof saturnChanges> | null = null;
let nakEvents: ReturnType<typeof saturnChanges> | null = null;
/** Saturn's sign changes over the whole ephemeris */
export function saturnSignEvents() {
  if (signEvents) return signEvents;
  signEvents = saturnChanges('sign', 400);
  return signEvents;
}

/** the periods of Saturn's house from a natal Moon sign over the whole range, joined where the phase is the same */
export function saturnPeriods(natalMoonSign: number) {
  const ev = saturnSignEvents();
  const segs = [];
  let start = GG.range.jdMin;
  let sign = Math.floor(GG.lon(graha('Saturn'), start) / 30);
  for (const e of ev) {
    segs.push({ start, end: e.jd, sign });
    start = e.jd;
    sign = e.to;
  }
  segs.push({ start, end: GG.range.jdMax, sign });
  const out: { key: string; phase: ReturnType<typeof saturnPhase>; house: number; start: number; end: number }[] = [];
  for (const s of segs) {
    const house = ((s.sign - natalMoonSign + 12) % 12) + 1;
    const ph = saturnPhase(house);
    const key = ph ? ph.key : 'h' + house;
    const last = out[out.length - 1];
    if (last && last.key === key) last.end = s.end;
    else out.push({ key, phase: ph, house, start: s.start, end: s.end });
  }
  return out;
}

/** degree-based houses: 30° houses centred on the natal Moon's exact degree (Sade Sati = Saturn within 45° of it) */
export const satDegHouse = (satLon: number, moonLon: number) =>
  Math.floor(((((satLon - moonLon + 15) % 360) + 360) % 360) / 30) + 1;
const degCache = new Map<string, unknown>();
/** Saturn's degree-based houses from a natal Moon over the whole range (kept per Moon to 0.0001°) */
export function saturnDegreePeriods(moonLon: number) {
  const key = moonLon.toFixed(4);
  if (degCache.has(key)) return degCache.get(key);
  const g = graha('Saturn');
  const fn = (jd: number) => satDegHouse(GG.lon(g, jd), moonLon);
  const out = [];
  let t = GG.range.jdMin;
  let start = t;
  let h0 = fn(t);
  for (let guard = 0; guard < 600; guard++) {
    const c = findIdxChange(fn, t, +1, 1, GG.range.jdMax);
    if (!c) break;
    out.push({ house: h0, phase: saturnPhase(h0), key: 'h' + h0, start, end: c.jd });
    start = c.jd;
    h0 = c.to;
    t = c.jd + 1e-4;
  }
  out.push({ house: h0, phase: saturnPhase(h0), key: 'h' + h0, start, end: GG.range.jdMax });
  degCache.set(key, out);
  return out;
}

/** Saturn's stays in each nakshatra over the whole range, with the tara from the birth star */
export function saturnNakPeriods(janmaNak: number) {
  if (!nakEvents) nakEvents = saturnChanges('nak', 1200);
  const out: { nak: number; start: number; end: number; tara: ReturnType<typeof tarabala> }[] = [];
  let start = GG.range.jdMin;
  let nak = Math.floor(GG.lon(graha('Saturn'), start) / NAK);
  const push = (s: number, e: number, n: number) => out.push({ nak: n, start: s, end: e, tara: tarabala(janmaNak, n) });
  for (const e of nakEvents) {
    push(start, e.jd, nak);
    start = e.jd;
    nak = e.to;
  }
  push(start, GG.range.jdMax, nak);
  return out;
}

/** gochara from the Moon: the good houses for each graha, and the house (vedha) from which another planet spoils
 * each, in the same order: Phaladeepika 26, 2-8 (ADR 0152) */
export const GOCHARA: Record<string, { good: number[]; vedha: number[] }> = {
  Sun: { good: [3, 6, 10, 11], vedha: [9, 12, 4, 5] },
  Moon: { good: [1, 3, 6, 7, 10, 11], vedha: [5, 9, 12, 2, 4, 8] },
  Mars: { good: [3, 6, 11], vedha: [12, 9, 5] },
  Mercury: { good: [2, 4, 6, 8, 10, 11], vedha: [5, 3, 9, 1, 8, 12] },
  Jupiter: { good: [2, 5, 7, 9, 11], vedha: [12, 4, 3, 10, 8] },
  Venus: { good: [1, 2, 3, 4, 5, 8, 9, 11, 12], vedha: [8, 7, 1, 10, 9, 5, 11, 3, 6] },
  Saturn: { good: [3, 6, 11], vedha: [12, 9, 5] },
  Rahu: { good: [3, 6, 10, 11], vedha: [] },
  Ketu: { good: [3, 6, 10, 11], vedha: [] },
};
/** a father and son do not obstruct each other: no vedha between these */
const NO_VEDHA: Record<string, string> = { Sun: 'Saturn', Saturn: 'Sun', Moon: 'Mercury', Mercury: 'Moon' };
/** houses: {gid: house from the natal Moon} for all nine */
export function gochara(gid: string, houses: Record<string, number>) {
  const g = GOCHARA[gid]!;
  const h = houses[gid]!;
  const i = g.good.indexOf(h);
  if (i < 0) return { house: h, good: false, vedha: null };
  const vh = g.vedha[i];
  let vedha = null;
  if (vh) {
    for (const other of ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn']) {
      if (other === gid || NO_VEDHA[gid] === other) continue;
      if (houses[other] === vh) {
        vedha = { by: other, house: vh };
        break;
      }
    }
  }
  return { house: h, good: true, vedha, vedhaHouse: vh };
}

/** murthi nirnaya: the Moon's house from the natal Moon when a planet entered its sign gives the metal */
const MURTHI: Record<number, string> = {
  1: 'Swarna',
  6: 'Swarna',
  11: 'Swarna',
  2: 'Rajata',
  5: 'Rajata',
  9: 'Rajata',
  3: 'Tamra',
  7: 'Tamra',
  10: 'Tamra',
  4: 'Loha',
  8: 'Loha',
  12: 'Loha',
};
export const MURTHI_EN: Record<string, string> = { Swarna: 'gold', Rajata: 'silver', Tamra: 'copper', Loha: 'iron' };
/** at the planet's latest entry into its current sign, where was the Moon from the natal Moon? */
export function murthi(g: Graha, jd: number, natalMoonSign: number, trueNode?: boolean) {
  const entry = GG.findChange(g, jd, -1, 'sign', jd - 1500, trueNode);
  if (!entry) return null;
  const moonSign = Math.floor(GG.lon(graha('Moon'), entry.jd) / 30);
  const house = ((moonSign - natalMoonSign + 12) % 12) + 1;
  return { entryJd: entry.jd, moonSign, house, name: MURTHI[house], en: MURTHI_EN[MURTHI[house]!] };
}

/** latta (Muhurta Chintamani): the nakshatra a transiting planet "kicks", [count, direction] from its own */
export const LATTA: Record<string, [number, number]> = {
  Sun: [12, 1],
  Mars: [3, 1],
  Jupiter: [6, 1],
  Saturn: [8, 1],
  Moon: [22, -1],
  Mercury: [7, -1],
  Venus: [5, -1],
  Rahu: [9, -1],
};
export function latta(gid: string, lon: number) {
  const r = LATTA[gid];
  if (!r) return null;
  const n = Math.floor(norm(lon) / NAK);
  return (((n + r[1] * (r[0] - 1)) % 27) + 27) % 27;
}

/** the retrograde loop around jd: the stations, and the shadow zone the planet crosses before and after */
export function retroLoop(g: Graha, jd: number, trueNode?: boolean) {
  if (!g.stStep) return null;
  const spd = GG.lonSpeed(g, jd, trueNode).speed;
  let sR;
  let sD;
  if (spd < 0) {
    sR = GG.prevStation(g, jd, trueNode);
    sD = GG.nextStation(g, jd, trueNode);
  } else {
    sR = GG.nextStation(g, jd, trueNode);
    if (!sR) return null;
    sD = GG.findStation(g, sR.jd + 1e-3, +1, sR.jd + 400, trueNode);
  }
  if (!sR || !sD || sR.kind !== 'R' || sD.kind !== 'D') return null;
  // the shadow: from where it first reaches the degree it will turn direct at, to where it passes the degree it
  // turned retrograde at
  const pre = crossing(g, sD.lon, sR.jd - 1e-3, -1, sR.jd - 400, trueNode);
  const post = crossing(g, sR.lon, sD.jd + 1e-3, +1, sD.jd + 400, trueNode);
  return { sR, sD, preShadow: pre ? pre.jd : null, postShadow: post ? post.jd : null, active: spd < 0 };
}

/** all seven planets on one side of the nodal axis: 'Rahu → Ketu', 'Ketu → Rahu' or null */
export function kalaSarpa(lons: Record<string, number>) {
  const r = lons.Rahu!;
  const arcs = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].map((id) => norm(lons[id]! - r));
  if (arcs.every((a) => a < 180)) return 'Rahu → Ketu';
  if (arcs.every((a) => a > 180)) return 'Ketu → Rahu';
  return null;
}

/** a natal chart as keyEvents reads it */
export interface NatalPoints {
  moonSign: number;
  lagnaSign: number;
  moonNak: number;
  pts: Record<string, { lon: number; d: { nak: number } }>;
  dasha?: { md: Period[] } | null;
}

/** the key events for a chart in [jd0, jd0 + days], in time order: slow planets changing sign (with murthi), stations
 * (and the natal points they fall on), slow planets entering a natal point's nakshatra or pada, eclipses near natal
 * points, and new maha and antar dashas */
export function keyEvents(nc: NatalPoints, jd0: number, days: number, trueNode?: boolean) {
  const jd1 = jd0 + days;
  const out: ({ jd: number; type: string } & Record<string, unknown>)[] = [];
  const fromMoon = (sign: number) => ((sign - nc.moonSign + 12) % 12) + 1;
  const fromLagna = (sign: number) => ((sign - nc.lagnaSign + 12) % 12) + 1;
  for (const id of ['Jupiter', 'Saturn', 'Rahu', 'Ketu', 'Mars']) {
    const g = graha(id);
    let t = jd0;
    for (let guard = 0; guard < 40; guard++) {
      const e = GG.findChange(g, t, +1, 'sign', jd1, trueNode);
      if (!e || e.jd > jd1) break;
      const mh = fromMoon(Math.floor(GG.lon(graha('Moon'), e.jd) / 30));
      out.push({
        jd: e.jd,
        type: 'ingress',
        g,
        to: e.to,
        from: e.from,
        fwd: e.fwd,
        houseMoon: fromMoon(e.to),
        houseLagna: fromLagna(e.to),
        murthi: id === 'Mars' ? null : { name: MURTHI[mh], en: MURTHI_EN[MURTHI[mh]!], house: mh },
      });
      t = e.jd + 1e-4;
    }
  }
  for (const id of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) {
    const g = graha(id);
    let t = jd0;
    for (let guard = 0; guard < 20; guard++) {
      const st = GG.findStation(g, t, +1, jd1, trueNode);
      if (!st || st.jd > jd1) break;
      const sg = Math.floor(st.lon / 30);
      const near = [];
      for (const pid in nc.pts) {
        const sep = Math.abs(signedSep(st.lon, nc.pts[pid]!.lon));
        if (sep <= 1.5) near.push({ id: pid, sep });
      }
      out.push({
        jd: st.jd,
        type: 'station',
        g,
        kind: st.kind,
        lon: st.lon,
        houseMoon: fromMoon(sg),
        houseLagna: fromLagna(sg),
        near,
      });
      t = st.jd + 1e-3;
    }
  }
  // slow planets entering the nakshatra of a natal point
  const nakOf: Record<number, string[]> = {};
  for (const pid in nc.pts) (nakOf[nc.pts[pid]!.d.nak] ??= []).push(pid);
  for (const id of ['Jupiter', 'Saturn', 'Rahu', 'Ketu']) {
    const g = graha(id);
    let t = jd0;
    for (let guard = 0; guard < 120; guard++) {
      const e = GG.findChange(g, t, +1, 'nak', jd1, trueNode);
      if (!e || e.jd > jd1) break;
      if (nakOf[e.to]) {
        out.push({
          jd: e.jd,
          type: 'nak',
          g,
          to: e.to,
          from: e.from,
          fwd: e.fwd,
          pts: nakOf[e.to],
          tara: tarabala(nc.moonNak, e.to),
        });
      }
      t = e.jd + 1e-4;
    }
  }
  // slow planets entering the exact quarter (pada) of a natal point
  const padaOf: Record<number, string[]> = {};
  for (const pid in nc.pts) (padaOf[Math.floor(norm(nc.pts[pid]!.lon) / PADA)] ??= []).push(pid);
  for (const id of ['Jupiter', 'Saturn', 'Rahu', 'Ketu']) {
    const g = graha(id);
    let t = jd0;
    for (let guard = 0; guard < 400; guard++) {
      const e = GG.findChange(g, t, +1, 'pada', jd1, trueNode);
      if (!e || e.jd > jd1) break;
      if (padaOf[e.to]) out.push({ jd: e.jd, type: 'pada', g, to: e.to, fwd: e.fwd, pts: padaOf[e.to] });
      t = e.jd + 1e-4;
    }
  }
  // eclipses within 5° of a natal point, or of the point opposite it
  for (const e of eclipses()) {
    if (e.jd < jd0 || e.jd > jd1) continue;
    const hits = [];
    for (const id of ['Lagna', 'Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu']) {
      const nl = nc.pts[id]!.lon;
      for (const ref of [e.lon, (e.lon + 180) % 360]) {
        const sep = Math.abs(signedSep(nl, ref));
        if (sep <= 5) hits.push({ id, sep, opposite: ref !== e.lon });
      }
    }
    out.push({ jd: e.jd, type: 'eclipse', e, hits, houseMoon: fromMoon(e.d.sign), houseLagna: fromLagna(e.d.sign) });
  }
  if (nc.dasha) {
    for (const md of nc.dasha.md) {
      if (md.start > jd0 && md.start <= jd1)
        out.push({ jd: md.start, type: 'dasha', level: 'MD', lord: md.lord, end: md.end });
      if (md.end < jd0 || md.start > jd1) continue;
      for (const ad of subPeriods(md, 'AD')) {
        if (ad.start > jd0 && ad.start <= jd1) {
          out.push({ jd: ad.start, type: 'dasha', level: 'AD', lord: ad.lord, md: md.lord, end: ad.end });
        }
      }
    }
  }
  out.sort((a, b) => a.jd - b.jd);
  return out;
}
