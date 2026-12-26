// What the Kundali engine builds on, by the short names it uses (sid, spd, ascendant, sripati, sunriseJD, ayanamsa,
// calFromJD): the engine (window.GG) and the classical tools (window.ASTRO), so the whole page reads the same positions.
import type { Astro } from '../astro';
import type { Astro2 } from '../astro2';
import type { Engine } from '../engine';

export const GG = (window as unknown as { GG: Engine }).GG;
export const ASTRO = (window as unknown as { ASTRO: Astro & Astro2 }).ASTRO;

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;
export const sind = (x: number) => Math.sin(x * DEG);

// the node model: mean (default) or true
let trueNode = false;
export function setTrueNode(v: unknown) {
  trueNode = !!v;
}
/** a body's sidereal longitude and speed at a moment (UT Julian day) */
export const sid = (name: string, jdut: number) => GG.lon(GG.BY_ID[name]!, jdut, trueNode);
export const spd = (name: string, jdut: number) => GG.lonSpeed(GG.BY_ID[name]!, jdut, trueNode).speed;
export const ayanamsa = (jd: number) => GG.ayanamsa(jd);

/** the calendar date of a Julian day (Meeus): year, month, day and hours */
export function calFromJD(jd: number) {
  const z = Math.floor(jd + 0.5);
  const f = jd + 0.5 - z;
  let A = z;
  if (z >= 2299161) {
    const a = Math.floor((z - 1867216.25) / 36524.25);
    A = z + 1 + a - Math.floor(a / 4);
  }
  const B = A + 1524;
  const C = Math.floor((B - 122.1) / 365.25);
  const Dd = Math.floor(365.25 * C);
  const E = Math.floor((B - Dd) / 30.6001);
  const day = B - Dd - Math.floor(30.6001 * E) + f;
  const mo = E < 14 ? E - 1 : E - 13;
  const yr = mo > 2 ? C - 4716 : C - 4715;
  const di = Math.floor(day);
  const hrs = (day - di) * 24;
  return { y: yr, m: mo, d: di, h: hrs };
}

export function ascendant(jdut: number, lat: number, lon: number) {
  return { asc: ASTRO.ascendant(jdut, lat, lon), mc: ASTRO.mcLon(jdut, lon) };
}
export function sripati(jdut: number, lat: number, lon: number) {
  return ASTRO.houseCusps(jdut, lat, lon, 'sripati').cusps.slice();
}

/** the local noon of the day that contains jd (UT), by longitude */
const localNoon = (jd: number, lon: number) => Math.floor(jd + lon / 360 - 0.5) + 1 - lon / 360;
/** sunrise of the local day that contains jd (UT); a birth before it belongs to the previous vara */
export function sunriseJD(jd: number, lat: number, lon: number) {
  const noon = localNoon(jd, lon);
  const r = ASTRO.sunEvent(noon, lat, lon, 'rise', -0.8333);
  return r == null ? noon - 0.25 : r;
}
export function sunsetJD(jd: number, lat: number, lon: number) {
  const noon = localNoon(jd, lon);
  const r = ASTRO.sunEvent(noon, lat, lon, 'set', -0.8333);
  return r == null ? noon + 0.25 : r;
}

export function jdNow() {
  return Date.now() / 86400000 + 2440587.5;
}
