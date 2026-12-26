// The Sun's place on the sky, sidereal time, sunrise and sunset, the lagna (ascendant), and the parts of a day.
// The longitudes are apparent (true equinox of date), so the frame they are turned through is the true one too: true
// obliquity (mean + nutation) and apparent sidereal time (mean + the equation of the equinoxes).
import { norm } from '../engine/angles';
import { D2R, GG, graha, R2D } from './gg';
import { HORA_SEQ, WEEKDAY_LORD } from './lords';
import { findIdxChange } from './search';

const meanObliquity = (jd: number) => {
  const T = (jd - 2451545) / 36525;
  return 23.439291111 - 0.013004167 * T - 1.64e-7 * T * T + 5.04e-7 * T * T * T;
};
/** true obliquity of the ecliptic, degrees */
export const obliquity = (jd: number) => meanObliquity(jd) + GG.nutation(jd).deps;

/** apparent sidereal time at Greenwich, degrees */
export function gmst(jd: number): number {
  const d = jd - 2451545;
  const T = d / 36525;
  const n = GG.nutation(jd);
  return norm(
    280.46061837 +
      360.98564736629 * d +
      0.000387933 * T * T -
      (T * T * T) / 38710000 +
      n.dpsi * Math.cos(meanObliquity(jd) * D2R),
  );
}

/** the Sun's declination (radians) and right ascension (degrees) */
export function sunEq(jd: number) {
  // tropical apparent longitude
  const lam = norm(GG.lon(graha('Sun'), jd) + GG.ayanamsa(jd)) * D2R;
  const e = obliquity(jd) * D2R;
  const dec = Math.asin(Math.sin(e) * Math.sin(lam));
  const ra = Math.atan2(Math.cos(e) * Math.sin(lam), Math.cos(lam));
  return { dec, ra: norm(ra * R2D) };
}

/** the Sun's apparent motion in hour angle, degrees a day */
const SIDEREAL_RATE = 360.98564736629;
/** the almanac horizon for the upper limb with 34′ of refraction */
const UPPER_LIMB = -0.8333;

/**
 * Sunrise, sunset or transit ('rise' | 'set' | 'transit') for the local calendar day whose local noon is jdNoon; null
 * when the Sun neither rises nor sets that day. h0 is the altitude of the event: −0.8333 the upper limb with the
 * almanac standard 34′ of refraction, 0 the centre of the disc without. The standard keeps Drik Panchang's muhurta
 * boundaries; Swiss Ephemeris's default horizon (36.6′, for 0 °C) rises 10–20 s earlier. Moonrise (heritage.js) does
 * use that horizon, which is where Drik's printed moonrise falls.
 */
export function sunEvent(jdNoon: number, lat: number, lon: number, kind: string, h0: number): number | null {
  // the transit first: three corrections of the hour angle
  let jd = jdNoon;
  for (let i = 0; i < 3; i++) {
    const s = sunEq(jd);
    let dh = norm(s.ra - (gmst(jd) + lon));
    if (dh > 180) dh -= 360;
    jd += dh / SIDEREAL_RATE;
  }
  if (kind === 'transit') return jd;
  const phi = lat * D2R;
  let t = jd;
  for (let i = 0; i < 4; i++) {
    const s = sunEq(t);
    // Build 62: the upper-limb horizon takes the Sun's true semi-diameter for the day (959.63″ at 1 AU, Meeus; 15′44″ in
    // July to 16′16″ in January) instead of a fixed 16′; the 34′ almanac refraction stays. It matters where the Sun
    // rises at a shallow angle (about 10 s at 64° N); in India it moves rise and set by a second or two
    let hh = h0;
    if (h0 === UPPER_LIMB) {
      const T = (t - 2451545) / 36525;
      const M = (357.52911 + 35999.05029 * T) * D2R;
      const rAU = 1.00014 - 0.016708 * Math.cos(M) - 0.000141 * Math.cos(2 * M);
      hh = -(34 / 60) - 959.63 / rAU / 3600;
    }
    const cosH = (Math.sin(hh * D2R) - Math.sin(phi) * Math.sin(s.dec)) / (Math.cos(phi) * Math.cos(s.dec));
    if (cosH > 1 || cosH < -1) return null;
    const H0 = Math.acos(cosH) * R2D;
    const want = kind === 'rise' ? -H0 : H0;
    let H = norm(gmst(t) + lon - s.ra);
    if (H > 180) H -= 360;
    let dh = want - H;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
    t += dh / SIDEREAL_RATE;
  }
  return t;
}

/** the sidereal longitude rising in the east, degrees */
export function ascendant(jd: number, lat: number, lon: number): number {
  const th = norm(gmst(jd) + lon) * D2R;
  const e = obliquity(jd) * D2R;
  const phi = lat * D2R;
  const asc = Math.atan2(Math.cos(th), -(Math.sin(th) * Math.cos(e) + Math.tan(phi) * Math.sin(e)));
  return norm(asc * R2D - GG.ayanamsa(jd));
}
export const lagnaSign = (jd: number, lat: number, lon: number) => Math.floor(ascendant(jd, lat, lon) / 30);

/** the rising signs through a day at a place, sunrise to the next sunrise */
export function lagnaTable(rise: number, nextRise: number, lat: number, lon: number) {
  const out: { sign: number; start: number; end: number }[] = [];
  let t = rise;
  let sg = lagnaSign(t, lat, lon);
  for (let guard = 0; guard < 16; guard++) {
    const c = findIdxChange((j) => lagnaSign(j, lat, lon), t + 1e-6, +1, 1 / 144, nextRise);
    if (!c) {
      out.push({ sign: sg, start: t, end: nextRise });
      break;
    }
    out.push({ sign: sg, start: t, end: c.jd });
    t = c.jd;
    sg = c.to;
  }
  return out;
}

// The parts of a day at a place, from its sunrise, sunset and the next sunrise (Julian days); weekday 0 = Sunday.

/** Rahu kalam, Yamagandam and Gulika (eighths of daylight, by weekday), Abhijit (the 8th of 15 muhurtas) and Brahma
 * muhurta (96 to 48 minutes before sunrise) */
export function muhurtas(rise: number, set: number, nextRise: number, weekday: number) {
  const dayLen = set - rise;
  const seg = dayLen / 8;
  const RK = [8, 2, 7, 5, 6, 4, 3];
  const YG = [5, 4, 3, 2, 1, 7, 6];
  const GK = [7, 6, 5, 4, 3, 2, 1];
  const part = (n: number) => ({ start: rise + (n - 1) * seg, end: rise + n * seg });
  const m = dayLen / 15;
  return {
    rahu: part(RK[weekday]!),
    yama: part(YG[weekday]!),
    gulika: part(GK[weekday]!),
    abhijit: { start: rise + 7 * m, end: rise + 8 * m },
    brahma: { start: rise - 96 / 1440, end: rise - 48 / 1440 },
    dayLen,
    nightLen: nextRise - set,
  };
}

/** the 24 horas: twelve of the day and twelve of the night, the first ruled by the weekday's lord */
export function horas(rise: number, set: number, nextRise: number, weekday: number) {
  const out: { lord: string; start: number; end: number; night: boolean }[] = [];
  const start = HORA_SEQ.indexOf(WEEKDAY_LORD[weekday]!);
  const dh = (set - rise) / 12;
  const nh = (nextRise - set) / 12;
  for (let i = 0; i < 24; i++) {
    const s = i < 12 ? rise + i * dh : set + (i - 12) * nh;
    const e = i < 12 ? rise + (i + 1) * dh : set + (i - 11) * nh;
    out.push({ lord: HORA_SEQ[(start + i) % 7]!, start: s, end: e, night: i >= 12 });
  }
  return out;
}

/** Choghadiya: eight day and eight night parts ruled by the weekday planets → [name, good or bad] */
export const CHOG: Record<string, [string, string]> = {
  Sun: ['Udveg', 'bad'],
  Moon: ['Amrit', 'good'],
  Mars: ['Rog', 'bad'],
  Mercury: ['Labh', 'good'],
  Jupiter: ['Shubh', 'good'],
  Venus: ['Char', 'good'],
  Saturn: ['Kaal', 'bad'],
};
const CHOG_USE: Record<string, string> = {
  Udveg: 'government work only',
  Amrit: 'all work',
  Rog: 'avoid; disputes only',
  Labh: 'business, learning',
  Shubh: 'marriage, worship, all good work',
  Char: 'travel, movement',
  Kaal: 'avoid; only for lasting wealth',
};
export function choghadiya(rise: number, set: number, nextRise: number, weekday: number) {
  const out = [];
  const seg = (set - rise) / 8;
  const nseg = (nextRise - set) / 8;
  const part = (lord: string, start: number, end: number, night: boolean) => {
    const [name, kind] = CHOG[lord]!;
    return { lord, name, kind, use: CHOG_USE[name], start, end, night };
  };
  // the day's parts follow the weekday lords five apart, the night's four apart from the fifth
  for (let i = 0; i < 8; i++)
    out.push(part(WEEKDAY_LORD[(weekday + 5 * i) % 7]!, rise + i * seg, rise + (i + 1) * seg, false));
  for (let i = 0; i < 8; i++)
    out.push(part(WEEKDAY_LORD[(weekday + 4 + 4 * i) % 7]!, set + i * nseg, set + (i + 1) * nseg, true));
  return out;
}
