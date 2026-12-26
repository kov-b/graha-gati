// The Moon's latitude, distance and rising, for the festivals kept at moonrise (Karva Chauth, Sankashti Chaturthi;
// the launch audit's section 2.5, decision N1). The longitude is the engine's (the JPL DE440 samples, as everywhere); the
// latitude and distance are the largest terms of Meeus, Astronomical Algorithms (2nd ed.), chapter 47, the same terms the
// sky view uses (ui/sky-gl.ts; moon.test.ts checks they agree), good to about 0.01° and a few tens of km. Moonrise is
// when the Moon's upper limb meets the horizon Swiss Ephemeris assumes at sea level (36.8′ of refraction, 1013.25 mbar,
// 0 °C), as the page's Moon card and Drik Panchang's printed times place it. The Python engine has the same
// (astrology_core/moon.py).
import { D2R, GG, graha, R2D } from './gg';
import { gmst, obliquity } from './sun';

/** [D, M, M′, F multiples, coefficient, power of E] */
type Term = [number, number, number, number, number, number];
const LATITUDE: Term[] = [
  [0, 0, 0, 1, 5128122, 0],
  [0, 0, 1, 1, 280602, 0],
  [0, 0, 1, -1, 277693, 0],
  [2, 0, 0, -1, 173237, 0],
  [2, 0, -1, 1, 55413, 0],
  [2, 0, -1, -1, 46271, 0],
  [2, 0, 0, 1, 32573, 0],
  [0, 0, 2, 1, 17198, 0],
  [2, 0, 1, -1, 9266, 0],
  [0, 0, 2, -1, 8822, 0],
  [2, -1, 0, -1, 8216, 1],
  [2, 0, -2, -1, 4324, 0],
  [2, 0, 1, 1, 4200, 0],
  [2, 1, 0, -1, -3359, 1],
  [2, -1, -1, 1, 2463, 1],
  [2, -1, 0, 1, 2211, 1],
  [2, -1, -1, -1, 2065, 1],
  [0, 1, -1, -1, -1870, 1],
  [4, 0, -1, -1, 1828, 0],
  [0, 1, 0, 1, -1794, 1],
  [0, 0, 0, 3, -1749, 0],
  [0, 1, -1, 1, -1565, 1],
  [1, 0, 0, 1, -1491, 0],
  [0, 1, 1, 1, -1475, 1],
  [0, 1, 1, -1, -1410, 1],
  [0, 1, 0, -1, -1344, 1],
  [1, 0, 0, -1, -1335, 0],
  [0, 0, 3, 1, 1107, 0],
  [4, 0, 0, -1, 1021, 0],
  [4, 0, -1, 1, 833, 0],
  [0, 0, 1, -3, 777, 0],
  [4, 0, -2, 1, 671, 0],
  [2, 0, 0, -3, 607, 0],
  [2, 0, 2, -1, 596, 0],
  [2, -1, 1, -1, 491, 1],
  [2, 0, -2, 1, -451, 0],
  [0, 0, 3, -1, 439, 0],
  [2, 0, 2, 1, 422, 0],
  [2, 0, -3, -1, 421, 0],
];
const DISTANCE: Term[] = [
  [0, 0, 1, 0, -20905355, 0],
  [2, 0, -1, 0, -3699111, 0],
  [2, 0, 0, 0, -2955968, 0],
  [0, 0, 2, 0, -569925, 0],
  [0, 1, 0, 0, 48888, 1],
  [0, 0, 0, 2, -3149, 0],
  [2, 0, -2, 0, 246158, 0],
  [2, -1, -1, 0, -152138, 1],
  [2, 0, 1, 0, -170733, 0],
  [2, -1, 0, 0, -204586, 1],
  [0, 1, -1, 0, -129620, 1],
  [1, 0, 0, 0, 108743, 0],
  [0, 1, 1, 0, 104755, 1],
  [2, 0, 0, -2, 10321, 0],
  [0, 0, 1, -2, 79661, 0],
  [4, 0, -1, 0, -34782, 0],
  [0, 0, 3, 0, -23210, 0],
  [4, 0, -2, 0, -21636, 0],
  [2, 1, -1, 0, 24208, 1],
  [2, 1, 0, 0, 30824, 1],
  [1, 0, -1, 0, -8379, 0],
  [1, 1, 0, 0, -16675, 1],
  [2, -1, 1, 0, -12831, 1],
  [2, 0, 2, 0, -10445, 0],
  [4, 0, 0, 0, -11650, 0],
  [2, 0, -3, 0, 14403, 0],
  [0, 1, -2, 0, -7003, 1],
  [2, -1, -2, 0, 10056, 1],
  [1, 0, 1, 0, 6322, 0],
  [2, -2, 0, 0, -9884, 2],
  [0, 1, 2, 0, 5751, 1],
  [2, -2, -1, 0, -4950, 2],
  [2, 0, 1, -2, 4130, 0],
  [4, -1, -1, 0, -3958, 1],
  [3, 0, -1, 0, 3258, 0],
  [2, 1, 1, 0, 2616, 1],
  [4, -1, -2, 0, -1897, 1],
  [0, 2, -1, 0, -2117, 2],
  [2, 2, -1, 0, 2354, 2],
  [4, 0, 1, 0, -1423, 0],
  [0, 0, 4, 0, -1117, 0],
  [4, -1, 0, 0, -1571, 1],
  [1, 0, -2, 0, -1739, 0],
  [0, 0, 2, -2, -4421, 0],
  [0, 2, 1, 0, 1165, 2],
  [2, 0, -1, -2, 8752, 0],
];

function args(jd: number) {
  const T = (jd - 2451545) / 36525;
  return {
    T,
    E: 1 - 0.002516 * T,
    D: (297.8501921 + 445267.1114034 * T) * D2R,
    M: (357.5291092 + 35999.0502909 * T) * D2R,
    Mp: (134.9633964 + 477198.8675055 * T) * D2R,
    F: (93.272095 + 483202.0175233 * T) * D2R,
  };
}

function sum(terms: Term[], jd: number, f: (x: number) => number): number {
  const a = args(jd);
  let s = 0;
  for (const [d, m, mp, fm, c, e] of terms) s += c * a.E ** e * f(d * a.D + m * a.M + mp * a.Mp + fm * a.F);
  return s;
}

/** the Moon's geocentric ecliptic latitude, degrees */
export function moonLatitude(jd: number): number {
  const a = args(jd);
  const Lp = (218.3164477 + 481267.88123421 * a.T) * D2R;
  const A1 = (119.75 + 131.849 * a.T) * D2R;
  const A3 = (313.45 + 481266.484 * a.T) * D2R;
  const S = Math.sin;
  const b =
    sum(LATITUDE, jd, S) -
    2235 * S(Lp) +
    382 * S(A3) +
    175 * S(A1 - a.F) +
    175 * S(A1 + a.F) +
    127 * S(Lp - a.Mp) -
    115 * S(Lp + a.Mp);
  return b / 1e6;
}

/** the Moon's distance from the Earth's centre, km */
export const moonDistanceKm = (jd: number) => 385000.56 + sum(DISTANCE, jd, Math.cos) / 1000;

/** the Moon's geocentric altitude at a place, degrees */
export function moonAltitude(jd: number, lat: number, lon: number): number {
  const lam = (GG.lon(graha('Moon'), jd) + GG.ayanamsa(jd)) * D2R;
  const b = moonLatitude(jd) * D2R;
  const eps = obliquity(jd) * D2R;
  const x = Math.cos(b) * Math.cos(lam);
  const y = Math.cos(b) * Math.sin(lam) * Math.cos(eps) - Math.sin(b) * Math.sin(eps);
  const z = Math.cos(b) * Math.sin(lam) * Math.sin(eps) + Math.sin(b) * Math.cos(eps);
  const ra = Math.atan2(y, x);
  const dec = Math.asin(z);
  const H = (gmst(jd) + lon) * D2R - ra;
  const ph = lat * D2R;
  return Math.asin(Math.sin(ph) * Math.sin(dec) + Math.cos(ph) * Math.cos(dec) * Math.cos(H)) * R2D;
}

/** the geocentric altitude at which the upper limb rises: parallax less the semidiameter (0.2725 × parallax) less
 * 36.8′ of refraction */
const risingAltitude = (jd: number) => 0.7275 * Math.asin(6378.14 / moonDistanceKm(jd)) * R2D - 0.6134;

/** the first moonrise from j0 to j1 at a place (ten-minute steps, then halving to about a second), or null */
export function moonrise(j0: number, j1: number, lat: number, lon: number): number | null {
  const above = (j: number) => moonAltitude(j, lat, lon) - risingAltitude(j);
  const n = Math.ceil((j1 - j0) * 144);
  let prev = above(j0);
  for (let k = 1; k <= n; k++) {
    const j = j0 + ((j1 - j0) * k) / n;
    const a = above(j);
    if (prev < 0 && a >= 0) {
      let lo = j0 + ((j1 - j0) * (k - 1)) / n;
      let hi = j;
      for (let i = 0; i < 16; i++) {
        const mid = (lo + hi) / 2;
        if (above(mid) < 0) lo = mid;
        else hi = mid;
      }
      return hi;
    }
    prev = a;
  }
  return null;
}
