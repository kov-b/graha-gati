// Where a graha is: its sidereal longitude and speed for the chosen ayanamsa, and the sign, nakshatra and pada.
import { offsetAt } from './ayanamsa';
import { named, seriesFor } from './ephemeris';
import type { Graha } from './names';
import { evalSeries } from './series';
import { norm } from './angles';

/** sidereal longitude at jd, degrees */
export function lon(g: Graha, jd: number, trueNode?: boolean): number {
  let l = evalSeries(seriesFor(g, trueNode), jd, false).pos + offsetAt(jd);
  if (g.ketu) l += 180;
  return norm(l);
}

/** sidereal longitude (degrees) and speed (degrees a day) at jd */
export function lonSpeed(g: Graha, jd: number, trueNode?: boolean): { lon: number; speed: number } {
  const r = evalSeries(seriesFor(g, trueNode), jd, true);
  return { lon: norm(r.pos + offsetAt(jd) + (g.ketu ? 180 : 0)), speed: r.speed };
}

/** the chosen ayanamsa at jd, degrees */
export function ayanamsa(jd: number): number {
  return evalSeries(named('Ayanamsa'), jd, false).pos - offsetAt(jd);
}

/** Sign, nakshatra and pada of a longitude. One quantity, the pada index (from l·3/10, so that exact boundaries such
 * as 20° or 120° land on whole numbers), gives nakshatra and pada together: the two never disagree at a boundary. */
export function describe(l: number) {
  const p = Math.floor((l * 3) / 10);
  const s = Math.floor(l / 30);
  return { lon: l, sign: s, deg: l - 30 * s, nak: p >> 2, pada: (p & 3) + 1, padaIdx: p };
}

/** 'D' direct, 'R' retrograde or 'S' stationary; the Sun and Moon are always direct, the mean node always retrograde */
export function motion(g: Graha, speed: number, trueNode?: boolean): 'D' | 'R' | 'S' {
  if (g.id === 'Sun' || g.id === 'Moon') return 'D';
  if (g.node && !trueNode) return 'R';
  if (Math.abs(speed) < g.still!) return 'S';
  return speed < 0 ? 'R' : 'D';
}
