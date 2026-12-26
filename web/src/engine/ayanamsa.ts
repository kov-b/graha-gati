// Ayanamsas. The ephemeris is Lahiri (Chitrapaksha) sidereal; the other ayanamsas are offsets added to its
// longitudes. Each author's ayanamsa is fixed by its value at one date and carried with Lahiri's precession, so it
// differs from Lahiri by a constant; Drik Panchang's Lahiri and True Chitrapaksha move with time (ADR 0127).
import { named } from './ephemeris';
import { evalSeries } from './series';

/** key → [name, Lahiri ayanamsa minus this one in degrees (null: it moves)]: the authors' definitions as the
 * original app gives them (the ayanamsa tables published with the ephemeris libraries list the same dates and values),
 * constant to 0.001″ over 1900–2100 */
export const AYANAMSAS: Record<string, [string, number | null]> = {
  lahiri: ['Lahiri', 0],
  drik: ['Lahiri (Drik Panchang)', null],
  truecitra: ['True Chitrapaksha', null],
  kp: ['Krishnamurti (KP)', 0.0968523],
  raman: ['B. V. Raman', 1.4463013],
  yukteshwar: ['Yukteshwar', 1.3782893],
  bhasin: ['J. N. Bhasin', 1.0949553],
};

// Nutation in longitude and obliquity: IAU 1980, its 18 largest terms (Meeus, table 22.A), within about 0.05″ of the
// full series. Each row: multiples of D, M, M′, F, Ω; then ψ and ψ·T, ε and ε·T in 0.0001″.
const NUTATION_TERMS = [
  [0, 0, 0, 0, 1, -171996, -174.2, 92025, 8.9],
  [-2, 0, 0, 2, 2, -13187, -1.6, 5736, -3.1],
  [0, 0, 0, 2, 2, -2274, -0.2, 977, -0.5],
  [0, 0, 0, 0, 2, 2062, 0.2, -895, 0.5],
  [0, 1, 0, 0, 0, 1426, -3.4, 54, -0.1],
  [0, 0, 1, 0, 0, 712, 0.1, -7, 0],
  [-2, 1, 0, 2, 2, -517, 1.2, 224, -0.6],
  [0, 0, 0, 2, 1, -386, -0.4, 200, 0],
  [0, 0, 1, 2, 2, -301, 0, 129, -0.1],
  [-2, -1, 0, 2, 2, 217, -0.5, -95, 0.3],
  [-2, 0, 1, 0, 0, -158, 0, 0, 0],
  [-2, 0, 0, 2, 1, 129, 0.1, -70, 0],
  [0, 0, -1, 2, 2, 123, 0, -53, 0],
  [2, 0, 0, 0, 0, 63, 0, 0, 0],
  [0, 0, 1, 0, 1, 63, 0.1, -33, 0],
  [2, 0, -1, 2, 2, -59, 0, 26, 0],
  [0, 0, -1, 0, 1, -58, -0.1, 32, 0],
  [0, 0, 1, 2, 1, -51, 0, 27, 0],
] as const;

/** nutation in longitude (dpsi) and obliquity (deps) at jd, degrees */
export function nutation(jd: number): { dpsi: number; deps: number } {
  const T = (jd - 2451545) / 36525;
  const r = Math.PI / 180;
  // the fundamental arguments: Moon's elongation, Sun's and Moon's anomalies, Moon's argument of latitude, its node
  const D = (297.85036 + 445267.11148 * T - 0.0019142 * T * T) * r;
  const M = (357.52772 + 35999.05034 * T - 0.0001603 * T * T) * r;
  const Mp = (134.96298 + 477198.867398 * T + 0.0086972 * T * T) * r;
  const F = (93.27191 + 483202.017538 * T - 0.0036825 * T * T) * r;
  const Om = (125.04452 - 1934.136261 * T + 0.0020708 * T * T) * r;
  let dpsi = 0;
  let deps = 0;
  for (const [d, m, mp, f, om, psi, psiT, eps, epsT] of NUTATION_TERMS) {
    const arg = d * D + m * M + mp * Mp + f * F + om * Om;
    dpsi += (psi + psiT * T) * Math.sin(arg);
    deps += (eps + epsT * T) * Math.cos(arg);
  }
  return { dpsi: dpsi / 36e6, deps: deps / 36e6 };
}

// Drik Panchang's Lahiri: the Swiss Ephemeris "Lahiri VP285" value, 23.0″ ahead of standard Lahiri, taken without
// nutation. It reproduces Drik's published Mesha and Makara Sankranti 2026 moments to the minute and its displayed
// ayanamsa; inferred from those pages (Drik does not publish its definition). Degrees added to Lahiri longitudes.
const drikOffset = (jd: number) => nutation(jd).dpsi - 23.0 / 3600;

/** True Chitrapaksha ayanamsa minus Lahiri's, degrees. True Chitrapaksha keeps Spica (Chitra) at exactly 180° of
 * apparent sidereal longitude, so the difference drifts slowly and carries Spica's annual aberration; s is the Sun's
 * sidereal longitude minus 180°. Checked against Spica's apparent place worked out from ESA's Hipparcos catalogue
 * (HIP 65474) and JPL DE440: within 0.03″ every 3.1 days over 1900–2100 (ADR 0127). */
export function trueCitraOffset(jd: number): number {
  const T = (jd - 2451545) / 36525;
  const sun = evalSeries(named('Sun'), jd, false).pos;
  const s = ((sun - 180) * Math.PI) / 180;
  const arcsec =
    -0.00237 * T * T * T + 0.00112 * T * T - 4.26958 * T - 56.70393 - 20.50869 * Math.cos(s) + 0.01284 * Math.sin(s);
  return arcsec / 3600;
}

// the chosen ayanamsa: a constant offset, or one that depends on the moment
let key = 'lahiri';
let constant = 0;
let moving: ((jd: number) => number) | null = null;

/** Chooses the ayanamsa (an unknown key means Lahiri); returns its constant offset (0 for the moving ones). */
export function setAyanamsa(k: string): number {
  key = AYANAMSAS[k] ? k : 'lahiri';
  if (key === 'truecitra') {
    moving = (jd) => -trueCitraOffset(jd);
    constant = 0;
    return 0;
  }
  if (key === 'drik') {
    moving = drikOffset;
    constant = 0;
    return 0;
  }
  moving = null;
  constant = AYANAMSAS[key]![1]!;
  return constant;
}

/** degrees added to Lahiri longitudes at jd for the chosen ayanamsa */
export const offsetAt = (jd: number) => (moving ? moving(jd) : constant);
export const ayanamsaName = () => AYANAMSAS[key]![0];
export const ayanamsaKey = () => key;
/** offset added to Lahiri longitudes (degrees); for the moving ones it depends on the moment (default: now) */
export const ayanamsaDelta = (jd?: number | null) => offsetAt(jd == null ? 2440587.5 + Date.now() / 864e5 : jd);

/** fn's result with Lahiri chosen while it runs */
export function withLahiri<T>(fn: () => T): T {
  const saved = [constant, moving] as const;
  constant = 0;
  moving = null;
  try {
    return fn();
  } finally {
    [constant, moving] = saved;
  }
}
