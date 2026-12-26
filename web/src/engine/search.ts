// The searches: when a graha next (or last) changes pada, nakshatra or sign, when it stations, and every such
// change between two moments. Each steps through time at the graha's own pace, then bisects to about 0.1 s.
import { range } from './ephemeris';
import { GRAHAS, NAK, PADA, type Graha } from './names';
import { lon, lonSpeed } from './positions';

export type Kind = 'pada' | 'nak' | 'sign';

const INDEX: Record<Kind, (l: number) => number> = {
  pada: (l) => Math.floor(l / PADA),
  nak: (l) => Math.floor(l / NAK),
  sign: (l) => Math.floor(l / 30),
};
const COUNT: Record<Kind, number> = { pada: 108, nak: 27, sign: 12 };

export interface Change {
  jd: number;
  /** the index before and after, in time order */
  from: number;
  to: number;
  kind: Kind;
  /** it moved forward one (not back, as in retrograde) */
  fwd: boolean;
}

export interface Station {
  jd: number;
  /** the motion that starts there (searching forward) or that started there (searching back) */
  kind: 'R' | 'D';
  lon: number;
}

/** the search's limit and start, kept inside the ephemeris */
function bounds(jd0: number, dir: number, limitJd: number): [lim: number, start: number] {
  const lim = dir > 0 ? Math.min(limitJd, range.jdMax) : Math.max(limitJd, range.jdMin);
  return [lim, Math.min(Math.max(jd0, range.jdMin), range.jdMax)];
}

/**
 * Steps from jd0 towards lim (dir +1 or −1) until same(t) turns false, then bisects to 1e-6 days (60 halvings at
 * most). Returns the bracket [a, b]: same(a) holds, same(b) does not; null if nothing changes before lim.
 */
function bracket(jd0: number, dir: number, limitJd: number, step: number, same: (t: number) => boolean) {
  const [lim, start] = bounds(jd0, dir, limitJd);
  let t = start;
  while (dir > 0 ? t < lim : t > lim) {
    let t2 = t + dir * step;
    if (dir > 0 ? t2 > lim : t2 < lim) t2 = lim;
    if (!same(t2)) {
      let a = t;
      let b = t2;
      for (let it = 0; it < 60 && Math.abs(b - a) > 1e-6; it++) {
        const m = (a + b) / 2;
        if (same(m)) a = m;
        else b = m;
      }
      return [a, b] as const;
    }
    if (t2 === lim) break;
    t = t2;
  }
  return null;
}

/** the first change of the index kind after (dir +1) or before (dir −1) jd0, no further than limitJd */
export function findChange(
  g: Graha,
  jd0: number,
  dir: number,
  kind: Kind,
  limitJd: number,
  trueNode?: boolean,
): Change | null {
  const index = INDEX[kind];
  const step = g.node && trueNode ? 0.25 : g.scan;
  const at = (t: number) => index(lon(g, t, trueNode));
  const i0 = at(bounds(jd0, dir, limitJd)[1]);
  const found = bracket(jd0, dir, limitJd, step, (t) => at(t) === i0);
  if (!found) return null;
  const [a, b] = found;
  const other = at(b);
  const from = dir > 0 ? i0 : other;
  const to = dir > 0 ? other : i0;
  const n = COUNT[kind];
  return { jd: (a + b) / 2, from, to, kind, fwd: (((to - from) % n) + n) % n === 1 };
}

/** the first station (the speed changing sign) after (dir +1) or before (dir −1) jd0, no further than limitJd */
export function findStation(g: Graha, jd0: number, dir: number, limitJd: number, trueNode?: boolean): Station | null {
  // only the true node stations among the nodes; the Sun and Moon never do
  const step = g.node ? (trueNode ? 0.25 : 0) : g.stStep;
  if (!step) return null;
  const retrograde = (t: number) => lonSpeed(g, t, trueNode).speed < 0;
  const neg0 = retrograde(bounds(jd0, dir, limitJd)[1]);
  const found = bracket(jd0, dir, limitJd, step, (t) => retrograde(t) === neg0);
  if (!found) return null;
  const jd = (found[0] + found[1]) / 2;
  const kindNeg = dir > 0 ? !neg0 : neg0;
  return { jd, kind: kindNeg ? 'R' : 'D', lon: lon(g, jd, trueNode) };
}

/** how far the next/previous searches look, days */
function horizonFor(g: Graha, kind: Kind): number {
  if (g.id === 'Moon') return kind === 'sign' ? 4 : 2;
  if (kind === 'pada') return g.node ? 400 : 800;
  return 1300;
}
export const nextChange = (g: Graha, jd: number, kind: Kind, trueNode?: boolean) =>
  findChange(g, jd, +1, kind, jd + horizonFor(g, kind), trueNode);
export const prevChange = (g: Graha, jd: number, kind: Kind, trueNode?: boolean) =>
  findChange(g, jd, -1, kind, jd - horizonFor(g, kind), trueNode);
export const nextStation = (g: Graha, jd: number, trueNode?: boolean) => findStation(g, jd, +1, jd + 1100, trueNode);
export const prevStation = (g: Graha, jd: number, trueNode?: boolean) => findStation(g, jd, -1, jd - 1100, trueNode);

export type Event =
  | { type: 'ingress'; g: Graha; jd: number; to: number; from: number; fwd: boolean; signCh: boolean; nakCh: boolean }
  | { type: 'station'; g: Graha; jd: number; kind: 'R' | 'D'; lon: number };

/** every pada change and station of every graha between jdA and jdB, in time order */
export function changesBetween(jdA: number, jdB: number, trueNode?: boolean): Event[] {
  const out: Event[] = [];
  for (const g of GRAHAS) {
    // at most 60 changes and 10 stations a graha: guards against a search that never moves on
    let t = jdA;
    for (let guard = 0; guard < 60; guard++) {
      const e = findChange(g, t, +1, 'pada', jdB, trueNode);
      if (!e || e.jd > jdB) break;
      out.push({
        type: 'ingress',
        g,
        jd: e.jd,
        to: e.to,
        from: e.from,
        fwd: e.fwd,
        // 9 padas a sign, 4 a nakshatra
        signCh: Math.floor(e.from / 9) !== Math.floor(e.to / 9),
        nakCh: Math.floor(e.from / 4) !== Math.floor(e.to / 4),
      });
      t = e.jd + 2e-6;
    }
    let ts = jdA;
    for (let guard = 0; guard < 10; guard++) {
      const s = findStation(g, ts, +1, jdB, trueNode);
      if (!s || s.jd > jdB) break;
      out.push({ type: 'station', g, jd: s.jd, kind: s.kind, lon: s.lon });
      ts = s.jd + 2e-6;
    }
  }
  out.sort((a, b) => a.jd - b.jd);
  return out;
}
