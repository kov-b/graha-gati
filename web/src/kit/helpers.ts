// The Kundali engine's small helpers and its two settings (node aspects, ashtakavarga tables).
import { AVT, SPASP } from './tables';

/** the sign (0..11) and degree within it of a longitude */
export const sg = (l: number) => Math.floor(l / 30);
export const dg = (l: number) => l - sg(l) * 30;
/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st */
const SUFFIX: Record<number, string> = { 1: 'st', 2: 'nd', 3: 'rd' };
export const ordn = (n: number) => n + (SUFFIX[n % 100 >= 11 && n % 100 <= 13 ? 0 : n % 10] || 'th');

/** 12°05'09" (seconds rounded) */
export function dms(x: number): string {
  let d = Math.floor(x);
  let m = Math.floor((x - d) * 60);
  let s = Math.round(((x - d) * 60 - m) * 60);
  if (s === 60) {
    s = 0;
    m++;
  }
  if (m === 60) {
    m = 0;
    d++;
  }
  return d + '°' + String(m).padStart(2, '0') + "'" + String(s).padStart(2, '0') + '"';
}

/** the nakshatra (n), pada (p) and fraction of the nakshatra crossed (f) of a longitude; from l·3/10 so exact
 * boundaries land on whole numbers */
export function nakOf(l: number) {
  const q = Math.floor((l * 3) / 10);
  const n = q >> 2;
  return { n, p: (q & 3) + 1, f: Math.min(1, Math.max(0, (l - (n * 40) / 3) / (40 / 3))) };
}

/** the sign of a longitude in the n-th divisional chart (Parashara); D30 after BPHS ch. 6 */
export function dSign(l: number, n: number): number {
  const s = sg(l);
  const d = dg(l);
  const pt = (k: number) => Math.min(k - 1, Math.floor((d * k) / 30));
  const odd = s % 2 === 0; // Aries, the first sign, is odd (a longitude that is not a number counts as even)
  if (n === 1) return s;
  if (n === 2) return (s % 2 === 0 && d < 15) || (s % 2 === 1 && d >= 15) ? 4 : 3; // the Sun's hora or the Moon's
  if (n === 3) return (s + [0, 4, 8][pt(3)]!) % 12;
  if (n === 4) return (s + [0, 3, 6, 9][pt(4)]!) % 12;
  if (n === 7) return ((odd ? s : (s + 6) % 12) + pt(7)) % 12;
  if (n === 9) return ([0, 9, 6, 3][s % 4]! + pt(9)) % 12;
  if (n === 10) return ((odd ? s : (s + 8) % 12) + pt(10)) % 12;
  if (n === 12) return (s + pt(12)) % 12;
  if (n === 16) return ([0, 4, 8][s % 3]! + pt(16)) % 12;
  if (n === 20) return ([0, 8, 4][s % 3]! + pt(20)) % 12;
  if (n === 24) return ((odd ? 4 : 3) + pt(24)) % 12;
  if (n === 27) return ([0, 3, 6, 9][s % 4]! + pt(27)) % 12;
  if (n === 30) {
    // [up to degree, sign]: odd signs Aries, Aquarius, Sagittarius, Gemini, Libra; even signs Taurus, Virgo, Pisces,
    // Capricorn, Scorpio
    const parts = odd
      ? [
          [5, 0],
          [10, 10],
          [18, 8],
          [25, 2],
          [30, 6],
        ]
      : [
          [5, 1],
          [12, 5],
          [20, 11],
          [25, 9],
          [30, 7],
        ];
    for (const [li, sq] of parts) if (d < li!) return sq!;
    return odd ? 6 : 7;
  }
  if (n === 40) return ((odd ? 0 : 6) + pt(40)) % 12;
  if (n === 45) return ([0, 4, 8][s % 3]! + pt(45)) % 12;
  if (n === 60) return (s + pt(60)) % 12;
  return s;
}

// node aspects differ by tradition: "579" (5th, 7th, 9th, as Jupiter), "7" (7th only) or "none"; one setting drives
// both halves of the app
let nodeAsp = '579';
export function setNodeAspects(m: string) {
  nodeAsp = m === '7' || m === 'none' ? m : '579';
  const v = nodeAsp === '579' ? [5, 7, 9] : nodeAsp === '7' ? [7] : [];
  SPASP.Rahu = v.slice();
  SPASP.Ketu = v.slice();
}
export const nodeAspects = () => nodeAsp;

// Ashtakavarga contributor lists: the four entries on which the Sharma BPHS (ch. 68) and the tables common in other
// books and programs (Raman, Phaladeepika lineage) differ. The default is the book.
const AV_BOOK = {
  MoonMoon: [1, 3, 6, 7, 9, 10, 11],
  MoonMars: [2, 3, 5, 6, 10, 11],
  MoonJupiter: [1, 2, 4, 7, 8, 10, 11],
  VenusMars: [3, 4, 6, 9, 11, 12],
};
const AV_COMMON = {
  MoonMoon: [1, 3, 6, 7, 10, 11],
  MoonMars: [2, 3, 5, 6, 9, 10, 11],
  MoonJupiter: [1, 4, 7, 8, 10, 11, 12],
  VenusMars: [3, 5, 6, 9, 11, 12],
};
let avVariantKey = 'bphs';
export function setAvVariant(v: string) {
  avVariantKey = v === 'common' ? 'common' : 'bphs';
  const T = avVariantKey === 'common' ? AV_COMMON : AV_BOOK;
  AVT.Moon!.Moon = T.MoonMoon.slice();
  AVT.Moon!.Mars = T.MoonMars.slice();
  AVT.Moon!.Jupiter = T.MoonJupiter.slice();
  AVT.Venus!.Mars = T.VenusMars.slice();
}
export const avVariant = () => avVariantKey;
