// Divisional charts (vargas, Parashara): the sign a longitude falls in when each sign is divided into D parts.
import { norm } from '../engine/angles';
import { EXALT, MOOLA, OWN } from './dignity';

export const VARGAS = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 60];

/** the sign of a longitude in the D-th divisional chart */
export function vargaSign(lon: number, D: number): number {
  const l = norm(lon);
  const s = Math.floor(l / 30);
  const d = l - s * 30;
  const odd = s % 2 === 0; // Mesha, the first sign, is odd
  // the part of the sign (0..n−1); d·n/30 keeps exact boundaries (e.g. 3°20′ in D9) on whole numbers
  const part = (n: number) => Math.min(n - 1, Math.floor((d * n) / 30));
  switch (D) {
    case 1:
      return s;
    case 2:
      return d < 15 === odd ? 4 : 3; // the Sun's hora (Leo) or the Moon's (Cancer)
    case 3:
      return (s + 4 * part(3)) % 12;
    case 4:
      return (s + 3 * part(4)) % 12;
    case 7:
      return ((odd ? s : s + 6) + part(7)) % 12;
    case 9:
      return (s * 9 + part(9)) % 12;
    case 10:
      return ((odd ? s : s + 8) + part(10)) % 12;
    case 12:
      return (s + part(12)) % 12;
    case 16:
      return ([0, 4, 8][s % 3]! + part(16)) % 12;
    case 20:
      return ([0, 8, 4][s % 3]! + part(20)) % 12;
    case 24:
      return ((odd ? 4 : 3) + part(24)) % 12;
    case 27:
      return ([0, 3, 6, 9][s % 4]! + part(27)) % 12;
    case 30:
      // unequal parts ruled by Mars, Saturn, Jupiter, Mercury and Venus, in reverse order in even signs
      if (odd) return d < 5 ? 0 : d < 10 ? 10 : d < 18 ? 8 : d < 25 ? 2 : 6;
      return d < 5 ? 1 : d < 12 ? 5 : d < 20 ? 11 : d < 25 ? 9 : 7;
    case 40:
      return ((odd ? 0 : 6) + part(40)) % 12; // odd signs from Aries, even from Libra
    case 45:
      return ([0, 4, 8][s % 3]! + part(45)) % 12; // movable from Aries, fixed from Leo, dual from Sagittarius
    case 60:
      return (s + part(60)) % 12;
    default:
      throw new Error('vargaSign: no rule for D' + D);
  }
}

/** the longitude within the varga sign (equal divisions only: null for D2 and D30) */
export function vargaLon(lon: number, D: number): number | null {
  const l = norm(lon);
  const s = Math.floor(l / 30);
  const d = l - s * 30;
  if (D === 2 || D === 30) return null;
  const part = 30 / D;
  const within = (d % part) / part;
  return vargaSign(lon, D) * 30 + within * 30;
}

/** Dasavarga dignity: in how many of the ten vargas the planet is in its own, moolatrikona or exaltation sign */
const DASA_VARGAS = [1, 2, 3, 7, 9, 10, 12, 16, 30, 60];
const AMSA_NAMES = [
  '',
  '',
  'Parijata',
  'Uttama',
  'Gopura',
  'Simhasana',
  'Paravata',
  'Devaloka',
  'Brahmaloka',
  'Airavata',
  'Sridhama',
];
export function dasavarga(gid: string, lon: number) {
  const ex = EXALT[gid];
  if (!ex) return null;
  const exSign = Math.floor(ex / 30);
  const own = OWN[gid]!;
  const moola = MOOLA[gid]![0];
  let n = 0;
  const hits: number[] = [];
  for (const D of DASA_VARGAS) {
    const sg = vargaSign(lon, D);
    if (sg === exSign || own.includes(sg) || sg === moola) {
      n++;
      hits.push(D);
    }
  }
  return { count: n, name: AMSA_NAMES[n] || '', hits };
}
