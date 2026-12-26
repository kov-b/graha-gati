// Searches over time for any whole-number quantity (a tithi, a rising sign, a house): the moment it changes, and
// the moments a graha reaches a degree or two grahas a separation.
import { norm } from '../engine/angles';
import type { Graha } from '../engine/names';
import { GG } from './gg';

export interface IdxChange {
  jd: number;
  /** the values before and after, in time order */
  from: number;
  to: number;
}

/**
 * The first change of fn after (dir +1) or before (dir −1) jd0, no further than limitJd: steps of `step` days, then
 * bisection to 3e-7 days (55 halvings at most). Unlike the engine's search it does not clamp to the ephemeris range.
 */
export function findIdxChange(
  fn: (jd: number) => number,
  jd0: number,
  dir: number,
  step: number,
  limitJd: number,
): IdxChange | null {
  let t = jd0;
  const i0 = fn(t);
  while (dir > 0 ? t < limitJd : t > limitJd) {
    let t2 = t + dir * step;
    if (dir > 0 ? t2 > limitJd : t2 < limitJd) t2 = limitJd;
    if (fn(t2) !== i0) {
      let a = t;
      let b = t2;
      for (let it = 0; it < 55 && Math.abs(b - a) > 3e-7; it++) {
        const m = (a + b) / 2;
        if (fn(m) === i0) a = m;
        else b = m;
      }
      const other = fn(b);
      return { jd: (a + b) / 2, from: dir > 0 ? i0 : other, to: dir > 0 ? other : i0 };
    }
    if (t2 === limitJd) break;
    t = t2;
  }
  return null;
}

/** the next (dir +1) or previous (dir −1) moment the separation of gA from gB equals `angle` */
export function pairCrossing(
  gA: Graha,
  gB: Graha,
  angle: number,
  jd0: number,
  dir: number,
  limitJd: number,
  trueNode?: boolean,
) {
  // which half of the circle the separation (minus angle) is in: it flips at the crossing, and at the opposite point
  const f = (jd: number) => (norm(GG.lon(gA, jd, trueNode) - GG.lon(gB, jd, trueNode) - angle) >= 180 ? 1 : 0);
  const step = Math.min(gA.id === 'Moon' || gB.id === 'Moon' ? 0.1 : 1e9, gA.scan, gB.scan);
  let t = jd0;
  for (let guard = 0; guard < 100000; guard++) {
    const c = findIdxChange(f, t, dir, step, limitJd);
    if (!c) return null;
    const d = norm(GG.lon(gA, c.jd, trueNode) - GG.lon(gB, c.jd, trueNode) - angle);
    if (Math.min(d, 360 - d) < 90) return { jd: c.jd };
    // that was the opposite point: go on
    t = c.jd + dir * 1e-4;
    if (dir > 0 ? t >= limitJd : t <= limitJd) return null;
  }
  return null;
}

/**
 * The next (dir +1) or previous (dir −1) moment graha g's longitude equals target, modulo `modulus`: 360 is the
 * exact conjunction with a natal degree, 30 the same degree in any sign. k is the number of signs from the target.
 */
export function crossingMod(
  g: Graha,
  target: number,
  modulus: number,
  jd0: number,
  dir: number,
  limitJd: number,
  trueNode?: boolean,
) {
  const half = modulus / 2;
  const f = (jd: number) => ((((GG.lon(g, jd, trueNode) - target) % modulus) + modulus) % modulus >= half ? 1 : 0);
  let t = jd0;
  const step = g.id === 'Moon' ? (modulus < 360 ? 0.05 : 0.1) : Math.min(g.scan, modulus < 360 ? 0.25 : g.scan);
  for (let guard = 0; guard < 200000; guard++) {
    const c = findIdxChange(f, t, dir, step, limitJd);
    if (!c) return null;
    const d = (((GG.lon(g, c.jd, trueNode) - target) % modulus) + modulus) % modulus;
    if (Math.min(d, modulus - d) < half / 2) {
      const sep = (((GG.lon(g, c.jd, trueNode) - target) % 360) + 360) % 360;
      return { jd: c.jd, k: Math.round(sep / 30) % 12 };
    }
    // that was the half-way wrap
    t = c.jd + dir * 1e-4;
    if (dir > 0 ? t >= limitJd : t <= limitJd) return null;
  }
  return null;
}

export const crossing = (g: Graha, target: number, jd0: number, dir: number, limitJd: number, trueNode?: boolean) =>
  crossingMod(g, target, 360, jd0, dir, limitJd, trueNode);
